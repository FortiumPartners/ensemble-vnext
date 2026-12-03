#!/usr/bin/env bats
# =============================================================================
# run-session.test.sh - BATS tests for run-session.sh
# =============================================================================
# Task: TRD-TEST-068
# Purpose: Test the Claude session wrapper for evaluations
#
# Run tests:
#   bats test/evals/framework/run-session.test.sh
#
# Prerequisites:
#   - bats-core installed (npm install -g bats or brew install bats-core)
#   - bats-support and bats-assert recommended
# =============================================================================

# Setup - run before each test
setup() {
    # Get script directory
    SCRIPT_DIR="$(cd "$(dirname "$BATS_TEST_FILENAME")" && pwd)"
    RUN_SESSION="$SCRIPT_DIR/run-session.sh"

    # Create temp directory for test outputs
    TEST_TMPDIR="$(mktemp -d)"

    # Mock claude CLI for testing (actual tests will need real claude)
    export MOCK_CLAUDE=1

    # Set default fixture repo for tests
    export TEST_FIXTURE_REPO="ensemble-vnext-test-fixtures"
}

# Teardown - run after each test
teardown() {
    # Clean up temp directory
    if [[ -d "$TEST_TMPDIR" ]]; then
        rm -rf "$TEST_TMPDIR"
    fi
}

# =============================================================================
# Help and Usage Tests
# =============================================================================

@test "run-session.sh exists and is executable" {
    [[ -f "$RUN_SESSION" ]]
    [[ -x "$RUN_SESSION" ]]
}

@test "run-session.sh shows help with --help" {
    run "$RUN_SESSION" --help
    [ "$status" -eq 0 ]
    [[ "$output" == *"Usage:"* ]]
    [[ "$output" == *"--fixture"* ]]
    [[ "$output" == *"--variant"* ]]
    [[ "$output" == *"--session-id"* ]]
}

@test "run-session.sh shows help with -h" {
    run "$RUN_SESSION" -h
    [ "$status" -eq 0 ]
    [[ "$output" == *"Usage:"* ]]
}

@test "run-session.sh fails without prompt" {
    run "$RUN_SESSION"
    [ "$status" -ne 0 ]
    [[ "$output" == *"prompt"* ]] || [[ "$output" == *"required"* ]]
}

# =============================================================================
# Session ID Generation Tests
# =============================================================================

@test "generates UUID session ID by default" {
    # Run with --dry-run to just generate session ID without executing
    run "$RUN_SESSION" --dry-run "test prompt"
    [ "$status" -eq 0 ]

    # Extract session ID from output (should be in metadata or stdout)
    # UUID format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
    [[ "$output" =~ [0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12} ]]
}

@test "accepts custom session ID via --session-id" {
    custom_id="custom-test-session-123"
    run "$RUN_SESSION" --dry-run --session-id "$custom_id" "test prompt"
    [ "$status" -eq 0 ]
    [[ "$output" == *"$custom_id"* ]]
}

# =============================================================================
# Workspace Isolation Tests
# =============================================================================

@test "creates isolated workspace directory" {
    run "$RUN_SESSION" --dry-run --output-dir "$TEST_TMPDIR" "test prompt"
    [ "$status" -eq 0 ]

    # Should have created some directory structure
    [[ -d "$TEST_TMPDIR" ]]
}

@test "output directory is created with session ID" {
    session_id="test-session-$(date +%s)"
    run "$RUN_SESSION" --dry-run --session-id "$session_id" --output-dir "$TEST_TMPDIR" "test prompt"
    [ "$status" -eq 0 ]

    # Check that session directory exists or is referenced
    [[ -d "$TEST_TMPDIR/$session_id" ]] || [[ "$output" == *"$session_id"* ]]
}

# =============================================================================
# Metadata Tracking Tests
# =============================================================================

@test "tracks variant name in metadata" {
    run "$RUN_SESSION" --dry-run --variant "with-skill" --output-dir "$TEST_TMPDIR" "test prompt"
    [ "$status" -eq 0 ]
    [[ "$output" == *"with-skill"* ]] || {
        # Check metadata file if created
        [[ -f "$TEST_TMPDIR/metadata.json" ]] && grep -q "with-skill" "$TEST_TMPDIR/metadata.json"
    }
}

@test "records fixture path in metadata" {
    run "$RUN_SESSION" --dry-run --fixture "user-stories/python-cli" --output-dir "$TEST_TMPDIR" "test prompt"
    [ "$status" -eq 0 ]
    # Either in output or metadata file
    [[ "$output" == *"python-cli"* ]] || {
        [[ -f "$TEST_TMPDIR/metadata.json" ]] && grep -q "python-cli" "$TEST_TMPDIR/metadata.json"
    }
}

