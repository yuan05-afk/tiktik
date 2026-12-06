/*
 * tiktik-agent: captures a QNX 8.0 kernel event trace and prints it as the
 * normalized NDJSON stream documented in docs/events.md.
 *
 *     tiktik-agent capture --duration <ms>     (must run as root)
 *     tiktik-agent parse <file.kev>            (an existing tracelogger capture)
 *     tiktik-agent serve                       (resource manager at /dev/tiktik; resmgr.c)
 *     tiktik-agent info
 *
 * Capture is driven through the kernel's trace API (tracectl.c): tracelogger runs in
 * daemon mode and only saves buffers; the agent starts tracing with TraceEvent() and
 * filters the kernel down to the event classes the host reads. TIKTIK_LOGGER=plain
 * uses the previous path (tracelogger configures everything itself).
 *
 * STATUS: built with qcc from SDP 8.0 (-Wall -Wextra -Werror) and run on a QNX 8.0
 * QEMU x86_64 target. On the M0 capture every record it prints matches QNX's own
 * traceprinter (pid, tid, priority, sync object, rcvid, mark name, time to the ns):
 * scripts/check_agent_vs_traceprinter.py, evidence in docs/m0-findings.md section 5.
 *
 * Design notes
 *  - The instrumented kernel does the tracing; `tracelogger` saves the buffers;
 *    the traceparser library walks the .kev file and calls us back per event.
 *  - Every event gets its own callback registration with a small descriptor, so
 *    nothing depends on the numeric order of event codes inside a class.
 *  - Kernel-call, communication and user events do not carry a pid/tid. The
 *    thread that produced them is the one last seen RUNNING on that CPU, so we
 *    keep a small per-CPU "current thread" table.
 *  - Timestamps arrive as the low 32 bits of ClockCycles(); timebase.h rebuilds
 *    the full value.
 */
#include <devctl.h>
#include <errno.h>
#include <fcntl.h>
#include <inttypes.h>
#include <libgen.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include <sys/kercalls.h>
#include <sys/mman.h>
#include <sys/neutrino.h>
#include <sys/procfs.h>
#include <sys/syspage.h>
#include <sys/trace.h>
#include <sys/traceparser.h>
#include <sys/utsname.h>

#include "agent.h"
#include "tiktik.h"
#include "timebase.h"

#define MAX_CPUS 64
#define MAX_REGS 48

typedef struct {
    timebase_t tb;
    struct { int pid, tid; } cur[MAX_CPUS];
    unsigned long events;
    unsigned long dropped;   /* sum of the kernel's CONTROLDROPPED counts */
} ctx_t;

/* One callback registration: which normalized name to print, and how to read the data. */
typedef struct {
    ctx_t *ctx;
    const char *name;
    int k64;                 /* kernel-call event with 64-bit arguments (_NTO_TRACE_KERCALL64) */
} reg_t;

static reg_t regs[MAX_REGS];
static unsigned nregs;
static FILE *out;            /* where the NDJSON goes: stdout, or a file in serve mode */

static void outc(int ch)
{
    fputc(ch, out);
}

static int stamp(ctx_t *c, unsigned lsb, int64_t *ns)
{
    return tb_ns(&c->tb, lsb, ns);
}

static void json_str(const char *s, size_t max)
{
    outc('"');
    for (size_t i = 0; i < max && s[i] != '\0'; i++) {
        unsigned char ch = (unsigned char)s[i];
        outc((ch < 0x20 || ch == '"' || ch == '\\' || ch > 0x7e) ? '?' : ch);
    }
    outc('"');
}

static void print_head(ctx_t *c, int64_t t, unsigned cpu, const char *cls, const char *name, int pid, int tid)
{
    fprintf(out, "{\"k\":\"ev\",\"t\":%" PRId64 ",\"cpu\":%u,\"c\":\"%s\",\"e\":\"%s\",\"pid\":%d,\"tid\":%d",
           t, cpu, cls, name, pid, tid);
    c->events++;
}

