"""Hand-written event sequences with known answers."""
import pytest

from conftest import ev, make_config, thr
from tiktik.contracts import evaluate
from tiktik.model import Model

MS = 1_000_000
A, B = (10, 1), (20, 1)


def _base():
    return [{"k": "meta", "os": "QNX", "release": "8.0.0"},
            thr(10, 1, "app", "hi", 30), thr(20, 1, "bg", "lo", 5)]


def _one(records, contract):
    return evaluate(Model.build(records), make_config(contract))[0]


def test_intervals_and_selectors():
    recs = _base() + [ev(0, "THREAD", "THRUNNING", 10, 1, 30), ev(2 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30),
                      ev(2 * MS, "THREAD", "THRUNNING", 20, 1, 5), ev(5 * MS, "THREAD", "THREADY", 20, 1, 5),
                      ev(5 * MS, "THREAD", "THRUNNING", 10, 1, 30), ev(6 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30)]
    m = Model.build(recs)
    assert [(i.start, i.end, i.state) for i in m.intervals[A]] == [
        (0, 2 * MS, "RUNNING"), (2 * MS, 5 * MS, "NANOSLEEP"), (5 * MS, 6 * MS, "RUNNING")]
    assert m.select("app/hi") == [A] and m.select("app") == [A] and m.select("*/lo") == [B]
    assert m.select("10:1") == [A] and m.select("nope/*") == []
    assert sum(r.end - r.start for r in m.running_between(1 * MS, 4 * MS) if r.key == B) == 2 * MS


def test_events_out_of_order_are_sorted():
    recs = _base() + [ev(3 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30), ev(0, "THREAD", "THRUNNING", 10, 1, 30)]
    assert Model.build(recs).intervals[A][0].state == "RUNNING"


def test_empty_capture_is_an_error():
    with pytest.raises(ValueError):
        Model.build(_base())


def _marks(*pairs):
    recs = _base() + [ev(0, "THREAD", "THRUNNING", 10, 1, 30)]
    for start, end in pairs:
        recs.append(ev(start, "USER", "MARK", 10, 1, name="in"))
        if end is not None:
            recs.append(ev(end, "USER", "MARK", 10, 1, name="out"))
    recs.append(ev(100 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30))
    return recs


LAT = {"id": "l", "type": "latency", "from": {"mark": "in"}, "to": {"mark": "out"}, "max": "2ms"}


def test_latency_pass_and_exact_boundary_passes():
    r = _one(_marks((0, 1 * MS), (10 * MS, 12 * MS)), LAT)
    assert r.status == "PASS" and r.samples == 2


def test_latency_fail():
    r = _one(_marks((0, 1 * MS), (10 * MS, 12 * MS + 1)), LAT)
    assert r.status == "FAIL" and r.n_violations == 1 and r.violations[0].measured_ns == 2 * MS + 1


def test_latency_missing_end_is_a_violation():
    r = _one(_marks((0, 1 * MS), (10 * MS, None)), LAT)
    assert r.status == "FAIL" and "no end event" in r.violations[0].note


def test_latency_unknown_mark_is_error_not_pass():
    r = _one(_marks((0, 1 * MS)), {**LAT, "to": {"mark": "typo"}})
    assert r.status == "ERROR" and "matched no events" in r.error


def test_selector_matching_nothing_is_error():
    r = _one(_marks((0, 1 * MS)), {"id": "b", "type": "max_blocked", "thread": "ghost/*", "max": "1ms"})
    assert r.status == "ERROR" and "matched no threads" in r.error


def _periodic(gaps_ms):
    recs, t = _base(), 0
    recs.append(ev(0, "THREAD", "THNANOSLEEP", 10, 1, 30))
    for gap in gaps_ms:
        t += gap * MS
        recs += [ev(t, "THREAD", "THRUNNING", 10, 1, 30), ev(t + 100_000, "THREAD", "THNANOSLEEP", 10, 1, 30)]
    return recs


PER = {"id": "p", "type": "period", "thread": "app/hi", "every": "5ms", "jitter": "500us"}


