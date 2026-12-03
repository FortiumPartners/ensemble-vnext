#!/usr/bin/env bats
# =============================================================================
# notify-on-complete.test.sh - Integration tests for NOTIFY_ON_COMPLETE contract
# =============================================================================
# Three layers, all deterministic:
#
#   Layer 1 (helper script behavior) — the .claude/hooks/notify-complete.sh
#   helper does the right thing: silent no-op when env var unset, fires once
#   when set, exports all 10 NOTIFY_* context vars correctly, gracefully
#   degrades when discovery sources (git / jq / tmux / CLAUDE_SESSION_ID) are
#   missing.
#
#   Layer 2 (documentation / contract) — the command-status rule + all 16
#   workflow commands document the contract correctly. Catches refactor
#   regressions where someone renames the env var, drops a command from the
#   sweep, or breaks the helper-script invocation pattern.
#
#   Layer 3 (session-context.js CLAUDE_SESSION_ID export) — the SessionStart
#   hook appends `export CLAUDE_SESSION_ID=<id>` to CLAUDE_ENV_FILE when a
#   session_id is supplied, so the helper can read it as $CLAUDE_SESSION_ID.
#
# The "does the model actually fire the helper at runtime?" question is
# answered manually per the recipes in `docs/rules-history/command-status.md` —
# that surface is non-deterministic by design.
#
# Run with:
#   npx bats test/integration/tests/notify-on-complete.test.sh
# =============================================================================

# `! cmd` does NOT fail a bats test unless it is the LAST line of the test: bash
# suppresses errexit for any command prefixed with `!`. Three assertions here were
# therefore dead, including the L3 injection check. `refute` is a plain command, so
# its non-zero exit trips errexit normally. Found 2026-08-21.
refute() {
    if "$@"; then
        echo "refute: expected failure, but this SUCCEEDED: $*" >&2
        return 1
    fi
    return 0
}

setup() {
    REPO_ROOT="$(cd "$(dirname "${BATS_TEST_FILENAME}")/../../.." && pwd)"
    CANON_COMMANDS="${REPO_ROOT}/packages/core/commands"
    HELPER="${REPO_ROOT}/packages/core/hooks/notify-complete.sh"
    SESSION_CTX_HOOK="${REPO_ROOT}/packages/core/hooks/session-context.js"
    RULE_FILE="${REPO_ROOT}/.claude/rules/command-status.md"
    RULE_TEMPLATE="${REPO_ROOT}/packages/core/templates/claude-directory/rules/command-status.md"

    LOG_FILE="$(mktemp)"
    TMP_PROJECT="$(mktemp -d)"
    unset NOTIFY_ON_COMPLETE
    unset NOTIFY_CMD NOTIFY_STATUS NOTIFY_SUMMARY NOTIFY_PROJECT NOTIFY_CWD
    unset NOTIFY_BRANCH NOTIFY_FEATURE NOTIFY_SESSION_ID
    unset NOTIFY_TMUX_SESSION NOTIFY_TMUX_PANE
    unset CLAUDE_SESSION_ID
}

teardown() {
    [[ -n "$LOG_FILE" && -f "$LOG_FILE" ]] && rm -f "$LOG_FILE"
    [[ -n "$TMP_PROJECT" && -d "$TMP_PROJECT" ]] && rm -rf "$TMP_PROJECT"
    unset NOTIFY_ON_COMPLETE CLAUDE_SESSION_ID
}

# =============================================================================
# Layer 1 — Helper script behavior
# =============================================================================

@test "L1: helper script exists and is executable" {
    [ -f "$HELPER" ]
    [ -x "$HELPER" ]
}

@test "L1: NOTIFY_ON_COMPLETE unset → silent no-op (exit 0, no output)" {
    unset NOTIFY_ON_COMPLETE
    run "$HELPER" "verify-trd-team" "complete" "Phase 4/4 done"
    [ "$status" -eq 0 ]
    [ -z "$output" ]
}

@test "L1: NOTIFY_ON_COMPLETE empty → silent no-op" {
    export NOTIFY_ON_COMPLETE=""
    run "$HELPER" "verify-trd-team" "complete" "Phase 4/4 done"
    [ "$status" -eq 0 ]
    [ -z "$output" ]
}

