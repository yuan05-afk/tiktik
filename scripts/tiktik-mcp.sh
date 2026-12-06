#!/bin/bash
# Start the Tiktik MCP server from the repo root, with the QNX SDP on PATH
# (tiktik_build_deploy runs qcc). Point your coding agent's MCP config at this script.
cd "$(dirname "$0")/.." || exit 1
if [ -z "$QNX_HOST" ] && [ -f "$HOME/qnx800/qnxsdp-env.sh" ]; then
    # shellcheck disable=SC1091
    . "$HOME/qnx800/qnxsdp-env.sh" >/dev/null
fi
exec .venv/bin/tiktik mcp
