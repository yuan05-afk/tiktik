#!/bin/sh
# Stop the ping started by run.sh. The busy loops end by themselves.
if [ -f /dev/shmem/tiktik-svc-ping.pid ]; then
    kill "$(cat /dev/shmem/tiktik-svc-ping.pid)" 2>/dev/null
    rm -f /dev/shmem/tiktik-svc-ping.pid
fi
exit 0