/* Head of an event that has no pid/tid of its own: attribute it to the running thread. */
static int head_current(ctx_t *c, unsigned header, unsigned time, const char *cls, const char *name)
{
    int64_t t;
    unsigned cpu = _NTO_TRACE_GETCPU(header);
    if (!stamp(c, time, &t)) {
        return 0;
    }
    print_head(c, t, cpu, cls, name, cpu < MAX_CPUS ? c->cur[cpu].pid : 0, cpu < MAX_CPUS ? c->cur[cpu].tid : 0);
    return 1;
}

/* CONTROLTIME: msbtime, lsbtime. */
static int on_time(struct traceparser_state *st, void *data, unsigned header, unsigned time,
                   unsigned *ev, unsigned len)
{
    ctx_t *c = ((reg_t *)data)->ctx;
    (void)st; (void)header; (void)time;
    if (len >= 2) {
        tb_control_time(&c->tb, ev[0], ev[1]);
    }
    return 0;
}

/* CONTROLDROPPED: dropped_events. */
static int on_dropped(struct traceparser_state *st, void *data, unsigned header, unsigned time,
                      unsigned *ev, unsigned len)
{
    ctx_t *c = ((reg_t *)data)->ctx;
    (void)st; (void)header; (void)time;
    if (len >= 1) {
        c->dropped += ev[0];
    }
    return 0;
}

/* THREAD class: fast mode pid, tid; wide mode adds priority, policy. */
static int on_thread(struct traceparser_state *st, void *data, unsigned header, unsigned time,
                     unsigned *ev, unsigned len)
{
    reg_t *r = data;
    ctx_t *c = r->ctx;
    unsigned cpu = _NTO_TRACE_GETCPU(header);
    int64_t t;
    (void)st;
    if (len < 2 || !stamp(c, time, &t)) {
        return 0;
    }
    int pid = (int)ev[0], tid = (int)ev[1];
    if (strcmp(r->name, "THRUNNING") == 0 && cpu < MAX_CPUS) {
        c->cur[cpu].pid = pid;
        c->cur[cpu].tid = tid;
    }
    print_head(c, t, cpu, "THREAD", r->name, pid, tid);
    if (len >= 3) {
        fprintf(out, ",\"prio\":%u", ev[2]);
    }
    fputs("}\n", out);
    return 0;
}

/* COMM class, checked against traceprinter on a QNX 8.0 target (docs/m0-findings.md):
 *   SND_MESSAGE   rcvid, pid  pid is the server the message goes to
 *   REC_MESSAGE   rcvid, pid  pid is the receiving server itself, NOT the sender
 *   REPLY_MESSAGE tid, pid    the client being replied to
 * REC_MESSAGE does not name the sender; the host pairs it with the SND_MESSAGE that
 * carries the same rcvid. */
static int on_comm(struct traceparser_state *st, void *data, unsigned header, unsigned time,
                   unsigned *ev, unsigned len)
{
    reg_t *r = data;
    ctx_t *c = r->ctx;
    (void)st;
    if (len < 2 || !head_current(c, header, time, "COMM", r->name)) {
        return 0;
    }
    if (strcmp(r->name, "SND_MESSAGE") == 0) {
        fprintf(out, ",\"a\":{\"rcvid\":%u,\"to_pid\":%u}}\n", ev[0], ev[1]);
    } else if (strcmp(r->name, "REC_MESSAGE") == 0) {
        fprintf(out, ",\"a\":{\"rcvid\":%u}}\n", ev[0]);
    } else {
        fprintf(out, ",\"a\":{\"to_tid\":%u,\"to_pid\":%u}}\n", ev[0], ev[1]);
    }
    return 0;
}

/*
 * Sync object identity across processes.
 *
 * The kernel trace records a sync object by its virtual address. A semaphore or mutex
 * in shared memory has a different address in every process (ASLR), so the same lock
 * shows up as different objects (M0 finding on the brake-by-wire demo). For an address
 * in a shared mapping, ask procfs which memory object backs it (DCMD_PROC_MAPINFO on
 * /proc/<pid>/as) and print "shm:<dev>:<ino>:<offset>", which is the same in every
 * process. Anything else, or a process that has already exited, keeps the plain address.
 * Needs the processes alive, which they are when capture parses right after tracing.
 */
#define MAX_MAP_PIDS 256

