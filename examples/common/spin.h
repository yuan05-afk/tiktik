/*
 * Burn CPU time without making kernel calls.
 *
 * M0 finding (docs/m0-findings.md): on QNX 8.0, clock_gettime(CLOCK_THREAD_CPUTIME_ID)
 * is a ClockTime() kernel call. A loop that polls it emits millions of KER_CALL
 * CLOCK_TIME events, the kernel trace buffers overflow, and every capture of the demo
 * is INCONCLUSIVE. Instead, spin_calibrate() measures how many loop iterations fit in
 * a microsecond, and burn_us() runs that many iterations. A fixed iteration count is
 * CPU work, not wall time, so being preempted does not shorten it.
 */
#ifndef TIKTIK_SPIN_H
#define TIKTIK_SPIN_H

#include <pthread.h>
#include <stdint.h>

#include <sys/neutrino.h>
#include <sys/syspage.h>

static volatile uint64_t spin_sink;
static uint64_t spin_loops_per_us = 1;
static pthread_once_t spin_once = PTHREAD_ONCE_INIT;

static inline void spin_loops(uint64_t n)
{
    for (uint64_t i = 0; i < n; i++) spin_sink += i;
}

/* Loops per microsecond over n loops: the fastest of `tries` runs (the least disturbed). */
static uint64_t spin_rate(uint64_t n, int tries)
{
    const uint64_t cps = SYSPAGE_ENTRY(qtime)->cycles_per_sec;
    uint64_t best = UINT64_MAX;
    for (int i = 0; i < tries; i++) {
        uint64_t c0 = ClockCycles();
        spin_loops(n);
        uint64_t dt = ClockCycles() - c0;
        if (dt > 0 && dt < best) best = dt;
    }
    uint64_t per_us = (n * cps) / (best * 1000000ULL);
    return per_us ? per_us : 1;
}

/* Measure over ~20 ms windows, not between two clock ticks: the tick interrupt costs CPU
 * that a long burn pays and a short calibration loop does not. On QEMU under nested
 * virtualization that cost was ~20%, so a 25 ms burn calibrated over 0.3 ms took 31 ms. */
static void spin_measure(void)
{
    uint64_t quick = spin_rate(200000, 3);
    spin_loops_per_us = spin_rate(quick * 20000, 3);
}

/* Call once per process, after the thread has its final priority and CPU. */
static inline void spin_calibrate(void)
{
    pthread_once(&spin_once, spin_measure);
}

static inline void burn_us(long us)
{
    spin_loops((uint64_t)us * spin_loops_per_us);
}

#endif /* TIKTIK_SPIN_H */
