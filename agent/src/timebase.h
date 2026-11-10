/*
 * Rebuilds 64-bit event timestamps from the 32-bit values in a QNX kernel trace.
 *
 * Each event carries the low 32 bits of ClockCycles(). CONTROLTIME events carry
 * the full value (msb, lsb) and are emitted when the low half rolls over and at
 * the start of every buffer. Events are not strictly in time order (SAT guide,
 * "Timestamps"), so each event takes the high bits that put it closest to the
 * previous event instead of the high bits of the last CONTROLTIME.
 *
 * No QNX headers: this file is unit-tested on the host (agent/tests).
 */
#ifndef TIKTIK_TIMEBASE_H
#define TIKTIK_TIMEBASE_H

#include <stdint.h>

#define TB_NS_PER_SEC 1000000000ULL
#define TB_WRAP 0x100000000ULL
#define TB_HALF_WRAP 0x80000000ULL

typedef struct {
    uint64_t cps;            /* cycles per second */
    uint64_t last;           /* full timestamp of the previous event, in cycles */
    uint64_t first;          /* first timestamp seen, in cycles */
    int have_time;           /* a CONTROLTIME event has given us the high bits */
    int have_first;
    unsigned long untimed;   /* events seen before any CONTROLTIME; their time is unknown */
} timebase_t;

static inline void tb_control_time(timebase_t *tb, uint32_t msb, uint32_t lsb)
{
    tb->last = ((uint64_t)msb << 32) | lsb;
    tb->have_time = 1;
}

static inline uint64_t tb_cycles(timebase_t *tb, uint32_t lsb)
{
    uint64_t t = (tb->last & ~(TB_WRAP - 1)) | lsb;
    if (t + TB_HALF_WRAP < tb->last) {
        t += TB_WRAP;
    } else if (t > tb->last + TB_HALF_WRAP && t >= TB_WRAP) {
        t -= TB_WRAP;
    }
    tb->last = t;
    return t;
}

/* Nanoseconds since the first timed event. Returns 0, and counts the event as
 * untimed, if no CONTROLTIME has been seen yet. */
static inline int tb_ns(timebase_t *tb, uint32_t lsb, int64_t *ns)
{
    if (!tb->have_time) {
        tb->untimed++;
        return 0;
    }
    uint64_t cycles = tb_cycles(tb, lsb);
    if (!tb->have_first) {
        tb->first = cycles;
        tb->have_first = 1;
    }
    int neg = cycles < tb->first;
    uint64_t d = neg ? tb->first - cycles : cycles - tb->first;
    /* split to avoid overflow: d * 1e9 does not fit in 64 bits for long traces */
    uint64_t v = (d / tb->cps) * TB_NS_PER_SEC + ((d % tb->cps) * TB_NS_PER_SEC) / tb->cps;
    *ns = neg ? -(int64_t)v : (int64_t)v;
    return 1;
}

#endif /* TIKTIK_TIMEBASE_H */