typedef struct {
    int pid;
    int n;
    procfs_mapinfo *maps;
} pidmaps_t;

static pidmaps_t pidmaps[MAX_MAP_PIDS];
static unsigned npidmaps;

/* Serve mode parses many captures in one process; pids are reused, so start fresh. */
static void forget_maps(void)
{
    for (unsigned i = 0; i < npidmaps; i++) {
        free(pidmaps[i].maps);
    }
    memset(pidmaps, 0, sizeof pidmaps);
    npidmaps = 0;
}

static const pidmaps_t *maps_of(int pid)
{
    for (unsigned i = 0; i < npidmaps; i++) {
        if (pidmaps[i].pid == pid) {
            return &pidmaps[i];
        }
    }
    if (npidmaps == MAX_MAP_PIDS) {
        return NULL;
    }
    pidmaps_t *p = &pidmaps[npidmaps++]; /* cached even on failure: ask procfs once per pid */
    p->pid = pid;
    char path[32];
    snprintf(path, sizeof path, "/proc/%d/as", pid);
    int fd = open(path, O_RDONLY);
    if (fd == -1) {
        return p;
    }
    int n = 0;
    if (devctl(fd, DCMD_PROC_MAPINFO, NULL, 0, &n) == EOK && n > 0) {
        int cap = n + 16; /* the map can grow between the two calls */
        p->maps = calloc((size_t)cap, sizeof *p->maps);
        if (p->maps != NULL &&
            devctl(fd, DCMD_PROC_MAPINFO, p->maps, (int)(cap * sizeof *p->maps), &n) == EOK) {
            p->n = n < cap ? n : cap;
        }
    }
    close(fd);
    return p;
}

static void print_obj(int pid, uint64_t addr)
{
    const pidmaps_t *p = pid > 0 ? maps_of(pid) : NULL;
    for (int i = 0; p != NULL && i < p->n; i++) {
        const procfs_mapinfo *m = &p->maps[i];
        if (addr >= m->vaddr && addr - m->vaddr < m->size) {
            if ((m->flags & MAP_TYPE) == MAP_SHARED && m->ino != 0) {
                fprintf(out, "\"shm:%u:%" PRIu64 ":0x%" PRIx64 "\"", (unsigned)m->dev, (uint64_t)m->ino,
                       (uint64_t)m->offset + (addr - m->vaddr));
                return;
            }
            break;
        }
    }
    fprintf(out, "\"0x%" PRIx64 "\"", addr);
}

/* Kernel-call entry for the synchronisation calls: the first argument is the sync object
 * address (sync_p). With _NTO_TRACE_KERCALL64 it is 64 bits wide and spans two words. */
static int on_sync(struct traceparser_state *st, void *data, unsigned header, unsigned time,
                   unsigned *ev, unsigned len)
{
    reg_t *r = data;
    ctx_t *c = r->ctx;
    uint64_t obj;
    (void)st;
    if (len < (r->k64 ? 2u : 1u)) {
        return 0;
    }
    /* Low word first: matches traceprinter's 64-bit sync_p on a QNX 8.0 target. */
    obj = r->k64 ? (((uint64_t)ev[1] << 32) | ev[0]) : ev[0];
    if (!head_current(c, header, time, "SYNC", r->name)) {
        return 0;
    }
    unsigned cpu = _NTO_TRACE_GETCPU(header);
    fputs(",\"a\":{\"obj\":", out);
    print_obj(cpu < MAX_CPUS ? c->cur[cpu].pid : 0, obj);
    fputs("}}\n", out);
    return 0;
}

/* USER class: Tiktik marks written with trace_logf(). */
static int on_user(struct traceparser_state *st, void *data, unsigned header, unsigned time,
                   unsigned *ev, unsigned len)
{
    ctx_t *c = ((reg_t *)data)->ctx;
    (void)st;
    if (_NTO_TRACE_GETEVENT(header) != TIKTIK_EVENT_MARK || len == 0) {
        return 0;
    }
    if (!head_current(c, header, time, "USER", "MARK")) {
        return 0;
    }
    fputs(",\"a\":{\"name\":", out);
    /* The string starts at word 0 and is NUL-terminated only if it does not fill the last
     * word (an 8-character mark has no terminator), so the copy is bounded by len. */
    json_str((const char *)ev, len * sizeof(unsigned));
    fputs("}}\n", out);
    return 0;
}

