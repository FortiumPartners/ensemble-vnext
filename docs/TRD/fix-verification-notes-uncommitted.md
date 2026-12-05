# TRD: fix-verification-notes-uncommitted

**Source PRD**: None — defect, from the Forge plan brief "Commit the verification notes with the feature" (feature F-1 of workplan fix-verification-notes-uncommitted), 2026-12-05

**Kind**: defect

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | After a verification run followed by /ship-build's push step or /close-feature's PR step, `git status --porcelain` in the feature worktree no longer lists `.claude/verification-notes.md`, and the branch pushed to origin carries the notes change (`git diff --name-only origin/main...origin/<branch>` lists it) whenever the run changed the file | the reproduction below, 2026-12-05 | yes |
| O2 | The notes file is committed alone, by pathspec: no `.trd-state/` path and no other dirty file enters that commit, an unchanged notes file produces no commit, and nothing is ever committed on the default branch or on a branch other than the work's own | the brief's helper rule and the run-records rule (`.claude/rules/command-status.md`), 2026-12-05 | yes |
| O3 | All four places that end a run after the notes may have changed (/ship-build's push primitive, /close-feature's PR step, /implement-trd §9.0's final push, /verify-build's §5 report) call the same helper before they push or finish | the brief's "Where" list, 2026-12-05 | |

## Reproduction

### Steps

Scratch repo with a bare remote (run 2026-12-05 under the session scratchpad, never in this checkout):

```bash
git init -q --bare remote.git && git init -q -b main w && cd w
mkdir .claude && echo notes > .claude/verification-notes.md && git add . && git commit -qm base
git remote add origin ../remote.git && git push -q origin main
git switch -qc feature/x && echo a > a.js && git add a.js && git commit -qm checkpoint
echo learned >> .claude/verification-notes.md      # what the verification loop's Exercise agent does
git push -q -u origin feature/x                     # exactly what ship-primitive-push.md step 3 does for a feature
git status --porcelain; git diff --name-only origin/main...origin/feature/x
```

### Actual

```
STATUS:
 M .claude/verification-notes.md
PR DIFF:
a.js
```

### Expected

`git status --porcelain` is empty and the PR diff lists both `a.js` and `.claude/verification-notes.md`.

**Root cause** [ran]: the Exercise agent of the verification loop (`.claude/workflows/verify-functional.js:746`) appends to `.claude/verification-notes.md` during /implement-trd Step 8 or /verify-build, after the last checkpoint commit (/implement-trd Step 5.1). No later step commits it: `ship-primitive-push.md` step 1 commits only for sweep work, step 3 pushes without committing; `close-feature.md` step 5 calls `pull-request.js ensure`, which pushes (`pull-request.js:117`) with nothing committed; /implement-trd §9.0 pushes product code only; /verify-build commits nothing. The file stays dirty in the worktree and never reaches the PR.

## Decision

Add one deterministic helper, `node .claude/lib/record-files.js commit-notes --branch <work branch>`, in `record-files.js` (which already defines `NOTES_FILE`), and call it from all four sites before they push or finish. It prints one JSON line `{ ok, outcome, reason, commit }` (`ok` as every result in this file carries it) and always exits 0:

- `committed` — the notes file had uncommitted changes (modified, or new and untracked); it ran `git add -- .claude/verification-notes.md` then `git commit -m "<message>" -- .claude/verification-notes.md`, which commits that path only and leaves any other staged or unstaged change exactly as it was.
- `unchanged` — `git status --porcelain -- .claude/verification-notes.md` is empty; no commit.
- `skipped` — the checked-out branch is the default branch (`origin/HEAD`, else main / master / `init.defaultBranch`, the same rule as `record-ref.js` `defaultBranches`). This is the expected case for a /ship-build resumed on `main` after a merge, so call sites say nothing about it. Nothing is staged or committed.
- `refused` — the checked-out branch is not `--branch`, HEAD is detached, `--branch` is missing, or a git call failed. Nothing is staged or committed.

The default-branch rule is **re-implemented inline** in `record-files.js`, not required from `record-ref.js`: `record-files.js` must not require other libs (its header forbids `custody.js`, and `ci-baseline.js` is copied elsewhere with only `record-files.js` beside it). Default commit message: `docs(<branch>): verification notes from the run` (overridable with `--message`), matching this repo's earlier hand-made commits such as `223c0b22 docs(fix-dangerous-rm-prompts): verification notes from the run`.

