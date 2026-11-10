/* Host unit test for timebase.h (no QNX needed): make -C agent test */
#include <inttypes.h>
#include <stdio.h>
#include <stdlib.h>

#include "../src/timebase.h"

static int failures;

static void expect_ns(const char *what, int64_t got, int64_t want)
{
    if (got != want) {
        printf("FAIL %s: got %" PRId64 " ns, want %" PRId64 " ns\n", what, got, want);
        failures++;
    }
}

static int64_t at(timebase_t *tb, uint32_t lsb)
{
    int64_t ns = 0;
    if (!tb_ns(tb, lsb, &ns)) {
        printf("FAIL event at lsb 0x%08" PRIx32 " was not timed\n", lsb);
        failures++;
    }
    return ns;
}

/* 1 cycle = 1 ns keeps the expected values readable. */
static timebase_t fresh(uint32_t msb, uint32_t lsb)
{
    timebase_t tb = {.cps = TB_NS_PER_SEC};
    tb_control_time(&tb, msb, lsb);
    return tb;
}

int main(void)
{
    /* Events before any CONTROLTIME cannot be timed and must be counted, not guessed. */
    timebase_t tb = {.cps = TB_NS_PER_SEC};
    int64_t ns;
    if (tb_ns(&tb, 123, &ns) != 0 || tb.untimed != 1) {
        printf("FAIL untimed event was not rejected and counted\n");
        failures++;
    }

    /* Ordinary progress inside one 32-bit epoch. */
    tb = fresh(5, 1000);
    expect_ns("first event is time zero", at(&tb, 1000), 0);
    expect_ns("plain progress", at(&tb, 3000), 2000);

    /* Crossing the 32-bit rollover without a CONTROLTIME in between. */
    tb = fresh(5, 0xFFFFFF00u);
    expect_ns("before rollover", at(&tb, 0xFFFFFF00u), 0);
    expect_ns("after rollover", at(&tb, 0x00000100u), 0x200);

    /* Regression for the first draft, which applied the newest CONTROLTIME msb to every
     * later event: an event stamped just before the rollover but delivered after the
     * rollover's CONTROLTIME must not jump forward by 2^32 cycles. */
    tb = fresh(5, 0xFFFFFF00u);
    expect_ns("anchor", at(&tb, 0xFFFFFF00u), 0);
    tb_control_time(&tb, 6, 0x00000010u);
    expect_ns("late event from before the rollover", at(&tb, 0xFFFFFF80u), 0x80);
    expect_ns("event after the rollover", at(&tb, 0x00000020u), 0x120);

    /* Slightly out-of-order events produce a small negative offset, not a huge positive one. */
    tb = fresh(0, 5000);
    expect_ns("first", at(&tb, 5000), 0);
    expect_ns("earlier event delivered later", at(&tb, 4000), -1000);

    /* Cycles to nanoseconds at a realistic clock, over a long capture, without overflow. */
    tb = (timebase_t){.cps = 2400000000ULL};
    tb_control_time(&tb, 0, 0);
    expect_ns("origin", at(&tb, 0), 0);
    for (uint64_t c = 0; c < 2400000000ULL * 600; c += 0x40000000ULL) {
        at(&tb, (uint32_t)c); /* walk 10 minutes in quarter-wrap steps */
    }
    expect_ns("10 minutes at 2.4 GHz", at(&tb, (uint32_t)(2400000000ULL * 600)), 600 * (int64_t)TB_NS_PER_SEC);

    if (failures) {
        printf("%d failure(s)\n", failures);
        return EXIT_FAILURE;
    }
    printf("timebase: all tests passed\n");
    return EXIT_SUCCESS;
}
