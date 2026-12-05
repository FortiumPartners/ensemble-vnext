# TRD: fix-telemetry-gitignore

**Source PRD**: None — defect (workplan fix-telemetry-gitignore brief, reproduced 2026-12-04)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | When the usage-telemetry hook records a line, `.ensemble/telemetry/` holds a `.gitignore` of exactly `*\n`, so `git status -s -uall` lists nothing under `.ensemble/telemetry/` | the reproduction below, 2026-12-04 | yes |
| O2 | A repository whose `.ensemble/telemetry/` already exists without an ignore file gains one on the next recorded line, and an existing `.gitignore` there (any content) is never overwritten | brief decision "existing telemetry folders", 2026-12-04 | |
| O3 | Nothing is written through a symlinked `.ensemble` or `.ensemble/telemetry`, and the hook still exits 0 with no output | brief "Where" (the symlink guard), 2026-12-04 | |

## Reproduction

### Steps
1. In a scratch git repository, write `.claude/settings.json` as `{"ensemble":{"sunstoneMetrics":true}}`.
2. `echo '{"session_id":"s1","hook_event_name":"PostToolUse","tool_name":"Skill","tool_input":{"skill":"jest"}}' | CLAUDE_PROJECT_DIR=<scratch> node packages/core/hooks/usage-telemetry.js`
3. `ls -a <scratch>/.ensemble/telemetry` and `git status -s -uall` in the scratch repository.

### Actual
[ran 2026-12-04] Hook exits 0; `.ensemble/telemetry` holds only `usage.jsonl`; `git status -s -uall` prints `?? .ensemble/telemetry/usage.jsonl`.

### Expected
`.ensemble/telemetry` holds `usage.jsonl` and `.gitignore` = `*\n`; `git status -s -uall` prints nothing under `.ensemble/telemetry/`.

**Root cause [ran]:** `packages/core/hooks/usage-telemetry.js` writes through `appendLine` (`packages/core/lib/sunstone-mode.js`), which only creates the parent folder and appends. No code path writes an ignore file for `.ensemble/telemetry/`. Sunstone's own `record.js` writes none either (`test/fixtures/sunstone/reference/telemetry/record.js`), so the gap came over in the port; every other `.ensemble/` folder this repository writes (`state/`, `lifecycle-state/`, `pr-review/`) carries its own.

## Decision

One line in the hook, **after** the existing `appendLine` call, using the existing create-once writer:

```js
writeOnce(root, path.join('.ensemble', 'telemetry', '.gitignore'), '*\n', { allow: true });
```

`writeOnce` (`packages/core/lib/sunstone-mode.js`) already does everything required: the same allow rule and containment/symlink guard as every writer, applied to the full `.gitignore` path; create only when absent (`flag: 'wx'`); an existing file returns `{ written: false, reason: 'exists' }` untouched. It runs on every recorded line, so pre-existing folders gain the file. This is the established precedent: `packages/core/lib/review-run-writer.js` calls `writeOnce(root, IGNORE_FILE, '*\n')` for `.ensemble/pr-review/.gitignore`.

**After, not before, `appendLine`:** placed first, `writeOnce` would create the telemetry folder with mode 0700 instead of `appendLine`'s default, and a non-EEXIST error from it would stop the usage line from being written. Placed after, the line is already recorded and the hook's outer try/catch absorbs any error, keeping it silent and exit-0.

Rejected (from the adversarial review): a new `ensureIgnoredDir` helper in `sunstone-mode.js` — it duplicates `writeOnce`. Rejected: writing the ignore file inside `appendLine` — it serves writers whose folders must not get one. Rejected: overwriting like `ensureLifecycleStateDir` — the brief's decision is create-once. Rejected: the project-level gitignore template — the hook also runs in repositories never scaffolded (`ENSEMBLE_TELEMETRY=1`).

## Non-Goals

- No change to `packages/core/lib/sunstone-mode.js` or any other writer, the usage line's shape, or the hook's enable switches.
- No change to the hook's registration (`.claude/settings.json`) — the generator must report no drift.

