# TRD: fix-claude-md-growth

**Source PRD**: None — small change decided in the brief `docs/plans/fix-claude-md-growth/brief.md`

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | Anyone writing a TRD, through `/create-trd` or `/plan` at any weight, is told: feature design and decision notes go in `docs/`; a TRD plans a `CLAUDE.md` change only for a rule or command every session needs | the brief, Expected 1, 2026-12-10 | yes |
| O2 | When the project's `CLAUDE.md` is over 40960 bytes, `/rebase-project` shows one warning giving the size and pointing at `/cleanup-project`, on an apply and on a dry run; at or below that, or with no `CLAUDE.md`, it shows none. The script decides and words it and the command relays it. Exit code, file changes and version stamp are the same with and without it | the brief, Expected 2, 2026-12-10 | yes |
| O3 | `/update-project` shows the same warning, under the same condition, after it has written `CLAUDE.md` | the brief, Expected 3, 2026-12-10 | |

## Intended Change

Before, measured on this branch (main at b0c703ed plus the plan commit):

- `grep -n CLAUDE.md` over `trd-authoring.md`, `plan.md`, `create-trd.md` and `create-trd.js` finds nothing. [ran]
- With a 460000-byte `CLAUDE.md`, the script's rebase mode exits 0 on a dry run and on an apply; the result's keys are `categories`, `mode`, `pluginVersion`, `preserveAll`, `settings`, `steps`, `totals`. Nothing reports the size. [ran]
- `/update-project` Step 2 writes `CLAUDE.md` and has no size check. [read]

After:

- The authoring contract and section 5a of `plan.md` both carry the rule in O1.
- The rebase result carries a `claudeMdWarning` string above 40960 bytes and no such key otherwise, and `/rebase-project` prints it as one ISSUES line.
- `/update-project` runs the same check after its write and prints its output, if any, as one ISSUES line.

## Decision

size: 18 files touched (8 edited or new sources: the library, its test, the script, its test, the contract and three commands; 1 new prose test; 1 symlink; 5 vendored copies in `.claude/`; 1 generated copy in `packages/full/commands/plugin-only/`; 1 reference doc; the changelog)

predecessor: the relative plugin-dir fix (merged 2026-12-08, b0c703ed) changed `scaffold-project.sh` and already provides path resolution and its tests. Nothing planned here rebuilds it.

**One library owns the limit and the wording.** New `packages/core/lib/claude-md-size.js`:

- `LIMIT_BYTES = 40960`.
- `claudeMdWarning(projectDir)` returns the warning string when `<projectDir>/CLAUDE.md` is a regular file larger than `LIMIT_BYTES`, else `''`. Any read error returns `''`.
- Run as `node claude-md-size.js [project-dir]` (default: the current directory) it prints the warning and a newline, or nothing, and always exits 0.
- Wording: `CLAUDE.md is <n> bytes, over 40 KB (40960 bytes). Claude Code loads it into every session; run /cleanup-project to prune it.`

**The rebase script carries it as a JSON field named `claudeMdWarning`**, added where `derivedSkills` is added, present only when non-empty. Not a printed line: `/rebase-project` reads only the last line of standard output, so an earlier line would be discarded and a later one would break the result.

**The warning never changes the outcome.** A missing `node`, a missing library or a failed merge leaves the result exactly as it was; no new failure path, no change to `rc`.

**The rule is stated twice on purpose.** `/create-trd` and `/plan` at medium weight read the contract; `/plan` at trivial and small weight writes the TRD itself and does not. The agents that ground each task read only the contract's "Section 10: Task Grounding", so that section also gets one sentence: list `CLAUDE.md` under Touches only when the task changes a rule or command every session needs. Same short text in the contract and in 5a:

> **`CLAUDE.md` is not a design record.** Claude Code loads it into every session, so every line in it is a cost on every turn. Feature design and decision notes go in `docs/`. A TRD plans a `CLAUDE.md` change only for a rule or command every session needs.

Rejected: repeating the limit in shell and in the command text. Two copies of a number and a sentence drift apart.

## Non-Goals

