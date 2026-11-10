#!/bin/sh
# One-command demo.
#   scripts/demo.sh sim     simulated captures; needs only Python (works anywhere)
#   scripts/demo.sh         real QNX 8.0 target; needs the SDP and a running image
set -u
cd "$(dirname "$0")/.." || exit 1

if [ "${1:-}" = "sim" ]; then
    for bug in sem-lock none; do
        echo "=== brake-by-wire, bug: $bug (simulated) ==="
        tiktik check "samples/simulated/$bug.ndjson.gz" --report "tiktik-report-$bug.html"
        echo
    done
    exit 0
fi

command -v qcc >/dev/null || { echo "qcc not found: source ~/qnx800/qnxsdp-env.sh first"; exit 2; }
make -C agent && make -C examples/brake-by-wire || exit 2
tiktik doctor || exit 2
echo "=== buggy build: semaphore used as a lock ==="
tiktik run --bug sem-lock --report tiktik-report-sem-lock.html
echo "=== fixed build ==="
tiktik run --bug none --report tiktik-report-none.html
