# Functional Verification Report: fix-no-prd-objectives-criteria

**Source PRD**: docs/TRD/fix-no-prd-objectives-criteria.md ## Reproduction
**Success definition**: .trd-state/fix-no-prd-objectives-criteria/success-definition.md
**Outcome**: exit-satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 11 total — 11 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 11 of 11 proven — uncovered: none
**Must pass**: 8 of 8 proven

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | When the success definition is derived from a TRD section (source kind `reproduction`, `intended-change` or `behaviour-preserved`), the deriver is handed every row of the TRD's Objectives table, as id and text only, in two labelled lists: must-pass objectives and other objectives | .trd-state/fix-no-prd-objectives-criteria/evidence/regression-1/s1/FS-1.txt | iteration 2 (regression pass 1) |
| FS-2 | On that same path the deriver still receives no Source column, no plan, no task list, no TRD excerpt beyond the section, and no TRD path | .trd-state/fix-no-prd-objectives-criteria/evidence/regression-1/s1/FS-2.txt | iteration 2 (regression pass 1) |
| FS-3 | Every objective, must-pass or not, ends the derive with at least one criterion naming it or with a note in `success-definition.md` naming its id and the reason it is untestable; none is dropped silently | .trd-state/fix-no-prd-objectives-criteria/evidence/regression-1/s1/FS-3.txt | iteration 2 (regression pass 1) |
| FS-4 | One criterion may prove several objectives, provided it names each of them | .trd-state/fix-no-prd-objectives-criteria/evidence/it2/fs4-contract-and-test.txt | 2 |
| FS-5 | On the TRD-section path an objective is a legitimate `Cites` source: a criterion written for an objective the section does not restate cites that objective's id | .trd-state/fix-no-prd-objectives-criteria/evidence/regression-1/s1/FS-5.txt | iteration 2 (regression pass 1) |
| FS-6 | A criterion's `Must pass` cell names only objectives the TRD marks `Must pass`; a criterion written for an unmarked objective leaves `Must pass` blank and names the objective in `Cites` instead | .trd-state/fix-no-prd-objectives-criteria/evidence/regression-1/s1/FS-6.txt | iteration 2 (regression pass 1) |
| FS-7 | A must-pass objective whose only coverage is an untestable note is still reported uncovered and still keeps the run from `satisfied` | .trd-state/fix-no-prd-objectives-criteria/evidence/regression-1/s1/FS-7.txt | iteration 2 (regression pass 1) |
| FS-8 | The untestable notes are named in the closing readout of both `/implement-trd` and `/verify-build` | .trd-state/fix-no-prd-objectives-criteria/evidence/it1-wt/fs8-readout-instructions.txt | 1 |
| FS-9 | The PRD path and the spec path of deriving a success definition are unchanged by this fix | .trd-state/fix-no-prd-objectives-criteria/evidence/it1-wt/fs9-diff.txt | 1 |
| FS-10 | `npx jest packages/core/commands/no-prd-objectives-prose.test.js` passes, and `verify-command-surface.test.js`, `functional-verification.test.js` and `verification-not-run-prose.test.js` still pass | .trd-state/fix-no-prd-objectives-criteria/evidence/it1-wt/fs10-jest-run.txt | 1 |
| FS-11 | A live derive in a fixture session, from a no-PRD TRD with one unmarked objective its section does not mention and one objective that cannot be tested, produces a criterion that cites the first objective with a blank `Must pass` cell, and an untestable note for the second | .trd-state/fix-no-prd-objectives-criteria/evidence/regression-1/fs11-derive-proof.txt | iteration 2 (regression pass 1) |

## Not Met

_None._

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| no-test-asserts-several-objectives-sentence | FS-4 | 1 (FS-4) | closed at iteration 2 |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 2)

Scope: targeted — re-checked 7: covers-changed 7

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | covers-changed | packages/core/commands/no-prd-objectives-prose.test.js |
| FS-2 | covers-changed | packages/core/commands/no-prd-objectives-prose.test.js |
| FS-3 | covers-changed | packages/core/commands/no-prd-objectives-prose.test.js |
| FS-5 | covers-changed | packages/core/commands/no-prd-objectives-prose.test.js |
| FS-6 | covers-changed | packages/core/commands/no-prd-objectives-prose.test.js |
| FS-7 | covers-changed | packages/core/commands/no-prd-objectives-prose.test.js |
| FS-11 | covers-changed | packages/core/commands/no-prd-objectives-prose.test.js |

Caught: _none._

Not re-walked (covered files unchanged): FS-4, FS-8, FS-9, FS-10

Changed files no criterion covers: _none._

