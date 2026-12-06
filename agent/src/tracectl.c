/*
 * One kernel-trace capture, driven through TraceEvent() (QNX 8.0 kernel trace API).
 *
 * tracelogger runs in daemon mode (-d1) and only saves the kernel's buffers to the
 * .kev file; this code starts tracing and sets the kernel's event filters. Everything
 * below was measured on the QNX 8.0 QEMU target (docs/m0-findings.md section 6):
 *
 *  - Daemon mode keeps tracelogger's default of 32 buffers (-n 32), so without -n 0 it
 *    stops after about 0.5 MB whatever TraceEvent(_NTO_TRACE_STOP) does, and STOP alone
 *    never makes it exit. Interrupting it then loses its last buffers WITHOUT counting
 *    them as dropped. So tracelogger owns the duration (-E -s <secs> -n 0) and exits by
 *    itself, 2-9 ms after the window; the capture fails if it does not.
 *  - TraceEvent(_NTO_TRACE_START) fails with EINVAL until tracelogger has attached its
 *    buffers (about 4 ms). Retrying START is the readiness check; no sleep.
 *  - With -E, tracelogger enables every class when it attaches, overwriting filters set
 *    earlier. Filters set right after START hold (applied about 15 us in): the first
 *    microseconds carry extra events, never fewer.
 *  - The kernel's filter state is global and survives between runs, so the full set is
 *    written every time: delete all, clear pid/tid limits, add what the host reads.
 *  - Filtered, the sem-lock demo's trace is 46-55 % of the unfiltered size with the same
 *    THREAD, COMM, SYNC, USER and name records.
 */
#include <errno.h>
#include <signal.h>
#include <sched.h>
#include <spawn.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#include <sys/kercalls.h>
#include <sys/neutrino.h>
#include <sys/trace.h>
#include <sys/wait.h>

#include "agent.h"

extern char **environ;

static int64_t mono_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (int64_t)t.tv_sec * 1000 + t.tv_nsec / 1000000;
}

/* Only what the host engine reads (docs/events.md): thread states, process and thread
 * names, messages, user marks, and entry to the four synchronisation kernel calls.
 * Interrupts, the system class and every other kernel call are left out. */
static int apply_filters(void)
{
    static const int limited[] = {_NTO_TRACE_KERCALL, _NTO_TRACE_THREAD, _NTO_TRACE_COMM, _NTO_TRACE_SYSTEM};
    static const int classes[] = {_NTO_TRACE_PROCESS, _NTO_TRACE_THREAD, _NTO_TRACE_COMM, _NTO_TRACE_USER};
    static const int calls[] = {__KER_SYNC_MUTEX_LOCK, __KER_SYNC_MUTEX_UNLOCK, __KER_SYNC_SEM_WAIT,
                                __KER_SYNC_SEM_POST};
    int bad = 0;

    bad |= TraceEvent(_NTO_TRACE_DELALLCLASSES) == -1;
    for (size_t i = 0; i < sizeof limited / sizeof limited[0]; i++) {
        bad |= TraceEvent(_NTO_TRACE_CLRCLASSPID, limited[i]) == -1;
        bad |= TraceEvent(_NTO_TRACE_CLRCLASSTID, limited[i]) == -1;
    }
    bad |= TraceEvent(_NTO_TRACE_SETALLCLASSESWIDE) == -1;
    for (size_t i = 0; i < sizeof classes / sizeof classes[0]; i++) {
        bad |= TraceEvent(_NTO_TRACE_ADDCLASS, classes[i]) == -1;
    }
    for (size_t i = 0; i < sizeof calls / sizeof calls[0]; i++) {
        bad |= TraceEvent(_NTO_TRACE_ADDEVENT, _NTO_TRACE_KERCALLENTER, calls[i]) == -1;
    }
    return bad ? -1 : 0;
}

/* Wide, all classes: what plain tracelogger would have logged. Used if filtering fails
 * half-way, so a partial filter can never hide a class the host needs. */
static void enable_everything(void)
{
    TraceEvent(_NTO_TRACE_ADDALLCLASSES);
    TraceEvent(_NTO_TRACE_SETALLCLASSESWIDE);
}

