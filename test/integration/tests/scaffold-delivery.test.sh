#!/usr/bin/env bats
#
# Scaffold delivery — what a consuming project ACTUALLY receives.
#
# This runs the real scaffold script into a real temp tree and asserts on the
# result. No `claude` invocation, so it runs in CI.
#
# Why it exists: `packages/full` is built almost entirely out of symlinks into
# `packages/core` — 32 of them, including whole directories (`commands/core`,
# `hooks/lib`) and every `lib/*.js`. That is right for development and wrong for
# delivery: a symlink copied AS a symlink points at a plugin path the consuming
# project does not have, so it arrives dangling. It fails silently — the file
# lists, the directory looks populated, and the first `require` is where it
# surfaces, in someone else's project.
#
# BSD `cp -r` preserves symlinks; `cp -L` / `cp -RL` dereference. The script uses
# the dereferencing forms, and this test is what keeps it that way.

setup_file() {
    set -euo pipefail
    REPO_ROOT="$(cd "$(dirname "$BATS_TEST_FILENAME")/../../.." && pwd)"
    export REPO_ROOT
    export SCAFFOLD="${REPO_ROOT}/packages/core/scripts/scaffold-project.sh"
    export PLUGIN_DIR="${REPO_ROOT}/packages/full"

    TREE="$(mktemp -d)"
    export TREE
    git -C "$TREE" init -q .
    # A CI runner has no global git identity, so an unconfigured commit fails
    # and set -e aborts setup_file — taking 10 of this file's 11 tests with it.
    git -C "$TREE" config user.email "test@example.com"
    git -C "$TREE" config user.name "Test"
    git -C "$TREE" commit -q --allow-empty -m init

    # --plugin-dir is what carries the payload. Without it the script creates
    # directories and templates and exits 0 having delivered nothing else.
    bash "$SCAFFOLD" "$TREE" --plugin-dir "$PLUGIN_DIR" > "$TREE/scaffold.log" 2>&1
    echo "$?" > "$TREE/scaffold.exit"
}

teardown_file() {
    [ -n "${TREE:-}" ] && rm -rf "$TREE"
}

# Every `.claude/...` path named by the three always-loaded rules and the
# command-completion contract must exist in the tree that received them. Read
# from the DELIVERED files, so it judges what that project's session is told.
# Paths under packages/ and docs/rules-history/ name the framework repository,
# not the adopting project, and are not matched.
check_rule_paths() {
    local tree="$1" contract=".claude/contracts/command-completion.md"
    local f paths p missing=()
    local files=()
    for f in .claude/rules/command-status.md .claude/rules/autonomy.md \
             .claude/rules/async-discipline.md "$contract"; do
        [ -f "$tree/$f" ] || { echo "not delivered: $f" >&2; return 1; }
        files+=("$tree/$f")
    done
    # The sed drops a sentence's full stop from the end of a path.
    paths="$(grep -ohE '\.claude/[A-Za-z0-9_./-]+' "${files[@]}" | sed 's/\.*$//' | sort -u)"
    # An empty or wrong extraction would let the loop below pass having checked
    # nothing; the rules are known to point at the contract.
    # Rules only (the first three files): the contract naming itself would not count.
    grep -qF "$contract" "${files[@]:0:3}" || {
        printf 'No delivered rule names %s; extracted:\n%s\n' "$contract" "$paths" >&2
        return 1
    }
    while IFS= read -r p; do
        [ -e "$tree/$p" ] || missing+=("$p")
    done <<<"$paths"
    if [ "${#missing[@]}" -gt 0 ]; then
        printf 'Paths named by the rules but not delivered: %s\n' "${missing[*]}" >&2
        return 1
    fi
}

# A project of its own to age and upgrade; $TREE is shared by every test here.
scaffold_own_project() {
    local t
    t="$(mktemp -d)"
    git -C "$t" init -q .
    git -C "$t" config user.email "test@example.com"
    git -C "$t" config user.name "Test"
    git -C "$t" commit -q --allow-empty -m init
    bash "$SCAFFOLD" "$t" --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    echo "$t"
}