def test_period_pass_and_fail():
    assert _one(_periodic([5, 5, 5, 5]), PER).status == "PASS"
    r = _one(_periodic([5, 5, 9, 5]), PER)
    assert r.status == "FAIL" and r.n_violations == 1 and r.violations[0].measured_ns == 9 * MS


def test_period_needs_two_activations():
    assert _one(_periodic([5]), PER).status == "ERROR"


def test_preemption_is_not_an_activation():
    recs = _periodic([5, 5])
    recs += [ev(10 * MS + 20_000, "THREAD", "THREADY", 10, 1, 30), ev(10 * MS + 40_000, "THREAD", "THRUNNING", 10, 1, 30)]
    assert _one(recs, PER).samples == 1


def _inversion(lower_prio):
    """hi blocks on a mutex for 3 ms while another thread runs at `lower_prio`."""
    return _base() + [
        ev(0, "THREAD", "THRUNNING", 10, 1, 30),
        ev(1 * MS, "SYNC", "MUTEX_LOCK", 10, 1, obj="0x1"), ev(1 * MS, "THREAD", "THMUTEX", 10, 1, 30),
        ev(1 * MS, "THREAD", "THRUNNING", 20, 1, lower_prio),
        ev(4 * MS, "SYNC", "MUTEX_UNLOCK", 20, 1, obj="0x1"), ev(4 * MS, "THREAD", "THREADY", 20, 1, 5),
        ev(4 * MS, "THREAD", "THRUNNING", 10, 1, 30), ev(5 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30)]


INV = {"id": "i", "type": "no_priority_inversion", "thread": "app/*", "max": "200us"}


def test_inversion_detected_when_lower_priority_runs():
    r = _one(_inversion(5), INV)
    assert r.status == "FAIL" and r.violations[0].measured_ns == 3 * MS


def test_boosted_holder_is_not_an_inversion():
    assert _one(_inversion(30), INV).status == "PASS"


def test_lower_priority_work_on_another_cpu_is_not_an_inversion():
    """Regression (M0, 2-CPU QEMU target): io-sock running on CPU 1 was counted as inversion
    time for a thread blocked on CPU 0 in the correct (none) build of the demo."""
    recs = _base() + [
        ev(0, "THREAD", "THRUNNING", 10, 1, 30), ev(1 * MS, "THREAD", "THSEM", 10, 1, 30),
        {**ev(0, "THREAD", "THRUNNING", 20, 1, 5), "cpu": 1},
        ev(4 * MS, "THREAD", "THRUNNING", 10, 1, 30), ev(5 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30),
        {**ev(6 * MS, "THREAD", "THNANOSLEEP", 20, 1, 5), "cpu": 1}]
    assert _one(recs, INV).status == "PASS"


def test_bounded_blocking_classification_and_medium_confidence():
    r = _one(_inversion(5), {"id": "b", "type": "max_blocked", "thread": "app/hi", "max": "1ms"})
    b = r.violations[0].blame
    assert b["classification"] == "bounded_blocking"  # the holder itself ran the whole time
    assert b["chain"][0]["holder"] == "bg/lo" and b["chain"][0]["confidence"] == "medium"


def test_cpu_budget():
    recs = _base()
    for i in range(10):  # 6 ms of every 10 ms
        recs += [ev(i * 10 * MS, "THREAD", "THRUNNING", 20, 1, 5), ev(i * 10 * MS + 6 * MS, "THREAD", "THNANOSLEEP", 20, 1, 5)]
    c = {"id": "c", "type": "cpu_budget", "thread": "bg/*", "window": "20ms"}
    assert _one(recs, {**c, "max_percent": 70}).status == "PASS"
    r = _one(recs, {**c, "max_percent": 50})
    assert r.status == "FAIL" and r.measured == "60 %"
    assert _one(recs, {**c, "window": "1s", "max_percent": 50}).status == "ERROR"


