/*
 * tiktik-agent serve: a QNX resource manager at /dev/tiktik.
 *
 *   echo start 5000 > /dev/tiktik/ctl     start a 5 s kernel-trace capture (tracectl.c)
 *   cat /dev/tiktik/events                NDJSON of the last capture (docs/events.md)
 *   cat /dev/tiktik/status                state, counters, the host's last verdicts
 *   echo "verdict <text>" > /dev/tiktik/ctl   the host posts verdicts; "clear" empties them
 *
 * One thread and one dispatch loop. The end of the capture window arrives as a pulse
 * from a timer (timer_create with SIGEV_PULSE), so status reads are answered while the
 * kernel is tracing. A read of `events` during a capture is not replied to until the
 * capture is parsed: the reader stays REPLY-blocked on this process, which is how a QNX
 * server makes a client wait without polling. A failed capture answers waiting readers
 * with EIO and removes the old events, so nobody reads stale data as new.
 */
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdarg.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

/* iofunc.h first: it makes RESMGR_OCB_T an iofunc_ocb_t for the handler prototypes. */
#include <sys/iofunc.h>
#include <sys/dispatch.h>
#include <sys/neutrino.h>
#include <sys/procmgr.h>
#include <sys/resmgr.h>
#include <sys/stat.h>

#include "agent.h"

#define EVENTS_PATH "/dev/shmem/tiktik-events.ndjson"
#define SERVE_LOG   "/dev/shmem/tiktik-serve.log"
#define MAX_WAITERS 8
#define POLL_MS     20u

typedef struct {
    rcvid_t rcvid;
    iofunc_ocb_t *ocb;
    size_t nbytes;
} waiter_t;

static struct {
    dispatch_t *dpp;
    timer_t timer;
    int capturing;
    trace_session_t session;
    unsigned ms;
    int64_t started_ms, deadline_ms;
    unsigned long captures, failures;
    int have_last;
    parse_stats_t last;
    unsigned last_ms;
    int last_filtered;
    char error[200];
    char verdicts[4096];
    waiter_t waiters[MAX_WAITERS];
    unsigned nwaiters;
} g;

static iofunc_attr_t ctl_attr, status_attr, events_attr;
static resmgr_connect_funcs_t connect_funcs;
static resmgr_io_funcs_t io_funcs;

static int64_t mono_ms(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (int64_t)t.tv_sec * 1000 + t.tv_nsec / 1000000;
}

static void arm(unsigned ms)
{
    struct itimerspec it;
    memset(&it, 0, sizeof it);
    it.it_value.tv_sec = ms / 1000;
    it.it_value.tv_nsec = (long)(ms % 1000) * 1000000L;
    timer_settime(g.timer, 0, &it, NULL);
}

/* Reply to one read of `events` from where this open file left off. */
static void reply_events(rcvid_t rcvid, iofunc_ocb_t *ocb, size_t nbytes)
{
    static char buf[16384];
    ssize_t n = 0;
    if (nbytes > sizeof buf) {
        nbytes = sizeof buf;
    }
    int fd = open(EVENTS_PATH, O_RDONLY);
    if (fd != -1) {
        n = pread(fd, buf, nbytes, ocb->offset);
        close(fd);
        if (n < 0) {
            MsgError(rcvid, errno);
            return;
        }
    }
    ocb->offset += n;
    MsgReply(rcvid, n, buf, (size_t)n);
}

/* Append to a text buffer; stops quietly at the end of it. */
static void addf(char *t, size_t cap, size_t *n, const char *fmt, ...) __attribute__((format(printf, 4, 5)));
static void addf(char *t, size_t cap, size_t *n, const char *fmt, ...)
{
    va_list ap;
    if (*n + 1 >= cap) {
        return;
    }
    va_start(ap, fmt);
    int k = vsnprintf(t + *n, cap - *n, fmt, ap);
    va_end(ap);
    if (k > 0) {
        *n += ((size_t)k < cap - *n) ? (size_t)k : cap - *n - 1;
    }
}

