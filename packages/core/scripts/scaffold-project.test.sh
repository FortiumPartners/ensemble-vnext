#!/usr/bin/env bats
#
# scaffold-project.test.sh - BATS tests for scaffold-project.sh
#
# Tests the directory scaffolding script for Ensemble vNext projects.
# Covers creation tests, idempotency, permissions, and CWD independence.
#
# TRD Reference: TRD-TEST-020, TRD-TEST-021, TRD-TEST-022
#
# Usage:
#   bats scaffold-project.test.sh
#

# Setup: Create a fresh temp directory for each test
setup() {
    # Create temporary directory for test isolation
    TEST_DIR="$(mktemp -d)"
    export TEST_DIR

    # Path to the script under test
    SCRIPT_DIR="$(cd "$(dirname "$BATS_TEST_FILENAME")" && pwd)"
    SCAFFOLD_SCRIPT="$SCRIPT_DIR/scaffold-project.sh"

    # Repo root and manifest, resolved the same way generate-hooks-artifacts.sh
    # and scaffold-project.sh resolve them (relative to this script's own
    # location), so Phase 2 consumer tests stay correct if the repo moves.
    REPO_ROOT="$(cd "$SCRIPT_DIR/../../.." && pwd)"
    MANIFEST="$SCRIPT_DIR/../hooks/hooks.manifest.json"
    GEN_ARTIFACTS_SCRIPT="$SCRIPT_DIR/generate-hooks-artifacts.sh"

    # Verify script exists
    if [[ ! -f "$SCAFFOLD_SCRIPT" ]]; then
        skip "scaffold-project.sh not found at $SCAFFOLD_SCRIPT"
    fi

    # Verify script is executable
    if [[ ! -x "$SCAFFOLD_SCRIPT" ]]; then
        skip "scaffold-project.sh is not executable"
    fi
}

# Record that $1 (an absolute path to a real repo file) is about to be
# mutated in place, backing it up under $TEST_DIR so teardown() can restore
# it — used by the drift-detection tests (RUNTIME-T007), which must mutate a
# real repo file in place because generate-hooks-artifacts.sh resolves
# REPO_ROOT relative to its own on-disk location, not an argument. Restoration
# happens in teardown() regardless of whether the test's assertions pass, so
# a failing assertion never leaves the repo dirty.
_track_for_restore() {
    local file="$1"
    local backup="$TEST_DIR/.restore-backup-$(basename "$file")-$RANDOM"
    cp "$file" "$backup"
    printf '%s\t%s\n' "$file" "$backup" >> "$TEST_DIR/.restore-map"
}

# Record that $1 (an absolute path under the real repo) was CREATED by a test
# fixture and must be deleted in teardown() — the counterpart to
# _track_for_restore() above for files that did not exist before the test
# (e.g. a disposable prompt-hook fixture used to prove hookType:"prompt"
# generation without converting a real hook). Deletion happens regardless of
# whether the test's assertions pass.
_track_for_deletion() {
    printf '%s\n' "$1" >> "$TEST_DIR/.delete-list"
}

# Teardown: Restore any repo files mutated by drift tests, delete any fixture
# files a test created, then clean up temp directory
teardown() {
    if [[ -f "$TEST_DIR/.restore-map" ]]; then
        while IFS=$'\t' read -r file backup; do
            [[ -n "$file" && -f "$backup" ]] && cp "$backup" "$file"
        done < "$TEST_DIR/.restore-map"
    fi
    if [[ -f "$TEST_DIR/.delete-list" ]]; then
        while IFS= read -r file; do
            [[ -n "$file" ]] && rm -f "$file"
        done < "$TEST_DIR/.delete-list"
    fi
    # A test that runs generate-hooks-artifacts.sh against the REAL repo leaves
    # side effects the restore map cannot cover: the map tracks file CONTENTS,
    # while the generator also creates and prunes packages/full/hooks/ symlinks.
    #
    # Any test that appends a fixture entry to the real manifest and runs the
    # generator can create a packages/full/hooks/ symlink that the restored
    # manifest does not want — leaving the tree drifted and failing --check for
    # every later test, and for anyone running the suite locally.
    #
    # Re-run the generator AFTER contents are restored, so it normalizes the
    # symlink set against the real manifest.
    if [[ -f "$TEST_DIR/.needs-generator-normalize" ]]; then
        "$REPO_ROOT/packages/core/scripts/generate-hooks-artifacts.sh" >/dev/null 2>&1 || true
    fi
    if [[ -d "$TEST_DIR" ]]; then
        rm -rf "$TEST_DIR"
    fi
}

# Mark that this test invoked generate-hooks-artifacts.sh against the real repo,
# so teardown normalizes the generator's non-content side effects.
_needs_generator_normalize() {
    touch "$TEST_DIR/.needs-generator-normalize"
}

# ============================================
# TRD-TEST-020: Setup and Basic Tests
# ============================================

@test "TRD-TEST-020: scaffold-project.sh exists and is executable" {
    [ -f "$SCAFFOLD_SCRIPT" ]
    [ -x "$SCAFFOLD_SCRIPT" ]
}

@test "TRD-TEST-020: Script runs without error on empty directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
}

@test "TRD-TEST-020: Script outputs scaffolding messages" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [[ "$output" == *"Scaffolding"* ]]
}

# ============================================
# TRD-TEST-021: Creation Tests
# ============================================

@test "TRD-TEST-021: Creates .claude/agents/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.claude/agents" ]
}

@test "TRD-TEST-021: Creates .claude/rules/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.claude/rules" ]
}

@test "TRD-TEST-021: Creates .claude/skills/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.claude/skills" ]
}

@test "TRD-TEST-021: Creates .claude/commands/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.claude/commands" ]
}

@test "TRD-TEST-021: Creates .claude/hooks/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.claude/hooks" ]
}

@test "TRD-TEST-021: Creates docs/PRD/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/docs/PRD" ]
}

@test "TRD-TEST-021: Creates docs/TRD/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/docs/TRD" ]
}

@test "TRD-TEST-021: Does not create in-tree archive folders (docs are kept as-built, not archived)" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/docs/TRD" ]
    [ ! -d "$TEST_DIR/docs/TRD/completed" ]
    [ ! -d "$TEST_DIR/docs/TRD/cancelled" ]
}

@test "TRD-TEST-021: Creates docs/standards/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/docs/standards" ]
}

@test "TRD-TEST-021: Creates .trd-state/ directory" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.trd-state" ]
}

@test "TRD-TEST-021: All required directories created in one run" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]

    # Check all required directories exist
    [ -d "$TEST_DIR/.claude/agents" ]
    [ -d "$TEST_DIR/.claude/rules" ]
    [ -d "$TEST_DIR/.claude/skills" ]
    [ -d "$TEST_DIR/.claude/commands" ]
    [ -d "$TEST_DIR/.claude/hooks" ]
    [ -d "$TEST_DIR/docs/PRD" ]
    [ -d "$TEST_DIR/docs/TRD" ]
    [ -d "$TEST_DIR/docs/standards" ]
    [ -d "$TEST_DIR/.trd-state" ]
}

@test "TRD-TEST-021: Directories have correct permissions (755)" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]

    # Check permissions are at least 755 (rwxr-xr-x)
    # Using stat to get permissions
    local perms
    perms="$(stat -c '%a' "$TEST_DIR/.claude" 2>/dev/null || stat -f '%A' "$TEST_DIR/.claude" 2>/dev/null)"

    # Should be 755 or more permissive
    [ "$perms" -ge 755 ] 2>/dev/null || {
        # If numeric comparison fails, just check directory is readable/executable
        [ -r "$TEST_DIR/.claude" ]
        [ -x "$TEST_DIR/.claude" ]
    }
}

# ============================================
# TRD-TEST-022: Idempotency Tests
# ============================================

@test "TRD-TEST-022: Re-running script does not fail (idempotent)" {
    # Run once
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Run again
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]
}

@test "TRD-TEST-022: Re-running script preserves existing structure" {
    # Run once
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Create a marker file
    echo "test content" > "$TEST_DIR/.claude/agents/test-marker.txt"

    # Run again
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Marker file should still exist
    [ -f "$TEST_DIR/.claude/agents/test-marker.txt" ]
    [[ "$(cat "$TEST_DIR/.claude/agents/test-marker.txt")" == "test content" ]]
}

@test "TRD-TEST-022: CWD independence - works from any directory" {
    # Store current directory
    local original_dir
    original_dir="$(pwd)"

    # Create a different working directory
    local work_dir
    work_dir="$(mktemp -d)"

    # Change to different directory
    cd "$work_dir"

    # Run script with absolute path target
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    # Return to original directory
    cd "$original_dir"

    # Clean up work directory
    rm -rf "$work_dir"

    # Verify success and directories created
    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.claude/agents" ]
    [ -d "$TEST_DIR/.trd-state" ]
}

@test "TRD-TEST-022: Existing files in directories are preserved" {
    # Run initial scaffolding
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Create some content in various directories
    echo "Agent definition" > "$TEST_DIR/.claude/agents/my-agent.md"
    echo "Constitution content" > "$TEST_DIR/.claude/rules/constitution.md"
    echo "Skill content" > "$TEST_DIR/.claude/skills/my-skill.md"
    echo "PRD content" > "$TEST_DIR/docs/PRD/feature.md"
    echo "TRD content" > "$TEST_DIR/docs/TRD/feature.md"
    echo '{"branch": "main"}' > "$TEST_DIR/.trd-state/current.json"

    # Run script again
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Verify all files are preserved
    [ -f "$TEST_DIR/.claude/agents/my-agent.md" ]
    [ -f "$TEST_DIR/.claude/rules/constitution.md" ]
    [ -f "$TEST_DIR/.claude/skills/my-skill.md" ]
    [ -f "$TEST_DIR/docs/PRD/feature.md" ]
    [ -f "$TEST_DIR/docs/TRD/feature.md" ]
    [ -f "$TEST_DIR/.trd-state/current.json" ]

    # Verify content is unchanged
    [[ "$(cat "$TEST_DIR/.claude/agents/my-agent.md")" == "Agent definition" ]]
    [[ "$(cat "$TEST_DIR/docs/PRD/feature.md")" == "PRD content" ]]
}

@test "TRD-TEST-022: Script reports existing directories" {
    # Run once to create structure
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Run again and check output mentions existing dirs
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Output should indicate directories already exist
    [[ "$output" == *"exists"* ]] || [[ "$output" == *"Created"* ]]
}

# ============================================
# Edge Cases
# ============================================

@test "Edge case: Non-existent target directory fails gracefully" {
    run "$SCAFFOLD_SCRIPT" "/nonexistent/path/that/does/not/exist"

    [ "$status" -ne 0 ]
}

@test "Edge case: Default to current directory when no argument" {
    # Change to test directory
    local original_dir
    original_dir="$(pwd)"
    cd "$TEST_DIR"

    # Run without argument
    run "$SCAFFOLD_SCRIPT"

    # Return to original
    cd "$original_dir"

    # Should have created structure in TEST_DIR (current dir at time of run)
    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.claude" ]
}

@test "Edge case: Nested directory creation works" {
    # The script should handle creating parent directories
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"

    [ "$status" -eq 0 ]

    # Check deeply nested directories were created
    [ -d "$TEST_DIR/.claude/rules" ]
    [ -d "$TEST_DIR/docs/TRD" ]
}

@test "Edge case: Script handles directories with spaces" {
    # Create a directory with spaces
    local space_dir="$TEST_DIR/project with spaces"
    mkdir -p "$space_dir"

    run "$SCAFFOLD_SCRIPT" "$space_dir"

    [ "$status" -eq 0 ]
    [ -d "$space_dir/.claude/agents" ]
    [ -d "$space_dir/.trd-state" ]
}

@test "Edge case: Multiple runs accumulate no extra output errors" {
    # Run 3 times
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # All directories should still exist
    [ -d "$TEST_DIR/.claude/agents" ]
    [ -d "$TEST_DIR/.trd-state" ]
}

# ============================================
# Plugin Content Copy Tests (--plugin-dir)
# ============================================

# Get the plugin directory path for tests
_get_plugin_dir() {
    # Navigate from script dir to packages/full
    echo "$(cd "$SCRIPT_DIR/../../full" && pwd)"
}

@test "Plugin copy: --plugin-dir argument is accepted" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
}

@test "Plugin copy: Copies 13 agent files with --plugin-dir" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Count agent files
    local count
    count=$(ls -1 "$TEST_DIR/.claude/agents/"*.md 2>/dev/null | wc -l)
    [ "$count" -eq 13 ]
}

# The absolute form is the reference, and nothing in a scaffolded tree depends
# on the target's own path, so the two targets are compared whole.
@test "Plugin copy: a relative --plugin-dir installs the same content as the absolute form" {
    mkdir "$TEST_DIR/rel" "$TEST_DIR/abs"
    cd "$REPO_ROOT"
    run "$SCAFFOLD_SCRIPT" --plugin-dir packages/full "$TEST_DIR/rel"
    [ "$status" -eq 0 ]
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$(_get_plugin_dir)" "$TEST_DIR/abs"
    [ "$status" -eq 0 ]

    # Two equally empty trees would also match, so require the content itself.
    local count
    count=$(ls -1 "$TEST_DIR/rel/.claude/agents/"*.md 2>/dev/null | wc -l)
    [ "$count" -eq 13 ]
    [ -f "$TEST_DIR/rel/.claude/commands/create-prd.md" ]
    [ -f "$TEST_DIR/rel/.claude/hooks/notify.sh" ]
    diff -r "$TEST_DIR/abs" "$TEST_DIR/rel"
}

# --refresh never creates an absent file, so staleness is simulated by
# overwriting installed files rather than deleting them.
@test "Plugin copy: --refresh with a relative --plugin-dir gives the same content as the absolute form" {
    local target file
    cd "$REPO_ROOT"
    for target in "$TEST_DIR/rel" "$TEST_DIR/abs"; do
        mkdir "$target"
        run "$SCAFFOLD_SCRIPT" --plugin-dir "$(_get_plugin_dir)" "$target"
        [ "$status" -eq 0 ]
        for file in agents/verify-app.md commands/create-prd.md hooks/notify.sh \
            lib/discovered.js workflows/implement-phase.js; do
            [ -f "$target/.claude/$file" ]
            echo "stale-marker" > "$target/.claude/$file"
        done
    done

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir packages/full "$TEST_DIR/rel"
    [ "$status" -eq 0 ]
    [[ "$output" != *"directory not found"* ]]
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$(_get_plugin_dir)" "$TEST_DIR/abs"
    [ "$status" -eq 0 ]

    run grep -rl "^stale-marker$" "$TEST_DIR/rel/.claude"
    [ "$status" -eq 1 ]
    diff -r "$TEST_DIR/abs" "$TEST_DIR/rel"
}

# Run the scaffold with a bad --plugin-dir value: it must fail, name the option
# and write nothing into the target.
_assert_plugin_dir_rejected() {
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$1" "$TEST_DIR/project"
    [ "$status" -ne 0 ]
    [[ "$output" == *"--plugin-dir"* ]]
    [ ! -e "$TEST_DIR/project/.claude" ]
}

@test "Plugin copy: a nonexistent --plugin-dir fails and writes nothing" {
    mkdir "$TEST_DIR/project"
    _assert_plugin_dir_rejected "$TEST_DIR/no-such-plugin"
}

@test "Plugin copy: an empty directory or empty value for --plugin-dir fails and writes nothing" {
    mkdir "$TEST_DIR/project" "$TEST_DIR/empty"
    _assert_plugin_dir_rejected "$TEST_DIR/empty"
    _assert_plugin_dir_rejected ""
}

# One test per entry of the holds-a-plugin list that no other test depends on
# alone. The plugin folder sits one level down so that "../core/commands" stays
# inside this test's temp folder, and exists only for the case that creates it.
_assert_plugin_dir_accepted_with_only() {
    mkdir -p "$TEST_DIR/project" "$TEST_DIR/plugin/full" "$TEST_DIR/plugin/full/$1"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$TEST_DIR/plugin/full" "$TEST_DIR/project"
    [ "$status" -eq 0 ]
}

@test "Plugin copy: a --plugin-dir holding only agents is accepted" {
    _assert_plugin_dir_accepted_with_only agents
}

@test "Plugin copy: a --plugin-dir holding only hooks is accepted" {
    _assert_plugin_dir_accepted_with_only hooks
}

@test "Plugin copy: a --plugin-dir holding only commands is accepted" {
    _assert_plugin_dir_accepted_with_only commands
}

@test "Plugin copy: a --plugin-dir holding only skills is accepted" {
    _assert_plugin_dir_accepted_with_only skills
}

@test "Plugin copy: a --plugin-dir holding only ../core/commands is accepted" {
    _assert_plugin_dir_accepted_with_only ../core/commands
}

@test "Plugin copy: --plugin-dir with no value fails and names the option" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR" --plugin-dir
    [ "$status" -eq 1 ]
    [[ "$output" == *"--plugin-dir needs a value"* ]]
}

