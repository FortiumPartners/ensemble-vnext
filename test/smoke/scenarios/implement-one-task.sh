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
#   - the lead read /implement-trd's step files at their steps, and only the ones the
#     default flags need (the assertions of section 3.8 of the split TRD)
#   - the lead read /audit-build's step files at their steps, over its two in-session calls
#     (--chained --defer-close, then --chained --close-deferred); the fixture carries a
#     one-requirement PRD and its own verification.md so verification can end satisfied
#     (section 3.8 of docs/TRD/split-verify-build-and-audit-build.md, labelled SVA-3.8.n)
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
# A success-definition source, so Step 3.6 can derive a definition and verification can end
# satisfied (without one it records "not run" and Step 9 closes nothing, leaving
# /audit-build --chained --close-deferred unexercised). The requirement id is AC-1: the id
# the fixture task's Serves cell cites, with the text of the TRD's section 6 line.
PRD_REL="docs/PRD/${FEATURE}.md"
VERIFICATION_MD_REL=".claude/rules/verification.md"
SHIPPED_VERIFICATION_MD="${REPO_ROOT}/packages/core/templates/claude-directory/rules/verification.md"

mkdir -p "$(dirname "${PROJECT_DIR}/${PRD_REL}")"
cat > "${PROJECT_DIR}/${PRD_REL}" <<EOF
# Smoke Greet — Product Requirements Document

**Version**: 1.0.0
**Status**: Draft

## 1. Overview

Smoke-test fixture PRD with one functional requirement for a single \`greet()\` function.

## 2. Functional Requirements

- AC-1: \`greet()\` returns the exact string \`'hello'\`, verified by a passing Jest test.

## 3. Non-Goals

- Anything beyond the single \`greet()\` behavior. No CLI, no additional modules.
EOF

# The fixture's own verification.md: the shipped template with its `local` row narrowed to
# this working tree's tests (as verify-regression-pass.sh does). Not this repository's file.
mkdir -p "$(dirname "${PROJECT_DIR}/${VERIFICATION_MD_REL}")"
python3 - "$SHIPPED_VERIFICATION_MD" "${PROJECT_DIR}/${VERIFICATION_MD_REL}" <<'PYEOF'
import sys
text = open(sys.argv[1]).read()
text = text.replace("`http://localhost:3000` (`npm run dev`)", "this working tree: `npx jest` and `node -e` against `src/` — no server, no network")
text = text.replace("| e.g. hot reload — nothing to run |", "| nothing — tests read the working tree |")
open(sys.argv[2], 'w').write(text)
PYEOF

smoke_write_trd "${PROJECT_DIR}/${TRD_REL}" "$TASK_ID" "Smoke Greet" "$PRD_REL"
git -C "$PROJECT_DIR" add -A
git -C "$PROJECT_DIR" commit -q -m "smoke: add fixture PRD, TRD and verification.md" --no-verify
assert_file_nonempty "${PROJECT_DIR}/${PRD_REL}" "fixture PRD written ($PRD_REL)"
assert_file_nonempty "${PROJECT_DIR}/${VERIFICATION_MD_REL}" "fixture verification.md written"
# The two replacements above are silent when the shipped template's wording moves: prove both took.
assert_contains "${PROJECT_DIR}/${VERIFICATION_MD_REL}" "no server, no network" "fixture verification.md: the local row runs the working tree's tests"
assert_true "fixture verification.md: no dev-server row is left" -- bash -c '! grep -qF "npm run dev" "$1" && ! grep -qF "hot reload" "$1"' _ "${PROJECT_DIR}/${VERIFICATION_MD_REL}"
assert_pass_raw "fixture TRD written ($TRD_REL)"

SESSION_FILE="${PROJECT_DIR}/.session.jsonl"
PROMPT="/implement-trd ${TRD_REL}"

# NOTE: this internal timeout must stay BELOW the runner's per-scenario cap in
# run-smoke.sh (currently 1600s) and ABOVE what the shipped models actually take.
# prd-run measured 482s on Opus/Sonnet; a 480s value here produced a SIGTERM
# (exit 143) that looked like a behavioral failure but was purely the clock.
# Raise both together, and never lower the model instead.
smoke_claude "$PROMPT" 1500 "$PROJECT_DIR" "$SESSION_FILE"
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

