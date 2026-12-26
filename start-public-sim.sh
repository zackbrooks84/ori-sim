#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! python3 -c "import sys; sys.exit(sys.version_info < (3, 10))" >/dev/null 2>&1; then
  echo "This needs Python 3.10 or newer, and it was not found on this computer."
  echo "Get it from https://www.python.org/downloads/ and run this again."
  exit 1
fi
echo "Ori is starting. Your browser will open by itself."
echo "Keep this window open while you are in the cabin, and press Ctrl+C when you are done."
exec python3 sim_mcp/server.py --serve-only --open