# From inside a symlinked folder, "../full" means the real folder's sibling, not
# the sibling of the symlink's name.
@test "Plugin copy: a relative --plugin-dir follows the filesystem through a symlink" {
    mkdir -p "$TEST_DIR/real/core" "$TEST_DIR/real/full/hooks" "$TEST_DIR/real/full/.claude-plugin" \
        "$TEST_DIR/decoy/full/hooks" "$TEST_DIR/decoy/full/.claude-plugin" "$TEST_DIR/project/.claude"
    echo '{"version":"1.1.1"}' > "$TEST_DIR/real/full/.claude-plugin/plugin.json"
    echo '{"version":"9.9.9"}' > "$TEST_DIR/decoy/full/.claude-plugin/plugin.json"
    echo '{}' > "$TEST_DIR/project/.claude/settings.json"
    ln -s "$TEST_DIR/real/core" "$TEST_DIR/decoy/link"

    cd "$TEST_DIR/decoy/link"
    run "$SCAFFOLD_SCRIPT" --stamp-version --plugin-dir ../full "$TEST_DIR/project"
    [ "$status" -eq 0 ]
    grep -q '1\.1\.1' "$TEST_DIR/project/.claude/settings.json"
}

# A relative --plugin-dir becomes absolute, so it takes on the caller's folder names.
@test "Plugin copy: a relative --plugin-dir under a folder with a quote in its name is read" {
    mkdir -p "$TEST_DIR/o'brien/full/.claude-plugin" "$TEST_DIR/project/.claude"
    echo '{"version":"1.1.1"}' > "$TEST_DIR/o'brien/full/.claude-plugin/plugin.json"
    echo '{}' > "$TEST_DIR/project/.claude/settings.json"

    cd "$TEST_DIR/o'brien"
    run "$SCAFFOLD_SCRIPT" --stamp-version --plugin-dir full "$TEST_DIR/project"
    [ "$status" -eq 0 ]
    grep -q '1\.1\.1' "$TEST_DIR/project/.claude/settings.json"
}

@test "Plugin copy: Copies specific agents (product-manager, backend-implementer)" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [ -f "$TEST_DIR/.claude/agents/product-manager.md" ]
    [ -f "$TEST_DIR/.claude/agents/backend-implementer.md" ]
    [ -f "$TEST_DIR/.claude/agents/verify-app.md" ]
}

@test "ITR-B014: fresh scaffold delivers .claude/lib/*.js matching packages/core/lib" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [ -d "$TEST_DIR/.claude/lib" ]

    # *.test.js is deliberately excluded: packages/core/lib/ mixes test
    # files alongside modules, and a scaffolded project has no runner wired
    # up to execute them.
    local expected_count actual_count
    expected_count=$(ls -1 "$plugin_dir/../core/lib/"*.js 2>/dev/null | grep -vc '\.test\.js$')
    actual_count=$(ls -1 "$TEST_DIR/.claude/lib/"*.js 2>/dev/null | wc -l | tr -d ' ')
    [ "$actual_count" -eq "$expected_count" ]

    # No test file should ever land in a scaffolded project.
    local test_leak
    test_leak=$(ls -1 "$TEST_DIR/.claude/lib/"*.test.js 2>/dev/null | wc -l | tr -d ' ')
    [ "$test_leak" -eq 0 ]

    # Every non-test module packages/core/lib ships must actually land, by name.
    local lib_path lib_basename
    for lib_path in "$plugin_dir/../core/lib/"*.js; do
        [ -f "$lib_path" ] || continue
        [[ "$lib_path" == *.test.js ]] && continue
        lib_basename="$(basename "$lib_path")"
        [ -f "$TEST_DIR/.claude/lib/$lib_basename" ]
    done
}

@test "ITR-B014: --refresh does not create .claude/lib when absent (present-only semantic)" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    # Scaffold WITHOUT --plugin-dir content beyond templates, then strip
    # .claude/lib/ so it is absent the way an older scaffold would be.
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -d "$TEST_DIR/.claude/lib" ]
    rm -rf "$TEST_DIR/.claude/lib"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # --refresh replaces only what is already present; it must not recreate
    # a destination directory that was removed.
    [ ! -d "$TEST_DIR/.claude/lib" ]
}

@test "ITR-B014: --refresh DOES update .claude/lib when already present" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local first_lib
    first_lib="$(ls -1 "$TEST_DIR/.claude/lib/"*.js 2>/dev/null | head -1)"
    [ -n "$first_lib" ]

    # Corrupt it locally, then confirm --refresh restores it from source.
    echo "// locally corrupted" > "$first_lib"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    ! grep -q "locally corrupted" "$first_lib"
}

@test "SPLIT-B005: --refresh delivers the implement-trd step files when .claude/contracts is absent" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    rm -rf "$TEST_DIR/.claude/contracts"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Names come from the delivered core's index, not from the plugin's folder,
    # so a file the index names but the plugin lacks fails here.
    local step_files step_file
    step_files="$(sed -n '/^## Step files/,/^## Output/p' "$TEST_DIR/.claude/commands/implement-trd.md" \
        | grep -o '\.claude/contracts/implement-trd-[A-Za-z0-9-]*\.md' | sort -u)"
    [ -n "$step_files" ]
    for step_file in $step_files; do
        [ -f "$TEST_DIR/$step_file" ] || { echo "missing after refresh: $step_file"; return 1; }
    done
}

@test "ITR-B014: --force delivers .claude/lib over a pre-existing modified copy" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local first_lib
    first_lib="$(ls -1 "$TEST_DIR/.claude/lib/"*.js 2>/dev/null | head -1)"
    [ -n "$first_lib" ]
    echo "// locally modified, no --force yet" > "$first_lib"

    # Without --force, a second plain scaffold leaves the existing file alone.
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    grep -q "locally modified, no --force yet" "$first_lib"

    # With --force, it is overwritten from source.
    run "$SCAFFOLD_SCRIPT" --force --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    ! grep -q "locally modified, no --force yet" "$first_lib"
}

@test "Plugin copy: Copies all vendorable command files with --plugin-dir" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Count command files - should match all .md files in core/commands/ minus init-project and rebase-project
    local expected_count
    expected_count=$(ls -1 "$plugin_dir/../core/commands/"*.md 2>/dev/null | grep -v 'init-project\|rebase-project' | wc -l)
    local actual_count
    actual_count=$(ls -1 "$TEST_DIR/.claude/commands/"*.md 2>/dev/null | wc -l)
    [ "$actual_count" -eq "$expected_count" ]
}

@test "Plugin copy: Copies specific commands (create-prd, implement-trd)" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [ -f "$TEST_DIR/.claude/commands/create-prd.md" ]
    [ -f "$TEST_DIR/.claude/commands/implement-trd.md" ]
    [ -f "$TEST_DIR/.claude/commands/fold-prompt.md" ]
}

@test "Plugin copy: Does NOT copy init-project or rebase-project commands" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # These commands should NOT be copied (they're plugin-only)
    [ ! -f "$TEST_DIR/.claude/commands/init-project.md" ]
    [ ! -f "$TEST_DIR/.claude/commands/rebase-project.md" ]
}

# Retired in item 5a: permitter, learning.sh, and save-remote-logs.js are no longer
# shipped or scaffolded. This asserts the removal rather than the delivery — the
# permitter in particular had been broken in every scaffolded project for months
# (its lib/ modules never shipped), which is what made the case for retiring it.
@test "Retired hooks are not scaffolded" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [ ! -e "$TEST_DIR/.claude/hooks/permitter" ]
    [ ! -e "$TEST_DIR/.claude/hooks/learning.sh" ]
    [ ! -e "$TEST_DIR/.claude/hooks/save-remote-logs.js" ]
}

# This test lost its @test header in an earlier edit, leaving the body as
# top-level code — which broke test GATHERING for this entire file, so none of
# its tests have been running. Found 2026-08-21 by check-test-suites.sh.
@test "Plugin copy: live hooks are scaffolded" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [ -f "$TEST_DIR/.claude/hooks/router.py" ]
    [ -f "$TEST_DIR/.claude/hooks/formatter.sh" ]
    [ -f "$TEST_DIR/.claude/hooks/status.js" ]
    [ -f "$TEST_DIR/.claude/hooks/notify.sh" ]
}

@test "Plugin copy: Idempotent - does not overwrite existing files" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    # First run
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Modify a file
    echo "# Modified content" > "$TEST_DIR/.claude/agents/product-manager.md"

    # Run again
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # File should still have our modified content
    [[ "$(head -1 "$TEST_DIR/.claude/agents/product-manager.md")" == "# Modified content" ]]
}

@test "Plugin copy: Without --plugin-dir, no plugin content is copied" {
    run "$SCAFFOLD_SCRIPT" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Directories exist but are empty (except templates)
    [ -d "$TEST_DIR/.claude/agents" ]
    local count
    count=$(ls -1 "$TEST_DIR/.claude/agents/"*.md 2>/dev/null | wc -l)
    [ "$count" -eq 0 ]
}

@test "Plugin copy: Output shows plugin directory" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [[ "$output" == *"Plugin directory"* ]]
}

@test "Plugin copy: Output shows copy counts" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [[ "$output" == *"Copied"*"agents"* ]]
    [[ "$output" == *"Copied"*"commands"* ]]
    [[ "$output" == *"Copied"*"hooks"* ]]
}

# ============================================
# Skill Copy Tests (--copy-skills)
# ============================================

@test "Skill copy: --copy-skills with no selection file is silent" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" --copy-skills "$TEST_DIR"
    [ "$status" -eq 0 ]

    # No skills copied (no selection file)
    [[ "$output" == *"No skill selection file"* ]]
}

@test "Skill copy: Copies skills from selected-skills.txt" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    # Create structure first
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Create selection file
    cat > "$TEST_DIR/.claude/selected-skills.txt" <<EOF
developing-with-python
jest
EOF

    # Run again with --copy-skills
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" --copy-skills "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Check skills were copied
    [ -d "$TEST_DIR/.claude/skills/developing-with-python" ]
    [ -d "$TEST_DIR/.claude/skills/jest" ]
}

@test "Skill copy: a scaffold installs frontend-design and every style-pack (DQ-B003, D7)" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [ -d "$TEST_DIR/.claude/skills/frontend-design" ]
    local slug
    for slug in clean-product dense-enterprise expressive-editorial playful-consumer modern-consumer modern-b2b-saas; do
        [ -d "$TEST_DIR/.claude/skills/style-pack-$slug" ]
    done
}

@test "Skill copy: Skips comments and empty lines in selection file" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    # Create structure first
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Create selection file with comments
    cat > "$TEST_DIR/.claude/selected-skills.txt" <<EOF
# This is a comment
developing-with-python

# Another comment
jest
EOF

    # Run again with --copy-skills
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" --copy-skills "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Check skills were copied
    [ -d "$TEST_DIR/.claude/skills/developing-with-python" ]
    [ -d "$TEST_DIR/.claude/skills/jest" ]

    # Count - should only have the 2 selected skills plus every framework
    # skill that ships unconditionally (copy_framework_skills(), reading the
    # real framework-skills.txt, D14) -- not, e.g., a duplicate from a
    # blank/comment line in the selection file. The framework count is read
    # from the list itself, so adding a skill to it does not break this test.
    local count framework
    framework=$(grep -cvE '^[[:space:]]*(#|$)' "$plugin_dir/skills-lib/framework-skills.txt" 2>/dev/null \
        || grep -cvE '^[[:space:]]*(#|$)' "$BATS_TEST_DIRNAME/../../skills/framework-skills.txt")
    count=$(ls -1d "$TEST_DIR/.claude/skills/"*/ 2>/dev/null | wc -l)
    [ "$count" -eq $((2 + framework)) ]
}

@test "Skill copy: Warns on non-existent skill" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    # Create structure first
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Create selection file with non-existent skill
    echo "nonexistent-skill" > "$TEST_DIR/.claude/selected-skills.txt"

    # Run again with --copy-skills
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" --copy-skills "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Should warn about missing skill
    [[ "$output" == *"not found"* ]] || [[ "$output" == *"Skill not found"* ]]
}

# =============================================================================
# VFIX-P001 (D14, TRD §3.8): the one list, packages/skills/framework-skills.txt
#
# verify-design-comparison, verify-flow-as-built, verify-data-fidelity and
# verification-setup ship to every project regardless of --copy-skills /
# selected-skills.txt. What ships is no longer hand-copied here or in
# scaffold-project.sh -- both read framework-skills.txt. No existing fixture
# builds a synthetic skills-lib/, so these tests build one under TEST_DIR: a
# minimal plugin dir holding only skills-lib/, with a fixture framework-skills.txt
# naming the three "check" skills plus one unlisted skill the tests assert never
# gets copied.
# =============================================================================

# Build a throwaway plugin dir at "$TEST_DIR/fixture-plugin" containing a
# skills-lib/ with the three framework skills (each a real, minimal SKILL.md),
# a fixture framework-skills.txt naming those three (with '#' comments and a
# blank line, exercising the same tolerance selected-skills.txt gets), plus one
# skill NOT in the list, so tests can assert it is left out.
# Every other copy_*() function warns and no-ops on a directory it can't find
# (see copy_agents/copy_commands/copy_hooks above), so a plugin dir with only
# skills-lib/ is enough to drive scaffold-project.sh end to end.
_make_fixture_plugin_dir() {
    local plugin_dir="$TEST_DIR/fixture-plugin"
    mkdir -p "$TEST_DIR/project"
    local skill
    for skill in verify-design-comparison verify-flow-as-built verify-data-fidelity unlisted-skill; do
        mkdir -p "$plugin_dir/skills-lib/$skill"
        cat > "$plugin_dir/skills-lib/$skill/SKILL.md" <<EOF
---
name: $skill
description: fixture skill for VFIX-P001 tests
---

# $skill

Fixture content (v1).
EOF
    done
    cat > "$plugin_dir/skills-lib/framework-skills.txt" <<'EOF'
# name                      role
verify-design-comparison    check

verify-flow-as-built        check
verify-data-fidelity        check
EOF
    echo "$plugin_dir"
}

@test "Framework skills: scaffold installs the three, not the unlisted one" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    [ -d "$TEST_DIR/project/.claude/skills/verify-design-comparison" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-flow-as-built" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-data-fidelity" ]
    [ ! -d "$TEST_DIR/project/.claude/skills/unlisted-skill" ]
}

@test "Framework skills: --refresh adds them when .claude/skills/ lacks them" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"

    # Scaffold once, then remove the framework skills to simulate a project
    # scaffolded before this feature existed -- present skills/ dir, missing
    # framework skills.
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]
    rm -rf "$TEST_DIR/project/.claude/skills/verify-design-comparison" \
           "$TEST_DIR/project/.claude/skills/verify-flow-as-built" \
           "$TEST_DIR/project/.claude/skills/verify-data-fidelity"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    [ -d "$TEST_DIR/project/.claude/skills/verify-design-comparison" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-flow-as-built" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-data-fidelity" ]
    [[ "$output" == *"Added framework skill: verify-design-comparison"* ]]
    [[ "$output" == *"Added framework skill: verify-flow-as-built"* ]]
    [[ "$output" == *"Added framework skill: verify-data-fidelity"* ]]
}

@test "publishArtifacts: refresh keeps an owner's false, and an owner's per-kind object, byte-for-byte unchanged" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    local v
    for v in 'false' '{"trd": true}' '{"prd": true, "trd": false}'; do
        PUB="$v" python3 -c '
import json, os, sys
p = sys.argv[1]
d = json.load(open(p))
d["ensemble"]["publishArtifacts"] = json.loads(os.environ["PUB"])
json.dump(d, open(p, "w"), indent=2)
' "$TEST_DIR/project/.claude/settings.json"
        cp "$TEST_DIR/project/.claude/settings.json" "$TEST_DIR/settings.before"
        run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR/project"
        [ "$status" -eq 0 ]
        # A refresh with nothing to stamp or backfill leaves the bytes alone.
        cmp "$TEST_DIR/settings.before" "$TEST_DIR/project/.claude/settings.json"
        export PUB="$v"
        run python3 -c '
import json, os, sys
got =json.load(open(sys.argv[1]))["ensemble"]["publishArtifacts"]
sys.exit(0 if got == json.loads(os.environ["PUB"]) and type(got) is type(json.loads(os.environ["PUB"])) else 1)
' "$TEST_DIR/project/.claude/settings.json"
        [ "$status" -eq 0 ]
    done
}

@test "Framework skills: --refresh replaces a stale copy" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    # Stale the installed copy in place.
    echo "stale content" >> "$TEST_DIR/project/.claude/skills/verify-design-comparison/SKILL.md"

    # Change the fixture source so refresh has something new to bring in.
    cat > "$plugin_dir/skills-lib/verify-design-comparison/SKILL.md" <<EOF
---
name: verify-design-comparison
description: fixture skill for VART-P004 tests
---

# verify-design-comparison

