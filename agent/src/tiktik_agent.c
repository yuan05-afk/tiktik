/*
 * tiktik-agent: captures a QNX 8.0 kernel event trace and prints it as the
 * normalized NDJSON stream documented in docs/events.md.
 *
 *     tiktik-agent capture --duration <ms>     (must run as root)
 *     tiktik-agent info
 *
 * STATUS: FIRST DRAFT, NOT YET COMPILED. Written from the QNX SDP 8.0
 * documentation without access to the SDP. Every line tagged VERIFY must be
 * checked against the headers under $QNX_TARGET and against `traceprinter`
 * output for the same capture before this file is trusted. See docs/STATUS.md.
 *
 * Design notes
 *  - The instrumented kernel does the tracing; `tracelogger` saves the buffers;
 *    the traceparser library walks the .kev file and calls us back per event.
 *  - Kernel-call, communication and user events do not carry a pid/tid. The
 *    thread that produced them is the one last seen RUNNING on that CPU, so we
 *    keep a small per-CPU "current thread" table.
 *  - Timestamps arrive as the low 32 bits of the cycle counter. The high bits
 *    come from the periodic CONTROL/TIME event.
 */
#include <errno.h>
#include <inttypes.h>
#include <libgen.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include <sys/kercalls.h>
#include <sys/neutrino.h>
#include <sys/syspage.h>
#include <sys/trace.h>
#include <sys/traceparser.h>
#include <sys/utsname.h>

#include "tiktik.h"

#define KEV_PATH "/dev/shmem/tiktik.kev"
#define MAX_CPUS 64

typedef struct {
    uint64_t cps;            /* cycles per second */
    uint64_t msb;            /* high 32 bits of the cycle counter */
    uint64_t first;          /* first timestamp seen, in cycles */
    int have_first;
    struct { int pid, tid; } cur[MAX_CPUS];
    unsigned long events;
} ctx_t;

static uint64_t to_ns(ctx_t *c, unsigned lsb)
{
    uint64_t cycles = (c->msb << 32) | lsb;
    if (!c->have_first) {
        c->first = cycles;
        c->have_first = 1;
    }
    cycles -= c->first;
    /* split to avoid overflow: cycles * 1e9 does not fit in 64 bits for long traces */
    return (cycles / c->cps) * 1000000000ULL + ((cycles % c->cps) * 1000000000ULL) / c->cps;
}

static void json_str(const char *s, size_t max)
{
    putchar('"');
    for (size_t i = 0; i < max && s[i] != '\0'; i++) {
        unsigned char ch = (unsigned char)s[i];
        putchar((ch < 0x20 || ch == '"' || ch == '\\' || ch > 0x7e) ? '?' : ch);
    }
    putchar('"');
}

static const char *state_name(unsigned event)
{
    switch (event) { /* VERIFY: names against <sys/trace.h> */
    case _NTO_TRACE_THDEAD:        return "THDEAD";
    case _NTO_TRACE_THRUNNING:     return "THRUNNING";
    case _NTO_TRACE_THREADY:       return "THREADY";
    case _NTO_TRACE_THSTOPPED:     return "THSTOPPED";
    case _NTO_TRACE_THSEND:        return "THSEND";
    case _NTO_TRACE_THRECEIVE:     return "THRECEIVE";
    case _NTO_TRACE_THREPLY:       return "THREPLY";
    case _NTO_TRACE_THSIGSUSPEND:  return "THSIGSUSPEND";
    case _NTO_TRACE_THSIGWAITINFO: return "THSIGWAITINFO";
    case _NTO_TRACE_THNANOSLEEP:   return "THNANOSLEEP";
    case _NTO_TRACE_THMUTEX:       return "THMUTEX";
    case _NTO_TRACE_THCONDVAR:     return "THCONDVAR";
    case _NTO_TRACE_THJOIN:        return "THJOIN";
    case _NTO_TRACE_THINTR:        return "THINTR";
    case _NTO_TRACE_THSEM:         return "THSEM";
    default:                       return NULL;
    }
}

/* CONTROL class: keep the high timestamp bits up to date. */
static int on_control(tp_state_t st, void *data, unsigned header, unsigned time,
                      unsigned *ev, unsigned len)
{
    ctx_t *c = data;
    (void)st; (void)time; (void)len;
    if (_NTO_TRACE_GETEVENT(header) == _NTO_TRACE_CONTROLTIME) {
        c->msb = ev[0]; /* VERIFY: ev[0] = msb, ev[1] = lsb */
    }
    return 0;
}