## Verification Artifacts

None apply — a hook with no screen, no rendered data, no design and no journey; the checks are Jest cases and the scratch-repository reproduction.

## Verification Environment
**Environment**: local
**Refresh**: nothing — tests and libraries read the working tree
**Cannot be checked there**: nothing known

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Write the ignore file when the folder already exists (a repository that recorded lines before this fix)? | Yes: create-once whenever absent, never overwrite (default taken under auto, 2026-12-04) | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | In `packages/core/hooks/usage-telemetry.js`, add `writeOnce` to the `require('../lib/sunstone-mode')` destructure and call `writeOnce(root, path.join('.ensemble','telemetry','.gitignore'), '*\n', { allow: true })` immediately after the `appendLine` call; update the file's header comment to say it also creates the folder's `.gitignore`; add Jest cases in `packages/core/hooks/usage-telemetry.test.js`; regenerate/copy `.claude/hooks/usage-telemetry.js` | O1, O2, O3 | None | Cases that fail against today's hook and pass after: (a) the first recorded line creates `.ensemble/telemetry/.gitignore` = `*\n` beside `usage.jsonl`; (b) a folder already holding `usage.jsonl` but no ignore file gains one on the next line. Guard cases (pass today too, kept to stop future regressions, labelled as guards in their test names): (c) an existing `.ensemble/telemetry/.gitignore` with `custom\n` is unchanged after another line; (d) when `.ensemble/telemetry` is a symlink to another folder, nothing (no `.gitignore`, no line) is written in the link's target and the hook exits 0 with empty stdout. `npx jest packages/core/hooks/usage-telemetry.test.js packages/core/lib/sunstone-mode.test.js` passes; `packages/core/scripts/generate-hooks-artifacts.sh --check` exits 0; the scratch-repository reproduction prints nothing under `.ensemble/telemetry/` from `git status -s -uall` and `cat .ensemble/telemetry/.gitignore` prints `*`. |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/hooks/usage-telemetry.js`, `packages/core/hooks/usage-telemetry.test.js`, `.claude/hooks/usage-telemetry.js`
- **Reuse:** `writeOnce(root, file, text, opts)` in `packages/core/lib/sunstone-mode.js` — gated, symlink-guarded, create-only [read]; precedent call in `packages/core/lib/review-run-writer.js` (`writeOnce(root, IGNORE_FILE, '*\n')`) [read]; test helpers `tmpProject`, `run`, `payloadFor.skill`, `USAGE` in `usage-telemetry.test.js` [read].
- **Replaces:** nothing [read].
- **Follow:** keep the Sunstone attribution header intact (only the descriptive comment changes). `packages/full/hooks/usage-telemetry.js` is a symlink to the core file — leave it. Regenerate the vendored hook with `packages/core/scripts/generate-hooks-artifacts.sh` (or `cp` the core file if it does not copy hooks), then `--check` must exit 0; the test ".claude copy is byte-identical to the package copy" enforces the copy [read].
- **Careful:** the hook must stay silent and exit 0 in every case; `writeOnce` returns a refusal object (no throw) when the guard refuses, and throws only on unexpected I/O errors, which the hook's outer try/catch absorbs [read]. Existing tests that read `.ensemble/telemetry` (e.g. listing it, or counting files) may need to tolerate the new `.gitignore` [inferred]. `generate-shipped-hashes.sh` covers released tags only; make no change there [read].

## Could Not Verify

Updated by /audit-build, 2026-12-04.

- **Checked against no product requirements.** This fix has no PRD; its source is the workplan brief. So the audit checked only that the delivered code matches this TRD's objectives and task. Whether the TRD asks for the right thing, or leaves out something the brief wanted, was not checked.
- **A side effect the review accepted, recorded here and not a defect:** the `*` ignore also hides a newly created `.ensemble/telemetry/enabled` opt-in marker from `git status`, so committing one now needs `git add -f`. An already-tracked marker is unaffected.