Fixture content (v2).
EOF

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    grep -q "v2" "$TEST_DIR/project/.claude/skills/verify-design-comparison/SKILL.md"
    ! grep -q "stale content" "$TEST_DIR/project/.claude/skills/verify-design-comparison/SKILL.md"
}

@test "Framework skills: --refresh with no .claude/skills/ creates nothing" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"

    mkdir -p "$TEST_DIR/project/.claude"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    [ ! -d "$TEST_DIR/project/.claude/skills" ]
}

@test "Framework skills: refresh never deletes an installed framework skill" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    # A skill the current plugin no longer ships must survive a refresh.
    rm -rf "$plugin_dir/skills-lib/verify-flow-as-built"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    [ -d "$TEST_DIR/project/.claude/skills/verify-flow-as-built" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-design-comparison" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-data-fidelity" ]
}

@test "Framework skills: a listed name missing from the source warns, not fails" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"
    rm -rf "$plugin_dir/skills-lib/verify-data-fidelity"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    [[ "$output" == *"Framework skill not found in plugin: verify-data-fidelity"* ]]
    [ -d "$TEST_DIR/project/.claude/skills/verify-design-comparison" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-flow-as-built" ]
    [ ! -d "$TEST_DIR/project/.claude/skills/verify-data-fidelity" ]
}

@test "Framework skills: REFRESH_SUMMARY keeps its format and counts each skill once" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]
    rm -rf "$TEST_DIR/project/.claude/skills/verify-design-comparison"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    # The summary line's shape is unchanged (same fields, same order). Its
    # skills= figure is copy_skills()'s refresh count (the two framework
    # skills still present, which it refreshes as ordinary present skills)
    # PLUS copy_framework_skills()'s own added-count (the one it just added)
    # -- three total, one add per skill, never a skill counted by both.
    [[ "$output" == *"REFRESH_SUMMARY commands="* ]]
    [[ "$output" == *"skills=3"* ]]
}

@test "Framework skills: the list file itself ships to .claude/skills/" {
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    [ -f "$TEST_DIR/project/.claude/skills/framework-skills.txt" ]
    diff -q "$plugin_dir/skills-lib/framework-skills.txt" \
        "$TEST_DIR/project/.claude/skills/framework-skills.txt"
}

@test "Framework skills: adding a fifth line ships a fifth skill with no other edit" {
    # VFIX-P001's own acceptance criterion: the fixture adds one new skill
    # directory and one new line to framework-skills.txt -- nothing else --
    # and it must be installed on an ordinary scaffold with no code change.
    local plugin_dir
    plugin_dir="$(_make_fixture_plugin_dir)"

    mkdir -p "$plugin_dir/skills-lib/fixture-fifth-skill"
    cat > "$plugin_dir/skills-lib/fixture-fifth-skill/SKILL.md" <<'EOF'
---
name: fixture-fifth-skill
description: fixture fifth skill for VFIX-P001's acceptance criterion
---

# fixture-fifth-skill

Fixture content.
EOF
    printf 'fixture-fifth-skill        support\n' >> "$plugin_dir/skills-lib/framework-skills.txt"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR/project"
    [ "$status" -eq 0 ]

    [ -d "$TEST_DIR/project/.claude/skills/fixture-fifth-skill" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-design-comparison" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-flow-as-built" ]
    [ -d "$TEST_DIR/project/.claude/skills/verify-data-fidelity" ]
}

# =============================================================================
# RUNTIME-D004: Per-project agent skill preloads
#
# Agents ship without a skills: field. inject_agent_skills() intersects each
# agent's candidate pool (packages/core/agents/skill-affinity.json) with the
# project's own selected-skills.txt and writes the result into
# .claude/agents/<name>.md. Before 4.0.0 this intersection happened only when
# /init-project's model chose to prune the shipped pools — nothing instructed
# it to, so the result was emergent rather than guaranteed. These tests pin the
# deterministic behaviour.
# =============================================================================

# Read an agent's skills: entries as a space-separated string
_agent_skills() {
    awk '/^---$/{n++; if(n==2) exit; next}
         n==1 && /^skills:/{p=1; next}
         p && /^[a-z_-]+:/{p=0}
         p{printf "%s ", $2}' "$1"
}

@test "D004: preloads are the intersection of the agent pool and selected skills" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    printf 'jest\ndeveloping-with-typescript\n' > "$TEST_DIR/.claude/selected-skills.txt"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # verify-app's pool contains jest but not developing-with-typescript
    local skills; skills="$(_agent_skills "$TEST_DIR/.claude/agents/verify-app.md")"
    [[ "$skills" == *"jest"* ]]
    [[ "$skills" != *"developing-with-typescript"* ]]
}

@test "D004: no preload names a skill the project did not select" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    printf 'rails\nrspec\n' > "$TEST_DIR/.claude/selected-skills.txt"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local agent skill
    for agent in "$TEST_DIR/.claude/agents/"*.md; do
        for skill in $(_agent_skills "$agent"); do
            [[ "$skill" == "rails" || "$skill" == "rspec" ]]
        done
    done
}

@test "D004: agent with no pool overlap gets no skills: field" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    # product-manager's pool is jira/linear only — no overlap with these
    printf 'jest\npytest\n' > "$TEST_DIR/.claude/selected-skills.txt"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run grep -c '^skills:' "$TEST_DIR/.claude/agents/product-manager.md"
    [ "$output" -eq 0 ]
}

@test "D004: injection is idempotent across repeated runs" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    printf 'jest\ndeveloping-with-typescript\n' > "$TEST_DIR/.claude/selected-skills.txt"

    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR" >/dev/null 2>&1
    local first; first="$(cat "$TEST_DIR/.claude/agents/"*.md | shasum | cut -d' ' -f1)"
    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR" >/dev/null 2>&1
    local second; second="$(cat "$TEST_DIR/.claude/agents/"*.md | shasum | cut -d' ' -f1)"

    [ "$first" = "$second" ]
}

@test "D004: changing the selection re-derives preloads rather than accumulating" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    printf 'jest\n' > "$TEST_DIR/.claude/selected-skills.txt"
    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR" >/dev/null 2>&1
    [[ "$(_agent_skills "$TEST_DIR/.claude/agents/verify-app.md")" == *"jest"* ]]

    # Swap the selection entirely; jest must disappear, pytest must appear
    printf 'pytest\n' > "$TEST_DIR/.claude/selected-skills.txt"
    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR" >/dev/null 2>&1
    local skills; skills="$(_agent_skills "$TEST_DIR/.claude/agents/verify-app.md")"
    [[ "$skills" == *"pytest"* ]]
    [[ "$skills" != *"jest"* ]]
}

@test "D004: no selection file leaves agents without preloads" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run grep -l '^skills:' "$TEST_DIR/.claude/agents/"*.md
    [ "$status" -ne 0 ]
}

@test "D004: every affinity pool candidate exists in the skill library" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    local manifest="$SCRIPT_DIR/../agents/skill-affinity.json"
    [ -f "$manifest" ]

    run python3 -c "
import json, pathlib, sys
lib = {p.name for p in pathlib.Path('$plugin_dir/skills-lib').iterdir() if p.is_dir()}
doc = json.load(open('$manifest'))
bad = {a: [s for s in pool if s not in lib] for a, pool in doc['agents'].items()}
bad = {a: m for a, m in bad.items() if m}
print(bad)
sys.exit(1 if bad else 0)
"
    [ "$status" -eq 0 ]
}

@test "D004: body block is injected for every agent" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    printf 'jest\n' > "$TEST_DIR/.claude/selected-skills.txt"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local agent count
    for agent in "$TEST_DIR/.claude/agents/"*.md; do
        count="$(grep -c 'ENSEMBLE:SKILLS:BEGIN' "$agent")"
        [ "$count" -eq 1 ]
    done
}

@test "D004: body block does not stack across repeated runs" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    printf 'jest\n' > "$TEST_DIR/.claude/selected-skills.txt"

    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR" >/dev/null 2>&1
    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR" >/dev/null 2>&1
    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR" >/dev/null 2>&1

    run grep -c 'ENSEMBLE:SKILLS:BEGIN' "$TEST_DIR/.claude/agents/verify-app.md"
    [ "$output" -eq 1 ]
    run grep -c 'ENSEMBLE:SKILLS:END' "$TEST_DIR/.claude/agents/verify-app.md"
    [ "$output" -eq 1 ]
}

@test "D004: body block names non-affinity skills as still available" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    printf 'jest\nmanaging-jira-issues\n' > "$TEST_DIR/.claude/selected-skills.txt"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # verify-app's pool has jest but not managing-jira-issues; the latter must
    # still be listed as available rather than hidden from the agent.
    run grep -A20 'ENSEMBLE:SKILLS:BEGIN' "$TEST_DIR/.claude/agents/verify-app.md"
    [[ "$output" == *"managing-jira-issues"* ]]
    [[ "$output" == *"not a restriction"* ]]
}

@test "D004: agent frontmatter remains valid YAML after body injection" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    mkdir -p "$TEST_DIR/.claude"
    printf 'jest\ndeveloping-with-typescript\n' > "$TEST_DIR/.claude/selected-skills.txt"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run python3 -c "
import pathlib, sys
bad = []
for p in sorted(pathlib.Path('$TEST_DIR/.claude/agents').glob('*.md')):
    t = p.read_text().split('\n')
    if t[0].strip() != '---': bad.append(p.name); continue
    close = next((i for i in range(1, len(t)) if t[i].strip() == '---'), None)
    if close is None: bad.append(p.name)
print(bad)
sys.exit(1 if bad else 0)
"
    [ "$status" -eq 0 ]
}

# =============================================================================
# RUNTIME-T007: manifest consumers stay in sync with hooks.manifest.json
#
# hooks.manifest.json (RUNTIME-P2A) is the single declaration of the ensemble
# hook set. Three artifacts are generated FROM it (RUNTIME-B001/B002/B003):
# the scaffold's copy list, the template settings.json hook block, and the
# init-project.md hook table. These tests assert all three still agree with
# the manifest, and that the manifest itself is internally consistent (every
# declared artifact exists, every on-disk hook artifact has exactly one entry,
# and the hooks retired in 4.1.0 never come back).
#
# "Artifact", not "file": a hookType:"prompt" entry has NO runtime script. Its
# "file" is an entry IDENTIFIER (dedupe key, row title) that, as of 4.1.11
# (DISC-B009), resolves to nothing on disk — the regex predecessors it used to
# name were deleted along with the D5 rollback lever that was their last
# consumer. What such an entry actually declares is its promptFile under
# packages/core/hooks/prompts/. These tests check whichever one the entry
# genuinely claims.
# =============================================================================

# The single place the "which artifact does this entry declare" rule is written
# for these tests. Both of the next two inline it, so they cannot drift apart.
_manifest_artifact_py() {
    cat <<'PY'
def artifact(h):
    """Repo-relative path of the artifact this manifest entry declares."""
    if h.get("hookType") == "prompt":
        return "packages/core/hooks/prompts/" + h["promptFile"]
    return h.get("source") or "packages/core/hooks/" + h["file"]
PY
}

@test "T007: manifest — every declared hook artifact exists on disk" {
    run python3 -c "$(_manifest_artifact_py)
import json, os, sys
manifest = json.load(open('$MANIFEST'))
missing = [artifact(h) for h in manifest['hooks']
           if not os.path.isfile(os.path.join('$REPO_ROOT', artifact(h)))]
print('missing:', missing)
sys.exit(1 if missing else 0)
"
    [ "$status" -eq 0 ]
}

@test "T007: manifest — a hookType:prompt entry's 'file' is an identifier, not a path" {
    # Guards the 4.1.11 decision head-on. If someone re-creates
    # packages/core/hooks/async-discipline.js — by reverting half of DISC-B009,
    # say — this fails and explains why, instead of the generator quietly
    # resurrecting a symlink to a file that nothing runs.
    run python3 -c "
import json, os, sys
manifest = json.load(open('$MANIFEST'))
resurrected = []
for h in manifest['hooks']:
    if h.get('hookType') != 'prompt':
        continue
    src = h.get('source') or 'packages/core/hooks/' + h['file']
    if os.path.isfile(os.path.join('$REPO_ROOT', src)):
        resurrected.append(src)
print('resurrected:', resurrected)
sys.exit(1 if resurrected else 0)
"
    [ "$status" -eq 0 ]
}

@test "T007: manifest — every hook artifact on disk is declared, once per event it registers on" {
    run python3 -c "$(_manifest_artifact_py)
import json, os, sys

manifest = json.load(open('$MANIFEST'))
repo_root = '$REPO_ROOT'

# A hook may legitimately appear MORE THAN ONCE when it registers on several
# events (dispatch-ledger.js: SubagentStart + SubagentStop). What must stay
# unique is the (artifact, event) PAIR — registering the same artifact twice on
# the same event would install it twice and run it twice per event.
pairs = [(artifact(h), h.get('event')) for h in manifest['hooks']]
duplicates = sorted({f'{a} @ {e}' for (a, e) in pairs if pairs.count((a, e)) > 1})

# A 'file' identifier must also resolve to ONE artifact across all its entries,
# or the copy step becomes order-dependent.
by_file = {}
for h in manifest['hooks']:
    by_file.setdefault(h['file'], set()).add(artifact(h))
conflicting = sorted(f for f, arts in by_file.items() if len(arts) > 1)
if conflicting:
    print('conflicting_sources:', conflicting)

core_hooks_dir = os.path.join(repo_root, 'packages/core/hooks')
exclude_names = {'hooks.manifest.json', 'package.json', 'package-lock.json'}
on_disk = set()
for fname in os.listdir(core_hooks_dir):
    if not os.path.isfile(os.path.join(core_hooks_dir, fname)):
        continue
    if fname in exclude_names or '.test.' in fname:
        continue
    on_disk.add('packages/core/hooks/' + fname)

# prompts/ holds the artifacts of hookType:'prompt' entries and is checked the
# same way: an orphaned prompt is exactly as much of a leak as an orphaned .js
# hook was, and an undeclared one is silently never shipped. Only *.md counts —
# build-judge-prompts.js lives here too, and it GENERATES prompts rather than
# being one, so it has no manifest entry and must not be demanded to have one.
# *.source.md is the same kind of thing: the hand-authored INPUT the generator wraps
# into a promptFile (discipline-stop.source.md -> discipline-stop.prompt.md, 2026-09-24).
# It is never shipped; the generated promptFile is.
prompts_dir = os.path.join(core_hooks_dir, 'prompts')
if os.path.isdir(prompts_dir):
    for fname in os.listdir(prompts_dir):
        if fname.endswith('.source.md'):
            continue
        if fname.endswith('.md') and os.path.isfile(os.path.join(prompts_dir, fname)):
            on_disk.add('packages/core/hooks/prompts/' + fname)

# router.py lives outside packages/core/hooks/ (cross-package hook via 'source')
router_path = 'packages/router/hooks/router.py'
if os.path.isfile(os.path.join(repo_root, router_path)):
    on_disk.add(router_path)

declared = {a for (a, _e) in pairs}
missing_from_manifest = sorted(on_disk - declared)
extra_in_manifest = sorted(declared - on_disk)

print('duplicates:', duplicates)
print('missing_from_manifest:', missing_from_manifest)
print('extra_in_manifest:', extra_in_manifest)
sys.exit(1 if (duplicates or conflicting or missing_from_manifest or extra_in_manifest) else 0)
"
    [ "$status" -eq 0 ]
}

@test "T009: every command that describes the hook set is generator-managed" {
    # The class of bug this prevents, in full:
    #
    # init-project.md carried the generated ENSEMBLE:HOOKS-TABLE block and stayed
    # correct through the 4.1.9-4.1.11 conversion. rebase-project.md described the
    # same hook set in HAND-WRITTEN PROSE and rotted the moment that set changed —
    # shipping a settings-merge rule that preserved a stale hooks block and silently
    # dropped three model-judged hooks, with no error, in a real user project.
    #
    # --check validated three generated consumers and was structurally blind to the
    # fourth. The defect was not the prose being wrong; it was prose being ALLOWED
    # to describe the hook set at all.
    #
    # So: any command naming two or more distinct hook files must carry the
    # generated block. Adding a new command that talks about hooks without it
    # fails here.
    run python3 "$REPO_ROOT/packages/core/scripts/check-hook-prose.py" "$REPO_ROOT"
    [ "$status" -eq 0 ]
}

@test "T007: manifest — retired hooks (permitter, learning.sh, save-remote-logs.js) are absent" {
    # Scope the check to the "hooks" array only — the manifest's own
    # top-level $comment legitimately names these retired hooks in prose
    # explaining why they have no entry (see hooks.manifest.json), so
    # checking the whole JSON blob would false-positive on that sentence.
    run python3 -c "
import json
manifest = json.load(open('$MANIFEST'))
blob = json.dumps(manifest['hooks'])
hits = [name for name in ('permitter', 'learning.sh', 'save-remote-logs.js') if name in blob]
print(hits)
import sys; sys.exit(1 if hits else 0)
"
    [ "$status" -eq 0 ]
}

