#!/usr/bin/env bash
# The film's device shot: a real session against the QNX 8.0 QEMU target, recorded byte for byte with `script`.
# Each command is shown typed (fixed pace), then really run. Nothing is faked or edited.
#   script -q --log-out session.log --log-timing session.tm -c "bash demo.sh"
cd ~/tiktik
source ~/qnx800/qnxsdp-env.sh >/dev/null 2>&1
source .venv/bin/activate
export COLUMNS=96 LINES=30
IP=192.168.122.123
PS='\033[38;5;245m~/tiktik\033[0m $ '

say() {  # print the prompt and type the command
  printf "$PS"
  local s="$1"
  for ((i = 0; i < ${#s}; i++)); do printf '%s' "${s:i:1}"; sleep 0.035; done
  sleep 0.35
  printf '\n'
}

sleep 0.8
say "ssh root@$IP uname -a"
ssh -o BatchMode=yes -o StrictHostKeyChecking=no root@$IP uname -a 2>/dev/null
sleep 1.5
say "tiktik run --bug sem-lock"
tiktik run --bug sem-lock
echo "[exit $?]" >/dev/null
sleep 1.5
say "ssh root@$IP cat /dev/tiktik/status"
ssh -o BatchMode=yes -o StrictHostKeyChecking=no root@$IP cat /dev/tiktik/status 2>/dev/null
sleep 2
