# Brief: scaffold-project.sh silently installs nothing when given a relative plugin directory

(Command-line options are written below as "the plugin-dir option" and so on, each meaning the option spelled with two leading dashes, because this brief must not carry a literal double-dash token.)

## Steps
1. From the repository root, make an empty target: `T=$(mktemp -d)`.
2. Run `bash packages/core/scripts/scaffold-project.sh` with the plugin-dir option set to the RELATIVE path `packages/full` and `$T` as the target.
3. Read the summary it prints and list `$T/.claude/hooks/`.
4. Repeat steps 1-3 with the plugin-dir option set to the absolute path `$PWD/packages/full`, for comparison.
5. Optionally repeat step 2 with the refresh option added, against the target from step 4; and with the plugin-dir option set to a directory that does not exist (`/nonexistent`).

## Expected
A relative plugin-dir is resolved against the caller's working directory, so step 2 installs the same content as step 4 (13 agents, 26 commands, 14 hook files/dirs at today's tree). If the given directory does not exist, or exists but holds no plugin, the script exits non-zero with an error naming the option, and installs nothing.

## Actual
Measured 2026-12-08 on main at 0d7a246b:
- Step 2 exits 0 and prints `Agents: 0 files`, `Commands: 0 files`, `Hooks: 0 files/dirs`; `$T/.claude/hooks/` is created but empty. Only rules and settings are written.
- Step 4 (absolute) exits 0 with `Agents: 13 files`, `Commands: 26 files`, `Hooks: 14 files/dirs`.
- Step 5, refresh mode with the relative path: exits 0, prints `[WARN] Commands directory not found (tried plugin cache and monorepo paths)`, `[WARN] Agents directory not found: packages/full/agents-lib` and skips workflows, contracts and lib, so a refresh with a relative path leaves the plugin content stale while exiting 0.
- Step 5, nonexistent plugin directory: exits 0 with `Hooks: 0 files/dirs`; nothing reports the bad path.

This matters beyond the original report: `.claude/rules/verification.md` section 2 documents the fixtures fast refresh as `scaffold-project.sh` with the refresh option and the plugin-dir option set to the relative `packages/full`, which is exactly the broken form. Found by the 2026-12-08 live test of command lifecycle events (report `.trd-state/task-live-test-command-lifecycle-events/report.md`).

## Where
- Cause: `packages/core/scripts/scaffold-project.sh:2224` (`scaffold_project` cds into the target before any copy) and `packages/core/scripts/scaffold-project.sh:2125` (`refresh_project` does the same). Every later read of `$PLUGIN_DIR` (for example lines 352-365, 509-511, 552-555, 619-622, 987-991) then resolves a relative path against the target, not the caller's directory.
- The fix already exists for one mode only: `packages/core/scripts/scaffold-project.sh:243-250` resolves `PLUGIN_DIR` to an absolute path (and fails with "Error: plugin-dir is not a readable directory") inside the rebase branch of the argument validation. The change belongs right after argument parsing, before line 263 (`PROJECT_DIR="${PROJECT_DIR:-.}"`), applied to every mode whenever the plugin-dir option was given, so the rebase-only block can be reduced to its JSON error line or folded in.
- Test: `packages/core/scripts/scaffold-project.test.sh:405` onward ("Plugin Content Copy Tests"); every existing test there passes an absolute path from `_get_plugin_dir`, as does `test/smoke/lib/project.sh:54` and `:121`, which is why nothing catches it.

## How to check
- New BATS tests in `packages/core/scripts/scaffold-project.test.sh` that fail before the fix and pass after: (a) from the repository root (`cd "$SCRIPT_DIR/../../.."`), scaffold with the plugin-dir option set to the relative `packages/full`, and assert exit 0, 13 agent files under `$TEST_DIR/.claude/agents/`, and a non-empty `$TEST_DIR/.claude/hooks/`; (b) the same with the refresh option after an initial scaffold, asserting the agents and hooks are present and no "directory not found" warning is printed; (c) the plugin-dir option set to a nonexistent directory exits non-zero and leaves no `.claude/` in the target.
- Then `bats packages/core/scripts/scaffold-project.test.sh` and `bats packages/core/scripts/rebase-engine.test.sh` are green (the rebase path keeps its `REBASE_RESULT {"error": ...}` line).
- Manual: steps 1-3 above print `Hooks: 14 files/dirs` (or whatever the absolute form prints at that commit; the two must match).

## Open questions
- What counts as "holds a plugin" for the fail-loudly case. Owner's call, default taken: the resolved directory must contain at least one of `agents-lib/`, `agents/`, `hooks/` or `commands/` (directly, or the monorepo sibling `../core/commands` the script already falls back to); otherwise exit non-zero with an error naming the option and the resolved path. A nonexistent or unreadable directory always fails.
- Whether to fail or keep exiting 0 when the plugin-dir option is omitted entirely (today: warnings, exit 0). Default taken: unchanged; this fix only touches the case where the option is given.

Decisions: what counts as holding a plugin: the default above (owner's call, default taken under auto, 2026-12-08). Omitted plugin-dir option: behaviour unchanged (owner's call, default taken under auto, 2026-12-08). Ship path: checked, `.github/workflows/ci.yml` exists and references no repository secrets; nothing to decide.