@test "T007: manifest shippable set matches packages/full/hooks/ symlinks (no missing, no extra)" {
    run python3 - "$MANIFEST" "$REPO_ROOT" <<'PY'
import json, os, sys
manifest = json.load(open(sys.argv[1]))
repo_root = sys.argv[2]
# hookType:"prompt" entries ship promptFile (see the dedicated hookType
# tests), not "file" as a runtime script — exclude them here or this
# invariant would demand a dangling packages/full/hooks/<file> symlink
# (or scaffolded copy) for something with nothing to link/copy.
shippable = {h["file"] for h in manifest["hooks"] if h.get("shippable") and h.get("hookType") != "prompt"}

full_hooks_dir = os.path.join(repo_root, "packages/full/hooks")
exclude = {"hooks.json", "hooks.manifest.json", "README.md", "lib", "prompts"}
on_disk = {f for f in os.listdir(full_hooks_dir) if f not in exclude}

missing = sorted(shippable - on_disk)
extra = sorted(on_disk - shippable)
print("missing_from_full_hooks:", missing)
print("extra_in_full_hooks:", extra)
sys.exit(1 if (missing or extra) else 0)
PY
    [ "$status" -eq 0 ]
}

@test "T007: scaffold's delivered hook set equals the manifest's shippable set (no missing, no extra)" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run python3 - "$MANIFEST" "$TEST_DIR" <<'PY'
import json, os, sys
manifest = json.load(open(sys.argv[1]))
target = sys.argv[2]
# hookType:"prompt" entries ship promptFile (see the dedicated hookType
# tests), not "file" as a runtime script — exclude them here or this
# invariant would demand a dangling packages/full/hooks/<file> symlink
# (or scaffolded copy) for something with nothing to link/copy.
shippable = {h["file"] for h in manifest["hooks"] if h.get("shippable") and h.get("hookType") != "prompt"}
hooks_dir = os.path.join(target, ".claude/hooks")
# package.json is the CommonJS marker the scaffold writes itself, not a hook.
on_disk = {f for f in os.listdir(hooks_dir) if os.path.isfile(os.path.join(hooks_dir, f))} - {"package.json"}
missing = sorted(shippable - on_disk)
extra = sorted(on_disk - shippable)
print("missing:", missing)
print("extra:", extra)
sys.exit(1 if (missing or extra) else 0)
PY
    [ "$status" -eq 0 ]
}

@test "T007: template settings.json hook block matches the manifest (events, files, order)" {
    run python3 - "$MANIFEST" "$REPO_ROOT/packages/core/templates/claude-directory/settings.json" "$REPO_ROOT/packages/core/hooks/prompts" <<'PY'
import collections, json, os, re, sys

manifest = json.load(open(sys.argv[1]))
settings = json.load(open(sys.argv[2]))
prompts_dir = sys.argv[3]
hooks = manifest["hooks"]

# hookType:"prompt" entries emit no "command" field to regex a filename out
# of — the settings.json entry only carries the inlined prompt TEXT. Build a
# reverse lookup (prompt text -> manifest "file") from each such entry's
# promptFile content, so those entries can be identified the same way
# command-type ones are (by which manifest hook they correspond to).
prompt_text_to_file = {}
for h in hooks:
    if h.get("hookType") != "prompt":
        continue
    with open(os.path.join(prompts_dir, h["promptFile"])) as fh:
        prompt_text_to_file[fh.read().rstrip("\n")] = h["file"]

groups = collections.OrderedDict()
for h in hooks:
    if h.get("event") is None:
        continue
    key = (h["event"], h.get("matcher") or "")
    groups.setdefault(key, []).append(h)

event_order = []
for (event, _matcher) in groups:
    if event not in event_order:
        event_order.append(event)

expected = collections.OrderedDict()
for event in event_order:
    entries = []
    for (ev, matcher), group in groups.items():
        if ev != event:
            continue
        group_sorted = sorted(group, key=lambda h: h.get("order") or 0)
        entries.append((matcher, [h["file"] for h in group_sorted]))
    expected[event] = entries

actual = settings.get("hooks", {})
ok = list(actual.keys()) == list(expected.keys())
if ok:
    for event, entries in expected.items():
        actual_entries = actual.get(event, [])
        if len(actual_entries) != len(entries):
            ok = False
            break
        for (matcher, files), actual_entry in zip(entries, actual_entries):
            if actual_entry.get("matcher", "") != matcher:
                ok = False
                break
            actual_files = []
            for hc in actual_entry.get("hooks", []):
                if hc.get("type") == "prompt":
                    actual_files.append(prompt_text_to_file.get(hc.get("prompt", "")))
                    continue
                m = re.search(r'\.claude/hooks/([\w.\-]+)', hc.get("command", ""))
                actual_files.append(m.group(1) if m else None)
            if actual_files != files:
                ok = False
                break
        if not ok:
            break

sys.exit(0 if ok else 1)
PY
    [ "$status" -eq 0 ]
}

@test "T007: init-project.md hook table matches the manifest (core copy)" {
    run python3 - "$MANIFEST" "$REPO_ROOT/packages/core/commands/init-project.md" <<'PY'
import json, re, sys

manifest = json.load(open(sys.argv[1]))
text = open(sys.argv[2]).read()
m = re.search(r'ENSEMBLE:HOOKS-TABLE:BEGIN.*?ENSEMBLE:HOOKS-TABLE:END', text, re.DOTALL)
if not m:
    print("markers not found")
    sys.exit(1)
block = m.group(0)

# A hookType:"prompt" entry is rendered as its DELIVERED artifact,
# .claude/hooks/prompts/<promptFile> — its "file" is an identifier and there is
# no .claude/hooks/<file> in a scaffolded project to point a reader at
# (4.1.11 / DISC-B009). Mirrors delivered_path() in generate-hooks-artifacts.sh.
def rendered(h):
    if h.get("hookType") == "prompt":
        return "prompts/" + h["promptFile"]
    return h["file"]

event_hooks = [rendered(h) for h in manifest["hooks"] if h.get("event") is not None]
other_hooks = [rendered(h) for h in manifest["hooks"] if h.get("event") is None]
expected = event_hooks + other_hooks

# The optional second path segment picks up prompts/<file>.md without also
# matching the trailing `.claude/hooks/lib/` mention (nothing follows its slash).
found = re.findall(r'`\.claude/hooks/([\w.\-]+(?:/[\w.\-]+)?)`', block)
print("expected:", expected)
print("found:", found)
sys.exit(0 if found == expected else 1)
PY
    [ "$status" -eq 0 ]
}

@test "T007: init-project.md hook table matches the manifest (vendored copy)" {
    run python3 - "$MANIFEST" "$REPO_ROOT/.claude/commands/init-project.md" <<'PY'
import json, re, sys

manifest = json.load(open(sys.argv[1]))
text = open(sys.argv[2]).read()
m = re.search(r'ENSEMBLE:HOOKS-TABLE:BEGIN.*?ENSEMBLE:HOOKS-TABLE:END', text, re.DOTALL)
if not m:
    print("markers not found")
    sys.exit(1)
block = m.group(0)

# A hookType:"prompt" entry is rendered as its DELIVERED artifact,
# .claude/hooks/prompts/<promptFile> — its "file" is an identifier and there is
# no .claude/hooks/<file> in a scaffolded project to point a reader at
# (4.1.11 / DISC-B009). Mirrors delivered_path() in generate-hooks-artifacts.sh.
def rendered(h):
    if h.get("hookType") == "prompt":
        return "prompts/" + h["promptFile"]
    return h["file"]

event_hooks = [rendered(h) for h in manifest["hooks"] if h.get("event") is not None]
other_hooks = [rendered(h) for h in manifest["hooks"] if h.get("event") is None]
expected = event_hooks + other_hooks

# The optional second path segment picks up prompts/<file>.md without also
# matching the trailing `.claude/hooks/lib/` mention (nothing follows its slash).
found = re.findall(r'`\.claude/hooks/([\w.\-]+(?:/[\w.\-]+)?)`', block)
print("expected:", expected)
print("found:", found)
sys.exit(0 if found == expected else 1)
PY
    [ "$status" -eq 0 ]
}

@test "T007: generate-hooks-artifacts.sh --check exits 0 on a clean tree" {
    _needs_generator_normalize
    [ -f "$GEN_ARTIFACTS_SCRIPT" ]
    run "$GEN_ARTIFACTS_SCRIPT" --check
    [ "$status" -eq 0 ]
}

# The --check flag was silently broken: bash passes the lowercase string
# "true", the python compared it against "True", so the comparison was always
# false and --check never detected drift — it would report CI green on a
# drifted tree. A test that only exercises the clean-tree case (above) would
# not have caught this; the drift case is the one that matters.
@test "T007: generate-hooks-artifacts.sh --check exits non-zero when settings.json template is drifted" {
    _needs_generator_normalize
    [ -f "$GEN_ARTIFACTS_SCRIPT" ]
    local target="$REPO_ROOT/packages/core/templates/claude-directory/settings.json"
    _track_for_restore "$target"

    python3 - "$target" <<'PY'
import json, sys
path = sys.argv[1]
with open(path) as fh:
    data = json.load(fh)
data["hooks"]["UserPromptSubmit"][0]["hooks"][0]["timeout"] = 999999
with open(path, "w") as fh:
    json.dump(data, fh, indent=2)
    fh.write("\n")
PY

    run "$GEN_ARTIFACTS_SCRIPT" --check
    [ "$status" -ne 0 ]
    [[ "$output" == *"DRIFT"* ]]
}

@test "T007: generate-hooks-artifacts.sh --check exits non-zero when init-project.md hook table is drifted" {
    _needs_generator_normalize
    [ -f "$GEN_ARTIFACTS_SCRIPT" ]
    local target="$REPO_ROOT/packages/core/commands/init-project.md"
    _track_for_restore "$target"

    python3 - "$target" <<'PY'
import sys
path = sys.argv[1]
text = open(path).read()
marker = "ENSEMBLE:HOOKS-TABLE:BEGIN — generated by packages/core/scripts/generate-hooks-artifacts.sh; edits are overwritten -->"
text = text.replace(marker, marker + "\n\nEXTRA DRIFTED LINE THAT DOES NOT MATCH THE MANIFEST", 1)
open(path, "w").write(text)
PY

    run "$GEN_ARTIFACTS_SCRIPT" --check
    [ "$status" -ne 0 ]
    [[ "$output" == *"DRIFT"* ]]
}

# =============================================================================
# DISC-B005: manifest "hookType" ("command" | "prompt") + generator support.
#
# No manifest entry has hookType:"prompt" yet — DISC-B008 (Phase 4) is what
# actually converts async-discipline.js, subagent-discipline.js, and
# autonomy-discipline.js. These tests prove the CAPABILITY: that a
# hookType:"prompt" entry generates the correct settings.json shape, that
# --check catches drift in it, and that scaffold-project.sh delivers the
# entry's promptFile. The isolated tests below never touch real repo state
# (they source scaffold-project.sh's functions against synthetic fixtures in
# $TEST_DIR); the two end-to-end tests mutate the real manifest/settings.json
# via _track_for_restore()/_track_for_deletion(), exactly like the existing
# T007 drift tests above, restoring everything in teardown().
# =============================================================================

@test "hookType: manifest_shippable_prompts emits promptFile only for shippable hookType:prompt entries" {
    cat > "$TEST_DIR/synthetic-manifest.json" <<'JSON'
{
  "hooks": [
    { "file": "a.js", "event": "Stop", "matcher": "", "order": 1, "timeout": 5, "registration": "command", "shippable": true },
    { "file": "b.js", "event": "Stop", "matcher": "", "order": 2, "timeout": 20, "registration": "prompt", "shippable": true, "hookType": "prompt", "promptFile": "b.md" },
    { "file": "c.js", "event": "SubagentStop", "matcher": "", "order": 1, "timeout": 20, "registration": "prompt", "shippable": false, "hookType": "prompt", "promptFile": "c.md" },
    { "file": "d.js", "event": "Stop", "matcher": "", "order": 3, "timeout": 20, "registration": "prompt", "shippable": true, "hookType": "prompt", "promptFile": "b.md" }
  ]
}
JSON

    run bash -c "source '$SCAFFOLD_SCRIPT'; manifest_shippable_prompts '$TEST_DIR/synthetic-manifest.json'"
    [ "$status" -eq 0 ]
    # b.js and d.js share promptFile "b.md" (shippable) -> deduped to one row.
    # c.js is hookType:"prompt" but NOT shippable -> excluded.
    # a.js is hookType absent (defaults to "command") -> never appears here.
    [ "$output" = "b.md" ]
}

@test "hookType: manifest_shippable_prompts rejects a promptFile with a path traversal component" {
    cat > "$TEST_DIR/synthetic-manifest.json" <<'JSON'
{
  "hooks": [
    { "file": "evil.js", "event": "Stop", "matcher": "", "order": 1, "timeout": 20, "registration": "prompt", "shippable": true, "hookType": "prompt", "promptFile": "../../../etc/passwd" }
  ]
}
JSON

    run bash -c "source '$SCAFFOLD_SCRIPT'; manifest_shippable_prompts '$TEST_DIR/synthetic-manifest.json'"
    [ "$status" -ne 0 ]
    [[ "$output" == *"ERROR"* ]]
    [[ "$output" == *"flat basename"* ]]
}

@test "hookType: copy_hook_prompts delivers promptFile into <dest>/prompts/" {
    mkdir -p "$TEST_DIR/src-prompts" "$TEST_DIR/dest"
    printf 'Example prompt text.\n' > "$TEST_DIR/src-prompts/example.md"
    cat > "$TEST_DIR/synthetic-manifest.json" <<'JSON'
{
  "hooks": [
    { "file": "example.js", "event": "Stop", "matcher": "", "order": 1, "timeout": 20, "registration": "prompt", "shippable": true, "hookType": "prompt", "promptFile": "example.md" }
  ]
}
JSON

    run bash -c "source '$SCAFFOLD_SCRIPT'; FORCE=false; REFRESH=false; copy_hook_prompts '$TEST_DIR/synthetic-manifest.json' '$TEST_DIR/src-prompts' '$TEST_DIR/dest'"
    [ "$status" -eq 0 ]
    [ -f "$TEST_DIR/dest/prompts/example.md" ]
    run diff "$TEST_DIR/src-prompts/example.md" "$TEST_DIR/dest/prompts/example.md"
    [ "$status" -eq 0 ]
}

@test "hookType: copy_hook_prompts in --refresh mode never creates <dest>/prompts/ that didn't already exist" {
    mkdir -p "$TEST_DIR/src-prompts" "$TEST_DIR/dest"
    printf 'Example prompt text.\n' > "$TEST_DIR/src-prompts/example.md"
    cat > "$TEST_DIR/synthetic-manifest.json" <<'JSON'
{
  "hooks": [
    { "file": "example.js", "event": "Stop", "matcher": "", "order": 1, "timeout": 20, "registration": "prompt", "shippable": true, "hookType": "prompt", "promptFile": "example.md" }
  ]
}
JSON

    run bash -c "source '$SCAFFOLD_SCRIPT'; FORCE=false; REFRESH=true; copy_hook_prompts '$TEST_DIR/synthetic-manifest.json' '$TEST_DIR/src-prompts' '$TEST_DIR/dest'"
    [ "$status" -eq 0 ]
    [ ! -d "$TEST_DIR/dest/prompts" ]
}