static size_t status_text(char *t, size_t cap)
{
    size_t n = 0;
#define ADD(...) addf(t, cap, &n, __VA_ARGS__)
    if (g.capturing) {
        int64_t done = mono_ms() - g.started_ms;
        ADD("state     capturing, %.1f of %.1f s\n", (double)done / 1000.0, (double)g.ms / 1000.0);
    } else {
        ADD("state     idle\n");
    }
    ADD("captures  %lu done, %lu failed\n", g.captures, g.failures);
    if (g.have_last) {
        ADD("last      %lu events, %lu dropped, %.3f s window, %s\n", g.last.events, g.last.dropped,
            (double)g.last_ms / 1000.0,
            g.last_filtered ? "kernel filtered with TraceEvent()" : "unfiltered (filters not applied)");
    }
    if (g.error[0] != '\0') {
        ADD("error     %s\n", g.error);
    }
    if (g.verdicts[0] != '\0') {
        ADD("verdicts  (posted by the host after its last run)\n%s", g.verdicts);
    }
#undef ADD
    return n;
}

static int start_capture(unsigned ms)
{
    if (g.capturing) {
        return EBUSY;
    }
    if (ms == 0 || ms > MAX_CAPTURE_MS) {
        return EINVAL;
    }
    if (trace_begin(&g.session, ms, KEV_PATH, g.error, sizeof g.error) != 0) {
        g.failures++;
        return EIO;
    }
    g.error[0] = '\0';
    g.capturing = 1;
    g.ms = ms;
    g.started_ms = mono_ms();
    g.deadline_ms = g.started_ms + ms + TRACE_GRACE_MS;
    unlink(EVENTS_PATH);
    events_attr.nbytes = 0;
    arm(ms + POLL_MS);
    return EOK;
}

static void finish(int ok)
{
    if (ok) {
        parse_stats_t st;
        const char *step = NULL;
        int filtered = g.session.filtered, e = 0;
        /* Written in place: this runs inside the one dispatch thread, so no read of
         * `events` is answered until it is complete (/dev/shmem has no rename()). */
        FILE *f = fopen(EVENTS_PATH, "w");
        if (f == NULL) {
            step = "open " EVENTS_PATH;
            e = errno;
        } else {
            if (parse_file(KEV_PATH, f, filtered ? "traceevent" : "traceevent-unfiltered", &st) != 0) {
                step = "decode the capture (see " SERVE_LOG ")";
            }
            if (fclose(f) != 0 && step == NULL) {
                step = "write " EVENTS_PATH;
                e = errno;
            }
        }
        if (step == NULL) {
            struct stat sb;
            g.have_last = 1;
            g.last = st;
            g.last_ms = g.ms;
            g.last_filtered = filtered;
            g.captures++;
            if (stat(EVENTS_PATH, &sb) == 0) {
                events_attr.nbytes = sb.st_size;
            }
        } else {
            snprintf(g.error, sizeof g.error, "could not %s%s%s", step, e ? ": " : "", e ? strerror(e) : "");
            ok = 0;
        }
    }
    if (!ok) {
        g.failures++;
        unlink(EVENTS_PATH);
        events_attr.nbytes = 0;
    }
    unlink(KEV_PATH);
    g.capturing = 0;
    for (unsigned i = 0; i < g.nwaiters; i++) {
        if (ok) {
            reply_events(g.waiters[i].rcvid, g.waiters[i].ocb, g.waiters[i].nbytes);
        } else {
            MsgError(g.waiters[i].rcvid, EIO);
        }
    }
    g.nwaiters = 0;
}

/* The capture timer fired: is tracelogger done writing? */
static int on_pulse(message_context_t *ctp, int code, unsigned flags, void *handle)
{
    (void)ctp; (void)code; (void)flags; (void)handle;
    if (!g.capturing) {
        return 0;
    }
    int r = trace_poll(&g.session, g.error, sizeof g.error);
    if (r == 0) {
        if (mono_ms() > g.deadline_ms) {
            trace_abort(&g.session);
            snprintf(g.error, sizeof g.error, "tracelogger did not finish in time; capture discarded");
            finish(0);
        } else {
            arm(POLL_MS);
        }
        return 0;
    }
    finish(r == 1);
    return 0;
}

