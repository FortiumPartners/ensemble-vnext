# TRD: fix-scaffold-relative-plugin-dir

**Source PRD**: None — defect, brief at `docs/plans/fix-scaffold-relative-plugin-dir/brief.md`

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | A relative `--plugin-dir` resolves against the caller's working directory and installs the same content as the absolute form, on scaffold and on `--refresh` | brief, Expected | yes |
| O2 | A given `--plugin-dir` that is not a readable directory, or holds no plugin, exits non-zero naming the option and writes nothing into the target | brief, Expected and Open questions | yes |
| O3 | Behaviour with the option omitted is unchanged, and `--rebase` still ends its error output with a `REBASE_RESULT {"error": ...}` line | brief, Open questions and How to check | |
| O4 | `scaffold-project.test.sh` and `rebase-engine.test.sh` pass | brief, How to check | |

## Reproduction

### Steps
From the repository root: `T=$(mktemp -d); bash packages/core/scripts/scaffold-project.sh --plugin-dir packages/full "$T"`

### Actual
[ran 2026-12-08, HEAD 2987669c] exit 0, `Agents: 0 files`, `Commands: 0 files`, `Hooks: 0 files/dirs`. `--plugin-dir /nonexistent` and `--plugin-dir ''` also exit 0 with an empty `.claude/hooks/`.

### Expected
The same counts as `--plugin-dir "$PWD/packages/full"`; a bad path exits non-zero.

Root cause [read]: `scaffold_project` and `refresh_project` `cd` into the target before copying, so a relative `$PLUGIN_DIR` is read against the target. Only the `--rebase` branch of argument validation resolves it first.

## Decision

size: 5 files touched (scaffold-project.sh, scaffold-project.test.sh, rebase-engine.test.sh, shipped-hashes.json, CHANGELOG.md)

Resolve `PLUGIN_DIR` once, in argument validation after the mode checks and before `PROJECT_DIR` is defaulted, for every mode in which the option was given. Replace the rebase-only resolve block with it. Rejected: resolving inside each copy function (many readers, easy to miss one).

- Track that the option was given separately from its value, so `--plugin-dir ''` fails. `cd ''` can succeed, so test for empty explicitly.
- Resolve with `CDPATH` cleared, so a caller's `CDPATH` cannot redirect a relative path or print into the substitution.
- "Holds a plugin": at least one of `agents-lib/`, `agents/`, `hooks/`, `commands/`, `skills-lib/`, `skills/` in the directory, or `../core/commands` beside it. The brief's default (owner's call, taken under auto, 2026-12-08) listed the first four and the sibling; the two skills folders are added because the script copies them and an existing test plugin folder holds only `skills-lib/`, so about 12 passing tests would otherwise fail (OWNER-CALL, 2026-12-08).
- `--stamp-version` is exempt from the holds-a-plugin check (path resolution still applies): it reads only `.claude-plugin/plugin.json`, already fails loudly without it, and its existing tests use a manifest-only directory.
- Under `--rebase` both errors also print the `REBASE_RESULT` line.

absorbed: shipped-hashes.json lacks tag v4.17.16, so 2 `rebase-engine.test.sh` tests fail before any change; the brief requires that suite green [BLOCKS]. This is release upkeep, not part of the defect; the PR description says so.