# End-to-end: prove generate-hooks-artifacts.sh's hookType:"prompt" support
# against the REAL manifest/settings.json, via a disposable fixture entry
# that is NOT shippable (so it never touches packages/full/hooks/ or the
# scaffold copy list — those get their own dedicated symlink test below).
# Mutates real repo files; restored/deleted in teardown() regardless of
# outcome.
@test "hookType: generate-hooks-artifacts.sh emits a type:prompt block, and --check detects drift in it" {
    _needs_generator_normalize
    [ -f "$GEN_ARTIFACTS_SCRIPT" ]
    local manifest_target="$REPO_ROOT/packages/core/hooks/hooks.manifest.json"
    local settings_target="$REPO_ROOT/packages/core/templates/claude-directory/settings.json"
    local prompt_fixture="$REPO_ROOT/packages/core/hooks/prompts/_zz-disc-b005-fixture.md"
    # generate-hooks-artifacts.sh regenerates ALL of its consumers on every
    # write-mode run, not just the ones this test's assertions inspect — the
    # init-project.md hook table (core + vendored copies) picks up the
    # fixture's file name too, and the plugin-only sync step then propagates
    # the mutated core copy. All four must be tracked or teardown() leaves
    # the repo dirty even though the test's own assertions never look at them.
    _track_for_restore "$manifest_target"
    _track_for_restore "$settings_target"
    _track_for_restore "$REPO_ROOT/packages/core/commands/init-project.md"
    _track_for_restore "$REPO_ROOT/.claude/commands/init-project.md"
    _track_for_restore "$REPO_ROOT/packages/full/commands/plugin-only/init-project.md"
    _track_for_deletion "$prompt_fixture"

    printf 'FIXTURE PROMPT TEXT — DISC-B005 test only, not a real hook.\n' > "$prompt_fixture"

    python3 - "$manifest_target" <<PY
import json
path = "$manifest_target"
with open(path) as fh:
    data = json.load(fh)
data["hooks"].append({
    "file": "_zz-disc-b005-fixture.js",
    "event": "Stop",
    "matcher": "",
    "order": 99,
    "timeout": 17,
    "registration": "prompt",
    "shippable": False,
    "hookType": "prompt",
    "promptFile": "_zz-disc-b005-fixture.md",
    "model": "claude-haiku-4-5-20251001",
    "description": "DISC-B005 test fixture — deleted by teardown()."
})
with open(path, "w") as fh:
    json.dump(data, fh, indent=2)
    fh.write("\n")
PY

    run "$GEN_ARTIFACTS_SCRIPT"
    [ "$status" -eq 0 ]

    run python3 - "$settings_target" <<'PY'
import json, sys
settings = json.load(open(sys.argv[1]))
stop_group = settings["hooks"]["Stop"]
entries = stop_group[0]["hooks"]
# Filter by the fixture's own distinctive prompt text rather than "the only
# type:prompt entry" — async-discipline.js and autonomy-discipline.js are
# real hookType:"prompt" entries too (DISC-B008) and share this Stop group.
fixture = [h for h in entries if h.get("type") == "prompt" and h.get("prompt", "").startswith("FIXTURE PROMPT TEXT")]
if len(fixture) != 1:
    print(f"expected exactly one fixture type:prompt entry in Stop, got {len(fixture)}")
    sys.exit(1)
h = fixture[0]
ok = (
    h.get("prompt") == "FIXTURE PROMPT TEXT — DISC-B005 test only, not a real hook."
    and h.get("timeout") == 17
    and h.get("model") == "claude-haiku-4-5-20251001"
    and "command" not in h
    and "continueOnBlock" not in h
)
if not ok:
    print("unexpected entry shape:", json.dumps(h, indent=2))
sys.exit(0 if ok else 1)
PY
    [ "$status" -eq 0 ]

    # --check must be clean immediately after a fresh regeneration.
    run "$GEN_ARTIFACTS_SCRIPT" --check
    [ "$status" -eq 0 ]

    # Now prove --check actually detects drift in the NEW field: hand-edit
    # the generated prompt text so it no longer matches promptFile's content
    # (simulating someone hand-editing settings.json, or promptFile changing
    # without regeneration — exactly the silent-divergence failure mode this
    # project has been bitten by repeatedly).
    python3 - "$settings_target" <<PY
import json
path = "$settings_target"
with open(path) as fh:
    data = json.load(fh)
for h in data["hooks"]["Stop"][0]["hooks"]:
    if h.get("type") == "prompt":
        h["prompt"] = "DRIFTED — does not match promptFile on disk"
with open(path, "w") as fh:
    json.dump(data, fh, indent=2)
    fh.write("\n")
PY

    run "$GEN_ARTIFACTS_SCRIPT" --check
    [ "$status" -ne 0 ]
    [[ "$output" == *"DRIFT"* ]]
}

# End-to-end: a SHIPPABLE hookType:"prompt" entry must get a
# packages/full/hooks/prompts/<promptFile> symlink, and --check must catch it
# going stale — the "symlink guard" pattern extended to prompt files.
@test "hookType: shippable promptFile gets a packages/full/hooks/prompts/ symlink, and --check detects a broken one" {
    _needs_generator_normalize
    [ -f "$GEN_ARTIFACTS_SCRIPT" ]
    local manifest_target="$REPO_ROOT/packages/core/hooks/hooks.manifest.json"
    local prompt_fixture="$REPO_ROOT/packages/core/hooks/prompts/_zz-disc-b005-symlink-fixture.md"
    local full_hooks_link="$REPO_ROOT/packages/full/hooks/prompts/_zz-disc-b005-symlink-fixture.md"
    # See the previous test's comment: a write-mode run regenerates every
    # consumer, not just the symlink this test asserts on.
    _track_for_restore "$manifest_target"
    _track_for_restore "$REPO_ROOT/packages/core/templates/claude-directory/settings.json"
    _track_for_restore "$REPO_ROOT/packages/core/commands/init-project.md"
    _track_for_restore "$REPO_ROOT/.claude/commands/init-project.md"
    _track_for_restore "$REPO_ROOT/packages/full/commands/plugin-only/init-project.md"
    _track_for_deletion "$prompt_fixture"
    _track_for_deletion "$full_hooks_link"

    printf 'FIXTURE PROMPT TEXT — DISC-B005 symlink test only.\n' > "$prompt_fixture"

    python3 - "$manifest_target" <<PY
import json
path = "$manifest_target"
with open(path) as fh:
    data = json.load(fh)
data["hooks"].append({
    "file": "_zz-disc-b005-symlink-fixture.js",
    "event": "SubagentStop",
    "matcher": "",
    "order": 99,
    "timeout": 17,
    "registration": "prompt",
    "shippable": True,
    "hookType": "prompt",
    "promptFile": "_zz-disc-b005-symlink-fixture.md",
    "description": "DISC-B005 test fixture — deleted by teardown()."
})
with open(path, "w") as fh:
    json.dump(data, fh, indent=2)
    fh.write("\n")
PY

    run "$GEN_ARTIFACTS_SCRIPT"
    [ "$status" -eq 0 ]
    [ -L "$full_hooks_link" ]
    [ "$(readlink "$full_hooks_link")" = "../../../core/hooks/prompts/_zz-disc-b005-symlink-fixture.md" ]

    run "$GEN_ARTIFACTS_SCRIPT" --check
    [ "$status" -eq 0 ]

    # Deliberately break the symlink (point it somewhere wrong) and prove
    # --check catches it, exactly as it already does for hook-script symlinks.
    rm -f "$full_hooks_link"
    ln -s "../../../core/hooks/prompts/some-other-file.md" "$full_hooks_link"

    run "$GEN_ARTIFACTS_SCRIPT" --check
    [ "$status" -ne 0 ]
    [[ "$output" == *"DRIFT"* ]]
}

# =============================================================================
# RUNTIME-T008: end-to-end scaffold parity — the Phase 2 gate
#
# A freshly scaffolded project must register the same hook set this repo
# runs. Checked against both the working tree (fast, always runs) and the
# installed plugin cache (the real regression guard for commit d969eb3, which
# shipped a manifest that existed in packages/core/ but never reached
# packages/full/ — the working-tree-only check would have stayed green while
# every real scaffold silently no-opped the feature). The cache check skips
# cleanly when no plugin is installed or its version doesn't match this
# checkout, since CI has no plugin installed.
# =============================================================================

@test "T008: scaffolded settings.json hooks block matches this repo's own .claude/settings.json" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run python3 - "$TEST_DIR/.claude/settings.json" "$REPO_ROOT/.claude/settings.json" <<'PY'
import json, sys
a = json.load(open(sys.argv[1]))["hooks"]
b = json.load(open(sys.argv[2]))["hooks"]
ok = list(a.keys()) == list(b.keys()) and a == b
if not ok:
    print("scaffolded:", json.dumps(a, indent=2))
    print("repo:", json.dumps(b, indent=2))
sys.exit(0 if ok else 1)
PY
    [ "$status" -eq 0 ]
}

@test "T008: scaffolded project matches the installed plugin cache (skips if absent/stale)" {
    local installed_json="$HOME/.claude/plugins/installed_plugins.json"
    if [[ ! -f "$installed_json" ]]; then
        skip "no installed_plugins.json — no plugin installed in this environment"
    fi

    local cache_info
    cache_info="$(python3 -c "
import json
d = json.load(open('$installed_json'))
entries = d.get('plugins', {}).get('full@ensemble-vnext') or []
if entries:
    e = entries[0]
    print(e.get('installPath', ''))
    print(e.get('version', ''))
" 2>/dev/null)" || cache_info=""

    local cache_path cache_version
    cache_path="$(printf '%s' "$cache_info" | sed -n '1p')"
    cache_version="$(printf '%s' "$cache_info" | sed -n '2p')"

    if [[ -z "$cache_path" || ! -d "$cache_path" ]]; then
        skip "no installed plugin cache entry found for full@ensemble-vnext"
    fi

    local plugin_manifest="$REPO_ROOT/packages/full/.claude-plugin/plugin.json"
    local repo_version
    repo_version="$(python3 -c "import json; print(json.load(open('$plugin_manifest')).get('version',''))" 2>/dev/null)" || repo_version=""

    if [[ -z "$repo_version" || "$cache_version" != "$repo_version" ]]; then
        skip "installed plugin cache is version '$cache_version', repo checkout is '$repo_version' — no matching plugin installed"
    fi

    local cache_manifest="$cache_path/hooks/hooks.manifest.json"
    if [[ ! -f "$cache_manifest" ]]; then
        skip "installed plugin cache has no hooks.manifest.json at $cache_manifest"
    fi

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$cache_path" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run python3 - "$cache_manifest" "$TEST_DIR" <<'PY'
import json, os, sys
manifest = json.load(open(sys.argv[1]))
target = sys.argv[2]
# hookType:"prompt" entries ship promptFile (see the dedicated hookType
# tests), not "file" as a runtime script — exclude them here or this
# invariant would demand a dangling packages/full/hooks/<file> symlink
# (or scaffolded copy) for something with nothing to link/copy.
shippable = {h["file"] for h in manifest["hooks"] if h.get("shippable") and h.get("hookType") != "prompt"}
hooks_dir = os.path.join(target, ".claude/hooks")
# package.json is the CommonJS marker the scaffold writes itself, not a hook.
on_disk = {f for f in os.listdir(hooks_dir) if os.path.isfile(os.path.join(hooks_dir, f))} - {"package.json"}
missing = sorted(shippable - on_disk)
extra = sorted(on_disk - shippable)
print("missing:", missing)
print("extra:", extra)
sys.exit(1 if (missing or extra) else 0)
PY
    [ "$status" -eq 0 ]
}

# =============================================================================
# B-1 regression: packages/full/commands/plugin-only/{init-project,rebase-project}.md
# must be REAL FILES byte-identical to packages/core/commands/.
#
# They were symlinked in 4.1.2 to stop them going stale, and these tests asserted
# that. Both the change and the tests were wrong: Claude Code does not load plugin
# commands through symlinks, so `claude plugin details` reported Skills (0)
# instead of Skills (2) and /init-project became "Unknown command" — the plugin's
# only two commands, and therefore its entire purpose. The tests passed the whole
# time, because a symlink resolving on the filesystem says nothing about whether
# the plugin loads it.
#
# Staleness is real (the shipped copy had drifted two releases and still
# documented a deleted hook), so it is solved by generate-hooks-artifacts.sh
# instead: it syncs these copies and its --check fails on drift OR on a symlink.
# =============================================================================

@test "B-1: plugin-only commands are REAL FILES byte-identical to core" {
    local plugin_only="$REPO_ROOT/packages/full/commands/plugin-only"

    for name in init-project.md rebase-project.md; do
        local shipped="$plugin_only/$name"
        local core="$REPO_ROOT/packages/core/commands/$name"

        [ ! -L "$shipped" ] || {
            echo "$shipped is a SYMLINK — Claude Code will not load plugin commands"
            echo "through symlinks; the plugin silently exposes zero commands."
            return 1
        }
        [ -f "$shipped" ] || { echo "missing $shipped"; return 1; }

        run diff "$core" "$shipped"
        [ "$status" -eq 0 ]
    done
}

@test "B-1: plugin-only contains exactly init-project.md and rebase-project.md" {
    local plugin_only="$REPO_ROOT/packages/full/commands/plugin-only"
    run python3 -c "
import os, sys
d = sys.argv[1]
names = sorted(f for f in os.listdir(d) if f.endswith('.md'))
print('\n'.join(names))
" "$plugin_only"
    [ "$status" -eq 0 ]
    [ "$output" = "$(printf 'init-project.md\nrebase-project.md')" ]
}

# =============================================================================
# RUNTIME-T001: --refresh cases
#
# docs/TRD/runtime-refresh.md §2.2/§3.2 — --refresh replaces only components
# already present under the target's .claude/, never creates, never deletes.
# =============================================================================

@test "RUNTIME-T001: --refresh flag is accepted" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    # Populate the target with a full scaffold first so there is something
    # already present to refresh.
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
}

@test "RUNTIME-T001: --refresh and --force together exits non-zero" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --refresh --force --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -ne 0 ]
    [[ "$output" == *"mutually exclusive"* ]]
}

@test "RUNTIME-T001: refresh performs no mkdir of absent directories" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    # TEST_DIR exists (mktemp -d) but has no .claude/ at all — nothing has
    # ever been scaffolded here.
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [ ! -d "$TEST_DIR/.claude" ]
    [ ! -d "$TEST_DIR/docs" ]
    [ ! -d "$TEST_DIR/.trd-state" ]
}

@test "RUNTIME-T001: REFRESH_SUMMARY is the last line of stdout and counts match actual changes" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    # Full scaffold populates every present component.
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local expected_commands expected_agents
    expected_commands=$(ls -1 "$TEST_DIR/.claude/commands/"*.md 2>/dev/null | wc -l | tr -d ' ')
    expected_agents=$(ls -1 "$TEST_DIR/.claude/agents/"*.md 2>/dev/null | wc -l | tr -d ' ')

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # Last line of stdout must be the REFRESH_SUMMARY tally.
    local last_line
    last_line="$(printf '%s\n' "$output" | tail -1)"
    [[ "$last_line" =~ ^REFRESH_SUMMARY\ commands=[0-9]+\ workflows=[0-9]+\ contracts=[0-9]+\ libs=[0-9]+\ agents=[0-9]+\ hooks=[0-9]+\ skills=[0-9]+$ ]]

    local actual_commands actual_agents
    actual_commands="$(printf '%s' "$last_line" | sed -n 's/.*commands=\([0-9][0-9]*\).*/\1/p')"
    actual_agents="$(printf '%s' "$last_line" | sed -n 's/.*agents=\([0-9][0-9]*\).*/\1/p')"

    # Every command/agent already present gets refreshed (present-only, and
    # all of them are present since the prior run was a full scaffold).
    [ "$actual_commands" -eq "$expected_commands" ]
    [ "$actual_agents" -eq "$expected_agents" ]
}

# =============================================================================
# RUNTIME-T002: present-only semantics
# =============================================================================

@test "RUNTIME-T002: absent command stays absent after refresh" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -f "$TEST_DIR/.claude/commands/fold-prompt.md" ]

    rm -f "$TEST_DIR/.claude/commands/fold-prompt.md"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    # INVERTED 2026-08-21 to match the behaviour scaffold-project.sh has actually
    # had since 2026-08-16. This test asserted "never recreated — refresh must not
    # un-curate", and it has been failing ever since, unseen, because a missing
    # @test header stopped this whole file from gathering.
    #
    # The two intents genuinely conflict and cannot both be satisfied: from the
    # destination directory alone, "the user deleted this command" and "this
    # command is new in this version" are the same observation — an absent file.
    #
    # Completeness won, on measured harm: withholding new commands handed a
    # project the new implement-trd.md while withholding the audit-build.md it
    # hands off to. Un-curation is the milder cost — a deleted command reappears
    # and the user deletes it again.
    #
    # KNOWN INCONSISTENCY, recorded not fixed: agents did NOT get this change, so
    # "absent agent stays absent" (the next test) still holds. Commands and agents
    # therefore behave differently on refresh. Resolving that properly needs an
    # explicit record of intentional removals, which nothing has today.
    [ -f "$TEST_DIR/.claude/commands/fold-prompt.md" ]
}

@test "RUNTIME-T002: absent agent stays absent after refresh" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -f "$TEST_DIR/.claude/agents/mobile-implementer.md" ]

    rm -f "$TEST_DIR/.claude/agents/mobile-implementer.md"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    [ ! -f "$TEST_DIR/.claude/agents/mobile-implementer.md" ]
}

@test "RUNTIME-T002: present command is replaced (drift removed)" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -f "$TEST_DIR/.claude/commands/create-prd.md" ]

    printf '%s\n' "DRIFT_MARKER_SHOULD_BE_REMOVED" > "$TEST_DIR/.claude/commands/create-prd.md"
    grep -q "DRIFT_MARKER_SHOULD_BE_REMOVED" "$TEST_DIR/.claude/commands/create-prd.md"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run grep -q "DRIFT_MARKER_SHOULD_BE_REMOVED" "$TEST_DIR/.claude/commands/create-prd.md"
    [ "$status" -ne 0 ]

    # Restored to the plugin's actual content.
    run diff "$TEST_DIR/.claude/commands/create-prd.md" "$plugin_dir/../core/commands/create-prd.md"
    [ "$status" -eq 0 ]
}

# =============================================================================
# RUNTIME-T003: authored-rule protection
# =============================================================================