def test_dropped_events_turn_pass_into_inconclusive_but_keep_fail():
    end = [{"k": "end", "events": 1, "dropped": 12}]
    assert _one(_marks((0, 1 * MS)) + end, LAT).status == "INCONCLUSIVE"
    assert _one(_marks((0, 9 * MS)) + end, LAT).status == "FAIL"


def test_names_from_proc_and_partial_thr_records():
    recs = [{"k": "proc", "pid": 10, "name": "app"}, {"k": "thr", "pid": 10, "tid": 1, "tname": "hi"},
            ev(0, "THREAD", "THRUNNING", 10, 1, 30), ev(0, "THREAD", "THRUNNING", 10, 2, 9),
            ev(MS, "THREAD", "THNANOSLEEP", 10, 1, 30)]
    m = Model.build(recs)
    assert m.name((10, 1)) == "app/hi" and m.name((10, 2)) == "app/tid2"


def test_receive_pairs_with_send_by_rcvid():
    """Regression (M0, real QNX 8.0 trace): REC_MESSAGE carries the receiving server's own
    pid, not the sender's, so the agent emits only rcvid. The host must pair the receive
    with the send that has the same rcvid, not with the oldest pending send."""
    server = (30, 1)
    recs = _base() + [thr(30, 1, "srv", "main", 20),
                      ev(0, "COMM", "SND_MESSAGE", 20, 1, rcvid=9, to_pid=30),
                      ev(1 * MS, "COMM", "SND_MESSAGE", 10, 1, rcvid=7, to_pid=30),
                      ev(2 * MS, "COMM", "REC_MESSAGE", *server, rcvid=7),
                      ev(3 * MS, "COMM", "REPLY_MESSAGE", *server, to_tid=1, to_pid=10),
                      ev(4 * MS, "COMM", "REC_MESSAGE", *server, rcvid=9)]
    msgs = {m.client: m for m in Model.build(recs).messages}
    assert (msgs[A].server, msgs[A].t_recv, msgs[A].t_reply) == (server, 2 * MS, 3 * MS)
    assert (msgs[B].server, msgs[B].t_recv) == (server, 4 * MS)


def test_idle_on_another_cpu_does_not_hide_an_inversion():
    """Regression (M0, 2-CPU QEMU target): the demo is pinned to CPU 0 while CPU 1 idles.
    Idle time on a CPU the holder cannot use must not outweigh the medium-priority thread
    that kept the holder off its own CPU."""
    def on(cpu, rec):
        return {**rec, "cpu": cpu}
    recs = _base() + [thr(30, 1, "tel", "compress", 20), thr(1, 1, "procnto", "idle_cpu_1", 0),
                      on(1, ev(0, "THREAD", "THRUNNING", 1, 1, 0)),
                      ev(0, "THREAD", "THRUNNING", 20, 1, 5),
                      ev(1 * MS, "SYNC", "SEM_WAIT", 20, 1, obj="shm:1:9:0x8"),
                      ev(1 * MS, "THREAD", "THREADY", 20, 1, 5), ev(1 * MS, "THREAD", "THRUNNING", 30, 1, 20),
                      ev(2 * MS, "THREAD", "THREADY", 30, 1, 20), ev(2 * MS, "THREAD", "THRUNNING", 10, 1, 30),
                      ev(2 * MS, "SYNC", "SEM_WAIT", 10, 1, obj="shm:1:9:0x8"), ev(2 * MS, "THREAD", "THSEM", 10, 1, 30),
                      ev(2 * MS, "THREAD", "THRUNNING", 30, 1, 20),
                      # kernel clock thread takes 2 ms of CPU 0, so idle on CPU 1 outlasts telemetry
                      ev(10 * MS, "THREAD", "THREADY", 30, 1, 20), ev(10 * MS, "THREAD", "THRUNNING", 1, 3, 254),
                      ev(12 * MS, "THREAD", "THINTR", 1, 3, 254), ev(12 * MS, "THREAD", "THRUNNING", 30, 1, 20),
                      ev(30 * MS, "THREAD", "THREADY", 30, 1, 20), ev(30 * MS, "THREAD", "THRUNNING", 20, 1, 5),
                      ev(30 * MS, "SYNC", "SEM_POST", 20, 1, obj="shm:1:9:0x8"), ev(30 * MS, "THREAD", "THREADY", 20, 1, 5),
                      ev(30 * MS, "THREAD", "THRUNNING", 10, 1, 30), ev(31 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30),
                      on(1, ev(32 * MS, "THREAD", "THREADY", 1, 1, 0))]
    r = _one(recs, INV)
    b = r.violations[0].blame
    assert r.status == "FAIL" and b["classification"] == "unbounded_priority_inversion"
    assert b["chain"][0]["holder"] == "bg/lo" and b["interference"][0]["thread"] == "tel/compress"


