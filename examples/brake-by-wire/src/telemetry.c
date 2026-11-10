/* telemetry: a 25 ms CPU burst every 200 ms. The hog bug gives it priority 50, SCHED_FIFO. */
#include "common.h"

int main(void)
{
    bbw_state_t *st = state_open(0);

    while (st->epoch_ns == 0) usleep(10000);
    if (bug_is("hog")) thread_setup("compress", 50, SCHED_FIFO);
    else thread_setup("compress", 20, SCHED_RR);

    /* Starts 0.5 ms after the logger takes the state lock. */
    for (int64_t next = st->epoch_ns + 1500000;; next += SLOW_PERIOD_NS) {
        sleep_until(next);
        burn_us(25000);
    }
}