/* PROCCREATE_NAME: ppid, pid, name. PROCTHREAD_NAME: pid, tid, name. */
static int on_name(struct traceparser_state *st, void *data, unsigned header, unsigned time,
                   unsigned *ev, unsigned len)
{
    reg_t *r = data;
    char buf[256];
    size_t n;
    (void)st; (void)header; (void)time;
    if (len <= 2) {
        return 0;
    }
    n = (len - 2) * sizeof(unsigned);
    if (n >= sizeof buf) {
        n = sizeof buf - 1;
    }
    memcpy(buf, &ev[2], n);
    buf[n] = '\0';
    if (strcmp(r->name, "proc") == 0) {
        fprintf(out, "{\"k\":\"proc\",\"pid\":%u,\"name\":", ev[1]);
        json_str(basename(buf), 64);
        fputs("}\n", out);
    } else {
        fprintf(out, "{\"k\":\"thr\",\"pid\":%u,\"tid\":%u,\"tname\":", ev[0], ev[1]);
        json_str(buf, sizeof buf);
        fputs("}\n", out);
    }
    return 0;
}

static int attach(struct traceparser_state *tp, ctx_t *c, tracep_callb_func_t fn,
                  unsigned cls, unsigned event, const char *name, int k64)
{
    if (nregs >= MAX_REGS) {
        errno = ENOMEM;
        return -1;
    }
    reg_t *r = &regs[nregs++];
    r->ctx = c;
    r->name = name;
    r->k64 = k64;
    return traceparser_cs(tp, r, fn, cls, k64 ? (event | _NTO_TRACE_KERCALL64) : event);
}

