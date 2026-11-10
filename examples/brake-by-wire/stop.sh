#!/bin/sh
# Stop the brake-by-wire demo.
slay -f pedal_sensor telemetry brake_ctrl diag_logger >/dev/null 2>&1
rm -f /dev/shmem/bbw_state
exit 0
