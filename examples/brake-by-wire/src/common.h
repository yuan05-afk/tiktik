/*
 * Brake-by-wire demo for Tiktik (QNX 8.0). Shared definitions.
 *
 * Four processes:
 *   pedal_sensor  prio 45  samples every 5 ms (timer pulse), MsgSend to brake_ctrl
 *   brake_ctrl    prio 40  message-passing server; inherits the sender's priority
 *   telemetry     prio 20  25 ms CPU burst every 200 ms
 *   diag_logger   prio 10  reads shared state every 200 ms; also runs a status server
 *
 * TIKTIK_BUG selects a seeded timing bug:
 *   none        correct: shared state behind a mutex (priority inheritance by default)
 *   sem-lock    shared state behind a semaphore used as a lock (no owner, no inheritance)
 *   fixed-prio  status server channel created with _NTO_CHF_FIXED_PRIORITY
 *   hog         telemetry runs at priority 50, SCHED_FIFO
 *
 * STATUS: FIRST DRAFT, NOT YET COMPILED. See docs/STATUS.md.
 */
#ifndef BBW_COMMON_H
#define BBW_COMMON_H

#include <errno.h>
#include <fcntl.h>
#include <pthread.h>
#include <sched.h>
#include <semaphore.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#include <unistd.h>

#include <sys/mman.h>
#include <sys/neutrino.h>

#include "tiktik.h"

#define BBW_SHM        "/bbw_state"
#define PERIOD_NS      5000000LL      /* pedal sample period: 5 ms */
#define SLOW_PERIOD_NS 200000000LL    /* telemetry and logger period: 200 ms */
#define NS_PER_SEC     1000000000LL

typedef struct {
    pthread_mutex_t mtx;
    sem_t sem;
    int64_t epoch_ns;                 /* common time base (CLOCK_MONOTONIC) */
    volatile int ctrl_pid, ctrl_chid; /* brake_ctrl server channel */
    volatile int diag_pid, diag_chid; /* diag_logger status server channel */
    double pedal, force;
    unsigned seq;
} bbw_state_t;

typedef struct { uint16_t type; double pedal; } bbw_msg_t;
typedef struct { double force; } bbw_reply_t;

static inline int bug_is(const char *name)
{
    const char *bug = getenv("TIKTIK_BUG");
    return strcmp(bug ? bug : "none", name) == 0;
}

static inline void die(const char *what)
{
    perror(what);
    exit(EXIT_FAILURE);
}

static inline bbw_state_t *state_open(int create)
{
    int fd = shm_open(BBW_SHM, create ? (O_RDWR | O_CREAT | O_TRUNC) : O_RDWR, 0600);
    while (fd == -1 && !create && errno == ENOENT) { /* wait for diag_logger to create it */
        usleep(10000);
        fd = shm_open(BBW_SHM, O_RDWR, 0600);
    }
    if (fd == -1) die("shm_open");
    if (create && ftruncate(fd, sizeof(bbw_state_t)) == -1) die("ftruncate");
    bbw_state_t *s = mmap(NULL, sizeof *s, PROT_READ | PROT_WRITE, MAP_SHARED, fd, 0);
    if (s == MAP_FAILED) die("mmap");
    close(fd);
    return s;
}

/* Fixed priority, one CPU: scheduling effects become deterministic on multi-core targets. */
static inline void thread_setup(const char *name, int prio, int policy)
{
    struct sched_param sp = { .sched_priority = prio };
    int rc = pthread_setschedparam(pthread_self(), policy, &sp);
    if (rc != EOK) { errno = rc; die("pthread_setschedparam"); }
    rc = pthread_setname_np(pthread_self(), name);
    if (rc != EOK) { errno = rc; die("pthread_setname_np"); }
    /* The runmask must match a CPU cluster the system defines; CPU 0 alone is expected to. */
    if (ThreadCtl(_NTO_TCTL_RUNMASK, (void *)(uintptr_t)0x1) == -1) die("ThreadCtl(_NTO_TCTL_RUNMASK)");
}

static inline int64_t now_ns(clockid_t clk)
{
    struct timespec ts;
    clock_gettime(clk, &ts);
    return ts.tv_sec * NS_PER_SEC + ts.tv_nsec;
}

/* Consume CPU time (not wall time), so being preempted does not shorten the work.
 * VERIFY: CLOCK_THREAD_CPUTIME_ID resolution on the target is fine enough for 10 us bursts. */
static inline void burn_us(long us)
{
    int64_t end = now_ns(CLOCK_THREAD_CPUTIME_ID) + us * 1000LL;
    while (now_ns(CLOCK_THREAD_CPUTIME_ID) < end) { }
}

static inline void sleep_until(int64_t t_ns)
{
    struct timespec ts = { .tv_sec = t_ns / NS_PER_SEC, .tv_nsec = t_ns % NS_PER_SEC };
    while (clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &ts, NULL) == EINTR) { }
}

/* The shared-state lock. The sem-lock bug swaps the mutex for a semaphore. */
static inline void state_lock(bbw_state_t *s)
{
    if (bug_is("sem-lock")) sem_wait(&s->sem);
    else pthread_mutex_lock(&s->mtx);
}

static inline void state_unlock(bbw_state_t *s)
{
    if (bug_is("sem-lock")) sem_post(&s->sem);
    else pthread_mutex_unlock(&s->mtx);
}

#endif /* BBW_COMMON_H */