/* THREAD class: state changes. */
static int on_thread(tp_state_t st, void *data, unsigned header, unsigned time,
                     unsigned *ev, unsigned len)
{
    ctx_t *c = data;
    unsigned cpu = _NTO_TRACE_GETCPU(header);
    const char *name = state_name(_NTO_TRACE_GETEVENT(header));
    (void)st;
    if (name == NULL || len < 2) {
        return 0;
    }
    int pid = (int)ev[0], tid = (int)ev[1]; /* VERIFY: field order */
    if (_NTO_TRACE_GETEVENT(header) == _NTO_TRACE_THRUNNING && cpu < MAX_CPUS) {
        c->cur[cpu].pid = pid;
        c->cur[cpu].tid = tid;
    }
    printf("{\"k\":\"ev\",\"t\":%" PRIu64 ",\"cpu\":%u,\"c\":\"THREAD\",\"e\":\"%s\",\"pid\":%d,\"tid\":%d",
           to_ns(c, time), cpu, name, pid, tid);
    if (len >= 3) {
        printf(",\"prio\":%u", ev[2]); /* VERIFY: wide mode carries priority in ev[2] */
    }
    puts("}");
    c->events++;
    return 0;
}

static void emit_current(ctx_t *c, unsigned header, unsigned time, const char *cls, const char *name)
{
    unsigned cpu = _NTO_TRACE_GETCPU(header);
    int pid = cpu < MAX_CPUS ? c->cur[cpu].pid : 0;
    int tid = cpu < MAX_CPUS ? c->cur[cpu].tid : 0;
    printf("{\"k\":\"ev\",\"t\":%" PRIu64 ",\"cpu\":%u,\"c\":\"%s\",\"e\":\"%s\",\"pid\":%d,\"tid\":%d",
           to_ns(c, time), cpu, cls, name, pid, tid);
    c->events++;
}

/* COMM class: message passing. */
static int on_comm(tp_state_t st, void *data, unsigned header, unsigned time,
                   unsigned *ev, unsigned len)
{
    ctx_t *c = data;
    (void)st;
    if (len < 2) {
        return 0;
    }
    switch (_NTO_TRACE_GETEVENT(header)) { /* VERIFY: argument layout of each event */
    case _NTO_TRACE_COMM_SMSG:
        emit_current(c, header, time, "COMM", "SND_MESSAGE");
        printf(",\"a\":{\"rcvid\":%u,\"to_pid\":%u}}\n", ev[0], ev[1]);
        break;
    case _NTO_TRACE_COMM_RMSG:
        emit_current(c, header, time, "COMM", "REC_MESSAGE");
        printf(",\"a\":{\"rcvid\":%u,\"from_pid\":%u}}\n", ev[0], ev[1]);
        break;
    case _NTO_TRACE_COMM_REPLY:
        emit_current(c, header, time, "COMM", "REPLY_MESSAGE");
        printf(",\"a\":{\"to_tid\":%u,\"to_pid\":%u}}\n", ev[0], ev[1]);
        break;
    default:
        break;
    }
    return 0;
}

/* Kernel-call entry: only the synchronisation calls the blame engine needs. */
static int on_kercall(tp_state_t st, void *data, unsigned header, unsigned time,
                      unsigned *ev, unsigned len)
{
    ctx_t *c = data;
    const char *name;
    (void)st;
    switch (_NTO_TRACE_GETEVENT(header)) { /* VERIFY: event number == __KER_* on entry */
    case __KER_SYNC_MUTEX_LOCK:   name = "MUTEX_LOCK";   break;
    case __KER_SYNC_MUTEX_UNLOCK: name = "MUTEX_UNLOCK"; break;
    case __KER_SYNC_SEM_WAIT:     name = "SEM_WAIT";     break;
    case __KER_SYNC_SEM_POST:     name = "SEM_POST";     break;
    default:                      return 0;
    }
    if (len < 1) {
        return 0;
    }
    emit_current(c, header, time, "SYNC", name);
    printf(",\"a\":{\"obj\":\"0x%x\"}}\n", ev[0]); /* VERIFY: ev[0] is the sync object address */
    return 0;
}

/* USER class: Tiktik marks written with trace_logf(). */
static int on_user(tp_state_t st, void *data, unsigned header, unsigned time,
                   unsigned *ev, unsigned len)
{
    ctx_t *c = data;
    (void)st;
    if (_NTO_TRACE_GETEVENT(header) != TIKTIK_EVENT_MARK || len == 0) {
        return 0;
    }
    emit_current(c, header, time, "USER", "MARK");
    fputs(",\"a\":{\"name\":", stdout);
    json_str((const char *)ev, len * sizeof(unsigned)); /* VERIFY: string payload location */
    puts("}}");
    return 0;
}

