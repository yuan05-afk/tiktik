import pytest

from tiktik import sim
from tiktik.config import Config


def ev(t, cls, event, pid, tid, prio=None, **args):
    rec = {"k": "ev", "t": t, "cpu": 0, "c": cls, "e": event, "pid": pid, "tid": tid}
    if prio is not None:
        rec["prio"] = prio
    if args:
        rec["a"] = args
    return rec


def thr(pid, tid, pname, tname, prio):
    return {"k": "thr", "pid": pid, "tid": tid, "pname": pname, "tname": tname, "prio": prio}


def make_config(*contracts) -> Config:
    return Config.model_validate({"version": 1, "contracts": list(contracts)})


DEMO_CONTRACTS = [
    {"id": "brake-latency", "type": "latency", "from": {"mark": "pedal_sample"},
     "to": {"mark": "brake_cmd_out"}, "max": "2ms"},
    {"id": "sensor-period", "type": "period", "thread": "pedal_sensor/sample", "every": "5ms", "jitter": "500us"},
    {"id": "no-inversion", "type": "no_priority_inversion", "thread": "brake_ctrl/*", "max": "200us"},
    {"id": "ctrl-blocked", "type": "max_blocked", "thread": "brake_ctrl/ctrl_loop", "max": "1ms"},
    {"id": "telemetry-budget", "type": "cpu_budget", "thread": "telemetry/*", "max_percent": 40, "window": "100ms"},
]


@pytest.fixture(scope="session")
def demo_config() -> Config:
    return make_config(*DEMO_CONTRACTS)


@pytest.fixture(scope="session")
def captures() -> dict:
    return {bug: sim.brake_by_wire(bug, 2 * sim.SEC) for bug in sim.BUGS}
