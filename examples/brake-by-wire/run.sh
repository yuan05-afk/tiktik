#!/bin/sh
# Start the brake-by-wire demo. TIKTIK_BUG=none|sem-lock|fixed-prio|hog (default: none)
cd "$(dirname "$0")" || exit 1
export TIKTIK_BUG="${TIKTIK_BUG:-none}"
./stop.sh
./diag_logger &
./brake_ctrl &
./telemetry &
./pedal_sensor &
