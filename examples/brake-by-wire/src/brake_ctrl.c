/* brake_ctrl: message-passing server. Receives a pedal sample, computes brake force, replies. */
#include "common.h"

int main(void)
{
    bbw_state_t *st = state_open(0);
    bbw_msg_t msg, status = { .type = 1 };
    bbw_reply_t reply;

    thread_setup("ctrl_loop", 40, SCHED_RR);
    int chid = ChannelCreate(0); /* default: inherit the sender's priority */
    if (chid == -1) die("ChannelCreate");
    st->ctrl_chid = chid;
    st->ctrl_pid = getpid();

    while (st->diag_pid == 0) usleep(10000);
    int diag = ConnectAttach(0, st->diag_pid, st->diag_chid, _NTO_SIDE_CHANNEL, 0);
    if (diag == -1) die("ConnectAttach");

    for (;;) {
        rcvid_t rcvid = MsgReceive(chid, &msg, sizeof msg, NULL);
        if (rcvid <= 0) continue; /* pulse or error */

        burn_us(150); /* control law */
        reply.force = msg.pedal * 0.8;

        state_lock(st);
        st->pedal = msg.pedal;
        st->force = reply.force;
        st->seq++;
        burn_us(30);
        state_unlock(st);

        MsgSend(diag, &status, sizeof status, NULL, 0); /* report status */

        TIKTIK_MARK("brake_cmd_out");
        MsgReply(rcvid, EOK, &reply, sizeof reply);
    }
}