@test "scaffold exits 0" {
    [ "$(cat "$TREE/scaffold.exit")" = "0" ]
}

@test "scaffold delivers NO symlinks at all" {
    run find "$TREE/.claude" -type l
    [ "$status" -eq 0 ]
    if [ -n "$output" ]; then
        printf 'Symlinks delivered into a consuming project:\n%s\n' "$output" >&2
        return 1
    fi
}

@test "scaffold delivers no dangling paths" {
    # Belt to the previous test's braces: catches a broken link that somehow
    # is not reported as type l, and any other unresolvable entry.
    run find "$TREE/.claude" ! -exec test -e {} \; -print
    [ -z "$output" ]
}

@test "every payload directory is actually populated" {
    # A tree with zero symlinks because it received zero files would pass the
    # test above. That is exactly how the first run of this check misled its
    # author, so the assertion is here rather than assumed.
    local thin=()
    for d in commands agents lib hooks contracts workflows rules; do
        local n
        n="$(find "$TREE/.claude/$d" -type f 2>/dev/null | wc -l | tr -d ' ')"
        [ "$n" -ge 4 ] || thin+=("$d=$n")
    done
    if [ "${#thin[@]}" -gt 0 ]; then
        printf 'Payload directories under-populated: %s\n' "${thin[*]}" >&2
        return 1
    fi
}

@test "a fresh scaffold has the command-completion contract and every path the rules name" {
    # Keep this above the --refresh test on $TREE: a refresh would add a
    # contract the fresh install had omitted and hide the omission.
    check_rule_paths "$TREE"
}

@test "--refresh gives an older project the missing contract and every path the rules name" {
    local t
    t="$(scaffold_own_project)"
    # The folder stays: --refresh skips contracts when the folder is absent.
    rm "$t/.claude/contracts/command-completion.md"

    bash "$SCAFFOLD" "$t" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    run check_rule_paths "$t"
    rm -rf "$t"
    echo "$output"
    [ "$status" -eq 0 ]
}

@test "--rebase gives a project with no contracts folder the contract and every path the rules name" {
    # What /rebase-project runs, for a project from before contracts existed.
    local t
    t="$(scaffold_own_project)"
    rm -rf "${t:?}/.claude/contracts"

    run bash -c 'bash "$1" --rebase --plugin-dir "$2" "$3" 2>/dev/null' _ "$SCAFFOLD" "$PLUGIN_DIR" "$t"
    local rc="$status" result="${lines[${#lines[@]}-1]}"
    echo "$result"
    [ "$rc" -eq 0 ]
    node -e '
      const line = process.argv[1], tag = "REBASE_RESULT ";
      if (!line.startsWith(tag)) process.exit(1);
      process.exit("error" in JSON.parse(line.slice(tag.length)) ? 1 : 0);
    ' "$result"

    run check_rule_paths "$t"
    rm -rf "$t"
    echo "$output"
    [ "$status" -eq 0 ]
}

@test "delivered lib modules are real files that load" {
    # plan-weight is the one /plan cannot run without — it is delivered only through
    # packages/full/lib's per-file symlink, which is exactly the delivery that was
    # missing when the module was first added.
    for m in trd-parser task-graph implement-state fix-sizing fix-plan fix-audit plan-weight pull-request trd-grounding verification-runs workflow-inputs; do
        [ -f "$TREE/.claude/lib/${m}.js" ]
        [ ! -L "$TREE/.claude/lib/${m}.js" ]
        run node -e 'require(process.argv[1])' "$TREE/.claude/lib/${m}.js"
        [ "$status" -eq 0 ]
    done
}