- No new check in `/audit-trd`.
- No automatic edit or trim of any project's `CLAUDE.md`.
- No setting for the limit or to turn the warning off.
- No warning from any other command or from the session-start refresh (the script's refresh mode).

## Verification Artifacts

None apply — no screen, design or rendered data is involved; every criterion is a file, a command's output or a command's readout.

## Verification Environment

**Environment**: local for the library, the script and the prose checks; fixtures for a live `/rebase-project` or `/update-project` readout
**Refresh**: local needs none; fixtures use `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: nothing known

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | What "40 KB" means exactly | 40960 bytes (40 x 1024), file size in bytes, warning only above it; the brief records this default as taken on 2026-12-10 | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| CMG-001 | Backend library: add `claude-md-size.js` (the limit, the wording and the command-line entry) with its Jest test, the `packages/full/lib` symlink and the vendored `.claude/lib` copy | O2, O3 | None | Run as a script against a directory: prints nothing at 40959 and 40960 bytes, with no `CLAUDE.md`, and when `CLAUDE.md` is a directory; at 40961 bytes prints exactly one line containing `40961` and `/cleanup-project`. Exit code 0 in all five cases, and also when `CLAUDE.md` cannot be read. `packages/full/lib/claude-md-size.js` is a symlink to `../../core/lib/claude-md-size.js` and `.claude/lib/claude-md-size.js` is byte-identical to the source |
| CMG-002 | Backend script: `rebase_project` in `scaffold-project.sh` adds `claudeMdWarning` to the result when the library prints a warning; BATS tests | O2 | CMG-001 | In `rebase-engine.test.sh`: the last line of standard output parses as `REBASE_RESULT` JSON whose `claudeMdWarning` contains `40961` and `/cleanup-project` at 40961 bytes, on an apply and on a dry run; the key is absent at 40960 bytes and with no `CLAUDE.md`. With the warning present on an apply: exit 0, `CLAUDE.md` bytes unchanged, `steps.stamp` is `ok`, and the result minus that key equals the result of the same apply on an identical copy whose `CLAUDE.md` is 40960 bytes. Two separate cases, each on an apply with `CLAUDE.md` at 40961 bytes: `node` missing from the path, and a stub `node` that prints `boom` to standard output and then exits 1. In both the rebase exits 0, the key is absent and the last line still parses. (The absent-key cases already hold today; they are guards. The 40961-byte cases fail before the change) |
| CMG-003 | Backend prose: put the rule in `trd-authoring.md` and section 5a of `plan.md`; make `rebase-project.md` relay `claudeMdWarning` and `update-project.md` run the check after its write; refresh the `.claude/` copies; Jest prose test; reference doc and changelog | O1, O2, O3 | None | New Jest test. Failing before the edit: the rule's sentences are in `trd-authoring.md` and between the 5a and 5b headings of `plan.md`; the contract's Section 10 limits when `CLAUDE.md` is listed under Touches; `rebase-project.md` names `claudeMdWarning` in Step 1's field list and in Step 3's ISSUES bullet; `update-project.md` runs `node .claude/lib/claude-md-size.js` after "Write updated CLAUDE.md" and before Step 3, and sends its output to ISSUES. Guards that already hold and must still hold: the author prompt in `create-trd.js` names `.claude/contracts/trd-authoring.md`; neither command file states the limit as a number; the four `.claude/` copies are byte-identical to `packages/core/` |

## Task Grounding

### CMG-001
- **Touches:** `packages/core/lib/claude-md-size.js`, `packages/core/lib/claude-md-size.test.js`, `packages/full/lib/claude-md-size.js`, `.claude/lib/claude-md-size.js`
- **Reuse:** Node's `fs` and `path` only; nothing in `packages/core/lib/` measures a file against a limit. [read]
- **Replaces:** nothing [read]
- **Follow:** `packages/core/lib/ci-time.js` for a small library with a command-line entry: header comment with usage, `module.exports`, and the entry behind `require.main === module`. Every `packages/full/lib/*.js` is a symlink of the form `../../core/lib/<name>.js`; `.claude/lib/` holds real copies without test files. [ran]
- **Careful:** `copy_libs` copies every `lib/*.js` by glob, and refresh mode adds new ones, so no list needs editing. The exit code is 0 even on a read error. [read]

### CMG-002
- **Touches:** `packages/core/scripts/scaffold-project.sh`, `packages/core/scripts/rebase-engine.test.sh`
- **Reuse:** the `derivedSkills` block at the end of `rebase_project`, which loads the result in Python, adds a key and prints it; `records_cutover` locates its library as `${SCRIPT_DIR}/../lib/records-cutover.js` and guards on `command -v node`. In the tests, `_make_target` and `_res`. [read]
- **Replaces:** nothing [read]
- **Follow:** the last line of standard output must stay `REBASE_RESULT <json>`; everything else goes to standard error. [read]
- **Careful:** the script runs under `set -e`, so guard the `node` call and the Python merge, and assign the merged JSON to `result` only when the merge succeeded. Do not touch `rc`. Run the check on a dry run too; it only reads. Use the resolved `$target_dir`. Do not call it from `refresh_project`. Do not copy `records_cutover`'s `out="$(node ... || true)"`: it keeps what a failed run printed, so a failing `node` would put junk in the warning; use the output only when `node` exited 0. [read]

### CMG-003
- **Touches:** `packages/core/contracts/trd-authoring.md`, `packages/core/commands/plan.md`, `packages/core/commands/rebase-project.md`, `packages/core/commands/update-project.md`, `.claude/contracts/trd-authoring.md`, `.claude/commands/plan.md`, `.claude/commands/rebase-project.md`, `.claude/commands/update-project.md`, `packages/full/commands/plugin-only/rebase-project.md`, `packages/core/commands/claude-md-growth-prose.test.js`, `docs/reference/other-commands.md`, `CHANGELOG.md`
- **Reuse:** `packages/core/commands/plan-always-trd-prose.test.js` for the prose-test shape (read the file, slice between two headings, flatten whitespace). [read]
- **Replaces:** nothing [read]
- **Follow:** in the contract, put the rule under "TRD Document Structure" (line 96), after the "Sections are containers, not quotas" and diagram paragraphs and before "Document Header". In `plan.md` put it in 5a between "run through `/implement-trd` unmodified" and "**Required:**", outside the template's code fence. In `rebase-project.md`, add the field beside `derivedSkills` in Step 1's list and extend Step 3's ISSUES bullet: relay the text unchanged as one line, on a dry run too. In `update-project.md`, extend Step 2 after item 5, and say no output means no line. Changelog entries go under `[Unreleased]`. [read]
- **Careful:** do not touch the generated hooks table between the `ENSEMBLE:HOOKS-TABLE` markers in `rebase-project.md`. Copy each edited file to `.claude/` after the last edit. In `docs/reference/other-commands.md` change only the `/update-project` and `/rebase-project` rows. Do not edit this repository's `CLAUDE.md`. If the check cannot run, `/update-project` carries on without a warning. [read]

## Could Not Verify

State after the delivered-code audit of 2026-12-10. All three tasks are built, and their checks passed when re-run.

- **Nothing checked the delivery against a product requirements document.** None was supplied (this is a small change planned from `docs/plans/fix-claude-md-growth/brief.md`), so the audit compared the code with this TRD only.
- **No live readout was seen.** The tests prove the script returns the warning and the two command files tell the model to relay it. The audit did not run `/rebase-project` or `/update-project` in a model session, so whether the line appears in their ISSUES section is for functional verification.
- The reporter's figures (11 KB to 449 KB, 213 of 304 TRDs) were not re-measured: they describe another repository, and no objective depends on them.
- **Pruning may not remove this kind of growth.** The warning points at `/cleanup-project`, as the brief asks. That command's Step 6 prunes learning entries and keeps every other section unchanged (confirmed by reading it, not by running it), so a `CLAUDE.md` grown by one row per feature may still be over the limit after it runs, and the warning would repeat. Not absorbed: the warning and the rule work without it, and changing what `/cleanup-project` prunes is the owner's decision.
- Whether the rule changes what an author model plans. The tests prove the author is told, not that it obeys; out of scope for a code audit, since it needs TRDs written under the new rule.
