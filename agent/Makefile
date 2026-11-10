# Build the target agent with the QNX SDP 8.0 toolchain.
#   source ~/qnx800/qnxsdp-env.sh
#   make                 # x86_64 (QEMU)
#   make TARGET=aarch64le  # Raspberry Pi
TARGET ?= x86_64
CC      = qcc -Vgcc_nto$(TARGET)
CFLAGS  = -std=gnu11 -O2 -Wall -Wextra -Werror -Iinclude
LDLIBS  = -ltraceparser
OUT     = build/$(TARGET)

$(OUT)/tiktik-agent: src/tiktik_agent.c include/tiktik.h
	@mkdir -p $(OUT)
	$(CC) $(CFLAGS) -o $@ src/tiktik_agent.c $(LDLIBS)

clean:
	rm -rf build

.PHONY: clean