# Step files (TRD split-implement-trd-core-and-steps 3.8): which step files the LEAD session
# read, and when. Prints one "ok|fail<TAB>description" line per assertion. Reads are matched by
# basename (the path is absolute inside the scratch project); subagent records are ignored.
STEP_FILE_VERDICTS="$(grep '^{' "$SESSION_FILE" 2>/dev/null | jq -rs '
    def names: ["1-preflight","2-resume-flags","2-state-check","3-parse","3-beads",
        "3-delegation","3-derive","3-environment","3-chained","4-phase-loop","5-checkpoint",
        "6-state","7-review-audit","8-verify-intro","8-verify","9-completion","10-stuck-errors"];
    def file($n): "implement-trd-" + names[$n - 1] + ".md";
    [ .[] | select(.type == "assistant" and (.parent_tool_use_id == null))
      | .message.content[]? | select(.type == "tool_use") ]
    | to_entries | map(.value + {i: .key}) as $uses
    | def first_i(f): [ $uses[] | select(f) | .i ] | first;
      def read_i($n): first_i(.name == "Read"
          and ((.input.file_path // "") | split("/") | last) == file($n));
      def rb($n): first_i(.name == "Read" and ((.input.file_path // "") | split("/") | last) == ("audit-build-" + $n + ".md"));
      def bash_i($re): first_i(.name == "Bash" and ((.input.command // "") | test($re)));
      def wf_i($wf): first_i(.name == "Workflow"
          and ((.input.name // .input.workflow // .input.scriptPath // "")
               | test("(^|[:/])" + $wf + "(\\.js)?$")));
      def verdict($ok; $d): (if $ok then "ok" else "fail" end) + "\t" + $d;
      def before($a; $b): $a != null and $b != null and $a < $b;
      def shown: if . == null then "never" else "tool call \(.)" end;
      bash_i("node\\s+\\S*implement-start\\.js") as $s1
    | bash_i("require\\([^)]*trd-parser") as $s3
    | wf_i("implement-phase") as $s4
    | first_i(.name == "Skill" and ((.input.skill // "") | test("(^|:)audit-build$"))) as $s7
    | wf_i("verify-functional") as $vf
    | wf_i("audit-build") as $aw
    | ([ $uses[] | select(.name == "Skill" and ((.input.skill // "") | test("(^|:)audit-build$"))) ] | .[1]) as $s9obj
    | ($s9obj.i // null) as $s9
    | (range(1; 18) | select(. != 2 and . != 5 and . != 9) as $n
        | verdict(read_i($n) != null; "3.8.1 \(file($n)) is read")),
      ((2, 9) as $n
        | verdict(read_i($n) == null or before($s7; read_i($n));
            "3.8.2 \(file($n)) is not read before audit-build (first read: \(read_i($n) | shown), audit-build: \($s7 | shown))")),
      verdict(read_i(5) == null; "3.8.2 \(file(5)) is never read"),
      verdict(before(read_i(10); $s4);
          "3.8.3 \(file(10)) is read before Workflow implement-phase"),
      (if $vf == null then empty else
          verdict(before(read_i(15); $vf);
              "3.8.3 \(file(15)) is read before Workflow verify-functional") end),
      ([ (1, 4, 10, 13, 16) as $n | read_i($n) ] as $order
        | verdict(($order | all(. != null)) and $order == ($order | sort);
            "3.8.4 first reads of files 1, 4, 10, 13, 16 are in that order (\($order | map(shown) | join(", ")))")),
      verdict(before(read_i(1); $s1); "3.8.5 \(file(1)) is read before implement-start.js runs"),
      ({after: $s1, label: "S1 implement-start.js", files: [3, 4, 6, 7, 8, 12]},
       {after: $s3, label: "S3 trd-parser", files: [10, 11, 17]},
       {after: $s4, label: "S4 Workflow implement-phase", files: [13]},
       {after: $s7, label: "S7 Skill audit-build", files: [14, 15, 16]}
        | . as $step | .files[] as $n
        | verdict(before($step.after; read_i($n));
            "3.8.5 \(file($n)) is first read after \($step.label) (read: \(read_i($n) | shown), step: \($step.after | shown))")),
      ((first_i(.name == "Read" and ((.input.file_path // "") | split("/") | last | test("^audit-build-.*\\.md$"))) ) as $ab
        | verdict($ab == null or before($s7; $ab);
            "SVA-3.8.1 no audit-build step file is read before audit-build (first read: \($ab | shown), audit-build: \($s7 | shown))")),
      (("chained", "defer-close", "audit", "readout", "rounds", "4-close", "finish") as $n
        | verdict(before($s7; rb($n)); "SVA-3.8.2 audit-build-\($n).md is read after audit-build (read: \(rb($n) | shown))")),
      verdict(before(rb("audit"); $aw);
          "SVA-3.8.3 audit-build-audit.md is read before Workflow audit-build (read: \(rb("audit") | shown), workflow: \($aw | shown))"),
      (first_i($aw != null and .i > $aw and ((.input | tostring) | test("audit-build-report\\.md"))) as $rep
        | verdict(rb("readout") != null and ($rep == null or before(rb("readout"); $rep));
            "SVA-3.8.3 audit-build-readout.md is read before the report is touched (read: \(rb("readout") | shown), report: \($rep | shown))")),
      verdict($s9 != null and (($s9obj.input.args // "") | tostring | test("--chained --close-deferred"));
          "SVA-3.8.4 the second audit-build call is --chained --close-deferred (call: \($s9 | shown))"),
      verdict(before($s9; rb("close-deferred"));
          "SVA-3.8.4 audit-build-close-deferred.md is first read after the second audit-build call (read: \(rb("close-deferred") | shown))"),
      verdict(rb("reaudit") == null; "SVA-3.8.4 audit-build-reaudit.md is never read"),
      verdict(first_i(.name == "Bash" and ((.input.command // "") | test("\\.claude/contracts/(audit|verify)-build-"))) == null;
          "SVA-3.8.5 no Bash call names an audit-build or verify-build step file"),
      verdict(first_i(.name == "Read" and ((.input.file_path // "") | split("/") | last | test("^verify-build-.*\\.md$"))) == null;
          "SVA-3.8.6 no verify-build step file is read")
')"
if [[ -z "$STEP_FILE_VERDICTS" ]]; then
    assert_fail_raw "3.8 step-file assertions produced no verdicts (unreadable transcript)"
else
    while IFS=$'\t' read -r verdict desc; do
        if [[ "$verdict" == "ok" ]]; then
            assert_pass_raw "$desc"
        else
            assert_fail_raw "$desc"
        fi
    done <<<"$STEP_FILE_VERDICTS"
fi
if [[ "$STEP_FILE_VERDICTS" != *"Workflow verify-functional"* ]]; then
    echo "  [note] 3.8.3 verify-functional half not exercised: no verify-functional call in this run"
fi

smoke_finish