/* TIKTIK_LOGGER_PRIO overrides; default 63, above application threads in most designs.
 * Clamped to what the scheduler allows. */
static int logger_priority(void)
{
    const char *v = getenv("TIKTIK_LOGGER_PRIO");
    int p = v != NULL ? atoi(v) : 63;
    int hi = sched_get_priority_max(SCHED_RR), lo = sched_get_priority_min(SCHED_RR);
    if (p > hi) {
        p = hi;
    }
    if (p < lo) {
        p = lo;
    }
    return p;
}

int trace_begin(trace_session_t *s, unsigned ms, const char *kev, char *err, size_t errlen)
{
    char secs[24];
    char *argv[] = {"tracelogger", "-d1", "-E", "-w", "-n", "0", "-s", secs, "-f", (char *)kev, NULL};
    int st, e;

    s->logger = -1;
    s->filtered = 0;
    snprintf(secs, sizeof secs, "%u.%03u", ms / 1000, ms % 1000);
    unlink(kev);
    /* The logger must outrank the load it records. At the default priority 10, a busy
     * loop at priority 30 starved it, the kernel's buffers overflowed, and 1,023 events were
     * dropped (examples/qnx-services, hog-high). It only runs to save a full buffer. */
    posix_spawnattr_t sa;
    struct sched_param sp = {.sched_priority = logger_priority()};
    posix_spawnattr_init(&sa);
    posix_spawnattr_setschedparam(&sa, &sp);
    posix_spawnattr_setflags(&sa, POSIX_SPAWN_SETSCHEDPARAM);
    e = posix_spawnp(&s->logger, "tracelogger", NULL, &sa, argv, environ);
    posix_spawnattr_destroy(&sa);
    if (e != 0) {
        s->logger = -1;
        snprintf(err, errlen, "could not start tracelogger: %s", strerror(e));
        return -1;
    }
    int64_t t0 = mono_ms();
    while (TraceEvent(_NTO_TRACE_START) == -1) {
        e = errno;
        if (waitpid(s->logger, &st, WNOHANG) == s->logger) {
            s->logger = -1;
            snprintf(err, errlen, "tracelogger exited before tracing started (is another trace running?)");
            return -1;
        }
        if (e != EINVAL || mono_ms() - t0 > 3000) {
            snprintf(err, errlen, "could not start kernel tracing: %s", strerror(e));
            trace_abort(s);
            return -1;
        }
        usleep(1000);
    }
    if (apply_filters() == 0) {
        s->filtered = 1;
    } else {
        enable_everything();
    }
    return 0;
}

int trace_poll(trace_session_t *s, char *err, size_t errlen)
{
    int st;
    pid_t r = waitpid(s->logger, &st, WNOHANG);
    if (r == 0) {
        return 0;
    }
    s->logger = -1;
    if (r == -1) {
        snprintf(err, errlen, "lost track of tracelogger: %s", strerror(errno));
        return -1;
    }
    if (!WIFEXITED(st) || WEXITSTATUS(st) != 0) {
        snprintf(err, errlen, "tracelogger failed (wait status 0x%x); capture discarded", (unsigned)st);
        return -1;
    }
    return 1;
}

int trace_wait(trace_session_t *s, unsigned limit_ms, char *err, size_t errlen)
{
    int64_t t0 = mono_ms();
    for (;;) {
        int r = trace_poll(s, err, errlen);
        if (r != 0) {
            return r == 1 ? 0 : -1;
        }
        if (mono_ms() - t0 > (int64_t)limit_ms) {
            trace_abort(s);
            snprintf(err, errlen, "tracelogger did not finish within %u ms; capture discarded", limit_ms);
            return -1;
        }
        usleep(10000);
    }
}

/* Stop tracing and the logger. Async-signal-safe: kernel calls, kill and waitpid only. */
void trace_abort(trace_session_t *s)
{
    TraceEvent(_NTO_TRACE_STOP);
    if (s->logger > 0) {
        kill(s->logger, SIGTERM);
        waitpid(s->logger, NULL, 0);
        s->logger = -1;
    }
}