@test "RUNTIME-T003: a locally modified constitution.md survives refresh byte-identical" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    printf '%s\n' "# My locally authored constitution" > "$TEST_DIR/.claude/rules/constitution.md"
    local sha_before
    sha_before="$(shasum "$TEST_DIR/.claude/rules/constitution.md" | awk '{print $1}')"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local sha_after
    sha_after="$(shasum "$TEST_DIR/.claude/rules/constitution.md" | awk '{print $1}')"
    [ "$sha_before" = "$sha_after" ]
}

@test "RUNTIME-T003: a locally modified stack.md survives refresh byte-identical" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    printf '%s\n' "# My locally authored stack" > "$TEST_DIR/.claude/rules/stack.md"
    local sha_before
    sha_before="$(shasum "$TEST_DIR/.claude/rules/stack.md" | awk '{print $1}')"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local sha_after
    sha_after="$(shasum "$TEST_DIR/.claude/rules/stack.md" | awk '{print $1}')"
    [ "$sha_before" = "$sha_after" ]
}

@test "RUNTIME-T003: a locally modified process.md survives refresh byte-identical" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    printf '%s\n' "# My locally authored process" > "$TEST_DIR/.claude/rules/process.md"
    local sha_before
    sha_before="$(shasum "$TEST_DIR/.claude/rules/process.md" | awk '{print $1}')"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local sha_after
    sha_after="$(shasum "$TEST_DIR/.claude/rules/process.md" | awk '{print $1}')"
    [ "$sha_before" = "$sha_after" ]
}

@test "RUNTIME-T003: a locally modified verification.md survives refresh byte-identical" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    printf '%s\n' "# My locally authored verification environments" > "$TEST_DIR/.claude/rules/verification.md"
    local sha_before
    sha_before="$(shasum "$TEST_DIR/.claude/rules/verification.md" | awk '{print $1}')"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local sha_after
    sha_after="$(shasum "$TEST_DIR/.claude/rules/verification.md" | awk '{print $1}')"
    [ "$sha_before" = "$sha_after" ]
}

@test "DSGN-P001: a filled design.md survives refresh byte-identical" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -f "$TEST_DIR/.claude/rules/design.md" ]

    printf '%s\n' "# My locally authored design rules" > "$TEST_DIR/.claude/rules/design.md"
    local sha_before
    sha_before="$(shasum "$TEST_DIR/.claude/rules/design.md" | awk '{print $1}')"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local sha_after
    sha_after="$(shasum "$TEST_DIR/.claude/rules/design.md" | awk '{print $1}')"
    [ "$sha_before" = "$sha_after" ]
}

@test "RUNTIME-T003: a framework rule (autonomy.md) IS refreshed" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -f "$TEST_DIR/.claude/rules/autonomy.md" ]

    printf '%s\n' "DRIFTED AUTONOMY CONTENT" > "$TEST_DIR/.claude/rules/autonomy.md"
    grep -q "DRIFTED AUTONOMY CONTENT" "$TEST_DIR/.claude/rules/autonomy.md"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    run grep -q "DRIFTED AUTONOMY CONTENT" "$TEST_DIR/.claude/rules/autonomy.md"
    [ "$status" -ne 0 ]

    local rules_src="$SCRIPT_DIR/../templates/claude-directory/rules/autonomy.md"
    run diff "$TEST_DIR/.claude/rules/autonomy.md" "$rules_src"
    [ "$status" -eq 0 ]
}

@test "RUNTIME-T003: .trd-state/ is never touched by refresh" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    printf '%s\n' '{"prd": "docs/PRD/marker.md", "branch": "marker-branch"}' > "$TEST_DIR/.trd-state/current.json"
    mkdir -p "$TEST_DIR/.trd-state/some-feature"
    printf '%s\n' '{"tasks": {}}' > "$TEST_DIR/.trd-state/some-feature/implement.json"

    local sha_before
    sha_before="$(find "$TEST_DIR/.trd-state" -type f -exec shasum {} \; | sort | shasum | awk '{print $1}')"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local sha_after
    sha_after="$(find "$TEST_DIR/.trd-state" -type f -exec shasum {} \; | sort | shasum | awk '{print $1}')"
    [ "$sha_before" = "$sha_after" ]
}

@test "SHIP-B001: a filled ship.md survives refresh byte-identical" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -f "$TEST_DIR/.claude/rules/ship.md" ]

    printf '%s\n' "# My locally authored release policy" > "$TEST_DIR/.claude/rules/ship.md"
    local sha_before
    sha_before="$(shasum "$TEST_DIR/.claude/rules/ship.md" | awk '{print $1}')"

    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]

    local sha_after
    sha_after="$(shasum "$TEST_DIR/.claude/rules/ship.md" | awk '{print $1}')"
    [ "$sha_before" = "$sha_after" ]
}

# ---------------------------------------------------------------------------
# rebase-project.md governance lists (FIX-001)
#
# The command is prose the model follows, so a governance list that omits
# verification.md tells it nothing protects that file, and a list of framework
# rules that says "etc." leaves a fourth shipped rule unnamed. These tests key
# on single lines because a governance list and a framework list can share one
# paragraph.
# ---------------------------------------------------------------------------

rebase_cmd() { echo "$SCRIPT_DIR/../commands/rebase-project.md"; }

