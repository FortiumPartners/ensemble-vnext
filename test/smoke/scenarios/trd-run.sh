#!/usr/bin/env bash
# =============================================================================
# trd-run - Scenario: /create-trd end to end in a throwaway project
# =============================================================================
#
# The artifact chain is PRD -> TRD -> Implementation. Without this scenario the
# harness covered both ends and skipped the middle.
#
# The gap mattered more than completeness. `implement-one-task` feeds
# /implement-trd a HAND-WRITTEN fixture TRD, so the format the implementer
# consumes is authored by the test rather than produced by /create-trd, and
# nothing was checking that the two agree. That seam is exactly what
# improvement-plan item 7 disturbs — it changes /create-trd to emit the task
# graph as data — so without this scenario item 7 would be modifying a command
# with no regression net on its output format.
#
# Asserts observable side effects only:
#   - exit 0
#   - output ends with a COMMAND COMPLETE / COMMAND STUCK banner
#   - docs/TRD/*.md created and non-empty
#   - technical-architect appears in the session log
#   - the TRD has a Master Task List, and packages/core/lib/trd-parser.js reads at least
#     one task from it (parser warnings are printed, not failed on)
#   - on the default path (no --design, workflow available) the lead session read none of
#     create-trd-design.md, create-trd-fallback.md or trd-authoring.md, and did not `cat`
#     a step file
#
# SMOKE_KEEP=1 keeps the project folder; a failed assertion keeps it too.
#
# Skips (not fails) when the `claude` CLI is unavailable (e.g. CI).
# =============================================================================

set -uo pipefail

SCENARIO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SMOKE_DIR="$(cd "${SCENARIO_DIR}/.." && pwd)"
# shellcheck disable=SC2034  # used by lib/project.sh once sourced below
REPO_ROOT="$(cd "${SMOKE_DIR}/.." && cd .. && pwd)"

# shellcheck source=../lib/assert.sh
source "${SMOKE_DIR}/lib/assert.sh"
# shellcheck source=../lib/project.sh
source "${SMOKE_DIR}/lib/project.sh"

if ! command -v claude &>/dev/null; then
    smoke_skip "claude CLI not found in PATH"
fi
if ! command -v jq &>/dev/null; then
    smoke_skip "jq not installed"
fi

PROJECT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ensemble-smoke-trdrun.XXXXXX")"
# Keep the project when an assertion fails, or always with SMOKE_KEEP=1, so the transcript and
# the produced document can be read (or audited) without paying for another model run.
cleanup() {
    if [[ "${SMOKE_KEEP:-0}" == "1" ]] || [[ "${ASSERT_FAIL_COUNT:-0}" -gt 0 ]]; then
        echo "  [kept for diagnosis] $PROJECT_DIR" >&2
        return 0
    fi
    rm -rf "$PROJECT_DIR"
}
trap cleanup EXIT INT TERM

if ! smoke_scaffold_project "$PROJECT_DIR"; then
    assert_fail_raw "scaffold throwaway project"
    smoke_finish
fi
assert_pass_raw "scaffold throwaway project"

# A fixture PRD, so this scenario stays independent of prd-run and can run
# concurrently with it. Chaining them would serialise ~15 minutes of work to
# test a handoff this file asserts structurally instead.
mkdir -p "${PROJECT_DIR}/docs/PRD"
cat > "${PROJECT_DIR}/docs/PRD/smoke-csv.md" <<'PRD'
# PRD: CSV to JSON converter

## Overview
A small CLI utility that reads a CSV file and writes formatted JSON.

## User Stories
- As a developer, I want to convert a CSV file to JSON so I can load it in a JS app.

## Acceptance Criteria
- AC-1: `csv2json input.csv` writes `input.json` next to the input file.
- AC-2: The first CSV row is the header and becomes the JSON keys.
- AC-3: A missing input file exits non-zero with a clear message.

## Non-Goals
- No streaming support for files larger than memory.
PRD
assert_file_exists "${PROJECT_DIR}/docs/PRD/smoke-csv.md" "fixture PRD written"

SESSION_FILE="${PROJECT_DIR}/.session.jsonl"
PROMPT='/create-trd docs/PRD/smoke-csv.md'

# NOTE: this internal timeout must stay BELOW the runner's per-scenario cap in
# run-smoke.sh (currently 900s) and ABOVE what the shipped models actually take.
# Raise both together, and never lower the model instead.
smoke_claude "$PROMPT" 840 "$PROJECT_DIR" "$SESSION_FILE"
RC=$?