static int attach_all(struct traceparser_state *tp, ctx_t *c)
{
    static const struct { unsigned event; const char *name; } states[] = {
        {_NTO_TRACE_THDEAD, "THDEAD"},           {_NTO_TRACE_THRUNNING, "THRUNNING"},
        {_NTO_TRACE_THREADY, "THREADY"},         {_NTO_TRACE_THSTOPPED, "THSTOPPED"},
        {_NTO_TRACE_THSEND, "THSEND"},           {_NTO_TRACE_THRECEIVE, "THRECEIVE"},
        {_NTO_TRACE_THREPLY, "THREPLY"},         {_NTO_TRACE_THSIGSUSPEND, "THSIGSUSPEND"},
        {_NTO_TRACE_THSIGWAITINFO, "THSIGWAITINFO"}, {_NTO_TRACE_THNANOSLEEP, "THNANOSLEEP"},
        {_NTO_TRACE_THMUTEX, "THMUTEX"},         {_NTO_TRACE_THCONDVAR, "THCONDVAR"},
        {_NTO_TRACE_THJOIN, "THJOIN"},           {_NTO_TRACE_THINTR, "THINTR"},
        {_NTO_TRACE_THSEM, "THSEM"},             {_NTO_TRACE_THWAITPAGE, "THWAITPAGE"},
        /* Every other blocking state in the SDP 8.0 <sys/trace.h>. M0 captures showed
         * THTRACEBUFFER, THMUON_MUTEX and THSEND_NOTIFY on a plain QEMU target; a state
         * the agent skips would leave the thread looking RUNNING in the host model. */
        {_NTO_TRACE_THWAITCTX, "THWAITCTX"},     {_NTO_TRACE_THBARRIER, "THBARRIER"},
        {_NTO_TRACE_THRWLOCK_READ, "THRWLOCK_READ"}, {_NTO_TRACE_THRWLOCK_WRITE, "THRWLOCK_WRITE"},
        {_NTO_TRACE_THPIPE, "THPIPE"},           {_NTO_TRACE_THMUON_MUTEX, "THMUON_MUTEX"},
        {_NTO_TRACE_THTRACEBUFFER, "THTRACEBUFFER"}, {_NTO_TRACE_THINTR_ATTACH_EV, "THINTR_ATTACH_EV"},
        {_NTO_TRACE_THTIMER_DELEGATE, "THTIMER_DELEGATE"}, {_NTO_TRACE_THSEND_NOTIFY, "THSEND_NOTIFY"},
    };
    static const struct { unsigned event; const char *name; } syncs[] = {
        {__KER_SYNC_MUTEX_LOCK, "MUTEX_LOCK"}, {__KER_SYNC_MUTEX_UNLOCK, "MUTEX_UNLOCK"},
        {__KER_SYNC_SEM_WAIT, "SEM_WAIT"},     {__KER_SYNC_SEM_POST, "SEM_POST"},
    };
    int rc = 0;

    rc |= attach(tp, c, on_time, _NTO_TRACE_CONTROL, _NTO_TRACE_CONTROLTIME, "TIME", 0);
    rc |= attach(tp, c, on_dropped, _NTO_TRACE_CONTROL, _NTO_TRACE_CONTROLDROPPED, "DROPPED", 0);
    rc |= attach(tp, c, on_name, _NTO_TRACE_PROCESS, _NTO_TRACE_PROCCREATE_NAME, "proc", 0);
    rc |= attach(tp, c, on_name, _NTO_TRACE_PROCESS, _NTO_TRACE_PROCTHREAD_NAME, "thr", 0);
    for (size_t i = 0; i < sizeof states / sizeof states[0]; i++) {
        rc |= attach(tp, c, on_thread, _NTO_TRACE_THREAD, states[i].event, states[i].name, 0);
    }
    rc |= attach(tp, c, on_comm, _NTO_TRACE_COMM, _NTO_TRACE_COMM_SMSG, "SND_MESSAGE", 0);
    rc |= attach(tp, c, on_comm, _NTO_TRACE_COMM, _NTO_TRACE_COMM_RMSG, "REC_MESSAGE", 0);
    rc |= attach(tp, c, on_comm, _NTO_TRACE_COMM, _NTO_TRACE_COMM_REPLY, "REPLY_MESSAGE", 0);
    for (size_t i = 0; i < sizeof syncs / sizeof syncs[0]; i++) {
        rc |= attach(tp, c, on_sync, _NTO_TRACE_KERCALLENTER, syncs[i].event, syncs[i].name, 0);
        rc |= attach(tp, c, on_sync, _NTO_TRACE_KERCALLENTER, syncs[i].event, syncs[i].name, 1);
    }
    if (nregs >= MAX_REGS) {
        errno = ENOMEM;
        return -1;
    }
    regs[nregs].ctx = c;
    regs[nregs].name = "MARK";
    rc |= traceparser_cs_range(tp, &regs[nregs++], on_user, _NTO_TRACE_USER, _NTO_TRACE_USERFIRST,
                               _NTO_TRACE_USERLAST);
    return rc;
}

/* `capture` says how the trace was taken ("traceevent", "tracelogger"); NULL omits it. */
static void print_meta(const char *capture)
{
    struct utsname u;
    uname(&u);
    fprintf(out, "{\"k\":\"meta\",\"os\":\"%s\",\"release\":\"%s\",\"machine\":\"%s\",\"cpus\":%u,\"cps\":%" PRIu64,
           u.sysname, u.release, u.machine, (unsigned)_syspage_ptr->num_cpu,
           (uint64_t)SYSPAGE_ENTRY(qtime)->cycles_per_sec);
    if (capture != NULL) {
        fprintf(out, ",\"capture\":\"%s\"", capture);
    }
    fputs("}\n", out);
}

int parse_file(const char *path, FILE *dst, const char *capture, parse_stats_t *stats)
{
    ctx_t ctx;
    struct traceparser_state *tp;

    out = dst;
    nregs = 0;
    forget_maps();
    memset(&ctx, 0, sizeof ctx);
    ctx.tb.cps = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    print_meta(capture);

    tp = traceparser_init(NULL);
    if (tp == NULL) {
        fprintf(stderr, "tiktik-agent: traceparser_init: %s\n", strerror(errno));
        return 2;
    }
    if (attach_all(tp, &ctx) != 0) {
        fprintf(stderr, "tiktik-agent: could not register trace callbacks: %s\n", strerror(errno));
        traceparser_destroy(&tp);
        return 2;
    }
    if (traceparser(tp, NULL, path) != 0) {
        fprintf(stderr, "tiktik-agent: could not parse %s: %s\n", path, strerror(errno));
        traceparser_destroy(&tp);
        return 2;
    }
    traceparser_destroy(&tp);

    /* Events we could not place in time are as lost to the analysis as kernel drops. */
    unsigned long dropped = ctx.dropped + ctx.tb.untimed;
    fprintf(out, "{\"k\":\"end\",\"events\":%lu,\"dropped\":%lu}\n", ctx.events, dropped);
    if (stats != NULL) {
        stats->events = ctx.events;
        stats->dropped = dropped;
    }
    forget_maps();
    return 0;
}