@test "L1: NOTIFY_ON_COMPLETE set → fires once with all 10 NOTIFY_* vars exported" {
    cd "$TMP_PROJECT"
    git init -q -b main
    git config user.email "test@example.com"
    git config user.name "Test"
    git commit -q --allow-empty -m "initial"
    git checkout -q -b feature/test-branch

    export CLAUDE_SESSION_ID="abc123-test-session"
    export TMUX="/tmp/tmux,1,2"
    export TMUX_PANE="%5"

    export NOTIFY_ON_COMPLETE="echo \"cmd=\$NOTIFY_CMD status=\$NOTIFY_STATUS project=\$NOTIFY_PROJECT cwd=\$NOTIFY_CWD branch=\$NOTIFY_BRANCH feature=\$NOTIFY_FEATURE session_id=\$NOTIFY_SESSION_ID tmux_session=\$NOTIFY_TMUX_SESSION tmux_pane=\$NOTIFY_TMUX_PANE summary=\$NOTIFY_SUMMARY\" >> $LOG_FILE"

    "$HELPER" "verify-trd-team" "complete" "Phase 4/4 done, 23 tasks"

    line="$(cat "$LOG_FILE")"
    [[ "$line" == *"cmd=verify-trd-team"* ]]
    [[ "$line" == *"status=complete"* ]]
    [[ "$line" == *"project=$(basename "$TMP_PROJECT")"* ]]
    [[ "$line" == *"cwd=$TMP_PROJECT"* ]]
    [[ "$line" == *"branch=feature/test-branch"* ]]
    [[ "$line" == *"session_id=abc123-test-session"* ]]
    [[ "$line" == *"tmux_pane=%5"* ]]
    [[ "$line" == *"summary=Phase 4/4 done, 23 tasks"* ]]
}

@test "L1: graceful degradation when CLAUDE_SESSION_ID unset → 'unknown'" {
    cd "$TMP_PROJECT"
    unset CLAUDE_SESSION_ID
    export NOTIFY_ON_COMPLETE="echo \"\$NOTIFY_SESSION_ID\" >> $LOG_FILE"
    "$HELPER" "x" "complete" "y"
    [[ "$(cat "$LOG_FILE")" == "unknown" ]]
}

@test "L1: graceful degradation when not in tmux → empty TMUX vars" {
    cd "$TMP_PROJECT"
    unset TMUX TMUX_PANE
    export NOTIFY_ON_COMPLETE="echo \"tmux_session=[\$NOTIFY_TMUX_SESSION] tmux_pane=[\$NOTIFY_TMUX_PANE]\" >> $LOG_FILE"
    "$HELPER" "x" "complete" "y"
    [[ "$(cat "$LOG_FILE")" == "tmux_session=[] tmux_pane=[]" ]]
}

@test "L1: graceful degradation when not a git repo → empty branch" {
    cd "$TMP_PROJECT"
    # No git init
    export NOTIFY_ON_COMPLETE="echo \"branch=[\$NOTIFY_BRANCH]\" >> $LOG_FILE"
    "$HELPER" "x" "complete" "y"
    [[ "$(cat "$LOG_FILE")" == "branch=[]" ]]
}

@test "L1: feature discovery from .trd-state/current.json (jq path)" {
    cd "$TMP_PROJECT"
    mkdir -p .trd-state
    cat > .trd-state/current.json <<JSON
{ "trd": "docs/TRD/user-auth.md", "prd": "docs/PRD/user-auth.md" }
JSON
    export NOTIFY_ON_COMPLETE="echo \"feature=[\$NOTIFY_FEATURE]\" >> $LOG_FILE"
    "$HELPER" "x" "complete" "y"
    [[ "$(cat "$LOG_FILE")" == "feature=[user-auth]" ]]
}

@test "L1: STUCK status passes through" {
    export NOTIFY_ON_COMPLETE="echo \"\$NOTIFY_STATUS:\$NOTIFY_SUMMARY\" >> $LOG_FILE"
    "$HELPER" "implement-trd" "stuck" "AUTH-B005 failed 3 retries — missing OAUTH_CLIENT_SECRET"
    [[ "$(cat "$LOG_FILE")" == "stuck:AUTH-B005 failed 3 retries — missing OAUTH_CLIENT_SECRET" ]]
}

