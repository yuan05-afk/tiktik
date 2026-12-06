# Build the target agent with the QNX SDP 8.0 toolchain.
#   source ~/qnx800/qnxsdp-env.sh
#   make                 # x86_64 (QEMU)
#   make TARGET=aarch64le  # Raspberry Pi
TARGET ?= x86_64
CC      = qcc -Vgcc_nto$(TARGET)
CFLAGS  = -std=gnu11 -O2 -Wall -Wextra -Werror -Iinclude
# libtraceparser.so is not in the default mkqnximage target image, so link it statically.
LDLIBS  = -Wl,-Bstatic -ltraceparser -Wl,-Bdynamic
OUT     = build/$(TARGET)

SRCS    = src/tiktik_agent.c src/tracectl.c src/resmgr.c

$(OUT)/tiktik-agent: $(SRCS) src/agent.h src/timebase.h include/tiktik.h Makefile
	@mkdir -p $(OUT)
	$(CC) $(CFLAGS) -o $@ $(SRCS) $(LDLIBS)

# Host-side unit tests for the parts that need no QNX headers.
HOSTCC ?= cc
test: build/host/test_timebase
	build/host/test_timebase

build/host/test_timebase: tests/test_timebase.c src/timebase.h
	@mkdir -p build/host
	$(HOSTCC) -std=gnu11 -O2 -Wall -Wextra -Werror -o $@ tests/test_timebase.c

clean:
	rm -rf build

.PHONY: clean test