/* PROCESS class: names, so the host can show brake_ctrl/ctrl_loop instead of 4101:2. */
static int on_process(tp_state_t st, void *data, unsigned header, unsigned time,
                      unsigned *ev, unsigned len)
{
    (void)st; (void)data; (void)time;
    switch (_NTO_TRACE_GETEVENT(header)) { /* VERIFY: layouts */
    case _NTO_TRACE_PROCCREATE_NAME:
        if (len > 2) {
            char *path = (char *)&ev[2];
            printf("{\"k\":\"proc\",\"pid\":%u,\"name\":", ev[1]);
            json_str(basename(path), 64);
            puts("}");
        }
        break;
    case _NTO_TRACE_PROCTHREAD_NAME:
        if (len > 2) {
            printf("{\"k\":\"thr\",\"pid\":%u,\"tid\":%u,\"tname\":", ev[0], ev[1]);
            json_str((const char *)&ev[2], (len - 2) * sizeof(unsigned));
            puts("}");
        }
        break;
    default:
        break;
    }
    return 0;
}

static void print_meta(void)
{
    struct utsname u;
    uname(&u);
    printf("{\"k\":\"meta\",\"os\":\"%s\",\"release\":\"%s\",\"machine\":\"%s\",\"cpus\":%u,\"cps\":%" PRIu64 "}\n",
           u.sysname, u.release, u.machine, (unsigned)_syspage_ptr->num_cpu,
           (uint64_t)SYSPAGE_ENTRY(qtime)->cycles_per_sec);
}

static int capture(unsigned ms)
{
    char cmd[160];
    ctx_t ctx;
    struct traceparser_state *tp;
    unsigned secs = (ms + 999) / 1000;

    if (geteuid() != 0) {
        fprintf(stderr, "tiktik-agent: kernel tracing needs root\n");
        return 2;
    }
    /* Wide mode gives the argument detail (priority, sync object) the engine needs.
     * VERIFY: tracelogger options for a bounded capture on QNX 8.0. */
    snprintf(cmd, sizeof cmd, "tracelogger -w -s %u -f %s >/dev/null 2>&1", secs, KEV_PATH);
    if (system(cmd) != 0) {
        fprintf(stderr, "tiktik-agent: tracelogger failed (is another trace running?)\n");
        return 2;
    }

    memset(&ctx, 0, sizeof ctx);
    ctx.cps = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    print_meta();

    tp = traceparser_init(NULL);
    if (tp == NULL) {
        fprintf(stderr, "tiktik-agent: traceparser_init: %s\n", strerror(errno));
        return 2;
    }
    /* VERIFY: class constants accepted by traceparser_cs_range() and the event ranges. */
    traceparser_cs_range(tp, &ctx, on_control, _NTO_TRACE_CONTROL, _NTO_TRACE_CONTROLTIME, _NTO_TRACE_CONTROLTIME);
    traceparser_cs_range(tp, &ctx, on_process, _NTO_TRACE_PROCESS, _NTO_TRACE_PROCCREATE, _NTO_TRACE_PROCTHREAD_NAME);
    traceparser_cs_range(tp, &ctx, on_thread, _NTO_TRACE_THREAD, _NTO_TRACE_THDEAD, _NTO_TRACE_THSEM);
    traceparser_cs_range(tp, &ctx, on_comm, _NTO_TRACE_COMM, _NTO_TRACE_COMM_SMSG, _NTO_TRACE_COMM_REPLY);
    traceparser_cs_range(tp, &ctx, on_kercall, _NTO_TRACE_KERCALLENTER, __KER_SYNC_MUTEX_LOCK, __KER_SYNC_SEM_WAIT);
    traceparser_cs_range(tp, &ctx, on_user, _NTO_TRACE_USER, _NTO_TRACE_USERFIRST, _NTO_TRACE_USERLAST);

    if (traceparser(tp, NULL, KEV_PATH) != 0) {
        fprintf(stderr, "tiktik-agent: could not parse %s: %s\n", KEV_PATH, strerror(errno));
        traceparser_destroy(&tp);
        return 2;
    }
    traceparser_destroy(&tp);
    unlink(KEV_PATH);

    /* VERIFY: how to read the dropped-buffer count for this capture; 0 is a placeholder. */
    printf("{\"k\":\"end\",\"events\":%lu,\"dropped\":0}\n", ctx.events);
    return 0;
}

int main(int argc, char **argv)
{
    if (argc >= 2 && strcmp(argv[1], "info") == 0) {
        print_meta();
        return 0;
    }
    if (argc == 4 && strcmp(argv[1], "capture") == 0 && strcmp(argv[2], "--duration") == 0) {
        long ms = strtol(argv[3], NULL, 10);
        if (ms > 0 && ms <= 600000) {
            return capture((unsigned)ms);
        }
    }
    fprintf(stderr, "usage: tiktik-agent capture --duration <ms>\n       tiktik-agent info\n");
    return 2;
}