static trace_session_t *active;  /* so a signal never leaves the kernel tracing */

static void on_signal(int sig)
{
    (void)sig;
    if (active != NULL) {
        trace_abort(active);
    }
    _exit(2);
}

/* Previous path, kept as a fallback: tracelogger sets up every class itself.
 * -s takes fractions of a second; the default iterations limit (-n 32) does not end a
 * timed capture in this mode (checked on target: 175 buffers, full 4.0 s). */
static int capture_plain(unsigned ms)
{
    char cmd[160];
    snprintf(cmd, sizeof cmd, "tracelogger -w -s %u.%03u -f %s >/dev/null 2>&1", ms / 1000, ms % 1000,
             KEV_PATH);
    if (system(cmd) != 0) {
        fprintf(stderr, "tiktik-agent: tracelogger failed (is another trace running?)\n");
        return 2;
    }
    int rc = parse_file(KEV_PATH, stdout, "tracelogger", NULL);
    unlink(KEV_PATH);
    return rc;
}

static int capture(unsigned ms)
{
    trace_session_t s;
    char err[200];
    int rc;

    if (geteuid() != 0) {
        fprintf(stderr, "tiktik-agent: kernel tracing needs root\n");
        return 2;
    }
    const char *mode = getenv("TIKTIK_LOGGER");
    if (mode != NULL && strcmp(mode, "plain") == 0) {
        return capture_plain(ms);
    }
    signal(SIGINT, on_signal);
    signal(SIGTERM, on_signal);
    signal(SIGHUP, on_signal);
    active = &s;
    if (trace_begin(&s, ms, KEV_PATH, err, sizeof err) != 0) {
        active = NULL;
        fprintf(stderr, "tiktik-agent: %s\n", err);
        return 2;
    }
    if (trace_wait(&s, ms + TRACE_GRACE_MS, err, sizeof err) != 0) {
        active = NULL;
        fprintf(stderr, "tiktik-agent: %s\n", err);
        unlink(KEV_PATH);
        return 2;
    }
    active = NULL;
    if (!s.filtered) {
        fprintf(stderr, "tiktik-agent: warning: kernel filters not applied; captured every class\n");
    }
    rc = parse_file(KEV_PATH, stdout, s.filtered ? "traceevent" : "traceevent-unfiltered", NULL);
    if (getenv("TIKTIK_KEEP_KEV") == NULL) {  /* keep it to cross-check with traceprinter */
        unlink(KEV_PATH);
    }
    return rc;
}

int main(int argc, char **argv)
{
    out = stdout;
    if (argc >= 2 && strcmp(argv[1], "info") == 0) {
        print_meta(NULL);
        return 0;
    }
    if (argc == 3 && strcmp(argv[1], "parse") == 0) {
        return parse_file(argv[2], stdout, NULL, NULL);
    }
    if (argc == 4 && strcmp(argv[1], "capture") == 0 && strcmp(argv[2], "--duration") == 0) {
        long ms = strtol(argv[3], NULL, 10);
        if (ms > 0 && ms <= MAX_CAPTURE_MS) {
            return capture((unsigned)ms);
        }
    }
    if (argc == 2 && strcmp(argv[1], "serve") == 0) {
        return serve();
    }
    fprintf(stderr, "usage: tiktik-agent capture --duration <ms>\n"
                    "       tiktik-agent parse <file.kev>\n"
                    "       tiktik-agent serve\n"
                    "       tiktik-agent info\n");
    return 2;
}