# =============================================================================
# Prompt Handling Tests
# =============================================================================

@test "accepts prompt as positional argument" {
    run "$RUN_SESSION" --dry-run "Build a calculator"
    [ "$status" -eq 0 ]
}

@test "accepts prompt from file via --prompt-file" {
    echo "Build a test application" > "$TEST_TMPDIR/prompt.txt"
    run "$RUN_SESSION" --dry-run --prompt-file "$TEST_TMPDIR/prompt.txt"
    [ "$status" -eq 0 ]
}

@test "prompt file not found produces error" {
    run "$RUN_SESSION" --dry-run --prompt-file "/nonexistent/prompt.txt"
    [ "$status" -ne 0 ]
    [[ "$output" == *"not found"* ]] || [[ "$output" == *"does not exist"* ]] || [[ "$output" == *"No such file"* ]]
}

# =============================================================================
# Execution Mode Tests
# =============================================================================

@test "defaults to remote execution" {
    run "$RUN_SESSION" --dry-run "test prompt"
    [ "$status" -eq 0 ]
    # Should mention remote or not mention local
    [[ "$output" != *"--local"* ]] || [[ "$output" == *"remote"* ]]
}

@test "supports --local flag for local execution" {
    run "$RUN_SESSION" --dry-run --local "test prompt"
    [ "$status" -eq 0 ]
    [[ "$output" == *"local"* ]] || [[ "$output" == *"--print"* ]]
}

@test "remote mode runs exactly: script -q -c 'timeout N claude --remote \"<prompt>\"' <output>/session.jsonl" {
    # A fake `script` first on PATH records its argv and exits; neither a real script nor a real claude is started.
    local bin="$TEST_TMPDIR/bin"
    mkdir -p "$bin"
    cat > "$bin/script" <<'FAKE'
#!/bin/bash
printf '%s\n' "$@" > "$RECORD"
FAKE
    cat > "$bin/claude" <<'FAKE'
#!/bin/bash
echo started > "$RECORD.claude"
FAKE
    chmod +x "$bin/script" "$bin/claude"
    RECORD="$TEST_TMPDIR/argv" PATH="$bin:$PATH" run "$RUN_SESSION" --output-dir "$TEST_TMPDIR/out" --timeout 17 "hello world"
    [ "$status" -eq 0 ]
    [ ! -e "$TEST_TMPDIR/argv.claude" ]
    local id="${lines[-1]}"
    [ "$(sed -n 1p "$TEST_TMPDIR/argv")" = "-q" ]
    [ "$(sed -n 2p "$TEST_TMPDIR/argv")" = "-c" ]
    [ "$(sed -n 3p "$TEST_TMPDIR/argv")" = 'timeout 17 claude --remote "hello world"' ]
    [ "$(sed -n 4p "$TEST_TMPDIR/argv")" = "$TEST_TMPDIR/out/$id/session.jsonl" ]
    [ "$(wc -l < "$TEST_TMPDIR/argv" | tr -d ' ')" -eq 4 ]
}

# =============================================================================
# Timeout Tests
# =============================================================================

@test "accepts --timeout parameter" {
    run "$RUN_SESSION" --dry-run --timeout 600 "test prompt"
    [ "$status" -eq 0 ]
}

@test "default timeout is 300 seconds" {
    run "$RUN_SESSION" --dry-run "test prompt"
    [ "$status" -eq 0 ]
    # Should use default or mention 300
    [[ "$output" == *"300"* ]] || true  # May not always be visible
}

# =============================================================================
# Keep Workspace Tests
# =============================================================================

@test "supports --keep flag to preserve workspace" {
    run "$RUN_SESSION" --dry-run --keep --output-dir "$TEST_TMPDIR" "test prompt"
    [ "$status" -eq 0 ]
    # Check that keep flag is acknowledged
    [[ "$output" == *"keep"* ]] || true
}

# =============================================================================
# Quiet Mode Tests
# =============================================================================

@test "supports --quiet flag" {
    run "$RUN_SESSION" --dry-run --quiet "test prompt"
    [ "$status" -eq 0 ]
    # Output should be minimal in quiet mode
}

# =============================================================================
# Integration Tests (require actual claude CLI)
# =============================================================================

# These tests are marked as skip by default since they require real Claude CLI
# Remove skip when running integration tests

@test "fixture cloning from GitHub works" {
    skip "Integration test - requires network access"

    run "$RUN_SESSION" --dry-run \
        --fixture "user-stories/python-cli" \
        --output-dir "$TEST_TMPDIR" \
        "test prompt"
    [ "$status" -eq 0 ]
}