## Non-Goals
- No change when `--plugin-dir` is omitted (owner's call, default taken under auto, 2026-12-08).
- No edit to `.claude/rules/verification.md`: its relative form becomes valid once this lands.
- No cleanup of the "use an absolute path" entries in `.claude/verification-notes.md`.

## Verification Artifacts

None apply — a shell script change with no screens, data views or designed flows.

## Verification Environment
**Environment**: local
**Refresh**: none declared (tests read the working tree)
**Cannot be checked there**: nothing known

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Resolve and validate `--plugin-dir` for every mode in scaffold-project.sh, with BATS tests written first and a CHANGELOG entry under Unreleased | O1, O2, O3 | None | Tests (a) to (d) fail before the script change and pass after; (e) already passes and guards against regression: (a) from the repository root, relative `packages/full` exits 0 with 13 agent files and a non-empty hooks directory; (b) after an initial scaffold, overwrite one agent and one hook with a stale marker, then `--refresh` with the relative path replaces both and prints no "directory not found" (`--refresh` replaces only files already present, so a deleted one stays deleted); (c) a nonexistent directory exits non-zero, names `--plugin-dir`, and leaves no `.claude/`; (d) an existing empty directory, and an empty value, do the same; (e) in rebase-engine.test.sh, `--rebase` on an empty plugin directory exits 1 with a `REBASE_RESULT` error as its last line |
| FIX-002 | Add the v4.17.16 release to the shipped-file hash list with `generate-shipped-hashes.sh --append v4.17.16` | O4 | None | `generate-shipped-hashes.sh --check` exits 0 and `rebase-engine.test.sh` has no failures |
| AMEND-001 | [test-gap] No test covers a --plugin-dir holding only agents/, hooks/, commands/, skills/ or a ../core/commands sibling; removing any of those five entries from the holds-a-plugin list would leave the suites green — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/scaffold-project.sh:291 loop; existing tests rely only on agents-lib or skills-lib; manual runs with each of the five alone exit 0) | amendment — no objective recorded | None | [test-gap] No test covers a --plugin-dir holding only agents/, hooks/, commands/, skills/ or a ../core/commands sibling; removing any of those five entries from the holds-a-plugin list would leave the suites green no longer holds |
| AMEND-002 | [test-gap] The relative --plugin-dir test checks only the agent count and that hooks is non-empty, not commands or the full tree, so it does not prove 'same content as the absolute form' — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/scaffold-project.test.sh:435-445; manual diff -rq of relative vs absolute scaffold targets showed no difference) | amendment — no objective recorded | None | [test-gap] The relative --plugin-dir test checks only the agent count and that hooks is non-empty, not commands or the full tree, so it does not prove 'same content as the absolute form' no longer holds |
| AMEND-003 | [test-gap] No test checks that a nonexistent or unreadable --plugin-dir under --rebase ends with a REBASE_RESULT error line; the only new rebase test uses an empty folder and already passed on main — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/rebase-engine.test.sh:160-164; plugin_dir_error at scaffold-project.sh:268; manual --rebase --plugin-dir /nonexistent exits 1 with a REBASE_RESULT error last) | amendment — no objective recorded | None | [test-gap] No test checks that a nonexistent or unreadable --plugin-dir under --rebase ends with a REBASE_RESULT error line; the only new rebase test uses an empty folder and already passed on main no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/scripts/scaffold-project.sh`, `packages/core/scripts/scaffold-project.test.sh`, `packages/core/scripts/rebase-engine.test.sh`, `CHANGELOG.md`
- **Reuse:** the resolve-and-fail block in the `--rebase` branch of argument validation [read]; `_get_plugin_dir` and the "Plugin Content Copy Tests" section [read]; `REPO_ROOT` set in `setup()` [read]
- **Replaces:** the rebase-only `PLUGIN_DIR="$(cd ... && pwd)"` block, which is deleted [read]
- **Follow:** errors as `echo "Error: ..." >&2; exit 1`; the script runs under `set -euo pipefail` [read]
- **Careful:** the existing rebase test "a relative --plugin-dir gives the same result" must stay green; `--agent-status` fixtures use a plugin directory holding only `agents-lib/`; `runtime-refresh.sh` already reports a non-zero `--refresh` to the user [read]. `_make_fixture_plugin_dir` in scaffold-project.test.sh builds a plugin folder holding only `skills-lib/`; its tests must stay green [read]. Copying the full plugin into some sandboxed temp folders fails with `cp: chmod: Operation not permitted` (seen in this session's scratchpad, not under `mktemp -d` inside BATS) [ran]; that is not this defect.

### FIX-002
- **Touches:** `packages/core/templates/shipped-hashes.json`
- **Reuse:** `packages/core/scripts/generate-shipped-hashes.sh --append` [read]
- **Follow:** the release step recorded in CHANGELOG ("--append <previous tag>"); never hand-edit the JSON [read]
- **Careful:** append only; do not `--seed`

### AMEND-001

- **Touches:** `packages/core/scripts/scaffold-project.test.sh`
- **Follow:** the "Plugin Content Copy Tests" / rebase tests already in that file [read]
- **Careful:** test-only change; do not edit `scaffold-project.sh` unless a new test shows it is wrong

### AMEND-002

- **Touches:** `packages/core/scripts/scaffold-project.test.sh`
- **Follow:** the "Plugin Content Copy Tests" / rebase tests already in that file [read]
- **Careful:** test-only change; do not edit `scaffold-project.sh` unless a new test shows it is wrong

### AMEND-003

- **Touches:** `packages/core/scripts/rebase-engine.test.sh`
- **Follow:** the "Plugin Content Copy Tests" / rebase tests already in that file [read]
- **Careful:** test-only change; do not edit `scaffold-project.sh` unless a new test shows it is wrong

## Could Not Verify

After the delivered-code audit of 2026-12-08 (five of five verifiers reported):

- **No PRD was supplied to the audit.** This fix has a defect brief (`docs/plans/fix-scaffold-relative-plugin-dir/brief.md`), not a PRD, so the delivered code was checked against this TRD only. Whether the TRD itself captures everything the brief asks for (fidelity and omission) was not re-checked by this audit.
- **Scaffolding from the installed marketplace plugin cache was not run.** The audit read the cache on disk (`~/.claude/plugins/cache/ensemble-vnext/full/4.17.16/` holds `hooks/`, `commands/`, `agents-lib/` and `skills-lib/`), so it passes the "holds a plugin" check [read]. A real scaffold or `--rebase` from that folder was not run: the installed plugin is not one of the environments listed in `.claude/rules/verification.md`. The nearest tested case is `rebase-engine.test.sh`, which copies `packages/full` with `cp -RL` into a stand-in cache folder.
