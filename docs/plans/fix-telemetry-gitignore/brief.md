# Brief: usage-telemetry.js leaves .ensemble/telemetry/ un-ignored, so usage.jsonl shows as untracked

## Steps
1. In a scratch git repository, write `.claude/settings.json` as `{"ensemble":{"sunstoneMetrics":true}}`.
2. Pipe a PostToolUse payload for a Skill call into the hook, with `CLAUDE_PROJECT_DIR` set to the scratch repository:
   `echo '{"session_id":"s1","hook_event_name":"PostToolUse","tool_name":"Skill","tool_input":{"skill":"jest"}}' | CLAUDE_PROJECT_DIR=<scratch> node packages/core/hooks/usage-telemetry.js`
3. Run `git status -s -uall` in the scratch repository.

## Expected
`.ensemble/telemetry/` holds `usage.jsonl` and a `.gitignore` containing `*` (one line, `*\n`), so `git status` lists nothing under `.ensemble/telemetry/`. This matches the other Sunstone-mode writers in `packages/core/lib/sunstone-mode.js`: `ensureStateDir` (`.ensemble/state/.gitignore`, created once with flag `wx`, never overwritten) and `ensureLifecycleStateDir` (`.ensemble/lifecycle-state/.gitignore`).

## Actual
`ls -a .ensemble/telemetry` shows only `usage.jsonl`, and `git status -s -uall` prints `?? .ensemble/telemetry/usage.jsonl` (reproduced 2026-12-04). With `ensemble.sunstoneMetrics` on in every product repository, this file can be committed by accident.

## Where
- `packages/core/hooks/usage-telemetry.js:87`: `appendLine(root, path.join('.ensemble', 'telemetry', 'usage.jsonl'), line, { allow: true })` creates the folder (via `appendLine`'s `mkdirSync`, `packages/core/lib/sunstone-mode.js:89-95`) and writes no ignore file.
- Pattern to copy: `ensureStateDir`, `packages/core/lib/sunstone-mode.js:134-145` (create the folder, run `guard(root, dir)` so nothing outside `<root>/.ensemble/` or through a symlink is written, then `writeFileSync(<dir>/.gitignore, '*\n', { flag: 'wx' })`, swallowing errors so the hook never fails).
- Suggested shape: a small helper in `sunstone-mode.js` (for example `ensureIgnoredDir(root, dir, opts)`) used by `usage-telemetry.js` before the append. Write the ignore file whenever it is absent (create-once with `wx`), not only on the first creation of the folder, so repositories that already have `.ensemble/telemetry/usage.jsonl` gain the ignore on the next hook run.
- Test: `packages/core/hooks/usage-telemetry.test.js` (add cases), and `packages/core/lib/sunstone-mode.test.js` if a helper is added.
- Vendored copies: `.claude/hooks/usage-telemetry.js` and `.claude/lib/sunstone-mode.js` are byte copies (the test at `usage-telemetry.test.js:188` already asserts the hook copy matches); `packages/full/hooks/usage-telemetry.js` is a symlink to the core file. Regenerate with `packages/core/scripts/generate-hooks-artifacts.sh`, then confirm `.claude/lib/sunstone-mode.js` matches `packages/core/lib/sunstone-mode.js` (copy it if the generator does not), and run `generate-shipped-hashes.sh` if the shipped-hash check covers these files.

## How to check
1. Repeat Steps 1-3: `git status -s -uall` prints nothing under `.ensemble/telemetry/`, and `cat .ensemble/telemetry/.gitignore` prints `*`. Before the fix it prints `?? .ensemble/telemetry/usage.jsonl`.
2. New Jest cases in `usage-telemetry.test.js` pass, and fail against today's hook: (a) the first recorded line creates `.ensemble/telemetry/.gitignore` = `*\n`; (b) an existing `.gitignore` with other content is left unchanged after another line is recorded; (c) when `.ensemble/telemetry` is a symlink, no `.gitignore` is written through it and the hook still exits 0.
3. `npx jest packages/core/hooks/usage-telemetry.test.js packages/core/lib/sunstone-mode.test.js` passes, and `packages/core/scripts/generate-hooks-artifacts.sh` in its check mode (the double-dash `check` flag) (or the repository's drift check) reports no drift.

## Open questions
- The report names a Sunstone writer for `.ensemble/pr-review/` with its own ignore file. None exists in this repository: `sunstone-mode.js` writes ignore files only for `.ensemble/state/` and `.ensemble/lifecycle-state/`, and `packages/core/scripts/pr-metrics.js` writes nothing under `.ensemble/`. Out of scope here; owner's call, default taken: fix only `.ensemble/telemetry/`.
- Should the ignore file also be written when the folder already exists (a repository that recorded lines before this fix)? Owner's call, default taken: yes, create-once whenever absent, never overwrite, because the untracked file already sits in those repositories.

Decisions: ship path: `.github/workflows/ci.yml` exists and references no secrets; check passed, nothing to decide (2026-12-04).
Decisions: pr-review ignore file: out of scope, fix only `.ensemble/telemetry/` (owner's call, default taken under auto, 2026-12-04).
Decisions: existing telemetry folders: write the ignore file whenever absent, never overwrite (owner's call, default taken under auto, 2026-12-04).