@test "every hook registered as a command exists and is executable" {
    # The registration is the contract: whatever settings.json invokes must be
    # on disk with the execute bit. Files under hooks/lib/ are require()d rather
    # than invoked and are deliberately not checked.
    run node -e '
      const fs = require("fs"), path = require("path");
      const root = process.argv[1];
      const s = JSON.parse(fs.readFileSync(path.join(root, ".claude/settings.json"), "utf8"));
      const bad = [];
      for (const arr of Object.values(s.hooks || {})) {
        for (const g of arr) {
          for (const h of (g.hooks || [g])) {
            if (h.type !== "command" || !h.command) continue;
            const m = h.command.match(/\.claude\/hooks\/[A-Za-z0-9._-]+/);
            if (!m) continue;
            const p = path.join(root, m[0]);
            if (!fs.existsSync(p)) { bad.push(m[0] + " MISSING"); continue; }
            if (!(fs.statSync(p).mode & 0o100)) bad.push(m[0] + " NOT-EXECUTABLE");
          }
        }
      }
      if (bad.length) { console.error(bad.join("\n")); process.exit(1); }
    ' "$TREE"
    [ "$status" -eq 0 ]
}

@test "--refresh over the delivered tree stays symlink-free and keeps lib loadable" {
    run bash "$SCAFFOLD" "$TREE" --refresh --plugin-dir "$PLUGIN_DIR"
    [ "$status" -eq 0 ]
    run find "$TREE/.claude" -type l
    [ -z "$output" ]
    run node -e 'require(process.argv[1])' "$TREE/.claude/lib/trd-parser.js"
    [ "$status" -eq 0 ]
}

@test "a fresh scaffold publishes nothing: publishArtifacts is {} and trd and design answer off" {
    run node -e '
      const d = require(process.argv[1] + "/.claude/settings.json");
      process.exit(JSON.stringify(d.ensemble.publishArtifacts) === "{}" ? 0 : 1);
    ' "$TREE"
    [ "$status" -eq 0 ]
    for kind in trd design; do
        run bash -c 'cd "$1" && node .claude/lib/artifacts.js publish --kind "$2"' _ "$TREE" "$kind"
        [[ "$output" == "publish: off ("* ]] || return 1
    done
}

@test "refresh backfills {} when absent, and keeps a true that now publishes nothing" {
    local t
    t="$(mktemp -d)"
    git -C "$t" init -q .
    git -C "$t" config user.email "test@example.com"
    git -C "$t" config user.name "Test"
    git -C "$t" commit -q --allow-empty -m init
    bash "$SCAFFOLD" "$t" --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1

    local set_value='
      const fs = require("fs"), p = process.argv[1] + "/.claude/settings.json";
      const d = JSON.parse(fs.readFileSync(p, "utf8"));
      if (process.argv[2]) d.ensemble.publishArtifacts = JSON.parse(process.argv[2]);
      else delete d.ensemble.publishArtifacts;
      fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
    '
    local get_value='console.log(JSON.stringify(require(process.argv[1] + "/.claude/settings.json").ensemble.publishArtifacts))'

    node -e "$set_value" "$t"
    bash "$SCAFFOLD" "$t" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    [ "$(node -e "$get_value" "$t")" = "{}" ]

    node -e "$set_value" "$t" true
    bash "$SCAFFOLD" "$t" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    [ "$(node -e "$get_value" "$t")" = "true" ]
    for kind in trd design; do
        run bash -c 'cd "$1" && node .claude/lib/artifacts.js publish --kind "$2"' _ "$t" "$kind"
        [[ "$output" == "publish: off ("* ]] || return 1
    done
}

