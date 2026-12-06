/* diag_logger: creates the shared state, logs it periodically, and serves status requests. */
#include "common.h"

static bbw_state_t *st;

/* Status server. With the fixed-prio bug the channel does not inherit the client's priority. */
static void *status_srv(void *arg)
{
    bbw_msg_t msg;
    (void)arg;
    thread_setup("status_srv", 10, SCHED_RR);
    int chid = ChannelCreate(bug_is("fixed-prio") ? _NTO_CHF_FIXED_PRIORITY : 0);
    if (chid == -1) die("ChannelCreate");
    st->diag_chid = chid;
    st->diag_pid = getpid();
    for (;;) {
        rcvid_t rcvid = MsgReceive(chid, &msg, sizeof msg, NULL);
        if (rcvid <= 0) continue; /* pulse or error */
        burn_us(100);
        MsgReply(rcvid, EOK, NULL, 0);
    }
    return NULL;
}

int main(void)
{
    pthread_mutexattr_t ma;
    pthread_t tid;

    st = state_open(1);
    pthread_mutexattr_init(&ma);
    pthread_mutexattr_setpshared(&ma, PTHREAD_PROCESS_SHARED);
    pthread_mutex_init(&st->mtx, &ma); /* default protocol: priority inheritance */
    if (sem_init(&st->sem, 1, 1) == -1 || sem_init(&st->kick, 1, 0) == -1) die("sem_init");
    st->epoch_ns = (now_ns(CLOCK_MONOTONIC) / NS_PER_SEC + 2) * NS_PER_SEC;

    pthread_create(&tid, NULL, status_srv, NULL);
    thread_setup("main", 10, SCHED_RR);

    for (int64_t next = st->epoch_ns + 1000000;; next += SLOW_PERIOD_NS) {
        sleep_until(next);
        state_lock(st);
        sem_post(&st->kick); /* hand the record to telemetry; it preempts us right here */
        burn_us(200);        /* finish the record while still holding the lock */
        state_unlock(st);
        burn_us(100);
    }
}