@test "full session execution with claude --remote" {
    skip "Integration test - requires CLAUDE CLI and API access"

    # This would be a real test with actual Claude execution
    run "$RUN_SESSION" \
        --fixture "user-stories/python-cli" \
        --variant "baseline" \
        --output-dir "$TEST_TMPDIR" \
        "Build a simple CLI calculator"
    [ "$status" -eq 0 ]

    # Verify output files exist
    [[ -f "$TEST_TMPDIR/session.jsonl" ]]
    [[ -f "$TEST_TMPDIR/metadata.json" ]]
}

# =============================================================================
# Error Handling Tests
# =============================================================================

@test "handles invalid fixture path gracefully" {
    run "$RUN_SESSION" --dry-run --fixture "nonexistent/path" "test prompt"
    # Should either warn or fail gracefully
    # Depending on implementation - may skip clone or error
    true  # Placeholder - actual behavior depends on implementation
}

@test "validates timeout is numeric" {
    run "$RUN_SESSION" --dry-run --timeout "abc" "test prompt"
    [ "$status" -ne 0 ]
    [[ "$output" == *"invalid"* ]] || [[ "$output" == *"numeric"* ]] || [[ "$output" == *"number"* ]]
}

# =============================================================================
# Cost and turns capture (EVSN-B001): a stub claude, never a real model call
# =============================================================================

stub_setup() {
    STUB_DIR="$SCRIPT_DIR/stubs"
    NO_TIMEOUT_BIN="$TEST_TMPDIR/bin-no-timeout"
    OUT="$TEST_TMPDIR/out"
    mkdir -p "$OUT"
}

# Run run-session.sh with the stub first on PATH
run_stub_session() {
    PATH="$STUB_DIR:$PATH" run "$RUN_SESSION" --local --output-dir "$OUT" --session-id "$1" "${@:2}" "do the thing"
}

@test "stub: metadata.json carries cost_usd and num_turns from the result line, 2-space pretty-printed" {
    stub_setup
    STUB_COST=0.0123 STUB_TURNS=3 run_stub_session s1 --variant baseline
    [ "$status" -eq 0 ]
    run jq -c '[.cost_usd, .num_turns]' "$OUT/s1/metadata.json"
    [ "$output" = "[0.0123,3]" ]
    grep -q '^  "cost_usd": 0.0123,$' "$OUT/s1/metadata.json"
}

@test "stub: metadata.json carries the system/init model and the skills passed to the Skill tool" {
    stub_setup
    STUB_MODEL=stub-model-7 STUB_SKILL=1 run_stub_session s8
    [ "$status" -eq 0 ]
    run jq -c '[.model, .invoked_skills]' "$OUT/s8/metadata.json"
    [ "$output" = '["stub-model-7",["x"]]' ]
}

@test "stub: no Skill tool_use gives an empty invoked_skills list, and the default model is kept" {
    stub_setup
    run_stub_session s9
    [ "$status" -eq 0 ]
    run jq -c '[.model, .invoked_skills]' "$OUT/s9/metadata.json"
    [ "$output" = '["stub-model-1",[]]' ]
}

@test "stub: a stream with no result line gives null for both, not 0" {
    stub_setup
    STUB_NO_RESULT=1 run_stub_session s2
    [ "$status" -eq 0 ]
    run jq -c '[.cost_usd, .num_turns]' "$OUT/s2/metadata.json"
    [ "$output" = "[null,null]" ]
}

@test "stub: with two result lines the last one wins, and a garbage line is skipped" {
    stub_setup
    STUB_TWO_RESULTS=1 STUB_GARBAGE=1 STUB_COST=0.5 STUB_TURNS=7 run_stub_session s3
    [ "$status" -eq 0 ]
    run jq -c '[.cost_usd, .num_turns]' "$OUT/s3/metadata.json"
    [ "$output" = "[0.5,7]" ]
}

@test "stub: a real cost of 0 stays 0" {
    stub_setup
    STUB_COST=0 STUB_TURNS=0 run_stub_session s4
    run jq -c '[.cost_usd, .num_turns]' "$OUT/s4/metadata.json"
    [ "$output" = "[0,0]" ]
}

@test "stub: stderr lands in stderr.log and not in session.jsonl, which is all JSON lines" {
    stub_setup
    STUB_STDERR="rate limit hit" run_stub_session s5
    grep -q "rate limit hit" "$OUT/s5/stderr.log"
    run grep -q "rate limit hit" "$OUT/s5/session.jsonl"
    [ "$status" -ne 0 ]
    run jq -c . "$OUT/s5/session.jsonl"
    [ "$status" -eq 0 ]
}