@test "an owner who turns publishArtifacts OFF keeps it off across refreshes" {
    # The behavioural half of the setdefault grep in notify-on-complete.test.sh.
    # Publishing sends documents to an external service; an owner who declined
    # that has made a decision, and no upgrade may quietly reverse it. Two
    # refreshes, because a bug that re-adds the key would plausibly do it on the
    # pass that first notices it missing.
    local off
    off="$(mktemp -d)"
    git -C "$off" init -q .
    git -C "$off" config user.email "test@example.com"
    git -C "$off" config user.name "Test"
    git -C "$off" commit -q --allow-empty -m init
    bash "$SCAFFOLD" "$off" --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1

    node -e '
      const fs = require("fs"), p = process.argv[1] + "/.claude/settings.json";
      const d = JSON.parse(fs.readFileSync(p, "utf8"));
      d.ensemble.publishArtifacts = false;
      fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
    ' "$off"

    bash "$SCAFFOLD" "$off" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    bash "$SCAFFOLD" "$off" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1

    run node -e '
      const d = require(process.argv[1] + "/.claude/settings.json");
      process.exit(d.ensemble.publishArtifacts === false ? 0 : 1);
    ' "$off"
    local rc="$status"
    rm -rf "$off"
    [ "$rc" -eq 0 ]
}

@test "an owner's per-kind publishArtifacts object survives two refreshes unchanged" {
    local own
    own="$(mktemp -d)"
    git -C "$own" init -q .
    git -C "$own" config user.email "test@example.com"
    git -C "$own" config user.name "Test"
    git -C "$own" commit -q --allow-empty -m init
    bash "$SCAFFOLD" "$own" --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1

    node -e '
      const fs = require("fs"), p = process.argv[1] + "/.claude/settings.json";
      const d = JSON.parse(fs.readFileSync(p, "utf8"));
      d.ensemble.publishArtifacts = { prd: true, trd: false };
      fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
    ' "$own"

    bash "$SCAFFOLD" "$own" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    bash "$SCAFFOLD" "$own" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1

    run node -e '
      const v = require(process.argv[1] + "/.claude/settings.json").ensemble.publishArtifacts;
      process.exit(JSON.stringify(v) === JSON.stringify({ prd: true, trd: false }) ? 0 : 1);
    ' "$own"
    local rc="$status"
    rm -rf "$own"
    [ "$rc" -eq 0 ]
}

@test "refresh keeps an owner's openPullRequest and backfills never when absent" {
    # Fails if the backfill is an assignment: "auto" would be reset to "never".
    local t
    t="$(mktemp -d)"
    git -C "$t" init -q .
    git -C "$t" config user.email "test@example.com"
    git -C "$t" config user.name "Test"
    git -C "$t" commit -q --allow-empty -m init
    bash "$SCAFFOLD" "$t" --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1

    node -e '
      const fs = require("fs"), p = process.argv[1] + "/.claude/settings.json";
      const d = JSON.parse(fs.readFileSync(p, "utf8"));
      d.ensemble.openPullRequest = "auto";
      fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
    ' "$t"
    bash "$SCAFFOLD" "$t" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    run node -e '
      const d = require(process.argv[1] + "/.claude/settings.json");
      process.exit(d.ensemble.openPullRequest === "auto" ? 0 : 1);
    ' "$t"
    [ "$status" -eq 0 ]

    node -e '
      const fs = require("fs"), p = process.argv[1] + "/.claude/settings.json";
      const d = JSON.parse(fs.readFileSync(p, "utf8"));
      delete d.ensemble.openPullRequest;
      fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
    ' "$t"
    bash "$SCAFFOLD" "$t" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    run node -e '
      const d = require(process.argv[1] + "/.claude/settings.json");
      process.exit(d.ensemble.openPullRequest === "never" ? 0 : 1);
    ' "$t"
    local rc="$status"
    rm -rf "$t"
    [ "$rc" -eq 0 ]
}

@test "a fresh scaffold caps consecutive Stop-hook blocks at 1" {
    # The judge ignores its own stop_hook_active allow (measured 2026-09-23:
    # 2 of 3 offline, five consecutive live blocks), so the bound is the
    # platform's. Verified live: cap 1 = 2 blocks, the second ends the turn.
    run node -e '
      const d = require(process.argv[1] + "/.claude/settings.json");
      process.exit(d.env.CLAUDE_CODE_STOP_HOOK_BLOCK_CAP === "1" ? 0 : 1);
    ' "$TREE"
    [ "$status" -eq 0 ]
}

