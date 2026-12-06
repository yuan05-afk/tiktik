/* Shared between the parts of tiktik-agent. */
#ifndef TIKTIK_AGENT_H
#define TIKTIK_AGENT_H

#include <stddef.h>
#include <stdio.h>
#include <sys/types.h>

#define KEV_PATH "/dev/shmem/tiktik.kev"
#define MAX_CAPTURE_MS 600000u
/* How long after the capture window tracelogger may take to write its last buffers
 * and exit before the capture is declared failed (it is never silently cut short). */
#define TRACE_GRACE_MS 10000u

typedef struct {
    unsigned long events;
    unsigned long dropped;
} parse_stats_t;

/* tiktik_agent.c: turn a .kev file into NDJSON (docs/events.md) on `dst`.
 * `capture` is recorded in the meta line; NULL leaves it out. 0 on success, 2 on error. */
int parse_file(const char *path, FILE *dst, const char *capture, parse_stats_t *stats);

/* tracectl.c: one capture, driven through the kernel trace API. */
typedef struct {
    pid_t logger;     /* tracelogger in daemon mode, or -1 */
    int filtered;     /* kernel filters applied: only the classes the host reads */
} trace_session_t;

int trace_begin(trace_session_t *s, unsigned ms, const char *kev, char *err, size_t errlen);
/* 1: tracelogger finished cleanly; 0: still running; -1: failed (err says why). */
int trace_poll(trace_session_t *s, char *err, size_t errlen);
/* Blocks until finished; fails after `limit_ms` and aborts the capture. 0 on success. */
int trace_wait(trace_session_t *s, unsigned limit_ms, char *err, size_t errlen);
void trace_abort(trace_session_t *s);

/* resmgr.c: the /dev/tiktik resource manager. */
int serve(void);

#endif