static int run_command(char *line)
{
    while (*line == ' ' || *line == '\t') {
        line++;
    }
    size_t len = strlen(line);
    while (len > 0 && (line[len - 1] == ' ' || line[len - 1] == '\r' || line[len - 1] == '\t')) {
        line[--len] = '\0';
    }
    if (len == 0) {
        return EOK;
    }
    if (strncmp(line, "start ", 6) == 0) {
        char *end;
        unsigned long ms = strtoul(line + 6, &end, 10);
        if (*end != '\0' || ms > MAX_CAPTURE_MS) {
            return EINVAL;
        }
        return start_capture((unsigned)ms);
    }
    if (strcmp(line, "clear") == 0) {
        g.verdicts[0] = '\0';
        return EOK;
    }
    if (strncmp(line, "verdict ", 8) == 0) {
        size_t used = strlen(g.verdicts), add = len - 8;
        if (used + add + 2 > sizeof g.verdicts) {
            return ENOSPC;
        }
        memcpy(g.verdicts + used, line + 8, add);
        g.verdicts[used + add] = '\n';
        g.verdicts[used + add + 1] = '\0';
        return EOK;
    }
    return EINVAL;
}

static int io_write(resmgr_context_t *ctp, io_write_t *msg, iofunc_ocb_t *ocb)
{
    char buf[2048];
    int nonblock, e;

    if ((e = iofunc_write_verify(ctp, msg, ocb, &nonblock)) != EOK) {
        return e;
    }
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) {
        return ENOSYS;
    }
    size_t nbytes = _IO_WRITE_GET_NBYTES(msg);
    if (nbytes >= sizeof buf) {
        return E2BIG;
    }
    if (resmgr_msgget(ctp, buf, nbytes, sizeof msg->i) != (ssize_t)nbytes) {
        return EIO;
    }
    buf[nbytes] = '\0';
    for (char *line = buf, *next; line != NULL; line = next) {
        next = strchr(line, '\n');
        if (next != NULL) {
            *next++ = '\0';
        }
        if ((e = run_command(line)) != EOK) {
            return e;
        }
    }
    _IO_SET_WRITE_NBYTES(ctp, nbytes);
    return EOK;
}

static int io_read(resmgr_context_t *ctp, io_read_t *msg, iofunc_ocb_t *ocb)
{
    static char text[sizeof g.verdicts + 1024];
    int nonblock, e;

    if ((e = iofunc_read_verify(ctp, msg, ocb, &nonblock)) != EOK) {
        return e;
    }
    if ((msg->i.xtype & _IO_XTYPE_MASK) != _IO_XTYPE_NONE) {
        return ENOSYS;
    }
    size_t nbytes = _IO_READ_GET_NBYTES(msg);
    if (ocb->attr == &events_attr) {
        if (g.capturing) {
            if (nonblock) {
                return EAGAIN;
            }
            if (g.nwaiters == MAX_WAITERS) {
                return EBUSY;
            }
            g.waiters[g.nwaiters++] = (waiter_t){ctp->rcvid, ocb, nbytes};
            return _RESMGR_NOREPLY;
        }
        reply_events(ctp->rcvid, ocb, nbytes);
        return _RESMGR_NOREPLY;
    }
    size_t len = status_text(text, sizeof text);
    size_t off = ocb->offset < 0 ? len : (size_t)ocb->offset;
    size_t n = off < len ? len - off : 0;
    if (n > nbytes) {
        n = nbytes;
    }
    ocb->offset += (off_t)n;
    MsgReply(ctp->rcvid, (long)n, text + (off < len ? off : len), n);
    return _RESMGR_NOREPLY;
}

