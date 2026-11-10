# Milestone 0 findings

Every entry records the command that was run and what was observed. Where a finding contradicts the PRD, the finding wins and the PRD change is listed at the end.

## 1. Host environment (2026-11-10)

| Item | Observed |
|---|---|
| Machine | Acer Nitro AN515-57, i5-11400H (6 cores / 12 threads), 15.8 GB RAM |
| Windows | Windows 11 Home 10.0.26200 |
| Linux host | WSL2 2.5.10, kernel `6.6.87.2-microsoft-standard-WSL2`, Ubuntu 24.04.4 LTS, systemd on, WSLg on, NAT networking |
| WSL resources | 7.6 GiB RAM (WSL default of half the host), 12 vCPUs, 954 GB free on `/` |
| Repo location | `~/tiktik` on the WSL ext4 filesystem (moved from `C:\Users\Yuan\documents\qnx hackathon\tiktik`) |

### Nested KVM inside WSL2

```
$ grep -c -w vmx /proc/cpuinfo
24
$ cat /sys/module/kvm_intel/parameters/nested
Y
$ ls -l /dev/kvm
crw-rw---- 1 root kvm 10, 232 Nov 10 09:35 /dev/kvm
$ zcat /proc/config.gz | grep -E '^CONFIG_(TUN|BRIDGE|KVM|KVM_INTEL)='
CONFIG_KVM=m
CONFIG_KVM_INTEL=m
CONFIG_BRIDGE=m
CONFIG_TUN=m
```

`/dev/kvm` was initially not usable (`PermissionError: [Errno 13]`) because the user was not in the `kvm` group. After `sudo usermod -aG kvm $USER` and `wsl --shutdown`, a direct ioctl test succeeds:

```
$ python3 kvmtest.py          # opens /dev/kvm, KVM_GET_API_VERSION, KVM_CREATE_VM
KVM_GET_API_VERSION = 12
KVM_CREATE_VM fd = 4 -> KVM usable
```

Windows WMI reports `VirtualizationFirmwareEnabled: False`; that is expected while Hyper-V owns VT-x and is not a problem.

**Decision: WSL2, not dual-boot.** Everything needed works without repartitioning. Risk: the QNX guest runs under nested virtualization (Hyper-V → WSL2 → KVM), which adds timing jitter. Durations on QEMU are already labelled indicative; if the 10-run soak is flaky, dual-boot is the fallback.

### Host packages

`build-essential`, `python3-venv`, `python3-pip`, `qemu-system-x86` installed with apt. QEMU 8.2.2, GNU Make 4.3, gcc 13.3.0, Python 3.12.3. Ubuntu 24.04 refuses system-wide `pip install` (PEP 668), so the host package lives in `~/tiktik/.venv`.

## 2. Host side baseline

```
$ python3 -m venv .venv && . .venv/bin/activate && pip install -e "host[dev]"
$ cd host && pytest -q
44 passed in 0.66s
$ scripts/demo.sh sim
sem-lock: 1 pass, 4 fail (brake-latency classified unbounded priority inversion)
none:     5 pass
exit=0
```

`pip install` prints setuptools deprecation warnings: `project.license` as a TOML table is deprecated, and `tiktik.templates` is not listed in `packages`. Harmless today; the licence table stops being supported by setuptools on 2027-02-18.

## 3. SDP install and QEMU target

Sources used (official): QNX blog "Using QNX SDP 8.0 with WSL2 on Windows"; QNX Everywhere "Quick Start Target Image for QEMU Guide"; `mkqnximage` in the SDP 8.0 Utilities Reference.

Facts taken from the `mkqnximage` reference (to be confirmed on the running image):

- QEMU on an Ubuntu host is supported for x86_64 and AArch64 guests.
- Images include users `root`, `qnxuser`, `user1`..`user6`; each password equals the user name. sshd permits root logins.
- `--run=-h` runs headless with console output in `output/qemu.out`; `--getip` waits for boot and prints the IP; `--stop` stops it.
- Filesystems: `/system` (may be read-only) and `/data` (always read-write). Nothing is mounted at `/` except possibly the IFS.

_Pending: install log, image options, boot output, ssh check._
