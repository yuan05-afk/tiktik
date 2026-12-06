#!/bin/sh
# Load for the network-stack contracts in ../tiktik.yaml. Nothing here is Tiktik code:
# ping, on and the shell are stock QNX 8.0, and io-sock is QNX's own network stack.
#
#   TIKTIK_BUG=none       ping only
#   TIKTIK_BUG=hog-low    plus a busy loop on every CPU at priority 10 (below io-sock's 21)
#   TIKTIK_BUG=hog-high   the same loops at priority 30 (above io-sock)
cd "$(dirname "$0")" || exit 1
./stop.sh
PEER="${TIKTIK_PING_HOST:-192.168.122.1}"   # the QEMU host bridge
ping -i 0.01 -c 700 "$PEER" >/dev/null 2>&1 &
echo $! > /dev/shmem/tiktik-svc-ping.pid

case "${TIKTIK_BUG:-none}" in
    hog-low)  PRIO=10 ;;
    hog-high) PRIO=30 ;;
    *)        exit 0 ;;
esac
# One bounded loop per CPU (about 2 s each), starting 1.5 s in so that the capture command
# reaches the target first. They end by themselves: above io-sock's priority they also
# starve sshd, so they could not be stopped over ssh.
NCPU=$(pidin info 2>/dev/null | grep -c "^Processor")
[ "$NCPU" -ge 1 ] 2>/dev/null || NCPU=1
(
    sleep 1.5
    cpu=0
    while [ $cpu -lt "$NCPU" ]; do
        on -p "$PRIO" -C "$cpu" sh -c 'i=0; while [ $i -lt 600000 ]; do i=$((i+1)); done' &
        cpu=$((cpu + 1))
    done
    wait
) </dev/null >/dev/null 2>&1 &
exit 0
