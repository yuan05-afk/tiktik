/* telemetry: compresses each diagnostic record diag_logger hands over: a 25 ms CPU burst.
 * The hog bug gives it priority 50, SCHED_FIFO. */
#include "common.h"

int main(void)
{
    bbw_state_t *st = state_open(0);

    while (st->epoch_ns == 0) usleep(10000); /* diag_logger has initialised the semaphores */
    if (bug_is("hog")) thread_setup("compress", 50, SCHED_FIFO);
    else thread_setup("compress", 20, SCHED_RR);

    for (;;) {
        if (sem_wait(&st->kick) == -1) {
            if (errno == EINTR) continue;
            die("sem_wait");
        }
        burn_us(25000);
    }
}