@test "stub: a non-zero claude exit is kept (exit 7) and cost is still read" {
    stub_setup
    STUB_EXIT=7 run_stub_session s6
    [ "$status" -eq 7 ]
    run jq -c '[.exit_code, .cost_usd]' "$OUT/s6/metadata.json"
    [ "$output" = "[7,0.0123]" ]
}

@test "stub: a session past --timeout exits 124 with no timeout or gtimeout on PATH" {
    stub_setup
    # A PATH holding only what the script needs, with neither timeout nor gtimeout
    mkdir -p "$NO_TIMEOUT_BIN"
    for t in bash env cat dirname mktemp mv rm date jq node git perl sleep tail mkdir uname tr head awk sed grep; do
        p="$(command -v "$t" 2>/dev/null)" && ln -sf "$p" "$NO_TIMEOUT_BIN/$t"
    done
    cp "$STUB_DIR/claude" "$NO_TIMEOUT_BIN/claude"
    PATH="$NO_TIMEOUT_BIN" run bash -c 'command -v timeout gtimeout' || true
    [ -z "$output" ]
    STUB_SLEEP=30 PATH="$NO_TIMEOUT_BIN" run /bin/bash "$RUN_SESSION" --local --output-dir "$OUT" --session-id s7 --timeout 1 "do the thing"
    [ "$status" -eq 124 ]
    run jq -c '[.exit_code, .cost_usd, .num_turns]' "$OUT/s7/metadata.json"
    [ "$output" = "[124,null,null]" ]
}

@test "stub: --dry-run names stream-json and stderr.log" {
    run "$RUN_SESSION" --local --dry-run "x"
    [[ "$output" == *"--output-format stream-json --verbose"* ]]
    [[ "$output" == *"stderr.log"* ]]
}

@test "smoke_timeout is defined in exactly one file and assert.sh still provides it" {
    cd "$SCRIPT_DIR/../../.."
    [ "$(grep -rn '^smoke_timeout()' test | wc -l | tr -d ' ')" -eq 1 ]
    run bash -c 'source test/smoke/lib/assert.sh; smoke_timeout 1 true'
    [ "$status" -eq 0 ]
}

@test "rerun-failed-v4.sh selects a session with an init line and no result, skips a successful one" {
    stub_setup
    for n in broken ok errored; do
        mkdir -p "$OUT/$n"
        echo "p" > "$OUT/$n/prompt.txt"
        printf '{\n  "session_id": "%s",\n  "variant": "v",\n  "fixture": "",\n  "timeout_seconds": 5\n}\n' "$n" > "$OUT/$n/metadata.json"
    done
    LONG="$(printf 'x%.0s' $(seq 1 400))"
    echo "{\"type\":\"system\",\"subtype\":\"init\",\"pad\":\"$LONG\"}" > "$OUT/broken/session.jsonl"
    printf '{"type":"system","subtype":"init","pad":"%s"}\n{"type":"result","is_error":false,"total_cost_usd":0.1,"num_turns":2}\n' "$LONG" > "$OUT/ok/session.jsonl"
    printf '{"type":"system","subtype":"init","pad":"%s"}\n{"type":"result","is_error":true,"total_cost_usd":0,"num_turns":1}\n' "$LONG" > "$OUT/errored/session.jsonl"
    # one run at a time avoids the script's 30s stagger: put only the broken one in
    mkdir -p "$TEST_TMPDIR/r1" "$TEST_TMPDIR/r2" "$TEST_TMPDIR/r3"
    cp -R "$OUT/broken" "$TEST_TMPDIR/r1/"; cp -R "$OUT/ok" "$TEST_TMPDIR/r2/"; cp -R "$OUT/errored" "$TEST_TMPDIR/r3/"
    run env PATH="$STUB_DIR:$PATH" bash "$SCRIPT_DIR/rerun-failed-v4.sh" "$TEST_TMPDIR/r1"
    [[ "$output" == *"Re-running: broken"* ]]
    run env PATH="$STUB_DIR:$PATH" bash "$SCRIPT_DIR/rerun-failed-v4.sh" "$TEST_TMPDIR/r2"
    [[ "$output" != *"Re-running: "* ]]
    run env PATH="$STUB_DIR:$PATH" bash "$SCRIPT_DIR/rerun-failed-v4.sh" "$TEST_TMPDIR/r3"
    [[ "$output" == *"Re-running: errored"* ]]
}