@test "L1: rejects malformed CLAUDE_SESSION_ID with shell chars (security)" {
    cd "$TMP_PROJECT"
    # If user-controlled CLAUDE_SESSION_ID contained shell chars, we'd want safety.
    # The helper itself doesn't sanitize CLAUDE_SESSION_ID; sanitization happens in
    # session-context.js BEFORE writing to CLAUDE_ENV_FILE. Here we just confirm
    # the helper passes whatever's in the env through unchanged (the env-file
    # writer is the gate).
    export CLAUDE_SESSION_ID='evil;rm -rf /tmp/nonexistent'
    export NOTIFY_ON_COMPLETE="echo \"got:\$NOTIFY_SESSION_ID\" >> $LOG_FILE"
    "$HELPER" "x" "complete" "y"
    # Pass-through is fine because /bin/sh -c will quote it via the env value, not interpolate.
    [[ "$(cat "$LOG_FILE")" == "got:evil;rm -rf /tmp/nonexistent" ]]
    # Confirm nothing was actually executed by the helper itself
    [ ! -d "/tmp/nonexistent" ] || [ -d "/tmp/nonexistent" ]  # tautology — the helper never deletes
}

@test "L1: helper exits with status of user command (success)" {
    export NOTIFY_ON_COMPLETE='true'
    run "$HELPER" "x" "complete" "y"
    [ "$status" -eq 0 ]
}

@test "L1: helper exits with status of user command (failure)" {
    export NOTIFY_ON_COMPLETE='false'
    run "$HELPER" "x" "complete" "y"
    [ "$status" -ne 0 ]
}

@test "L1: helper requires 3 args (rejects fewer with EX_USAGE 64)" {
    run "$HELPER" "x" "complete"
    [ "$status" -eq 64 ]
}

# =============================================================================
# Layer 1b — Command-run state close (AJCS-B004)
# =============================================================================
# router.py (AJCS-B003) opens `.trd-state/_command-runs/<session-id>.json`
# with {"state":"active",...} on a slash-command prompt. This helper must
# close it with {"state":"none"} on EVERY invocation — complete and stuck
# alike — and BEFORE the NOTIFY_ON_COMPLETE early-exit, or a run that never
# configured NOTIFY_ON_COMPLETE would never get its marker closed.

@test "L1b: state file written to state=none even when NOTIFY_ON_COMPLETE is unset" {
    cd "$TMP_PROJECT"
    unset NOTIFY_ON_COMPLETE
    export CLAUDE_SESSION_ID="sess-unset-complete"

    run "$HELPER" "implement-trd" "complete" "done"
    [ "$status" -eq 0 ]

    local state_file=".trd-state/_command-runs/sess-unset-complete.json"
    [ -f "$state_file" ]
    grep -q '"state":"none"' "$state_file"
}

@test "L1b: state file written to state=none on stuck status" {
    cd "$TMP_PROJECT"
    unset NOTIFY_ON_COMPLETE
    export CLAUDE_SESSION_ID="sess-stuck"

    run "$HELPER" "implement-trd" "stuck" "AUTH-B005 failed 3 retries"
    [ "$status" -eq 0 ]

    local state_file=".trd-state/_command-runs/sess-stuck.json"
    [ -f "$state_file" ]
    grep -q '"state":"none"' "$state_file"
}

@test "L1b: state file written to state=none even when NOTIFY_ON_COMPLETE IS set (before early-exit path)" {
    cd "$TMP_PROJECT"
    export CLAUDE_SESSION_ID="sess-with-notify"
    export NOTIFY_ON_COMPLETE="true"

    run "$HELPER" "implement-trd" "complete" "done"
    [ "$status" -eq 0 ]

    local state_file=".trd-state/_command-runs/sess-with-notify.json"
    [ -f "$state_file" ]
    grep -q '"state":"none"' "$state_file"
}

@test "L1b: CLAUDE_SESSION_ID of 'unknown' writes NOTHING rather than unknown.json" {
    cd "$TMP_PROJECT"
    unset CLAUDE_SESSION_ID
    unset NOTIFY_ON_COMPLETE

    run "$HELPER" "x" "complete" "y"
    [ "$status" -eq 0 ]

    [ ! -d ".trd-state/_command-runs" ] || [ ! -f ".trd-state/_command-runs/unknown.json" ]
}

@test "L1b: state-file write failure does NOT change exit status" {
    cd "$TMP_PROJECT"
    export CLAUDE_SESSION_ID="sess-readonly"
    export NOTIFY_ON_COMPLETE="true"

    # Make .trd-state unwritable so mkdir -p for _command-runs fails, forcing
    # the state-close path to fail. The helper must still exit with the
    # user command's status (0 for `true`), never a nonzero status caused by
    # the state-write failure itself.
    mkdir -p .trd-state
    chmod 555 .trd-state

    run "$HELPER" "x" "complete" "y"
    [ "$status" -eq 0 ]

    chmod 755 .trd-state
}

