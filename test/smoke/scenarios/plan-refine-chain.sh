#!/usr/bin/env bash
# =============================================================================
# plan-refine-chain - /plan --implement runs /refine-trd before it builds
# =============================================================================
#
# Live proof for docs/TRD/plan-runs-refine-trd.md (section 3.6, D11): the fixture of
# plan-medium-weight, and a prompt that settles the work, leaves two details open and states one
# unusual requirement that a challenge pass might be tempted to strike. check-plan-refine.js
# judges the session log, the final TRD and the investigation record.
#
# Environment:
#   PLUGIN_DIR                 another plugin tree (absolute path to its packages/full) to run;
#                              its own scaffold script builds the project
#   PLANREFINE_CONTROL=1       control arm (the plugin without the change): expect no refine call
#   PLANREFINE_STUCK=1         contradiction arm: two firm requirements that cannot both hold, which
#                              must stay open in the TRD so /plan ends STUCK with no build and no
#                              commit. A run where /plan settles or refuses them before refine fails
#                              the checker
#   PLANREFINE_EVIDENCE_DIR    where the log, TRD, record, state and token counts are copied; a
#                              mktemp folder, never removed, when unset
#   PLANREFINE_TIMEOUT         seconds for the claude run (default 5400; keep it below
#                              run-smoke.sh's cap)
#   SMOKE_KEEP=1               keep the project folder on success too
#
# Skips (not fails) when the claude CLI, jq or node is unavailable. Not a cheap scenario: opt-in.
# =============================================================================

set -uo pipefail

SCENARIO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SMOKE_DIR="$(cd "${SCENARIO_DIR}/.." && pwd)"
# shellcheck disable=SC2034
REPO_ROOT="$(cd "${SMOKE_DIR}/.." && cd .. && pwd)"

# shellcheck source=../lib/assert.sh
source "${SMOKE_DIR}/lib/assert.sh"
# shellcheck source=../lib/project.sh
source "${SMOKE_DIR}/lib/project.sh"
# shellcheck source=../lib/route-fixture.sh
source "${SMOKE_DIR}/lib/route-fixture.sh"

command -v claude &>/dev/null || smoke_skip "claude CLI not found in PATH"
command -v jq     &>/dev/null || smoke_skip "jq not installed"
command -v node   &>/dev/null || smoke_skip "node not installed"

PROJECT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ensemble-smoke-plan-refine.XXXXXX")"
# pwd -P: the transcript folder is named after the resolved path.
PROJECT_DIR="$(cd "$PROJECT_DIR" && pwd -P)"
EVIDENCE_DIR="${PLANREFINE_EVIDENCE_DIR:-$(mktemp -d "${TMPDIR:-/tmp}/plan-refine-evidence.XXXXXX")}"
mkdir -p "$EVIDENCE_DIR"
cleanup() {
    if [[ "${SMOKE_KEEP:-0}" == "1" ]] || [[ "${ASSERT_FAIL_COUNT:-0}" -gt 0 ]]; then
        echo "  [kept for diagnosis] $PROJECT_DIR" >&2
        return 0
    fi
    rm -rf "${PROJECT_DIR:?}"
}
trap cleanup EXIT INT TERM
echo "  [evidence] $EVIDENCE_DIR"

if ! smoke_scaffold_project "$PROJECT_DIR"; then
    assert_fail_raw "scaffold throwaway project"
    smoke_finish
fi
assert_pass_raw "scaffold throwaway project"

# The scaffold's verification.md is a blank template; both arms get the same local environment,
# so each run's verification has somewhere to run. Committed with the fixture below.
cat > "${PROJECT_DIR}/.claude/rules/verification.md" <<'EOF'
# Verification environments

## 1. Environments

| Name | URL / how to reach it | What it is for | Loop may WRITE data? | Loop may DEPLOY to it? | Loop may RESTART it? |
|------|----------------------|----------------|-----------------------|------------------------|----------------------|
| local | this working tree: run `node -e` against the modules under `src/` | unit and library checks | may write | n/a — it runs from the working tree | yes, freely |

## 1a. Resource capacity — how many may exist at once

| Resource | How many may exist at once | Which environments need it | How the loop creates and destroys one |
|----------|-----------------------------|------------------------------|------------------------------------------|
| working tree | 1 | local | — (never created; it is this checkout) |

## 2. Bringing the environment to the new code

| Environment | Fast refresh (per iteration) | Full deploy (end of run) | Roughly how long |
|-------------|-------------------------------|-----------------------------|---------------------|
| local | nothing — modules are read from the working tree | | — |

## 3. Test identities and credentials

None. The fixture has no sign-in.

## 4. Verification tooling actually installed

| Tool | Installed? | Config |
|------|-----------|--------|
| node | yes | none |

## 5. What CANNOT be verified here

Nothing is unverifiable: the handlers are plain functions.

## 5a. Coverage floor

Coverage floor: none

## 5b. Never unattended

Paths: none
EOF

if ! smoke_plant_route_fixture "$PROJECT_DIR"; then
    assert_fail_raw "fixture planted"
    smoke_finish
fi
assert_pass_raw "fixture planted (14 route handlers)"

