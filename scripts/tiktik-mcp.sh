#!/bin/bash
# Start the Tiktik MCP server from the root of the repository this script lives in, with
# the QNX SDP on PATH (tiktik_build_deploy runs qcc). Point your coding agent's MCP config
# at this script. Uses the repo's .venv if it has one, otherwise `tiktik` from PATH.
cd "$(dirname "$0")/.." || exit 1
if [ -z "$QNX_HOST" ] && [ -f "$HOME/qnx800/qnxsdp-env.sh" ]; then
    # shellcheck disable=SC1091
    . "$HOME/qnx800/qnxsdp-env.sh" >/dev/null
fi
if [ -x .venv/bin/tiktik ]; then
    exec .venv/bin/tiktik mcp
fi
exec tiktik mcp
