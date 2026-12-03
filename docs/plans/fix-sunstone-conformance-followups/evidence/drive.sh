#!/bin/bash
# Usage: drive.sh <name> <prompt>   — one headless session in slot-1, output under evidence/live/
set -uo pipefail
L="$(cd "$(dirname "$0")" && pwd)"; S="$L/work/slot-1"; name="$1"; prompt="$2"
[ "$(git -C "$S" rev-parse --show-toplevel)" = "$S" ] || { echo "slot is not its own repo" > "$L/$name.rc"; exit 1; }
export PATH="$HOME/.cargo/bin:$PATH"
cd "$S"
printf '%s' "$prompt" | claude --print --verbose --output-format stream-json \
  --plugin-dir /private/tmp/ensemble-vnext-feature-150-sunstone-dashboard-conformance-run/packages/full \
  --setting-sources project --permission-mode bypassPermissions > "$L/$name.jsonl" 2> "$L/$name.stderr"
echo $? > "$L/$name.rc"
