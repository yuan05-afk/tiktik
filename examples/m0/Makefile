# Milestone 0 test programs, built with the QNX SDP 8.0 toolchain.
#   source ~/qnx800/qnxsdp-env.sh && make
TARGET ?= x86_64
CC      = qcc -Vgcc_nto$(TARGET)
CFLAGS  = -std=gnu11 -O2 -Wall -Wextra -Werror -I../../agent/include -I../common
OUT     = build/$(TARGET)

all: $(OUT)/hello $(OUT)/block10

$(OUT)/%: %.c ../../agent/include/tiktik.h ../common/spin.h
	@mkdir -p $(OUT)
	$(CC) $(CFLAGS) -o $@ $<

clean:
	rm -rf build

.PHONY: all clean
