/*
 * libtiktik: application marks for Tiktik timing contracts (QNX 8.0).
 *
 * A mark is a named user trace event. It costs one TraceEvent() kernel call and
 * shows up in the kernel trace with the calling thread and a timestamp, so a
 * contract can measure the time between two marks.
 *
 *     TIKTIK_MARK("pedal_sample");
 *
 * Define TIKTIK_DISABLE to compile every mark to nothing.
 */
#ifndef TIKTIK_H
#define TIKTIK_H

#ifdef TIKTIK_DISABLE

#define TIKTIK_MARK(name) ((void)0)

#else

#include <sys/neutrino.h>
#include <sys/trace.h>

/* User event code reserved for Tiktik marks; the agent looks for this code. */
#define TIKTIK_EVENT_MARK (_NTO_TRACE_USERFIRST + 77)

#define TIKTIK_MARK(name) ((void)trace_logf(TIKTIK_EVENT_MARK, "%s", (name)))

#endif /* TIKTIK_DISABLE */

#endif /* TIKTIK_H */