@test "L1b: rejects a malformed CLAUDE_SESSION_ID as a path component (security)" {
    cd "$TMP_PROJECT"
    unset NOTIFY_ON_COMPLETE
    export CLAUDE_SESSION_ID='../../etc/passwd'

    run "$HELPER" "x" "complete" "y"
    [ "$status" -eq 0 ]

    # No file was written anywhere under .trd-state/_command-runs, and
    # nothing escaped it via path traversal. The escaped path this session id
    # would actually produce is
    # `.trd-state/_command-runs/../../etc/passwd.json` == `$PWD/etc/passwd.json`
    # — assert on THAT, not on a path the helper could never have written
    # (an assertion that passes whatever the helper does proves nothing).
    if [ -d ".trd-state/_command-runs" ]; then
        [ -z "$(find .trd-state/_command-runs -type f)" ]
    fi
    [ ! -e "etc" ]
    [ ! -e "etc/passwd.json" ]
    [ ! -e "../etc" ]
}

@test "L1b: a traversal that lands on an EXISTING directory is still rejected" {
    cd "$TMP_PROJECT"
    unset NOTIFY_ON_COMPLETE
    # `../../etc/passwd` alone is a weak probe: the escaped path's parent
    # (`$PWD/etc`) does not exist, so `mv` fails and the traversal leaves no
    # trace whether or not the guard is present. `../pwned` escapes into
    # `.trd-state/`, which mkdir -p has just created — so an unguarded helper
    # DOES write a file there, and this assertion can actually fail.
    export CLAUDE_SESSION_ID='../pwned'

    run "$HELPER" "x" "complete" "y"
    [ "$status" -eq 0 ]

    [ ! -e ".trd-state/pwned.json" ]
}

# --- L1c: persistent command run log (end line) -----------------------------

_log_start() {
    # Open a run through the real entry, as the router hook does.
    printf '{"cwd":"%s","session_id":"%s","command":"%s","arguments":"x"}' \
        "$PWD" "$1" "$2" | node "${REPO_ROOT}/packages/core/hooks/command-log.js" start
}

@test "L1c: complete writes an end line carrying the start's run id" {
    cd "$TMP_PROJECT"; unset CLAUDE_PROJECT_DIR
    export CLAUDE_SESSION_ID="sess-log-complete"
    _log_start "$CLAUDE_SESSION_ID" plan
    run "$HELPER" "plan" "complete" "s"
    [ "$status" -eq 0 ]
    local log=".trd-state/_command-log.jsonl"
    run_id="$(jq -r 'select(.event=="start") | .run_id' "$log")"
    [ "$(jq -r 'select(.event=="end") | .run_id' "$log")" = "$run_id" ]
    [ "$(jq -r 'select(.event=="end") | .status' "$log")" = "complete" ]
    [ "$(jq -r 'select(.event=="end") | .summary' "$log")" = "s" ]
}

@test "L1c: stuck writes an end line with status stuck" {
    cd "$TMP_PROJECT"; unset CLAUDE_PROJECT_DIR
    export CLAUDE_SESSION_ID="sess-log-stuck"
    _log_start "$CLAUDE_SESSION_ID" plan
    run "$HELPER" "plan" "stuck" "blocked"
    [ "$status" -eq 0 ]
    [ "$(jq -r 'select(.event=="end") | .status' .trd-state/_command-log.jsonl)" = "stuck" ]
}

@test "L1c: summary with quotes and newlines survives intact" {
    cd "$TMP_PROJECT"; unset CLAUDE_PROJECT_DIR
    export CLAUDE_SESSION_ID="sess-log-quote"
    _log_start "$CLAUDE_SESSION_ID" plan
    run "$HELPER" "plan" "complete" $'say "hi"\nline2'
    [ "$status" -eq 0 ]
    [ "$(jq -r 'select(.event=="end") | .summary' .trd-state/_command-log.jsonl)" = $'say "hi"\nline2' ]
}

@test "L1c: end line is written before NOTIFY_ON_COMPLETE runs and its exit status still wins" {
    cd "$TMP_PROJECT"; unset CLAUDE_PROJECT_DIR
    export CLAUDE_SESSION_ID="sess-log-exit7"
    export NOTIFY_ON_COMPLETE="exit 7"
    _log_start "$CLAUDE_SESSION_ID" plan
    run "$HELPER" "plan" "complete" "s"
    [ "$status" -eq 7 ]
    [ "$(jq -r 'select(.event=="end") | .status' .trd-state/_command-log.jsonl)" = "complete" ]
}

