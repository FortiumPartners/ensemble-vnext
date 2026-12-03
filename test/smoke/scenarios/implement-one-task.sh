#!/usr/bin/env bash
# =============================================================================
# implement-one-task - Scenario 3: /implement-trd, single trivial task
# =============================================================================
#
# Runs `/implement-trd` headlessly against a fixture TRD with exactly ONE
# task ("create src/greet.js exporting a function that returns 'hello'") and
# asserts:
#   - terminates with a COMMAND COMPLETE/STUCK banner
#   - src/greet.js exists
#   - .trd-state/<feature>/implement.json shows the task at status "success"
#     and cycle_position "complete"
#   - an implementer agent appears in the session log (verify-app runs only at
#     the phase gate as of ITR-B005, not per task, so it is no longer asserted
#     here — see ITR-B015)
#   - git is on the expected feature branch
#
# Skips (not fail) when the `claude` CLI is unavailable.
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

PROJECT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ensemble-smoke-impltask.XXXXXX")"
# Preserve the tree when an assertion fails, so a failure is diagnosable without
# re-running 13 minutes of model time. On 2026-08-28 this scenario's implementer
# assertion failed twice and the session log was deleted both times, which is why the
# failure was misattributed to model routing before the assertion itself turned out to be
# structurally unable to see workflow dispatch. SMOKE_KEEP=1 forces retention always.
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

FEATURE="smoke-greet"
TASK_ID="SMOKE-001"
TRD_REL="docs/TRD/${FEATURE}.md"
smoke_write_trd "${PROJECT_DIR}/${TRD_REL}" "$TASK_ID" "Smoke Greet"
git -C "$PROJECT_DIR" add -A
git -C "$PROJECT_DIR" commit -q -m "smoke: add fixture TRD" --no-verify
assert_pass_raw "fixture TRD written ($TRD_REL)"

SESSION_FILE="${PROJECT_DIR}/.session.jsonl"
PROMPT="/implement-trd ${TRD_REL}"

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

assert_file_exists "${PROJECT_DIR}/src/greet.js" "src/greet.js was created"

IMPLEMENT_JSON="${PROJECT_DIR}/.trd-state/${FEATURE}/implement.json"
assert_file_exists "$IMPLEMENT_JSON" "implement.json exists for feature '${FEATURE}'"
assert_json_field "$IMPLEMENT_JSON" ".tasks.\"${TASK_ID}\".status" "success" \
    "task ${TASK_ID} status is success"
assert_json_field "$IMPLEMENT_JSON" ".tasks.\"${TASK_ID}\".cycle_position" "complete" \
    "task ${TASK_ID} cycle_position is complete"

IMPLEMENTER_SEEN=false
for agent in backend-implementer frontend-implementer mobile-implementer agent-implementer; do
    if smoke_agent_invoked "$SESSION_FILE" "$agent"; then
        assert_pass_raw "implementer agent invoked ($agent)"
        IMPLEMENTER_SEEN=true
        break
    fi
done
if [[ "$IMPLEMENTER_SEEN" == "false" ]]; then
    assert_fail_raw "an implementer agent invoked (backend/frontend/mobile/agent-implementer)"
fi

assert_git_branch "$PROJECT_DIR" '.+' "git is on a feature branch (not detached/empty)"

# The run must have gone through its own pipeline (preflight record, phase workflow, no
# direct per-task agent call). This scenario is a fresh run, so the check must apply: a run that
# never reached COMMAND COMPLETE exits 0 with "applies":false and is not a pass here.
PIPELINE_VERDICT="$(node "${SMOKE_DIR}/check-implement-pipeline.js" "$SESSION_FILE")"
PIPELINE_RC=$?
printf '%s\n' "$PIPELINE_VERDICT"
if [[ "$PIPELINE_RC" -eq 0 && "$PIPELINE_VERDICT" == *'"applies":true'* ]]; then
    assert_pass_raw "session ran its own pipeline (implement.json write, Workflow implement-phase)"
else
    assert_fail_raw "session ran its own pipeline (see check-implement-pipeline.js output above)"
fi

smoke_finish
