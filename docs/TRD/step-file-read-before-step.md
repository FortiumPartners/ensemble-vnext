# TRD: step-file-read-before-step

**Source PRD**: None — defect (brief in the /plan invocation, 2026-12-21)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | Each of the five split commands tells the run, at the start of every step, to Read that step's file(s) before anything else in the step, even if the step seems familiar | the brief's Actual and cause sections, 2026-12-21 | yes |
| O2 | Every hand-off from one step to another names the file to open next | the brief, 2026-12-21 | yes |
| O3 | A test fails when a core lacks the boundary rule or a hand-off names a step but no file | the brief, 2026-12-21 | yes |
| O4 | Plain `/implement-trd` reads all 14 default-path step files, each before its step's marker action, in 3 live headless fixture runs | the brief, 2026-12-21 | yes |

## Reproduction

### Steps
Run plain `/implement-trd` headless on a fixture TRD; list the `contracts/` files the lead read, in order.

### Actual
3 of 14 runs in the 4.17.20 comparison ran a step (verification, or a checkpoint commit) without reading its file. Root cause [read]: the core says to open a file "only when its step first starts" but nothing marks where a step starts, and hand-offs in the step files name a step number, never the file.

### Expected
All 14 default-path files read, each before its step's first action.

## Decision

Add one boundary rule to each core's step-file rules ("before anything else in this step, Read its file(s)") and make each hand-off name the next file. Rule 1's pinned wording stays; the rule is appended, not renumbered. NOT a new rule number: other text cites rules 3 and 4. Compaction-recovery sentences name no files (a file table beside them does).

## Non-Goals

Reducing bytes read; double reads inside a run. Live runs of the other four commands.

## Verification Artifacts

None apply — a prompt-text change checked by a static test and live transcripts.

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Does a whole-file shell cat count as a read in the live proof? | Yes, listed apart, never failed | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add the boundary rule to the five cores' step-file rules and name the next file in every hand-off, mirrored into .claude/ | O1, O2 | None | grep for "before anything else in this step" finds it in all five cores; the mirror tests pass |
| FIX-002 | Add the step-boundary helper and Jest test; shown failing on the HEAD tree, passing now | O3 | FIX-001 | the test fails on a copy of the pre-change tree and passes on this one |
| FIX-003 | Add the transcript extractor and its test; run plain /implement-trd three times headless | O4 | FIX-001 | extractor reports 0 missing and 0 out-of-order across 3 transcripts |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/commands/implement-trd.md`, `packages/core/commands/verify-build.md`, `packages/core/commands/audit-build.md`, `packages/core/commands/create-trd.md`, `packages/core/commands/create-prd.md`, `packages/core/contracts/implement-trd-4-phase-loop.md`, `packages/core/contracts/implement-trd-7-review-audit.md`, `packages/core/contracts/implement-trd-8-verify-intro.md`, `packages/core/contracts/implement-trd-8-verify.md`
- **Reuse:** the existing "## Step files" rules [read]
- **Replaces:** nothing
- **Follow:** mirror every edit into `.claude/`; implement-trd.md and create-trd.md sit within bytes of the 20000 limit [ran]
- **Careful:** implement-trd-split.test.js pins rule 1's sentences and the compaction-recovery sentences [ran]

### FIX-002
- **Touches:** `test/helpers/step-boundary.js`, `packages/core/commands/step-boundary.test.js`
- **Reuse:** `stepIndex` and `commandFiles` in `test/helpers/command-text.js` [read]
- **Replaces:** nothing
- **Follow:** each check takes a root, as the existing split tests do [read]
- **Careful:** case of "Step"/"step" separates the fix loop's steps from the command's [ran]

### FIX-003
- **Touches:** `test/smoke/step-reads.js`, `test/smoke/step-reads.test.js`
- **Reuse:** `smoke_claude` in `test/smoke/lib/project.sh` [read]
- **Replaces:** nothing
- **Follow:** the fixtures row of verification.md [read]
- **Careful:** the fixture branch must be named `feature/<trd>/<session>` or plain /implement-trd stops on "no TRD resolves" [ran]

## Could Not Verify

The fix ran 3 live fixture runs; the earlier failure rate was 3 of 14, so 3 clean runs lower but do not rule out the skip.