assert_exit_code 0 "$RC" "claude --print exits 0"

FINAL_TEXT="$(smoke_final_text "$SESSION_FILE")"
BANNER_FILE="${PROJECT_DIR}/.final_text"
printf '%s\n' "$FINAL_TEXT" > "$BANNER_FILE"
assert_tail_matches "$BANNER_FILE" 12 '(═══ COMMAND COMPLETE|═══ COMMAND STUCK)' \
    "output ends with a COMMAND COMPLETE/STUCK banner"

TRD_COUNT=$(find "${PROJECT_DIR}/docs/TRD" -maxdepth 1 -name '*.md' 2>/dev/null | wc -l | tr -d ' ')
if [[ "${TRD_COUNT:-0}" -gt 0 ]]; then
    assert_pass_raw "docs/TRD/*.md created (${TRD_COUNT} file(s))"
else
    assert_fail_raw "docs/TRD/*.md created (found none)"
fi

TRD_FILE="$(find "${PROJECT_DIR}/docs/TRD" -maxdepth 1 -name '*.md' 2>/dev/null | head -1)"
if [[ -n "$TRD_FILE" && -s "$TRD_FILE" ]]; then
    assert_pass_raw "created TRD file is non-empty"
else
    assert_fail_raw "created TRD file is non-empty"
fi

if smoke_agent_invoked "$SESSION_FILE" "technical-architect"; then
    assert_pass_raw "technical-architect agent invoked (session log)"
else
    assert_fail_raw "technical-architect agent invoked (session log)"
fi

# The contract with /implement-trd: the parser it builds its task graph from must find tasks.
if [[ -n "$TRD_FILE" ]] && grep -qi 'master task list' "$TRD_FILE"; then
    assert_pass_raw "TRD contains a Master Task List section"
else
    assert_fail_raw "TRD contains a Master Task List section"
fi

TASK_COUNT=0
if [[ -n "$TRD_FILE" ]]; then
    # Warnings go to stderr so they are shown as information and never counted.
    TASK_COUNT="$(node -e '
        const { parseTrd } = require(process.argv[1]);
        const md = require("fs").readFileSync(process.argv[2], "utf8");
        const r = parseTrd(md, { path: process.argv[2] });
        for (const w of r.warnings) console.error("  [parser warning] " + JSON.stringify(w));
        console.log(r.tasks.length);
    ' "${REPO_ROOT}/packages/core/lib/trd-parser.js" "$TRD_FILE")" || TASK_COUNT=0
fi
if [[ "${TASK_COUNT:-0}" -ge 1 ]]; then
    assert_pass_raw "trd-parser reads the TRD (${TASK_COUNT} task(s))"
else
    assert_fail_raw "trd-parser reads at least one task from the TRD"
fi

# Which files the LEAD session read. Prints one "ok|fail<TAB>description" line per assertion.
# Reads are matched by basename (the path is absolute inside the scratch project); subagent
# records are ignored, so the author agent's Read of trd-authoring.md does not count. A
# transcript with no lead tool call prints nothing, which is a failure and not a clean pass.
STEP_FILE_VERDICTS="$(grep '^{' "$SESSION_FILE" 2>/dev/null | jq -rs '
    [ .[] | select(.type == "assistant" and (.parent_tool_use_id == null))
      | .message.content[]? | select(.type == "tool_use") ] as $uses
    | def read($f): any($uses[]; .name == "Read"
          and ((.input.file_path // "") | split("/") | last) == $f);
      def cat($f): any($uses[]; .name == "Bash"
          and ((.input.command // "") | test("(^|[\\s;&|(])cat\\s[^;&|\\n]*" + $f)));
      def verdict($ok; $d): (if $ok then "ok" else "fail" end) + "\t" + $d;
      if ($uses | length) == 0 then empty else
        (("create-trd-design.md", "create-trd-fallback.md", "trd-authoring.md") as $f
          | verdict(read($f) | not; "lead did not Read \($f)")),
        (("create-trd-design.md", "create-trd-fallback.md") as $f
          | verdict(cat($f) | not; "lead did not cat \($f)"))
      end
')"
if [[ -z "$STEP_FILE_VERDICTS" ]]; then
    assert_fail_raw "step-file assertions produced no verdicts (unreadable transcript)"
else
    while IFS=$'\t' read -r verdict desc; do
        if [[ "$verdict" == "ok" ]]; then
            assert_pass_raw "$desc"
        else
            assert_fail_raw "$desc"
        fi
    done <<<"$STEP_FILE_VERDICTS"
fi

smoke_finish
