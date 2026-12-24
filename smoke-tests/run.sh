#!/usr/bin/env bash
# Run the smoke tests for one framework inside its own virtual environment.
#   ./run.sh <framework> <path-to-venv>
# Optional: SMOKE_NOTE="..." is stored in the record (install recipe, deviations).
# A previous result for the same framework is kept in results/attempts/, never overwritten.
set -euo pipefail
FW="$1"; VENV="$2"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$HERE/results/attempts"
if [ -f "$HERE/results/$FW.json" ]; then
  TS=$(date -r "$HERE/results/$FW.json" +%Y%m%dT%H%M%S)
  mv "$HERE/results/$FW.json" "$HERE/results/attempts/$FW-$TS.json"
  [ -f "$HERE/results/$FW.egress.jsonl" ] && mv "$HERE/results/$FW.egress.jsonl" "$HERE/results/attempts/$FW-$TS.egress.jsonl"
fi
export EGRESS_LOG="$HERE/results/$FW.egress.jsonl"
export PYTHONPATH="$HERE/egress-hook${PYTHONPATH:+:$PYTHONPATH}"
# Offline run: no proxy, so every outbound attempt is logged with its real host name
# and the test proves the framework works without internet access.
exec env -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy -u ALL_PROXY -u all_proxy \
  NO_PROXY="127.0.0.1,localhost" "$VENV/bin/python" "$HERE/run_smoke.py" --framework "$FW" --out "$HERE/results/$FW.json" "${@:3}"