# Rule files the script refreshes: the template directory minus AUTHORED_RULES,
# read from scaffold-project.sh itself so the test cannot drift from it.
framework_rules() {
    local authored rules_dir f
    authored="$(grep -E 'local AUTHORED_RULES=\(' "$SCAFFOLD_SCRIPT" | grep -oE '"[^"]+\.md"' | tr -d '"')"
    rules_dir="$SCRIPT_DIR/../templates/claude-directory/rules"
    for f in "$rules_dir"/*.md; do
        f="$(basename "$f")"
        printf '%s\n' "$authored" | grep -qx "$f" || echo "$f"
    done
}

@test "rebase-project.md: every governance list naming process.md also names verification.md" {
    local cmd missing=""
    cmd="$(rebase_cmd)"
    while IFS=: read -r n line; do
        case "$line" in *verification.md*) continue ;; esac
        # A one-file-per-bullet list: verification.md must follow within 2 lines.
        if printf '%s' "$line" | grep -qE '^[[:space:]]*- `[^`]*process\.md`[[:space:]]*$' \
           && sed -n "$((n+1)),$((n+2))p" "$cmd" | grep -q 'verification\.md'; then
            continue
        fi
        missing="$missing $n"
    done < <(grep -n 'process\.md' "$cmd")
    [ -z "$missing" ] || { echo "process.md without verification.md on lines:$missing"; false; }
}

@test "rebase-project.md: no line lists verification.md as a framework rule" {
    local rules bad="" r
    rules="$(framework_rules)"
    while IFS=: read -r n line; do
        for r in $rules; do
            case "$line" in *"$r"*) bad="$bad $n"; break ;; esac
        done
    done < <(grep -n 'verification\.md' "$(rebase_cmd)")
    [ -z "$bad" ] || { echo "verification.md shares a line with a framework rule on lines:$bad"; false; }
}

@test "rebase-project.md: framework rules named equal the template rules directory minus AUTHORED_RULES" {
    local expected named
    expected="$(framework_rules | sort -u)"
    [ -n "$expected" ]
    named="$(grep -oE '[a-z][a-z-]*\.md' "$(rebase_cmd)" | sort -u \
        | while read -r f; do [ -f "$SCRIPT_DIR/../templates/claude-directory/rules/$f" ] && echo "$f"; done \
        | grep -vxF "$(grep -E 'local AUTHORED_RULES=\(' "$SCAFFOLD_SCRIPT" | grep -oE '"[^"]+\.md"' | tr -d '"')" || true)"
    [ "$expected" = "$named" ]
}

@test "rebase-project.md: no open-ended rule lists" {
    local cmd="$(rebase_cmd)" hits
    hits="$(grep -nE '`(autonomy|async-discipline|command-status)\.md`?,? ?(…|etc\.)|any future additions|Every `\.md` file in' "$cmd" || true)"
    [ -z "$hits" ] || { echo "$hits"; false; }
}

# ---------------------------------------------------------------------------
# FIX-002: --agent-status / --sync-agents (rebase-governance-and-agent-diff)
#
# /rebase-project used to diff agents byte-for-byte, so every agent looked
# "updated" (the project copy carries generated skills: + marked section) and
# the hand copy then stripped those preloads. The script now owns the agent step.
# ---------------------------------------------------------------------------

_agent_proj() {
    # Scaffolded project with injected agents, plus a private copy of the
    # plugin's agents-lib that a test may edit freely.
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    PROJ="$TEST_DIR/proj"; PLUG="$TEST_DIR/plug"
    mkdir -p "$PROJ/.claude" "$PLUG"
    printf 'jest\npytest\ndeveloping-with-python\n' > "$PROJ/.claude/selected-skills.txt"
    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" --copy-skills "$PROJ" >/dev/null 2>&1
    cp -R "$plugin_dir/agents-lib" "$PLUG/agents-lib"
}

_status_of() { printf '%s\n' "$1" | awk -F'\t' -v n="$2" '$2==n{print $1}'; }

@test "FIX-002 (a): injected project reports one unchanged line per plugin agent" {
    _agent_proj
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --agent-status '$PROJ' 2>/dev/null"
    [ "$status" -eq 0 ]
    local expected; expected="$(ls "$PLUG/agents-lib"/*.md | wc -l | tr -d ' ')"
    [ "$expected" -ge 13 ]
    [ "$(printf '%s\n' "$output" | wc -l | tr -d ' ')" -eq "$expected" ]
    [ "$(printf '%s\n' "$output" | grep -c '^unchanged'$'\t')" -eq "$expected" ]
}

@test "FIX-002 (b): a one-line body change reports that agent, only it, updated" {
    _agent_proj
    echo "A new line." >> "$PLUG/agents-lib/verify-app.md"
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --agent-status '$PROJ' 2>/dev/null"
    [ "$status" -eq 0 ]
    [ "$(_status_of "$output" verify-app)" = "updated" ]
    [ "$(printf '%s\n' "$output" | grep -vc '^unchanged'$'\t')" -eq 1 ]
}

@test "FIX-002 (c): missing project agent is new; extra project agent is custom" {
    _agent_proj
    rm "$PROJ/.claude/agents/verify-app.md"
    printf -- '---\nname: mine\n---\nhi\n' > "$PROJ/.claude/agents/mine.md"
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --agent-status '$PROJ' 2>/dev/null"
    [ "$status" -eq 0 ]
    [ "$(_status_of "$output" verify-app)" = "new" ]
    [ "$(_status_of "$output" mine)" = "custom" ]
}

@test "FIX-002 (d): editing only the skills: list or marked section reads unchanged" {
    _agent_proj
    local f="$PROJ/.claude/agents/verify-app.md"
    grep -q '^skills:' "$f"
    sed -i.bak -e 's/^  - jest$/  - something-else/' -e 's/^- \*\*jest\*\*.*/- **edited** — by hand/' "$f"
    rm -f "$f.bak"
    printf '\n\n' >> "$f"   # trailing whitespace at end of file only
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --agent-status '$PROJ' 2>/dev/null"
    [ "$(_status_of "$output" verify-app)" = "unchanged" ]
}

@test "FIX-002: a whitespace change inside the body is not hidden" {
    _agent_proj
    local f="$PROJ/.claude/agents/verify-app.md"
    # First top-level heading gains a space (portable: no GNU-only sed address).
    perl -0pi -e 's/\n# /\n#  /' "$f"
    ! cmp -s "$f" "$PLUG/agents-lib/verify-app.md"
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --agent-status '$PROJ' 2>/dev/null"
    [ "$(_status_of "$output" verify-app)" = "updated" ]
}

@test "FIX-002 (e): --sync-agents gives an updated agent the new body and its preloads" {
    _agent_proj
    echo "BRAND-NEW-PLUGIN-LINE" >> "$PLUG/agents-lib/verify-app.md"
    rm "$PROJ/.claude/agents/code-reviewer.md"
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --sync-agents '$PROJ' 2>/dev/null"
    [ "$status" -eq 0 ]
    [ "$(_status_of "$output" verify-app)" = "updated" ]
    [ "$(_status_of "$output" code-reviewer)" = "new" ]
    local f="$PROJ/.claude/agents/verify-app.md"
    grep -q 'BRAND-NEW-PLUGIN-LINE' "$f"
    grep -q '^skills:' "$f"
    grep -q 'ENSEMBLE:SKILLS:BEGIN' "$f"
    grep -q 'ENSEMBLE:SKILLS:BEGIN' "$PROJ/.claude/agents/code-reviewer.md"
    # a second look finds everything unchanged
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --agent-status '$PROJ' 2>/dev/null"
    [ "$(printf '%s\n' "$output" | grep -vc '^unchanged'$'\t')" -eq 0 ]
}

@test "FIX-002 (f): golden - inject output for a fixed selection is byte-identical" {
    local fx="$REPO_ROOT/test/integration/fixtures/agent-inject-golden"
    cp -R "$fx/input" "$TEST_DIR/g"
    run bash -c "cd '$TEST_DIR/g' && source '$SCAFFOLD_SCRIPT' && PLUGIN_DIR='$fx/plugin' inject_agent_skills ."
    [ "$status" -eq 0 ]
    local f
    for f in "$fx/expected"/*.md; do
        cmp "$f" "$TEST_DIR/g/.claude/agents/$(basename "$f")"
    done
}

@test "FIX-002 (g): --agent-status writes nothing under the project" {
    _agent_proj
    echo "x" >> "$PLUG/agents-lib/verify-app.md"
    ( cd "$PROJ" && find . -type f -exec cksum {} + | sort ) > "$TEST_DIR/before"
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --agent-status '$PROJ' >/dev/null 2>&1"
    [ "$status" -eq 0 ]
    ( cd "$PROJ" && find . -type f -exec cksum {} + | sort ) > "$TEST_DIR/after"
    cmp "$TEST_DIR/before" "$TEST_DIR/after"
}

@test "FIX-002 (g): combining either mode with --refresh or --force exits non-zero" {
    _agent_proj
    local m o
    for m in --agent-status --sync-agents; do
        for o in --refresh --force; do
            run "$SCAFFOLD_SCRIPT" --plugin-dir "$PLUG" "$m" "$o" "$PROJ"
            [ "$status" -ne 0 ]
        done
    done
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$PLUG" --agent-status --sync-agents "$PROJ"
    [ "$status" -ne 0 ]
    run "$SCAFFOLD_SCRIPT" --agent-status "$PROJ"
    [ "$status" -ne 0 ]
}

@test "FIX-002: against this repo's own agents, --agent-status reports every plugin agent unchanged" {
    [ -d "$REPO_ROOT/.claude/agents" ] || skip "no vendored agents in this checkout"
    local plugin_dir expected; plugin_dir="$(_get_plugin_dir)"
    expected="$(ls "$plugin_dir/agents-lib"/*.md | wc -l | tr -d ' ')"
    run bash -c "cd '$REPO_ROOT' && '$SCAFFOLD_SCRIPT' --plugin-dir '$plugin_dir' --agent-status . 2>/dev/null"
    [ "$status" -eq 0 ]
    [ "$(printf '%s\n' "$output" | grep -c '^unchanged'$'\t')" -eq "$expected" ]
}

@test "FIX-002: --sync-agents --new-only adds new agents with preloads and leaves updated ones" {
    _agent_proj
    echo "BRAND-NEW-PLUGIN-LINE" >> "$PLUG/agents-lib/verify-app.md"
    rm "$PROJ/.claude/agents/code-reviewer.md"
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --sync-agents --new-only '$PROJ' 2>/dev/null"
    [ "$status" -eq 0 ]
    [ "$(_status_of "$output" code-reviewer)" = "new" ]
    grep -q 'ENSEMBLE:SKILLS:BEGIN' "$PROJ/.claude/agents/code-reviewer.md"
    ! grep -q 'BRAND-NEW-PLUGIN-LINE' "$PROJ/.claude/agents/verify-app.md"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$PLUG" --agent-status --new-only "$PROJ"
    [ "$status" -ne 0 ]
}

@test "FIX-002: rebase-project.md delegates the agent steps to the engine in one call" {
    # WHY: the agent sync and preload steps are now the engine's (`scaffold-project.sh --rebase`);
    # the prompt must make that one call and carry no agent step or byte-diff instructions.
    local f="$SCRIPT_DIR/../commands/rebase-project.md"
    [ "$(grep -c 'scaffold-project.sh" --rebase' "$f")" -eq 1 ]
    ! grep -q -- '--sync-agents' "$f"
    ! grep -q -- '--agent-status' "$f"
    ! grep -q 'byte-level diff of the full file' "$f"
    # and the engine's post steps still run the preload step
    sed -n '/^rebase_post_steps() {/,/^}/p' "$SCAFFOLD_SCRIPT" | grep -q '_rebase_step inject_agent_skills'
}

# ---------------------------------------------------------------------------
# FIX-001: --sync-agents reconciles selected-skills.txt with installed skills
# (rebase-skill-selection-and-sync-report)
#
# The rebase's skill step adds and removes skill folders but never touched the
# selection file, so the preload step kept preloading removed skills and ignored
# added ones. The script now reconciles the file before the copy and the preload.
# ---------------------------------------------------------------------------

# Project whose selection is jest + pytest (NOT _agent_proj, which selects
# developing-with-python already), with a comment line between the names.
_recon_proj() {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    PROJ="$TEST_DIR/rproj"; PLUG="$plugin_dir"
    mkdir -p "$PROJ/.claude"
    printf 'jest\n# keep me\npytest\n' > "$PROJ/.claude/selected-skills.txt"
    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" --copy-skills "$PROJ" >/dev/null 2>&1
}

_recon_sync() {
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --sync-agents '$PROJ' 2>/dev/null"
    [ "$status" -eq 0 ]
}

@test "FIX-001 (a,b): an added skill is preloaded, a removed one is not, and the selection follows" {
    _recon_proj
    cp -R "$PLUG/skills-lib/developing-with-python" "$PROJ/.claude/skills/"
    rm -rf "$PROJ/.claude/skills/pytest"
    _recon_sync
    local agent="$PROJ/.claude/agents/backend-implementer.md"
    sed -n '/^skills:/,/^---/p' "$agent" | grep -q 'developing-with-python'
    # `! cmd` never fails a bats test unless it is the last line; `|| false` makes it count.
    ! sed -n '/^skills:/,/^---/p' "$agent" | grep -q 'pytest' || false
    grep -q 'developing-with-python' <(sed -n '/ENSEMBLE:SKILLS:BEGIN/,/ENSEMBLE:SKILLS:END/p' "$agent")
    local desc; desc="$(grep -m1 '^description:' "$PLUG/skills-lib/developing-with-python/SKILL.md" | sed 's/^description: *//' | cut -c1-30)"
    grep -qF -- "$desc" <(sed -n '/ENSEMBLE:SKILLS:BEGIN/,/ENSEMBLE:SKILLS:END/p' "$agent")
    local f
    for f in "$PROJ"/.claude/agents/*.md; do
        ! sed -n '/^skills:/,/^---/p' "$f" | grep -qE '^[[:space:]]*-?[[:space:]]*pytest[[:space:]]*$' || false
    done
    # Selection: drops pytest, appends the new skill after the kept lines.
    run cat "$PROJ/.claude/selected-skills.txt"
    [ "$output" = $'jest\n# keep me\ndeveloping-with-python' ]
}

@test "FIX-001 (c): framework and custom skill folders are not added to the selection" {
    _recon_proj
    mkdir -p "$PROJ/.claude/skills/my-custom-skill"
    echo "# custom" > "$PROJ/.claude/skills/my-custom-skill/SKILL.md"
    local fw; fw="$(grep -vE '^[[:space:]]*(#|$)' "$PLUG/skills-lib/framework-skills.txt" | head -1 | awk '{print $1}')"
    mkdir -p "$PROJ/.claude/skills/$fw"
    _recon_sync
    ! grep -qx 'my-custom-skill' "$PROJ/.claude/selected-skills.txt" || false
    ! grep -qx "$fw" "$PROJ/.claude/selected-skills.txt"
}

@test "FIX-001 (d): a selection file with no trailing newline gets the new skill on its own line" {
    _recon_proj
    printf 'jest\npytest' > "$PROJ/.claude/selected-skills.txt"
    cp -R "$PLUG/skills-lib/developing-with-python" "$PROJ/.claude/skills/"
    _recon_sync
    run cat "$PROJ/.claude/selected-skills.txt"
    [ "$output" = $'jest\npytest\ndeveloping-with-python' ]
}

@test "FIX-001 (e): with no selection file, --sync-agents creates none" {
    _recon_proj
    rm "$PROJ/.claude/selected-skills.txt"
    _recon_sync
    [ ! -e "$PROJ/.claude/selected-skills.txt" ]
}

@test "FIX-001: a CRLF selection line for a removed skill is still dropped" {
    _recon_proj
    printf 'jest\r\npytest\r\n' > "$PROJ/.claude/selected-skills.txt"
    rm -rf "$PROJ/.claude/skills/pytest"
    _recon_sync
    ! grep -q 'pytest' "$PROJ/.claude/selected-skills.txt" || false
    [ "$(grep -c 'jest' "$PROJ/.claude/selected-skills.txt")" -eq 1 ]
}

@test "FIX-001: an unchanged selection is left untouched" {
    _recon_proj
    local before; before="$(cat "$PROJ/.claude/selected-skills.txt")"
    _recon_sync
    [ "$(cat "$PROJ/.claude/selected-skills.txt")" = "$before" ]
    [ -z "$(ls "$PROJ"/.claude/selected-skills.txt.tmp.* 2>/dev/null)" ]
}

@test "FIX-001 (f): the engine reconciles the skill selection before the agent preloads; the prompt has one engine call" {
    # WHY: the preload step must see the reconciled selection or it preloads removed skills. That
    # order is now the engine's (selection, then preloads, in rebase_post_steps); the prompt no
    # longer sequences skill and agent steps itself.
    local f; f="$(rebase_cmd)"
    [ "$(grep -c 'scaffold-project.sh" --rebase' "$f")" -eq 1 ]
    ! grep -q '^#### 4\.[0-9]' "$f"
    local post sel pre
    post="$(sed -n '/^rebase_post_steps() {/,/^}/p' "$SCAFFOLD_SCRIPT")"
    sel="$(grep -n '_rebase_step reconcile_selected_skills' <<<"$post" | head -1 | cut -d: -f1)"
    pre="$(grep -n '_rebase_step inject_agent_skills' <<<"$post" | head -1 | cut -d: -f1)"
    [ -n "$sel" ] && [ -n "$pre" ]
    [ "$sel" -lt "$pre" ]
    diff -q "$f" "$REPO_ROOT/.claude/commands/rebase-project.md"
    diff -q "$f" "$REPO_ROOT/packages/full/commands/plugin-only/rebase-project.md"
}

# ---------------------------------------------------------------------------
# FIX-002: --sync-agents prints `refreshed` for an agent only its preloads changed
# (rebase-skill-selection-and-sync-report)
#
# Hashes are taken before the copy and after the preload step. `updated` keeps
# meaning "body replaced from the plugin"; `--agent-status` never prints refreshed.
# ---------------------------------------------------------------------------

_agent_sums() { ( cd "$PROJ/.claude/agents" && for f in *.md; do printf '%s\t%s\n' "${f%.md}" "$(cksum < "$f")"; done ); }

@test "FIX-002 refreshed (a,b,c): added skill refreshes rewritten agents only; second sync and --agent-status say unchanged" {
    _recon_proj
    _agent_sums > "$TEST_DIR/sums-before"
    cp -R "$PLUG/skills-lib/developing-with-python" "$PROJ/.claude/skills/"
    _recon_sync
    local out="$output"
    _agent_sums > "$TEST_DIR/sums-after"
    [ "$(_status_of "$out" backend-implementer)" = "refreshed" ]
    local name b a st
    while IFS=$'\t' read -r name b; do
        a="$(awk -F'\t' -v n="$name" '$1==n{print $2}' "$TEST_DIR/sums-after")"
        st="$(_status_of "$out" "$name")"
        if [ "$a" = "$b" ]; then [ "$st" = "unchanged" ]; else [ "$st" = "refreshed" ]; fi
    done < "$TEST_DIR/sums-before"
    # (b) idempotent
    _recon_sync
    [ "$(printf '%s\n' "$output" | grep -vc '^unchanged'$'\t')" -eq 0 ]
    # (c) read-only status never says refreshed
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --agent-status '$PROJ' 2>/dev/null"
    [ "$(_status_of "$output" backend-implementer)" = "unchanged" ]
    ! printf '%s\n' "$output" | grep -q '^refreshed'
}

@test "FIX-002 refreshed (d): a plugin body change still prints updated, not refreshed" {
    _agent_proj
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    # The private plugin copy has no skill library of its own; without one the
    # selection is never reconciled and the preloads never move.
    ln -s "$plugin_dir/skills-lib" "$PLUG/skills-lib"
    echo "BODY-CHANGE" >> "$PLUG/agents-lib/verify-app.md"
    rm -rf "$PROJ/.claude/skills/pytest"
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --sync-agents '$PROJ' 2>/dev/null"
    [ "$status" -eq 0 ]
    [ "$(_status_of "$output" verify-app)" = "updated" ]
    # The preloads did move: an agent whose body matched is reported refreshed.
    [ "$(_status_of "$output" backend-implementer)" = "refreshed" ]
}

@test "FIX-002 refreshed: a new agent stays new; header and report wording name the state" {
    _agent_proj
    rm "$PROJ/.claude/agents/verify-app.md"
    run bash -c "'$SCAFFOLD_SCRIPT' --plugin-dir '$PLUG' --sync-agents '$PROJ' 2>/dev/null"
    [ "$(_status_of "$output" verify-app)" = "new" ]
    grep -q 'prints `refreshed`' "$SCAFFOLD_SCRIPT"
    # the readout wording moved with the prompt: the engine reports the preloads step
    grep -q '`preloads`' "$(rebase_cmd)"
}

# ---------------------------------------------------------------------------
# FIX-006: --stamp-version (artifact-manifest)
#
# A strict whole-run mode that stamps ensemble.version (plus rebased_at and
# previous_version) and fails loudly. /rebase-project and /init-project rely on it.
# ---------------------------------------------------------------------------

_stamp_setup() {
    SPLUG="$TEST_DIR/splug"; SPROJ="$TEST_DIR/sproj"
    mkdir -p "$SPLUG/.claude-plugin" "$SPROJ/.claude"
    echo '{"name":"x","version":"9.8.7"}' > "$SPLUG/.claude-plugin/plugin.json"
}

_stamp_json() { python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(eval(sys.argv[2]))" "$SPROJ/.claude/settings.json" "$1"; }

@test "FIX-006 stamp: sets ensemble.version from the plugin manifest when absent" {
    _stamp_setup
    echo '{"permissions":{"allow":["Bash(ls)"]}}' > "$SPROJ/.claude/settings.json"
    run "$SCAFFOLD_SCRIPT" --stamp-version --plugin-dir "$SPLUG" "$SPROJ"
    [ "$status" -eq 0 ]
    [[ "$output" == *"Stamped ensemble.version = 9.8.7"* ]]
    [ "$(_stamp_json "d['ensemble']['version']")" = "9.8.7" ]
}

@test "FIX-006 stamp: a first stamp (no prior version) writes no rebased_at or previous_version" {
    _stamp_setup
    echo '{"ensemble":{"publishArtifacts":false}}' > "$SPROJ/.claude/settings.json"
    run "$SCAFFOLD_SCRIPT" --stamp-version --plugin-dir "$SPLUG" "$SPROJ"
    [ "$status" -eq 0 ]
    [ "$(_stamp_json "d['ensemble']['version']")" = "9.8.7" ]
    [ "$(_stamp_json "'rebased_at' in d['ensemble'] or 'previous_version' in d['ensemble']")" = "False" ]
}

@test "FIX-006 stamp: older version is updated, previous_version and rebased_at recorded, owner keys kept" {
    _stamp_setup
    cat > "$SPROJ/.claude/settings.json" <<'JSON'
{"permissions":{"allow":["Bash(ls)"]},"ensemble":{"version":"1.0.0","publishArtifacts":false,"custom":"keep"}}
JSON
    run "$SCAFFOLD_SCRIPT" --stamp-version --plugin-dir "$SPLUG" "$SPROJ"
    [ "$status" -eq 0 ]
    [ "$(_stamp_json "d['ensemble']['version']")" = "9.8.7" ]
    [ "$(_stamp_json "d['ensemble']['previous_version']")" = "1.0.0" ]
    [ -n "$(_stamp_json "d['ensemble']['rebased_at']")" ]
    [ "$(_stamp_json "d['ensemble']['publishArtifacts']")" = "False" ]
    [ "$(_stamp_json "d['ensemble']['custom']")" = "keep" ]
    [ "$(_stamp_json "d['permissions']['allow'][0]")" = "Bash(ls)" ]
}

@test "FIX-006 stamp: no readable manifest, or no settings.json, exits non-zero and changes nothing" {
    _stamp_setup
    echo '{"ensemble":{"version":"1.0.0"}}' > "$SPROJ/.claude/settings.json"
    local before; before="$(cksum < "$SPROJ/.claude/settings.json")"
    rm "$SPLUG/.claude-plugin/plugin.json"
    run "$SCAFFOLD_SCRIPT" --stamp-version --plugin-dir "$SPLUG" "$SPROJ"
    [ "$status" -ne 0 ]
    [ "$(cksum < "$SPROJ/.claude/settings.json")" = "$before" ]
    echo '{"version":"9.8.7"}' > "$SPLUG/.claude-plugin/plugin.json"
    rm "$SPROJ/.claude/settings.json"
    run "$SCAFFOLD_SCRIPT" --stamp-version --plugin-dir "$SPLUG" "$SPROJ"
    [ "$status" -ne 0 ]
    [ ! -e "$SPROJ/.claude/settings.json" ]
}

@test "FIX-006 stamp: exclusive with --refresh/--force/--agent-status/--sync-agents and needs --plugin-dir" {
    _stamp_setup
    echo '{}' > "$SPROJ/.claude/settings.json"
    local flag
    for flag in --refresh --force --agent-status --sync-agents; do
        run "$SCAFFOLD_SCRIPT" --stamp-version "$flag" --plugin-dir "$SPLUG" "$SPROJ"
        [ "$status" -eq 1 ]
        [[ "$output" == *"cannot be combined"* ]]
    done
    run "$SCAFFOLD_SCRIPT" --stamp-version "$SPROJ"
    [ "$status" -eq 1 ]
    [[ "$output" == *"requires --plugin-dir"* ]]
}

@test "FIX-006 stamp: --refresh still writes no rebased_at or previous_version" {
    local plugin_dir; plugin_dir="$(_get_plugin_dir)"
    SPROJ="$TEST_DIR/sproj"; mkdir -p "$SPROJ"
    "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$SPROJ" >/dev/null 2>&1
    python3 - "$SPROJ/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); d["ensemble"]["version"]="0.0.1"; json.dump(d,open(p,"w"))
PY
    run bash -c "cd '$SPROJ' && '$SCAFFOLD_SCRIPT' --refresh --plugin-dir '$plugin_dir' '$SPROJ' >/dev/null 2>&1"
    [ "$(_stamp_json "d['ensemble']['version']")" != "0.0.1" ]
    [ "$(_stamp_json "'rebased_at' in d['ensemble'] or 'previous_version' in d['ensemble']")" = "False" ]
}

@test "FIX-006 stamp: rebase-project.md has no stamp of its own; the engine stamps last, unconditionally" {
    # WHY: a rebase that does not stamp leaves the version unrecorded. The stamp is now the
    # engine's last post step (strict, whatever settings_preserve says); the prompt reads the
    # `stamp` step of the result and must not run --stamp-version or hand-write the JSON.
    local f; f="$(rebase_cmd)"
    [ "$(grep -c 'scaffold-project.sh" --rebase' "$f")" -eq 1 ]
    grep -q '`stamp`' "$f"
    ! grep -q -- '--stamp-version' "$f"
    ! grep -q '"previous_version": "\[old version\]"' "$f"
    local post lc ls
    post="$(sed -n '/^rebase_post_steps() {/,/^}/p' "$SCAFFOLD_SCRIPT")"
    lc="$(grep -n '_rebase_step _rebase_records_cutover' <<<"$post" | head -1 | cut -d: -f1)"
    ls="$(grep -n '_rebase_step stamp_ensemble_version' <<<"$post" | head -1 | cut -d: -f1)"
    [ -n "$lc" ] && [ -n "$ls" ]
    [ "$lc" -lt "$ls" ]
    diff -q "$f" "$REPO_ROOT/.claude/commands/rebase-project.md"
    diff -q "$f" "$REPO_ROOT/packages/full/commands/plugin-only/rebase-project.md"
}

@test "FIX-006 stamp: init-project.md re-runs --stamp-version when the version is missing and ends STUCK if still missing" {
    local f="$SCRIPT_DIR/../commands/init-project.md"
    grep -q -- '--stamp-version' "$f"
    grep -q 'COMMAND STUCK: /init-project' "$f"
    diff -q "$f" "$REPO_ROOT/.claude/commands/init-project.md"
    diff -q "$f" "$REPO_ROOT/packages/full/commands/plugin-only/init-project.md"
}

@test "gitattributes: scaffold and --refresh keep the record-file union line, once, without touching other lines" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    local union='.claude/verification-notes.md merge=union'

    # Fresh scaffold writes the line.
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    grep -qxF "$union" "$TEST_DIR/.gitattributes"

    # A target with only a binary rule and no trailing newline keeps it as line 1.
    printf '*.png binary' > "$TEST_DIR/.gitattributes"
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ "$(sed -n 1p "$TEST_DIR/.gitattributes")" = "*.png binary" ]
    [ "$(sed -n 2p "$TEST_DIR/.gitattributes")" = "$union" ]

    # A second refresh adds nothing.
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ "$(grep -cxF "$union" "$TEST_DIR/.gitattributes")" -eq 1 ]
    [ "$(wc -l < "$TEST_DIR/.gitattributes" | tr -d ' ')" -eq 4 ]
    [ "${lines[${#lines[@]}-1]%% *}" = "REFRESH_SUMMARY" ]
}

@test "git files: scaffold writes eleven ignore lines and three union lines; second run changes nothing" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    for l in '.trd-state/current.json' '.trd-state/_dispatch.jsonl' '.trd-state/*/dispatch.jsonl' '.trd-state/_command-runs/' \
        '.trd-state/**/evidence/' '.trd-state/**/findings/' '.trd-state/**/judge-*.json' \
        '.trd-state/**/record-*.json' '.trd-state/**/setup-decide-*.json' \
        '.trd-state/*' '!.trd-state/_docs-audit/'; do
        grep -qxF -- "$l" "$TEST_DIR/.gitignore"
    done
    grep -qxF '.trd-state/_session-log.md merge=union' "$TEST_DIR/.gitattributes"
    grep -qxF '.trd-state/_sweep/discovered.jsonl merge=union' "$TEST_DIR/.gitattributes"
    local before; before="$(cat "$TEST_DIR/.gitignore" "$TEST_DIR/.gitattributes")"
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ "$before" = "$(cat "$TEST_DIR/.gitignore" "$TEST_DIR/.gitattributes")" ]
}

@test "git files: --refresh adds missing lines once, keeps other lines, never changes the index" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    cd "$TEST_DIR"
    git init -q . && git config user.email t@t && git config user.name t
    mkdir -p .trd-state
    echo '{"a":1}' > .trd-state/current.json
    printf 'node_modules/' > .gitignore
    git add -f .trd-state/current.json .gitignore && git commit -qm init
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ "$(sed -n 1p .gitignore)" = "node_modules/" ]
    [ "$(grep -cxF '.trd-state/current.json' .gitignore)" -eq 1 ]
    [ -n "$(git ls-files .trd-state/current.json)" ]
    [ -z "$(git diff --cached --name-only)" ]
    [ "${lines[${#lines[@]}-1]%% *}" = "REFRESH_SUMMARY" ]
}

@test "git files: --git-files untracks a tracked listed path, keeps the file, stages only" {
    cd "$TEST_DIR"
    git init -q . && git config user.email t@t && git config user.name t
    mkdir -p .trd-state
    echo '{"a":1}' > .trd-state/current.json
    git add .trd-state/current.json && git commit -qm init
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -z "$(git ls-files .trd-state/current.json)" ]
    [ "$(cat .trd-state/current.json)" = '{"a":1}' ]
    [ "$(git log --oneline | wc -l | tr -d ' ')" -eq 1 ]
}

# stop-run-record-dumps-on-main FIX-002: bulky verification scratch is untracked and ignored;
# durable records are not.
_scratch_paths() {
    local d
    for d in .trd-state/feat .trd-state/feat/reverify .trd-state/feat/reverify/retry; do
        echo "$d/evidence/a.png"
        echo "$d/evidence/deep/b.txt"
        echo "$d/findings/f.json"
        echo "$d/findings/grounding/g.json"
        echo "$d/judge-state-1.json"
        echo "$d/record-3.json"
        echo "$d/setup-decide-2.json"
    done
}

_durable_paths() {
    local d f
    for d in .trd-state/feat .trd-state/feat/reverify; do
        for f in closed.json shipped.json custody.json verification-state.json implement.json \
                 artifacts.json success-definition.md verification-report.md verification-plan.md \
                 audit-build-report.md audit-trd-report.md; do
            echo "$d/$f"
        done
    done
}

_seed_paths() {
    local f
    while IFS= read -r f; do
        mkdir -p "$(dirname "$f")"
        echo x > "$f"
    done
}

@test "git files: scaffold writes the five scratch ignore lines once; second run adds nothing" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    for l in '.trd-state/**/evidence/' '.trd-state/**/findings/' '.trd-state/**/judge-*.json' \
             '.trd-state/**/record-*.json' '.trd-state/**/setup-decide-*.json'; do
        [ "$(grep -cxF -- "$l" "$TEST_DIR/.gitignore")" -eq 1 ]
    done
    local before; before="$(cat "$TEST_DIR/.gitignore")"
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ "$before" = "$(cat "$TEST_DIR/.gitignore")" ]
}