@test "refresh backfills the block cap when absent and keeps an owner's own value" {
    local t
    t="$(mktemp -d)"
    git -C "$t" init -q .
    git -C "$t" config user.email "test@example.com"
    git -C "$t" config user.name "Test"
    git -C "$t" commit -q --allow-empty -m init
    bash "$SCAFFOLD" "$t" --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1

    # A project scaffolded before the key existed.
    node -e '
      const fs = require("fs"), p = process.argv[1] + "/.claude/settings.json";
      const d = JSON.parse(fs.readFileSync(p, "utf8"));
      delete d.env.CLAUDE_CODE_STOP_HOOK_BLOCK_CAP;
      fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
    ' "$t"
    bash "$SCAFFOLD" "$t" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    run node -e '
      const d = require(process.argv[1] + "/.claude/settings.json");
      process.exit(d.env.CLAUDE_CODE_STOP_HOOK_BLOCK_CAP === "1" ? 0 : 1);
    ' "$t"
    local backfilled="$status"

    # An owner who chose a different cap keeps it.
    node -e '
      const fs = require("fs"), p = process.argv[1] + "/.claude/settings.json";
      const d = JSON.parse(fs.readFileSync(p, "utf8"));
      d.env.CLAUDE_CODE_STOP_HOOK_BLOCK_CAP = "3";
      fs.writeFileSync(p, JSON.stringify(d, null, 2) + "\n");
    ' "$t"
    bash "$SCAFFOLD" "$t" --refresh --plugin-dir "$PLUGIN_DIR" >/dev/null 2>&1
    run node -e '
      const d = require(process.argv[1] + "/.claude/settings.json");
      process.exit(d.env.CLAUDE_CODE_STOP_HOOK_BLOCK_CAP === "3" ? 0 : 1);
    ' "$t"
    local kept="$status"
    rm -rf "$t"
    [ "$backfilled" -eq 0 ]
    [ "$kept" -eq 0 ]
}

@test "packages/full carries no dangling symlinks" {
    # packages/full is built almost entirely out of symlinks into packages/core,
    # and the delivery tests above only see what SURVIVES a copy. A link whose
    # target was deleted is invisible to them: cp -L on a dangling link fails or
    # skips, and the delivered tree simply lacks the file — which reads as "that
    # component isn't shipped" rather than "this is broken."
    #
    # Found 2026-08-25 with two live examples, both dangling since Feb 2026:
    #   commands/router -> ../../router/commands   (never existed)
    #   router-lib      -> ../../packages/router/lib (never existed)
    # rebase-project.md was instructing the model to discover commands from the
    # first one, so a rebase looked for commands in a directory that has never
    # been on disk and found none, silently.
    run bash -c 'find "$1" -type l ! -exec test -e {} \; -print' _ "${REPO_ROOT}/packages/full"
    [ "$status" -eq 0 ]
    if [ -n "$output" ]; then
        printf 'Dangling symlinks in the delivery source:\n%s\n' "$output" >&2
        return 1
    fi
}

@test "every @packages/ path rebase-project cites maps to a real plugin-root path" {
    # rebase-project.md addresses plugin sources as `@packages/...`, which are
    # DEVELOPMENT-repo paths. The installed plugin is a flattened tree with no
    # packages/ directory at all, so the command carries a translation table.
    # This asserts the right-hand column actually resolves under packages/full,
    # which has the same flattened shape by construction.
    local root="${REPO_ROOT}/packages/full"
    local missing=()
    for p in commands/core hooks hooks/lib hooks/prompts lib contracts \
             workflows templates skills-lib agents-lib; do
        [ -e "${root}/${p}" ] || missing+=("$p")
    done
    if [ "${#missing[@]}" -gt 0 ]; then
        printf 'Plugin-root paths cited by rebase-project.md that do not resolve: %s\n' \
            "${missing[*]}" >&2
        return 1
    fi
    # And the shape the OLD text assumed must NOT resolve — if it ever does,
    # the translation table is no longer needed and this test should be revisited.
    [ ! -e "${root}/packages/core/commands" ]
}