def _late_cycle(blocked_state, blocked_us, by=(20, 1, 40)):
    """Activations at 0, 5, 10.8, 15.8 ms. In the late cycle the thread spends `blocked_us`
    in `blocked_state` right after waking at 5 ms, then waits for its next activation.
    When it is READY, thread `by` = (pid, tid, prio) has the CPU."""
    recs = _base() + [thr(1, 3, "procnto-smp-instr", "clock_cpu_0", 254),
                      ev(0, "THREAD", "THRUNNING", 10, 1, 30), ev(100_000, "THREAD", "THRECEIVE", 10, 1, 30)]
    t = 5 * MS
    recs += [ev(t, "THREAD", "THRUNNING", 10, 1, 30), ev(t + 50_000, "THREAD", blocked_state, 10, 1, 30)]
    if blocked_state == "THREADY":
        recs.append(ev(t + 50_000, "THREAD", "THRUNNING", *by))
    end = t + 50_000 + blocked_us * 1000
    recs += [ev(end, "THREAD", "THRUNNING", 10, 1, 30), ev(end + 50_000, "THREAD", "THRECEIVE", 10, 1, 30)]
    for t in (10_800_000, 15_800_000):
        recs += [ev(t, "THREAD", "THRUNNING", 10, 1, 30), ev(t + 100_000, "THREAD", "THRECEIVE", 10, 1, 30)]
    return recs


def test_late_activation_is_not_blamed_on_a_short_wait():
    """Regression (M0, QEMU): a 5.79 ms sensor gap was labelled "bounded blocking" by a 305 us
    reply wait that cannot explain 0.79 ms of lateness. The pulse itself came late."""
    r = _one(_late_cycle("THREPLY", 300), PER)
    assert r.status == "FAIL"
    b = r.violations[0].blame
    assert b["classification"] == "late_wakeup"
    assert b["late_ns"] == 800_000 and b["blocked_ns"] == 300_000
    assert b["wait"]["state"] == "RECEIVE" and b["victim"]["prio"] == 30
    text = r.violations[0].explanation
    assert "800 µs later than expected" in text and "300 µs" in text


def test_long_starvation_inside_a_late_cycle_is_still_starvation():
    r = _one(_late_cycle("THREADY", 2000), PER)
    b = r.violations[0].blame
    assert b["classification"] == "cpu_starvation_by_higher_priority"
    assert b["interference"][0]["thread"] == "bg/lo"
    assert not b["by_kernel"] and "Review the priority" in b["hints"][0]


def test_starvation_by_the_kernel_clock_does_not_blame_an_application_priority():
    """Regression (soak run, QEMU): brake_ctrl missed by 330 us while procnto's clock_cpu_0
    (prio 254) held the CPU, and the hint said to review that thread's priority."""
    r = _one(_late_cycle("THREADY", 2000, by=(1, 3, 254)), PER)
    b = r.violations[0].blame
    assert b["classification"] == "cpu_starvation_by_higher_priority" and b["by_kernel"]
    assert b["interference"][0]["thread"] == "procnto-smp-instr/clock_cpu_0"
    text = r.violations[0].explanation
    assert "a thread of the kernel itself" in text and "Review the priority" not in text
    assert "virtual target" in b["hints"][0]