@test "git files: --git-files untracks tracked scratch at every level, keeps files, stages removal, commits nothing" {
    cd "$TEST_DIR"
    git init -q . && git config user.email t@t && git config user.name t
    _scratch_paths | _seed_paths
    git add .trd-state && git commit -qm init
    [ "$(git ls-files .trd-state | wc -l | tr -d ' ')" -eq 21 ]
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -z "$(git ls-files .trd-state)" ]
    local f
    while IFS= read -r f; do
        [ -f "$f" ]
    done < <(_scratch_paths)
    [ "$(git diff --cached --name-only --diff-filter=D | wc -l | tr -d ' ')" -eq 21 ]
    [ "$(git log --oneline | wc -l | tr -d ' ')" -eq 1 ]
}

@test "git files: record files are ignored but stay tracked after --git-files; scratch still untracks" {
    cd "$TEST_DIR"
    git init -q . && git config user.email t@t && git config user.name t
    { _durable_paths; _scratch_paths; echo .trd-state/_session-log.md; echo .trd-state/_sweep/discovered.jsonl; } | _seed_paths
    git add .trd-state && git commit -qm init
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    local f
    while IFS= read -r f; do
        # --no-index: without it check-ignore never reports a tracked file.
        git check-ignore --no-index -q -- "$f"
        # the ignore line must not untrack a record: it lives in the index until the cutover
        [ -n "$(git ls-files -- "$f")" ]
    done < <(_durable_paths; echo .trd-state/_session-log.md; echo .trd-state/_sweep/discovered.jsonl)
    [ -z "$(git diff --cached --name-only -- '.trd-state/feat/closed.json' .trd-state/_session-log.md .trd-state/_sweep)" ]
    [ -z "$(git ls-files -- .trd-state/feat/evidence/a.png)" ]
}

@test "git files: _docs-audit, verification-notes and OWNER-CALLS are not ignored" {
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$(_get_plugin_dir)" "$TEST_DIR"
    [ "$status" -eq 0 ]
    cd "$TEST_DIR"
    git init -q .
    local f
    for f in .trd-state/_docs-audit/last-run.json .claude/verification-notes.md OWNER-CALLS.md; do
        run git check-ignore --no-index -q -- "$f"
        [ "$status" -eq 1 ]
    done
}

@test "git files: the record-ignore lines are written once (the marker stays template-only) and a second run adds no line" {
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$(_get_plugin_dir)" "$TEST_DIR"
    [ "$status" -eq 0 ]
    ! grep -qF '@ignore-only' "$TEST_DIR/.gitignore" || false
    [ "$(grep -cxF '.trd-state/*' "$TEST_DIR/.gitignore")" -eq 1 ]
    [ "$(grep -cxF '!.trd-state/_docs-audit/' "$TEST_DIR/.gitignore")" -eq 1 ]
    local before; before="$(cat "$TEST_DIR/.gitignore")"
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ "$before" = "$(cat "$TEST_DIR/.gitignore")" ]
}

@test "records: scaffold stamps ensemble.records ref; an owner's branch survives --refresh" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['records'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "ref" ]
    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); d["ensemble"]["records"]="branch"; json.dump(d,open(p,"w"))
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['records'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "branch" ]
}

@test "verificationRunLimit: scaffold stamps 2; an owner's 4 survives --refresh; an absent key gains 2" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['verificationRunLimit'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "2" ]
    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); d["ensemble"]["verificationRunLimit"]=4; json.dump(d,open(p,"w"))
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['verificationRunLimit'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "4" ]
    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); del d["ensemble"]["verificationRunLimit"]; json.dump(d,open(p,"w"))
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['verificationRunLimit'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "2" ]
}

@test "sunstoneMetrics: scaffold stamps false; an owner's true survives --refresh; an absent key gains false" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['sunstoneMetrics'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "False" ]
    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); d["ensemble"]["sunstoneMetrics"]=True; json.dump(d,open(p,"w"))
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['sunstoneMetrics'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "True" ]
    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); del d["ensemble"]["sunstoneMetrics"]; json.dump(d,open(p,"w"))
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['sunstoneMetrics'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "False" ]
}

@test "beads: scaffold stamps false; an owner's true survives --refresh; an absent key gains false" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['beads'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "False" ]
    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); d["ensemble"]["beads"]=True; json.dump(d,open(p,"w"))
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['beads'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "True" ]
    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p)); del d["ensemble"]["beads"]; json.dump(d,open(p,"w"))
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['beads'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "False" ]
}

@test "git files: --refresh adds the scratch lines to an existing .gitignore and leaves the index unchanged" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    cd "$TEST_DIR"
    git init -q . && git config user.email t@t && git config user.name t
    mkdir -p .trd-state/feat/evidence
    echo p > .trd-state/feat/evidence/a.png
    echo '{}' > .trd-state/feat/judge-state-1.json
    printf 'node_modules/\n' > .gitignore
    git add .trd-state .gitignore && git commit -qm init
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    for l in '.trd-state/**/evidence/' '.trd-state/**/findings/' '.trd-state/**/judge-*.json' \
             '.trd-state/**/record-*.json' '.trd-state/**/setup-decide-*.json'; do
        [ "$(grep -cxF -- "$l" .gitignore)" -eq 1 ]
    done
    [ -n "$(git ls-files .trd-state/feat/evidence/a.png)" ]
    [ -n "$(git ls-files .trd-state/feat/judge-state-1.json)" ]
    [ -z "$(git diff --cached --name-only)" ]
    [ "${lines[${#lines[@]}-1]%% *}" = "REFRESH_SUMMARY" ]
}

@test "git files: --git-files outside a git repo exits 0; rejects combination" {
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -f "$TEST_DIR/.gitignore" ]
    run "$SCAFFOLD_SCRIPT" --git-files --refresh "$TEST_DIR"
    [ "$status" -eq 1 ]
}

_cutover_fixture() {
    cd "$TEST_DIR"
    git init -q -b main . && git config user.email t@t && git config user.name t
    git checkout -q -b feature/live
    mkdir -p .trd-state/live .trd-state/done .trd-state/_docs-audit
    echo '{"branch":"feature/live","tasks":[]}' > .trd-state/live/implement.json
    echo '{"branch":"feature/done"}' > .trd-state/done/implement.json
    echo '{"closed":true}' > .trd-state/done/closed.json
    echo '{}' > .trd-state/_docs-audit/last-run.json
    echo x > .trd-state/_session-log.md
    git add -f .trd-state && git commit -qm init
}

@test "cutover: --records-cutover seeds the in-flight ref, untracks ignored records, commits nothing" {
    _cutover_fixture
    run "$SCAFFOLD_SCRIPT" --records-cutover --no-push "$TEST_DIR"
    [ "$status" -eq 0 ]
    git show refs/ensemble/records/live:implement.json | cmp - .trd-state/live/implement.json
    [ -z "$(git for-each-ref refs/ensemble/records/done)" ]
    [ "$(git ls-files .trd-state)" = ".trd-state/_docs-audit/last-run.json" ]
    [ "$(git diff --cached --name-only --diff-filter=D | wc -l | tr -d ' ')" -eq 4 ]
    [ -f .trd-state/live/implement.json ] && [ -f .trd-state/done/closed.json ] && [ -f .trd-state/_session-log.md ]
    [ "$(git log --oneline | wc -l | tr -d ' ')" -eq 1 ]
    # The seed's JSON line prints after every Untracked line (TRD After-item 3).
    local seed_at untracked_at
    seed_at="$(printf '%s\n' "$output" | grep -n 'Records seed: {' | cut -d: -f1)"
    untracked_at="$(printf '%s\n' "$output" | grep -n 'Untracked ' | tail -1 | cut -d: -f1)"
    [ -n "$seed_at" ] && [ -n "$untracked_at" ] && [ "$seed_at" -gt "$untracked_at" ]
}

@test "cutover: plain scaffold, --git-files and --refresh leave records tracked" {
    _cutover_fixture
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$(_get_plugin_dir)" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$(_get_plugin_dir)" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -n "$(git ls-files .trd-state/live/implement.json)" ]
    [ -n "$(git ls-files .trd-state/done/closed.json)" ]
    [ -z "$(git for-each-ref refs/ensemble/records/)" ]
}

@test "cutover: --records-cutover combined with another mode exits 1 naming it" {
    run "$SCAFFOLD_SCRIPT" --records-cutover --refresh "$TEST_DIR"
    [ "$status" -eq 1 ]
    [[ "$output" == *"--records-cutover"* ]]
    run "$SCAFFOLD_SCRIPT" --records-cutover --git-files "$TEST_DIR"
    [ "$status" -eq 1 ]
    [[ "$output" == *"--records-cutover"* ]]
}

@test "stamp: --refresh leaves refreshed_at alone and updates version; --stamp-version writes it" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json,sys
p=sys.argv[1]; d=json.load(open(p))
d["ensemble"]["version"]="0.0.1"; d["ensemble"]["refreshed_at"]="2000-01-01T00:00:00Z"
json.dump(d,open(p,"w"))
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;e=json.load(open(sys.argv[1]))['ensemble'];print(e['version'],e['refreshed_at'])" "$TEST_DIR/.claude/settings.json"
    [[ "$output" == *"2000-01-01T00:00:00Z" ]]
    [[ "$output" != "0.0.1 "* ]]
    run "$SCAFFOLD_SCRIPT" --stamp-version --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys;print(json.load(open(sys.argv[1]))['ensemble']['refreshed_at'])" "$TEST_DIR/.claude/settings.json"
    [[ "$output" != "2000-01-01T00:00:00Z" ]]
}

@test "git files: --git-files untracks only what the ignore line covers, not deeper nested paths" {
    cd "$TEST_DIR"
    git init -q . && git config user.email t@t && git config user.name t
    mkdir -p .trd-state/feat .trd-state/feat/notes/x
    echo a > .trd-state/feat/dispatch.jsonl
    echo b > .trd-state/feat/notes/x/dispatch.jsonl
    git add .trd-state && git commit -qm init
    run "$SCAFFOLD_SCRIPT" --git-files "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ -z "$(git ls-files .trd-state/feat/dispatch.jsonl)" ]
    [ -n "$(git ls-files .trd-state/feat/notes/x/dispatch.jsonl)" ]
}

# re-prove-only-what-a-change-can-affect FIX-004: scaffold never writes ensemble.reproof (absent
# means defaults), and a refresh must leave an owner's value exactly as set. Regression guard.
@test "reproof: an owner's ensemble.reproof.docs survives --refresh unchanged, and none is added when absent" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    # Fresh scaffold writes no reproof key.
    run python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print('reproof' in d.get('ensemble',{}))" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "False" ]

    python3 - "$TEST_DIR/.claude/settings.json" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p))
d.setdefault("ensemble", {})["reproof"] = {"docs": "reprove"}
json.dump(d, open(p, "w"), indent=2)
PY
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    run python3 -c "import json,sys; print(json.load(open(sys.argv[1]))['ensemble']['reproof'])" "$TEST_DIR/.claude/settings.json"
    [ "$output" = "{'docs': 'reprove'}" ]
}

# A target package.json with "type": "module" would make Node load the vendored
# CommonJS .js files as ES modules ("require is not defined").
@test "ESM project: scaffold and --refresh ship a commonjs marker into .claude/lib and .claude/hooks" {
    local plugin_dir
    plugin_dir="$(_get_plugin_dir)"
    printf '{"name":"x","type":"module"}\n' > "$TEST_DIR/package.json"
    git -C "$TEST_DIR" init -q

    # A representative lib CLI (its own usage error) and hook (JSON, exit 0).
    _assert_vendored_scripts_run() {
        run bash -c 'cd "$1" && node .claude/lib/artifacts.js 2>&1' _ "$TEST_DIR"
        [[ "$output" == *"--state-dir"* ]]
        [[ "$output" != *"require is not defined"* ]]
        run bash -c 'cd "$1" && echo "{}" | node .claude/hooks/status.js 2>/dev/null' _ "$TEST_DIR"
        [ "$status" -eq 0 ]
        python3 -c 'import json,sys; assert "hookSpecificOutput" in json.loads(sys.argv[1])' "$output"
    }

    run "$SCAFFOLD_SCRIPT" --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    _assert_vendored_scripts_run

    # An install that predates the marker gets it on refresh.
    rm "$TEST_DIR/.claude/lib/package.json" "$TEST_DIR/.claude/hooks/package.json"
    run "$SCAFFOLD_SCRIPT" --refresh --plugin-dir "$plugin_dir" "$TEST_DIR"
    [ "$status" -eq 0 ]
    [ "$(cat "$TEST_DIR/.claude/lib/package.json")" = '{"type":"commonjs"}' ]
    [ "$(cat "$TEST_DIR/.claude/hooks/package.json")" = '{"type":"commonjs"}' ]
    _assert_vendored_scripts_run
}