At every call site a `refused` result is one ISSUES line, `skipped` and `unchanged` are silent, and none of them is and STUCK or a gate on the push or the PR.

**Where it is called, and where it is deliberately not** (adversarial review, 2026-12-05):
- the push primitive, step 3, for feature and plan work only, with `--branch <work.branch>`; sweep work is skipped because step 1 already commits every dirty path, the notes included;
- /close-feature step 5, inside its "on a feature branch" condition, with `--branch` = implement.json's `branch`;
- /implement-trd §9.0, before `git push -u origin {branch_name}`, **not under `--shipping`** (`{branch_name}` is unset there and Step 8 does not run, so no notes are written);
- /verify-build, on the same line and with the same exemptions as the "finish the counted run" call (never under `--criteria` or `--chained`, never for a sweep file), so notes from the fix loop's later rounds are covered too. Under `--chained`, a commit would break the custody gate's "commit nothing between the gate and the act" rule (`ship-custody-gate.md:73`), and /plan's sweep chain already commits the notes with its swept fixes (`plan.md` Step 7a.5, the `commit` item).

Rejected alternative: committing the notes inside the verification workflow itself — the workflow runs before review and audit fixes, may run several iterations, and under `--chained`/`--criteria` sits inside another command's run; committing at the end-of-run sites is where the brief and the existing Sunstone report commit (§9.0) already place commits.

Never `git add -A`; never a `.trd-state/` path (the run-records rule forbids only those; the notes file stays on the branch by the run-records-off-branch roadmap's decision, `docs/plans/run-records-off-branch/roadmap.md:28`, `:48`). It is already safe for merge and custody: `.gitattributes` gives it `merge=union`, and `isRecordFile` / `custody.js` treat it as a record file, so a notes commit after the custody anchor is not unshipped code.

## Non-Goals

- Other dirty files (for example a late review's edits that /ship-build lists in DECISIONS) — notes file only (owner's call, default taken, 2026-12-05).
- `OWNER-CALLS.md`, the other record file kept on the branch — out of scope; follow-up if Forge's PM sees it holding sessions.
- Cleaning up worktrees already held dirty today — no migration.
- Notes written by /ship-build's merge-time re-check (the custody gate's `/verify-build --criteria --chained`, `ship-custody-gate.md:44`) run after the last push and before the merge, where nothing may be committed; they stay uncommitted. Follow-up if Forge's PM sees them holding sessions.
- No change to the writers (`verify-functional.js`, `verify-app.md`), to the sweep branch of the push primitive, or to `pull-request.js`.

## Verification Artifacts

None apply — no screen, design, data-rendering view or journey is touched; the change is a git helper and command prose, proved by Jest tests in a scratch repo.

