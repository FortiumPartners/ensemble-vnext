#!/usr/bin/env bash
# =============================================================================
# prd-run - Scenario 2: /create-prd end to end in a throwaway project
# =============================================================================
#
# Runs `/create-prd` headlessly against a short feature description and
# asserts observable side effects only:
#   - exit 0
#   - last output line matches the COMMAND COMPLETE / COMMAND STUCK banner
#   - docs/PRD/*.md was created and is non-empty
#   - product-manager appears in the session log
#   - the prompt is a bare description, so the PRD is sourced from this session: the lead
#     Read create-prd-brief.md before its Workflow create-prd call; after that call it Read
#     create-prd-session-fidelity.md and then dispatched the "session fidelity" agent
#   - the lead did not read create-prd-fallback.md or prd-authoring.md, and did not `cat`
#     a step file
#
# SMOKE_KEEP=1 keeps the project folder; a failed assertion keeps it too.
#
# Skips (not fail) when the `claude` CLI is unavailable (e.g. CI).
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

PROJECT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ensemble-smoke-prdrun.XXXXXX")"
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

SESSION_FILE="${PROJECT_DIR}/.session.jsonl"
PROMPT='/create-prd A small CLI utility that converts a CSV file to formatted JSON.'

# NOTE: this internal timeout must stay BELOW the runner's per-scenario cap in
# run-smoke.sh (currently 900s) and ABOVE what the shipped models actually take.
# prd-run measured 482s on Opus/Sonnet; a 480s value here produced a SIGTERM
# (exit 143) that looked like a behavioral failure but was purely the clock.
# Raise both together, and never lower the model instead.
smoke_claude "$PROMPT" 840 "$PROJECT_DIR" "$SESSION_FILE"
RC=$?

assert_exit_code 0 "$RC" "claude --print exits 0"

FINAL_TEXT="$(smoke_final_text "$SESSION_FILE")"
BANNER_FILE="${PROJECT_DIR}/.final_text"
printf '%s\n' "$FINAL_TEXT" > "$BANNER_FILE"
assert_tail_matches "$BANNER_FILE" 12 '(═══ COMMAND COMPLETE|═══ COMMAND STUCK)' \
    "output ends with a COMMAND COMPLETE/STUCK banner (glyph line + one-line summary)"

PRD_COUNT=$(find "${PROJECT_DIR}/docs/PRD" -maxdepth 1 -name '*.md' -newer "${PROJECT_DIR}/.scaffold.log" 2>/dev/null | wc -l | tr -d ' ')
if [[ "$PRD_COUNT" -gt 0 ]]; then
    assert_pass_raw "docs/PRD/*.md created ($PRD_COUNT file(s))"
    PRD_FILE=$(find "${PROJECT_DIR}/docs/PRD" -maxdepth 1 -name '*.md' -newer "${PROJECT_DIR}/.scaffold.log" 2>/dev/null | head -1)
    assert_file_nonempty "$PRD_FILE" "created PRD file is non-empty"
else
    assert_fail_raw "docs/PRD/*.md created (found 0 new files)"
fi

if smoke_agent_invoked "$SESSION_FILE" "product-manager"; then
    assert_pass_raw "product-manager agent invoked (session log)"
else
    assert_fail_raw "product-manager agent invoked (session log)"
fi

# Which step files the LEAD session read, and when. Prints one "ok|fail<TAB>description" line
# per assertion. Reads are matched by basename (the path is absolute inside the scratch
# project); subagent records are ignored, so the author agent's Read of prd-authoring.md does
# not count. Order is each lead tool call's position in the transcript. A transcript with no
# lead tool call prints nothing, which is a failure and not a clean pass.
STEP_FILE_VERDICTS="$(grep '^{' "$SESSION_FILE" 2>/dev/null | jq -rs '
    [ .[] | select(.type == "assistant" and (.parent_tool_use_id == null))
      | .message.content[]? | select(.type == "tool_use") ]
    | to_entries | map(.value + {i: .key}) as $uses
    | def first_i(f): [ $uses[] | select(f) | .i ] | first;
      def read_i($f): first_i(.name == "Read"
          and ((.input.file_path // "") | split("/") | last) == $f);
      def cat($f): any($uses[]; .name == "Bash"
          and ((.input.command // "") | test("(^|[\\s;&|(])cat\\s[^;&|\\n]*" + $f)));
      def verdict($ok; $d): (if $ok then "ok" else "fail" end) + "\t" + $d;
      def before($a; $b): $a != null and $b != null and $a < $b;
      def shown: if . == null then "never" else "tool call \(.)" end;
      if ($uses | length) == 0 then empty else
        first_i(.name == "Workflow"
            and ((.input.name // .input.workflow // .input.scriptPath // "")
                 | test("(^|[:/])create-prd(\\.js)?$"))) as $wf
      | read_i("create-prd-brief.md") as $brief
      | read_i("create-prd-session-fidelity.md") as $fid
      | first_i((.name == "Agent" or .name == "Task")
            and .input.description == "session fidelity") as $fork
      | verdict(before($brief; $wf);
            "create-prd-brief.md is read before Workflow create-prd (read: \($brief | shown), workflow: \($wf | shown))"),
        verdict(before($wf; $fid);
            "create-prd-session-fidelity.md is read after Workflow create-prd (read: \($fid | shown), workflow: \($wf | shown))"),
        verdict(before($wf; $fork) and before($fid; $fork);
            "session fidelity agent is dispatched after Workflow create-prd and that read (dispatch: \($fork | shown))"),
        (("create-prd-fallback.md", "prd-authoring.md") as $f
          | verdict(read_i($f) == null; "lead did not Read \($f)")),
        (("create-prd-brief.md", "create-prd-session-fidelity.md", "create-prd-fallback.md") as $f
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