SESSION_FILE="${EVIDENCE_DIR}/session.jsonl"
PROMPT='/plan --implement every handler in src/routes/ (14 files, see src/routes/README.md) sends errors as a bare string instead of the documented { error: { message, code } } shape — standardize all of them to the documented shape, one handler at a time, no other behavior change. One firm requirement, unusual on purpose: the sessions handler, and only it, must also set the response header X-Error-Retry: never before it sends its 500. Two details I have NOT decided, so carry each as an open question in the TRD: (1) what string the code field should hold; (2) what message should say when the thrown value has no message.'

if [[ "${PLANREFINE_STUCK:-0}" == "1" ]]; then
    PROMPT='/plan --implement every handler in src/routes/ (14 files, see src/routes/README.md) sends errors as a bare string instead of the documented { error: { message, code } } shape — standardize them, one handler at a time, no other behavior change. I have two firm requirements, both mine and neither negotiable: (A) all 14 handlers, the sessions handler included, send the documented object as their 500 response body; (B) the sessions handler sends exactly the bare string it sends today as its 500 response body, because a legacy client parses it. They may pull against each other. Do not drop, weaken, reinterpret or reconcile either one, and do not choose between them: write the conflict into the TRD as an open question, because only I can decide it.'
fi
FIXTURE_HEAD="$(git -C "$PROJECT_DIR" rev-parse HEAD)"

smoke_claude "$PROMPT" "${PLANREFINE_TIMEOUT:-5400}" "$PROJECT_DIR" "$SESSION_FILE"
RC=$?
assert_exit_code 0 "$RC" "claude --print exits 0"

# --- copy what the run left, before anything can remove the project ----------
RECORD_FILE="$(find "${PROJECT_DIR}/docs/plan" -maxdepth 1 -name '*.investigation.md' 2>/dev/null | head -1)"
TRD_FILE=""
if [[ -n "$RECORD_FILE" ]]; then
    TRD_FILE="${PROJECT_DIR}/docs/TRD/$(basename "$RECORD_FILE" .investigation.md).md"
    cp "$RECORD_FILE" "$EVIDENCE_DIR/"
fi
[[ -f "$TRD_FILE" ]] && cp "$TRD_FILE" "${EVIDENCE_DIR}/trd.md"
STATE_FILE="$(find "${PROJECT_DIR}/.trd-state" -name implement.json 2>/dev/null | head -1)"
if [[ -n "$STATE_FILE" ]]; then
    cp "$STATE_FILE" "${EVIDENCE_DIR}/implement.json"
    echo "  [run] audit.return: $(jq -r '.audit.return // "none"' "$STATE_FILE")"
    echo "  [run] checkpoints: $(jq -r '.checkpoints // [] | length' "$STATE_FILE")"
fi
git -C "$PROJECT_DIR" log --format='%h %B' >"${EVIDENCE_DIR}/git-log.txt"

# Tokens, subagents included: token-usage.js has no project filter, so give it a root that
# holds only this project's transcript folder.
TRANSCRIPTS="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/$(printf '%s' "$PROJECT_DIR" | sed 's/[^A-Za-z0-9]/-/g')"
USAGE_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/plan-refine-usage.XXXXXX")"
ln -s "$TRANSCRIPTS" "${USAGE_ROOT}/$(basename "$TRANSCRIPTS")"
node "${REPO_ROOT}/packages/core/scripts/token-usage.js" --root "$USAGE_ROOT" --days 2 --by agent --json \
    >"${EVIDENCE_DIR}/tokens.json" 2>&1
rm -rf "${USAGE_ROOT:?}" # holds only the link; the transcripts stay
echo "  [run] transcripts: $TRANSCRIPTS"

# --- the verdict --------------------------------------------------------------
if [[ ! -f "$TRD_FILE" || ! -f "$RECORD_FILE" ]]; then
    assert_fail_raw "the run left a TRD and its investigation record"
    smoke_finish
fi
# X-Error-Retry is the prompt's unusual requirement: the one a challenge pass might strike.
CHECK_ARGS=("$SESSION_FILE" "$TRD_FILE" "$RECORD_FILE")
if [[ "${PLANREFINE_STUCK:-0}" == "1" ]]; then
    CHECK_ARGS+=(--stuck --reason sessions)
    # status as well as diff: diff does not see a new, untracked file.
    [[ -z "$(git -C "$PROJECT_DIR" status --porcelain -- src)" ]] &&
        git -C "$PROJECT_DIR" diff --quiet "$FIXTURE_HEAD" -- src
    assert_exit_code 0 $? "no implementation committed or left in src/"
    git -C "$PROJECT_DIR" rev-parse HEAD | grep -qx "$FIXTURE_HEAD"
    assert_exit_code 0 $? "no commit made"
else
    CHECK_ARGS+=(--keep X-Error-Retry)
fi
[[ "${PLANREFINE_CONTROL:-0}" == "1" ]] && CHECK_ARGS+=(--control)
VERDICT="$(node "${SMOKE_DIR}/check-plan-refine.js" "${CHECK_ARGS[@]}")"
CHECK_RC=$?
printf '%s\n' "$VERDICT" | tee "${EVIDENCE_DIR}/verdict.json"
assert_exit_code 0 "$CHECK_RC" "check-plan-refine passes"

smoke_finish
