/* pedal_sensor: a periodic timer delivers a pulse every 5 ms; each pulse is one sample. */
#include "common.h"

#define PULSE_TICK (_PULSE_CODE_MINAVAIL + 1)

int main(void)
{
    bbw_state_t *st = state_open(0);
    struct sigevent ev;
    struct itimerspec its;
    struct _pulse pulse;
    timer_t timer;
    bbw_msg_t msg = { .type = 0 };
    bbw_reply_t reply;

    thread_setup("sample", 45, SCHED_RR);
    while (st->ctrl_pid == 0) usleep(10000);
    int ctrl = ConnectAttach(0, st->ctrl_pid, st->ctrl_chid, _NTO_SIDE_CHANNEL, 0);
    if (ctrl == -1) die("ConnectAttach");

    int chid = ChannelCreate(0);
    int self = ConnectAttach(0, 0, chid, _NTO_SIDE_CHANNEL, 0);
    if (chid == -1 || self == -1) die("timer channel");
    SIGEV_PULSE_INIT(&ev, self, 45, PULSE_TICK, 0);
    if (timer_create(CLOCK_MONOTONIC, &ev, &timer) == -1) die("timer_create");

    int64_t first = st->epoch_ns + PERIOD_NS;
    its.it_value.tv_sec = first / NS_PER_SEC;
    its.it_value.tv_nsec = first % NS_PER_SEC;
    its.it_interval.tv_sec = 0;
    its.it_interval.tv_nsec = PERIOD_NS;
    if (timer_settime(timer, TIMER_ABSTIME, &its, NULL) == -1) die("timer_settime");

    for (unsigned n = 0;; n++) {
        if (MsgReceivePulse(chid, &pulse, sizeof pulse, NULL) == -1) continue;
        burn_us(20); /* read the sensor */
        msg.pedal = (n % 200) / 200.0;
        TIKTIK_MARK("pedal_sample");
        MsgSend(ctrl, &msg, sizeof msg, &reply, sizeof reply);
        burn_us(10);
    }
}