def test_thread_table_uses_the_priority_a_thread_ran_at():
    """Regression (M0): QNX names threads without a priority, so tiktik_list_threads showed
    telemetry/compress as prio 0 to a coding agent."""
    from tiktik.engine import analyse
    recs = [{"k": "meta", "os": "QNX"}, {"k": "thr", "pid": 30, "tid": 1, "pname": "telemetry", "tname": "compress"},
            ev(0, "THREAD", "THRUNNING", 30, 1, 20), ev(3 * MS, "THREAD", "THRECEIVE", 30, 1, 20),
            ev(4 * MS, "THREAD", "THRUNNING", 30, 1, 20), ev(5 * MS, "THREAD", "THRECEIVE", 30, 1, 20)]
    row = next(t for t in analyse(recs, make_config())["threads"] if t["thread"] == "telemetry/compress")
    assert row["prio"] == 20


def test_waiting_for_work_on_a_semaphore_is_not_an_inversion():
    """Regression (session 5, QNX network stack on the target): io-sock worker threads wait on
    a semaphore for work. Lower-priority threads running meanwhile were counted as inversion:
    8.30 ms with nothing else loaded, 2.05 s beside a priority-10 busy loop. Nothing holds what
    an idle worker waits for, so that is idle time, not a priority inversion."""
    recs = _base() + [
        ev(0, "THREAD", "THRUNNING", 10, 1, 30),
        ev(1 * MS, "SYNC", "SEM_WAIT", 10, 1, obj="0x9"), ev(1 * MS, "THREAD", "THSEM", 10, 1, 30),
        ev(1 * MS, "THREAD", "THRUNNING", 20, 1, 5),
        ev(4 * MS, "THREAD", "THREADY", 20, 1, 5),
        ev(4 * MS, "THREAD", "THRUNNING", 10, 1, 30), ev(5 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30)]
    assert _one(recs, INV).status == "PASS"


def test_a_semaphore_posted_as_a_signal_is_not_a_held_lock():
    """A lower-priority producer posts work to a higher-priority consumer. Nobody took the
    semaphore, so nobody holds it: the consumer is waiting for work, not behind a lock."""
    recs = _base() + [
        ev(0, "THREAD", "THRUNNING", 10, 1, 30),
        ev(1 * MS, "SYNC", "SEM_WAIT", 10, 1, obj="0x9"), ev(1 * MS, "THREAD", "THSEM", 10, 1, 30),
        ev(1 * MS, "THREAD", "THRUNNING", 20, 1, 5),
        ev(4 * MS, "SYNC", "SEM_POST", 20, 1, obj="0x9"), ev(4 * MS, "THREAD", "THREADY", 20, 1, 5),
        ev(4 * MS, "THREAD", "THRUNNING", 10, 1, 30), ev(5 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30)]
    assert _one(recs, INV).status == "PASS"


def test_a_semaphore_used_as_a_lock_is_still_an_inversion():
    """The seeded sem-lock bug: the low-priority thread took the semaphore first, so it holds it."""
    recs = _base() + [
        ev(0, "THREAD", "THRUNNING", 20, 1, 5),
        ev(0, "SYNC", "SEM_WAIT", 20, 1, obj="0x9"),
        ev(1 * MS, "THREAD", "THREADY", 20, 1, 5), ev(1 * MS, "THREAD", "THRUNNING", 10, 1, 30),
        ev(1 * MS, "SYNC", "SEM_WAIT", 10, 1, obj="0x9"), ev(1 * MS, "THREAD", "THSEM", 10, 1, 30),
        ev(1 * MS, "THREAD", "THRUNNING", 20, 1, 5),
        ev(4 * MS, "SYNC", "SEM_POST", 20, 1, obj="0x9"), ev(4 * MS, "THREAD", "THREADY", 20, 1, 5),
        ev(4 * MS, "THREAD", "THRUNNING", 10, 1, 30), ev(5 * MS, "THREAD", "THNANOSLEEP", 10, 1, 30)]
    r = _one(recs, INV)
    assert r.status == "FAIL" and r.violations[0].measured_ns == 3 * MS