## Verification Environment
**Environment**: local
**Refresh**: nothing — tests and libraries read the working tree
**Cannot be checked there**: nothing known; a real /ship-build or /close-feature run against GitHub is not exercised (the scratch repo with a bare remote stands in for origin)

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Commit other uncommitted edits or `OWNER-CALLS.md` too? | Notes file only, per the brief's recorded owner's-call default | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add the `commit-notes` subcommand and an exported `commitNotes({ branch, message }, cwd)` to `record-files.js`, copied byte-for-byte to `.claude/lib/` (`packages/full/lib/record-files.js` is a symlink to core), with Jest tests in a scratch repo with a bare remote | O1, O2 | None | (1) Scratch repo, feature branch, checkpoint commit, one line appended to the notes: `commitNotes` then `git push -u origin feature/x` leaves `git status --porcelain` empty and `git diff --name-only origin/main...origin/feature/x` lists `.claude/verification-notes.md` (fails on today's code: no helper, and the bare push leaves the file dirty). (2) The new commit's file list is exactly `.claude/verification-notes.md` even when a dirty `.trd-state/x.json` and a dirty `src/app.js` (one staged, one not) exist; both stay dirty, the staged one still staged. (3) Unchanged notes → `unchanged`, HEAD unmoved. (4) On `main` → `skipped`; with `--branch` naming a different branch, or detached HEAD → `refused`; HEAD unmoved and status unchanged in all three. (5) A new untracked notes file is committed. (6) The same scratch flow with the helper followed by `pull-request.js`'s push (`git push -u origin <branch>`) — the close-feature path — gives the same result. (7) CLI prints one JSON line carrying `ok` and exits 0 on every outcome, including a usage refusal. |
| FIX-002 | Call the helper at the four sites, before the push or at the end of the run, with prose tests pinning each call; update every mirror | O3, O1 | FIX-001 | (1) `ship-primitive-push.md` step 3 (core and `.claude/contracts/`; `packages/full/contracts` is a symlink) runs `node .claude/lib/record-files.js commit-notes --branch <work.branch>` for feature and plan work (not sweep) before the records-ref write and `git push -u origin`; `ship-primitives.test.js` asserts the call and that it comes before both. (2) `close-feature.md` step 5 (core and `.claude/commands/`) runs it before `pull-request.js ensure`, with `--branch` = the implement.json branch (skip with a STATE line when there is none). (3) `implement-trd.md` §9.0 runs it before `git push -u origin {branch_name}`, after the Sunstone report commit, and not under `--shipping`. (4) `verify-build.md` runs it beside the "finish the counted run" call, with the same exemptions (never under `--criteria`, `--chained` or for a sweep file), `--branch` = implement.json's `branch`; with no recorded branch it is not called and STATE says so. (5) Each site states `refused` is one ISSUES line, `skipped`/`unchanged` are silent, never STUCK. (6) A prose test per command file asserts the call is present and ordered before the push/ensure; `cmp` of each core file against its `.claude/` copy passes. (7) Full Jest battery green, or failing only on tests already failing on the base branch. |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/record-files.js`, `.claude/lib/record-files.js`, `packages/core/lib/record-files.test.js`
- **Reuse:** `NOTES_FILE`, `run`/`git` (spawnSync, no shell), the `flag`/`main`/`emit` CLI shape, `refuse` helper; the test file's `setup()` scratch-repo builder and `cleanEnv()` [read]
- **Replaces:** nothing — new subcommand; the `USAGE` string gains `commit-notes` [read]
- **Follow:** default-branch rule identical to `record-ref.js` `defaultBranches`/`isDefaultBranch` (lines 590–608), copied inline, not required [read]; module header lists the CLI subcommands — add this one [read]
- **Careful:** `git commit -- <path>` fails on an untracked path, so `git add -- <path>` first; use `GIT_LITERAL_PATHSPECS` or `--` so the path is never a glob; work from `git rev-parse --show-toplevel` like `mergeBase`; core and `.claude/` copies must stay byte-identical; `packages/full/lib/record-files.js` is a symlink to core, do not replace it with a file (`ci-baseline.js` requires this module) [read]

### FIX-002
- **Touches:** `packages/core/contracts/ship-primitive-push.md`, `.claude/contracts/ship-primitive-push.md`, `packages/core/commands/close-feature.md`, `.claude/commands/close-feature.md`, `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`, `packages/core/commands/verify-build.md`, `.claude/commands/verify-build.md`, `packages/core/contracts/ship-primitives.test.js`, `packages/core/commands/notes-commit-prose.test.js`
- **Reuse:** `ship-primitives.test.js` `flat('push')` + `indexOf` ordering pattern (lines 187–220) [read]; `implement-trd-sunstone-prose.test.js` for reading a command file in a prose test [inferred]
- **Replaces:** nothing; the push primitive's step 1 sweep commit is unchanged [read]
- **Follow:** call sites state results in one line and never STUCK, matching how `record-ref.js write` outcomes are reported in each file [read]; `packages/full/contracts` and `packages/full/commands/core` are symlinks into core — edit core and `.claude/` only [ran]
- **Careful:** `ship-primitives.test.js` lines 221–225 assert no `git add` line in the push contract carries `.trd-state/` — the new prose must not either; in ship-primitive-push the call goes before the records-ref write so the push carries the commit; /ship-build after a merge often runs on `main` — the helper returns `skipped` there, which is the intended outcome, and the contract must not treat that as an error [read]

## Could Not Verify

After the delivered-code audit of 2026-12-05 (5 of 5 verifiers reported; 17 requirements and 2 tasks indexed):

- **No PRD exists for this defect**, so the delivered code was checked against this TRD only (traceability and task verification). Whether the TRD itself captures everything the source brief asked for was not checked by this audit.
- Notes written by /ship-build's merge-time custody re-check stay uncommitted by design (Non-Goals); out of scope, not exercised.
- A real /ship-build or /close-feature run against GitHub is not exercised; the Jest tests use a scratch repo with a bare remote standing in for origin (Verification Environment: local only).
- The Forge-side effect (finished-session cleanup no longer refusing these worktrees) is not exercised here; it follows from `git status --porcelain` being empty, which the tests prove.
