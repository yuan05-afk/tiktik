# Build the brake-by-wire demo with the QNX SDP 8.0 toolchain.
#   source ~/qnx800/qnxsdp-env.sh && make            (x86_64 for QEMU)
#   make TARGET=aarch64le                            (Raspberry Pi)
TARGET ?= x86_64
CC      = qcc -Vgcc_nto$(TARGET)
CFLAGS  = -std=gnu11 -O2 -Wall -Wextra -Werror -I../../agent/include -I../common
OUT     = build/$(TARGET)
BINS    = diag_logger brake_ctrl pedal_sensor telemetry

all: $(addprefix $(OUT)/,$(BINS)) $(OUT)/run.sh $(OUT)/stop.sh

$(OUT)/%: src/%.c src/common.h ../../agent/include/tiktik.h ../common/spin.h
	@mkdir -p $(OUT)
	$(CC) $(CFLAGS) -o $@ $<

$(OUT)/%.sh: %.sh
	@mkdir -p $(OUT)
	cp $< $@ && chmod +x $@

clean:
	rm -rf build

.PHONY: all clean
