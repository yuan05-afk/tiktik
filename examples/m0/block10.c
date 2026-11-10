/*
 * Milestone 0: a trace with a known answer.
 *
 * Thread "holder" (prio 10) takes a mutex and keeps it for 10 ms of CPU time.
 * Thread "waiter" (prio 30) wakes 2 ms later and blocks on the same mutex, so the
 * trace must show waiter in the MUTEX state for about 8 ms, then RUNNING right
 * after holder unlocks. Marks bracket each round. Repeats ROUNDS times, 100 ms apart.
 *
 * Both threads are pinned to CPU 0 so the waiter really waits instead of running
 * on another core. Run as root (priorities above the default limit, tracing).
 */
#include <errno.h>
#include <pthread.h>
#include <sched.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#include <sys/neutrino.h>

#include "tiktik.h"

#define ROUNDS 20
#define MS 1000000LL

static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
static int64_t epoch;

static void die(const char *what, int rc)
{
    errno = rc;
    perror(what);
    exit(EXIT_FAILURE);
}

static int64_t now(clockid_t clk)
{
    struct timespec ts;
    clock_gettime(clk, &ts);
    return ts.tv_sec * 1000000000LL + ts.tv_nsec;
}

static void sleep_until(int64_t t)
{
    struct timespec ts = { .tv_sec = t / 1000000000LL, .tv_nsec = t % 1000000000LL };
    while (clock_nanosleep(CLOCK_MONOTONIC, TIMER_ABSTIME, &ts, NULL) == EINTR) { }
}

static void setup(const char *name, int prio)
{
    struct sched_param sp = { .sched_priority = prio };
    int rc = pthread_setschedparam(pthread_self(), SCHED_FIFO, &sp);
    if (rc != EOK) die("pthread_setschedparam", rc);
    rc = pthread_setname_np(pthread_self(), name);
    if (rc != EOK) die("pthread_setname_np", rc);
    if (ThreadCtl(_NTO_TCTL_RUNMASK, (void *)(uintptr_t)0x1) == -1) die("ThreadCtl", errno);
}

static void *holder(void *arg)
{
    (void)arg;
    setup("holder", 10);
    for (int i = 0; i < ROUNDS; i++) {
        sleep_until(epoch + i * 100 * MS);
        pthread_mutex_lock(&lock);
        TIKTIK_MARK("hold_begin");
        int64_t end = now(CLOCK_THREAD_CPUTIME_ID) + 10 * MS;
        while (now(CLOCK_THREAD_CPUTIME_ID) < end) { }
        TIKTIK_MARK("hold_end");
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}

static void *waiter(void *arg)
{
    (void)arg;
    setup("waiter", 30);
    for (int i = 0; i < ROUNDS; i++) {
        sleep_until(epoch + i * 100 * MS + 2 * MS);
        TIKTIK_MARK("wait_begin");
        pthread_mutex_lock(&lock);
        TIKTIK_MARK("wait_end");
        pthread_mutex_unlock(&lock);
    }
    return NULL;
}

int main(void)
{
    pthread_t a, b;
    int rc;
    epoch = now(CLOCK_MONOTONIC) + 200 * MS;
    if ((rc = pthread_create(&a, NULL, holder, NULL)) != EOK) die("pthread_create", rc);
    if ((rc = pthread_create(&b, NULL, waiter, NULL)) != EOK) die("pthread_create", rc);
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("block10: %d rounds done\n", ROUNDS);
    return 0;
}