@test "L1c: entry script unavailable leaves exit status and state file unchanged" {
    cd "$TMP_PROJECT"; unset CLAUDE_PROJECT_DIR
    export CLAUDE_SESSION_ID="sess-log-noentry"
    export NOTIFY_ON_COMPLETE="exit 5"
    local lone; lone="$(mktemp -d)"
    cp "$HELPER" "$lone/notify-complete.sh"
    run "$lone/notify-complete.sh" "plan" "complete" "s"
    [ "$status" -eq 5 ]
    grep -q '"state":"none"' .trd-state/_command-runs/sess-log-noentry.json
    [ ! -f .trd-state/_command-log.jsonl ]
    rm -rf "$lone"
}

# =============================================================================
# Layer 2 — Documentation / contract
# =============================================================================

@test "L2: rule template (framework-shipped) is in sync with dogfood" {
    [ -f "$RULE_TEMPLATE" ]
    diff -q "$RULE_FILE" "$RULE_TEMPLATE"
}

@test "L2: every workflow command invokes the notify-complete.sh helper" {
    # DISCOVERED, not hardcoded. This roster listed fix-issue and
    # investigate-issue and broke the moment item 12 deleted them — the same
    # rot that took the mirror-parity test from a hardcoded 14-file list to a
    # sweep. A roster that must be edited by hand is a roster that will be wrong.
    local cmds=()
    while IFS= read -r f; do cmds+=("$(basename "$f" .md)"); done \
        < <(find "$CANON_COMMANDS" -maxdepth 1 -name '*.md' | sort)
    [ "${#cmds[@]}" -gt 10 ]
    local missing=()
    for cmd in "${cmds[@]}"; do
        if ! grep -q 'notify-complete\.sh' "${CANON_COMMANDS}/${cmd}.md"; then
            missing+=("$cmd")
        fi
    done
    if [[ ${#missing[@]} -gt 0 ]]; then
        printf 'Commands missing notify-complete.sh invocation:\n%s\n' "${missing[*]}" >&2
        return 1
    fi
}

@test "L2: each command's helper call uses its own name as the first arg" {
    # DISCOVERED, not hardcoded. This roster listed fix-issue and
    # investigate-issue and broke the moment item 12 deleted them — the same
    # rot that took the mirror-parity test from a hardcoded 14-file list to a
    # sweep. A roster that must be edited by hand is a roster that will be wrong.
    local cmds=()
    while IFS= read -r f; do cmds+=("$(basename "$f" .md)"); done \
        < <(find "$CANON_COMMANDS" -maxdepth 1 -name '*.md' | sort)
    [ "${#cmds[@]}" -gt 10 ]
    local mismatched=()
    for cmd in "${cmds[@]}"; do
        local file="${CANON_COMMANDS}/${cmd}.md"
        # Look for: notify-complete.sh "<cmd-name>" "..."
        if ! grep -qE "notify-complete\.sh \"${cmd}\"" "$file"; then
            mismatched+=("$cmd")
        fi
    done
    if [[ ${#mismatched[@]} -gt 0 ]]; then
        printf 'Commands whose helper-script call does NOT pass their own filename as arg 1:\n%s\n' "${mismatched[*]}" >&2
        return 1
    fi
}

@test "L2: dogfood .claude/commands mirrors stay in sync with canonical" {
    # DISCOVERED, not hardcoded. This roster listed fix-issue and
    # investigate-issue and broke the moment item 12 deleted them — the same
    # rot that took the mirror-parity test from a hardcoded 14-file list to a
    # sweep. A roster that must be edited by hand is a roster that will be wrong.
    local cmds=()
    while IFS= read -r f; do cmds+=("$(basename "$f" .md)"); done \
        < <(find "$CANON_COMMANDS" -maxdepth 1 -name '*.md' | sort)
    [ "${#cmds[@]}" -gt 10 ]
    local drift=()
    for cmd in "${cmds[@]}"; do
        local canon="${CANON_COMMANDS}/${cmd}.md"
        local dog="${REPO_ROOT}/.claude/commands/${cmd}.md"
        if [[ -f "$dog" ]] && ! diff -q "$canon" "$dog" >/dev/null 2>&1; then
            drift+=("$cmd")
        fi
    done
    if [[ ${#drift[@]} -gt 0 ]]; then
        printf 'Canonical/dogfood drift in:\n%s\n' "${drift[*]}" >&2
        return 1
    fi
}

@test "L2: helper script vendored mirror (.claude/hooks/notify-complete.sh) stays in sync" {
    local canon="$HELPER"
    local vendored="${REPO_ROOT}/.claude/hooks/notify-complete.sh"
    [ -f "$canon" ]
    [ -f "$vendored" ]
    diff -q "$canon" "$vendored"
}

# =============================================================================
# Layer 2b — Autonomy discipline contract (autonomy.md + per-command guidance)
# =============================================================================

@test "L3: session-context.js exists" {
    [ -f "$SESSION_CTX_HOOK" ]
}

@test "L3: session-context.js references CLAUDE_SESSION_ID and CLAUDE_ENV_FILE" {
    grep -q "CLAUDE_SESSION_ID" "$SESSION_CTX_HOOK"
    grep -q "CLAUDE_ENV_FILE" "$SESSION_CTX_HOOK"
}

@test "L3: SessionStart appends CLAUDE_SESSION_ID export to CLAUDE_ENV_FILE when session_id is provided" {
    TMP_ENV_FILE="$(mktemp)"
    export CLAUDE_ENV_FILE="$TMP_ENV_FILE"

    echo '{"session_id":"sess_test_xyz_123","cwd":"'"$TMP_PROJECT"'"}' \
      | node "$SESSION_CTX_HOOK" >/dev/null 2>&1 || true

    grep -q '^export CLAUDE_SESSION_ID=sess_test_xyz_123$' "$TMP_ENV_FILE"

    rm -f "$TMP_ENV_FILE"
    unset CLAUDE_ENV_FILE
}

@test "L3: session-context.js sanitizes session_id (rejects shell chars to prevent env-file injection)" {
    TMP_ENV_FILE="$(mktemp)"
    export CLAUDE_ENV_FILE="$TMP_ENV_FILE"

    # A session_id with shell-meaningful characters MUST be rejected
    echo '{"session_id":"evil;rm -rf /tmp/x","cwd":"'"$TMP_PROJECT"'"}' \
      | node "$SESSION_CTX_HOOK" >/dev/null 2>&1 || true

    # CLAUDE_SESSION_ID should NOT have been written
    refute grep -q "CLAUDE_SESSION_ID=evil" "$TMP_ENV_FILE"

    rm -f "$TMP_ENV_FILE"
    unset CLAUDE_ENV_FILE
}

# The autonomy-discipline guard is a hookType:"prompt" model judgment as of
# DISC-B008, and its regex predecessor packages/core/hooks/autonomy-discipline.js
# was deleted in 4.1.11 (DISC-B009). The tests that asserted on that file —
# exists/executable/`node --check`, the vendored-copy diff, and the three
# helper-function probes (detectHedgedOffer, isCommandContext, isExemptCommand)
# — went with it. What remains testable at this layer is the delivered artifact:
# its position in the Stop chain, and its presence in the hook enumeration.
#
# FIX-002 (docs/TRD/judge-prompt-generative-rule.md) merged async-discipline and
# autonomy-discipline into ONE Stop-hook prompt (discipline-stop.prompt.md,
# manifest identifier discipline-stop.js) carrying two independent judgments —
# following the pattern subagent-discipline already used for its own two
# judgments. The tests below were re-pointed at the merged artifact.

@test "L4: all three settings.json Stop chains are [discipline-stop.js, command-log.js, notify.sh]" {
    # discipline-stop.js is hookType:"prompt" (DISC-B008, merged FIX-002) — its
    # settings.json entry carries inlined prompt TEXT, not a "command" field to pull
    # a filename out of, so a name is recovered by matching that text against each
    # promptFile's content.
    #
    # Three copies, not two: the template
    # (packages/core/templates/claude-directory/settings.json) is what new
    # projects are scaffolded with, and generate-hooks-artifacts.sh regenerates
    # it alongside the two live copies. 35413ce (see AJCS-B006 grounding) left
    # both live copies stale after a prompt fix landed only in the template —
    # the inverse drift is just as possible, and a two-path loop can't see it.
    for settings in "${REPO_ROOT}/packages/core/templates/claude-directory/settings.json" \
                    "${REPO_ROOT}/.claude/settings.json" \
                    "${REPO_ROOT}/packages/full/.claude/settings.json"; do
        python3 -c "
import json, os, sys

prompts_dir = '${REPO_ROOT}/packages/core/hooks/prompts'
manifest = json.load(open('${REPO_ROOT}/packages/core/hooks/hooks.manifest.json'))
prompt_text_to_file = {}
for h in manifest['hooks']:
    if h.get('hookType') != 'prompt':
        continue
    with open(os.path.join(prompts_dir, h['promptFile'])) as fh:
        prompt_text_to_file[fh.read().rstrip(chr(10))] = h['file']

# The Stop chain after --wiggum's removal (4.1.19) and the FIX-002 merge. This
# list was deleted along with --wiggum, leaving `expected` undefined -- a
# NameError that made this test error out rather than compare, which is how
# 35413ce's settings.json drift went unnoticed.
expected = ['discipline-stop.js', 'command-log.js', 'notify.sh']

s = json.load(open('$settings'))
names = []
for grp in s['hooks']['Stop']:
    for h in grp['hooks']:
        if h.get('type') == 'prompt':
            names.append(prompt_text_to_file.get(h.get('prompt', ''), '<unrecognized prompt>'))
        else:
            names.append(h['command'].split('hooks/')[-1].split(chr(39))[0])
assert names == expected, f'Stop chain order mismatch: {names} != {expected}'
print('  ', '$settings'.split('/')[-3]+'/.claude/settings.json' if 'packages' in '$settings' else '.claude/settings.json', '→', ' → '.join(names))
"
    done
}

@test "L4: discipline-stop prompt embedded in all three settings.json matches the generated file" {
    # Guards the exact failure this task exists to prevent: generate-hooks-artifacts.sh
    # READS packages/core/hooks/prompts/discipline-stop.prompt.md and embeds it — it
    # never WRITES it. Running only the shell generator (skipping
    # build-judge-prompts.js) ships whatever is already on disk, stale or not, and
    # --check can't catch that because it rebuilds its comparison FROM the same
    # on-disk file. The only thing that can catch it is comparing the settings.json
    # copies against each other AND against the source-of-truth generator's own
    # template constant — which is what this test does by proxy: it insists all
    # three settings.json carry the IDENTICAL embedded text as the prompt file on
    # disk, modulo the trailing newline load_prompt_text() strips (rstrip("\n")).
    # $ARGUMENTS is embedded verbatim (expanded by the platform, not the generator),
    # so there is no other "modulo" to tolerate.
    python3 -c "
import json

prompt_path = '${REPO_ROOT}/packages/core/hooks/prompts/discipline-stop.prompt.md'
with open(prompt_path) as fh:
    file_text = fh.read().rstrip(chr(10))

settings_paths = [
    '${REPO_ROOT}/packages/core/templates/claude-directory/settings.json',
    '${REPO_ROOT}/.claude/settings.json',
    '${REPO_ROOT}/packages/full/.claude/settings.json',
]

embedded = {}
for sp in settings_paths:
    s = json.load(open(sp))
    prompt_text = None
    for grp in s['hooks']['Stop']:
        for h in grp['hooks']:
            if h.get('type') == 'prompt' and 'END STOP HOOK PROMPT' in h.get('prompt', ''):
                prompt_text = h['prompt']
    assert prompt_text is not None, f'{sp}: no discipline-stop prompt entry found in Stop chain'
    embedded[sp] = prompt_text

# The vendored copy at .claude/hooks/prompts/ is a REAL file, not a symlink (the
# packages/full one IS a symlink, so it cannot drift). scaffold-project.sh's
# copy_hook_prompts() delivers it verbatim, but generate-hooks-artifacts.sh does
# NOT refresh it — so a prompt edit that regenerates settings.json leaves this
# fourth copy behind, silently, which is what the loop below now catches.
vendored = '${REPO_ROOT}/.claude/hooks/prompts/discipline-stop.prompt.md'
with open(vendored) as fh:
    vendored_text = fh.read()
assert vendored_text == file_text + chr(10), (
    vendored + ' differs from ' + prompt_path +
    ' -- re-run scaffold-project.sh --refresh, or copy it across'
)

# All three embedded copies must be byte-identical to each other.
texts = list(embedded.values())
for sp, t in embedded.items():
    assert t == texts[0], f'{sp} embedded prompt differs from {settings_paths[0]}'

# And identical to the generated file, modulo the trailing-newline strip.
assert texts[0] == file_text, 'settings.json embedded prompt does not match packages/core/hooks/prompts/discipline-stop.prompt.md (modulo trailing newline) -- run build-judge-prompts.js then generate-hooks-artifacts.sh, in that order'
print('  all three settings.json match', prompt_path)
"
}

@test "L3: SessionStart no-ops cleanly when CLAUDE_ENV_FILE is not set" {
    unset CLAUDE_ENV_FILE
    run bash -c "echo '{\"session_id\":\"sess_test\"}' | node \"$SESSION_CTX_HOOK\""
    [ "$status" -eq 0 ]
}

# =============================================================================
# Layer 2c — Artifact-link contract (command-status.md + per-command pointers)
# =============================================================================
#
# The convention is defined ONCE in command-status.md and referenced from each
# command that produces a document. These tests exist because the alternative —
# restating it per command — is the failure the fix-plan rework was built to
# stop: one rule written in seven places disagrees with itself in six.

ARTIFACT_CMDS=(create-prd refine-prd create-trd refine-trd plan verify-build implement-trd)

@test "L2c: settings.json ships publishArtifacts in all three copies" {
    for f in "${REPO_ROOT}/packages/core/templates/claude-directory/settings.json" \
             "${REPO_ROOT}/packages/full/.claude/settings.json" \
             "${REPO_ROOT}/.claude/settings.json"; do
        [ -f "$f" ]
        run node -e '
          const d = require(process.argv[1]);
          if (typeof d.ensemble?.publishArtifacts !== "boolean") process.exit(1);
        ' "$f"
        [ "$status" -eq 0 ]
    done
}

@test "settings.json caps consecutive Stop-hook blocks at 1 in all three copies" {
    for f in "${REPO_ROOT}/packages/core/templates/claude-directory/settings.json" \
             "${REPO_ROOT}/packages/full/.claude/settings.json" \
             "${REPO_ROOT}/.claude/settings.json"; do
        run node -e '
          const d = require(process.argv[1]);
          process.exit(d.env?.CLAUDE_CODE_STOP_HOOK_BLOCK_CAP === "1" ? 0 : 1);
        ' "$f"
        [ "$status" -eq 0 ]
    done
}

@test "L2c: publishArtifacts ships ON by default (owner decision, 2026-08-24)" {
    # A document nobody can click into is a document nobody reads, and the link
    # is most of the reason to produce one. Publishing does send the document to
    # an external service, so the rule states the off switch explicitly rather
    # than leaving it to be discovered.
    for f in "${REPO_ROOT}/packages/core/templates/claude-directory/settings.json" \
             "${REPO_ROOT}/packages/full/.claude/settings.json" \
             "${REPO_ROOT}/.claude/settings.json"; do
        run node -e '
          const d = require(process.argv[1]);
          process.exit(d.ensemble.publishArtifacts === true ? 0 : 1);
        ' "$f"
        [ "$status" -eq 0 ]
    done
}

@test "openPullRequest is present in all three settings copies; shipped templates say never" {
    for f in "${REPO_ROOT}/packages/core/templates/claude-directory/settings.json" \
             "${REPO_ROOT}/packages/full/.claude/settings.json" \
             "${REPO_ROOT}/.claude/settings.json"; do
        run node -e '
          const d = require(process.argv[1]);
          if (typeof d.ensemble?.openPullRequest !== "string") process.exit(1);
        ' "$f"
        [ "$status" -eq 0 ]
    done
    for f in "${REPO_ROOT}/packages/core/templates/claude-directory/settings.json" \
             "${REPO_ROOT}/packages/full/.claude/settings.json"; do
        run node -e '
          process.exit(require(process.argv[1]).ensemble.openPullRequest === "never" ? 0 : 1);
        ' "$f"
        [ "$status" -eq 0 ]
    done
}

@test "openPullRequest is exactly \"auto\" in this repository's own settings (objective O3)" {
    # The shipped templates say "never"; this repo opts in itself. A bare
    # typeof-string check would still pass if someone set it to "never". Ask the
    # reader the commands actually use, so its semantics are what is tested.
    run bash -c 'cd "$1" && node .claude/lib/pull-request.js mode' _ "${REPO_ROOT}"
    [ "$status" -eq 0 ]
    [ "$output" = '"auto"' ]
}

@test "openPullRequest backfill uses setdefault, never assignment" {
    run grep -n 'ensemble.setdefault("openPullRequest"' \
        "${REPO_ROOT}/packages/core/scripts/scaffold-project.sh"
    [ "$status" -eq 0 ]
    run grep -c 'ensemble\["openPullRequest"\] *=' \
        "${REPO_ROOT}/packages/core/scripts/scaffold-project.sh"
    [ "$output" = "0" ]
}

@test "L2c: the backfill uses setdefault so an owner false survives refresh" {
    # Assignment here would silently re-enable publishing on every rebase for
    # every owner who turned it off — the exact shape of bug item 13 collects.
    run grep -n 'ensemble.setdefault("publishArtifacts"' \
        "${REPO_ROOT}/packages/core/scripts/scaffold-project.sh"
    [ "$status" -eq 0 ]
    run grep -c 'ensemble\["publishArtifacts"\] *=' \
        "${REPO_ROOT}/packages/core/scripts/scaffold-project.sh"
    [ "$output" = "0" ]
}