/* A reader that gives up (closes) while waiting must not be replied to later. */
static int io_close_ocb(resmgr_context_t *ctp, void *reserved, iofunc_ocb_t *ocb)
{
    unsigned j = 0;
    for (unsigned i = 0; i < g.nwaiters; i++) {
        if (g.waiters[i].ocb != ocb) {
            g.waiters[j++] = g.waiters[i];
        }
    }
    g.nwaiters = j;
    return iofunc_close_ocb_default(ctp, reserved, ocb);
}

static void on_term(int sig)
{
    (void)sig;
    if (g.capturing) {
        trace_abort(&g.session);
    }
    _exit(0);
}

static int attach(resmgr_attr_t *ra, const char *path, iofunc_attr_t *attr, mode_t mode)
{
    iofunc_attr_init(attr, S_IFCHR | mode, NULL, NULL);
    if (resmgr_attach(g.dpp, ra, path, _FTYPE_ANY, 0, &connect_funcs, &io_funcs, attr) == -1) {
        fprintf(stderr, "tiktik-agent: cannot attach %s: %s\n", path, strerror(errno));
        return -1;
    }
    return 0;
}

int serve(void)
{
    resmgr_attr_t ra;
    struct sigevent ev;

    if (geteuid() != 0) {
        fprintf(stderr, "tiktik-agent: serve needs root (kernel tracing and /dev)\n");
        return 2;
    }
    g.dpp = dispatch_create();
    if (g.dpp == NULL) {
        fprintf(stderr, "tiktik-agent: dispatch_create: %s\n", strerror(errno));
        return 2;
    }
    memset(&ra, 0, sizeof ra);
    ra.nparts_max = 1;
    ra.msg_max_size = 2048;
    iofunc_func_init(_RESMGR_CONNECT_NFUNCS, &connect_funcs, _RESMGR_IO_NFUNCS, &io_funcs);
    io_funcs.read = io_read;
    io_funcs.write = io_write;
    io_funcs.close_ocb = io_close_ocb;
    if (attach(&ra, "/dev/tiktik/ctl", &ctl_attr, 0200) != 0 ||
        attach(&ra, "/dev/tiktik/status", &status_attr, 0444) != 0 ||
        attach(&ra, "/dev/tiktik/events", &events_attr, 0444) != 0) {
        return 2;
    }
    int code = pulse_attach(g.dpp, MSG_FLAG_ALLOC_PULSE, 0, on_pulse, NULL);
    int coid = message_connect(g.dpp, MSG_FLAG_SIDE_CHANNEL);
    if (code == -1 || coid == -1) {
        fprintf(stderr, "tiktik-agent: cannot set up the capture pulse: %s\n", strerror(errno));
        return 2;
    }
    SIGEV_PULSE_INIT(&ev, coid, SIGEV_PULSE_PRIO_INHERIT, code, 0);
    if (timer_create(CLOCK_MONOTONIC, &ev, &g.timer) == -1) {
        fprintf(stderr, "tiktik-agent: timer_create: %s\n", strerror(errno));
        return 2;
    }
    signal(SIGTERM, on_term);
    signal(SIGINT, on_term);
    signal(SIGHUP, SIG_IGN);
    signal(SIGPIPE, SIG_IGN);
    /* Detach from the shell that started us; the paths are already attached, so a
     * failure above was still reported to the caller. */
    if (procmgr_daemon(EXIT_SUCCESS, 0) == -1) {
        fprintf(stderr, "tiktik-agent: procmgr_daemon: %s\n", strerror(errno));
        return 2;
    }
    if (freopen(SERVE_LOG, "a", stderr) != NULL) {  /* the daemon's diagnostics */
        setvbuf(stderr, NULL, _IOLBF, 0);
    }
    dispatch_context_t *ctp = dispatch_context_alloc(g.dpp);
    if (ctp == NULL) {
        return 2;
    }
    for (;;) {
        dispatch_context_t *got = dispatch_block(ctp);
        if (got == NULL) {
            continue;
        }
        ctp = got;
        dispatch_handler(ctp);
    }
}
