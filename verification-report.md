# Functional Verification Report: plan-runs-refine-trd

**Source PRD**: docs/plan/plan-runs-refine-trd.investigation.md
**Success definition**: .trd-state/plan-runs-refine-trd/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 21 total — 21 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 21 of 21 proven — uncovered: none
**Must pass**: 7 of 7 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | With the implement flag, at medium weight, when open questions still stand in the TRD after `/audit-trd`, `/plan` itself invokes `/refine-trd` with its auto and chained flags and the investigation record as its source; the invocation is accepted rather than refused, and `/implement-trd` starts only after refine has returned complete | .trd-state/plan-runs-refine-trd/evidence/regression-1/live/plan-impl/sequence.txt | iteration 2 (regression pass 1) |
| FS-2 | The refine step applies to each of the three kinds (defect, change, refactor): at medium weight with one or more open questions, `verification()` reports `refineTrdRecommended` true | .trd-state/plan-runs-refine-trd/evidence/regression-1/FS-2/medium-open.txt | iteration 2 (regression pass 1) |
| FS-3 | Without the implement flag, `/plan` at medium weight with open questions standing does not run `/refine-trd`; it ends with `/refine-trd` named as a step in NEXT | .trd-state/plan-runs-refine-trd/evidence/regression-1/live/plan-noimpl/sequence.txt | iteration 2 (regression pass 1) |
| FS-4 | `/plan --implement` does not run `/refine-trd` when no open question stands after the audit, nor at trivial or small weight | .trd-state/plan-runs-refine-trd/evidence/regression-1/FS-4/no-refine.txt | iteration 2 (regression pass 1) |
| FS-5 | `/refine-trd`, given a PRD-less TRD and the `/plan` investigation record as its source, never strikes a requirement that the record sources | .trd-state/plan-runs-refine-trd/evidence/regression-1/live/refine-direct/trd.diff | iteration 2 (regression pass 1) |
| FS-6 | On a PRD-less TRD, `/refine-trd` judges both Provenance and Omission against the investigation record plus the rulings in the TRD changelog: a requirement backed only by a changelog ruling counts as sourced, and something the record asks for that the TRD lacks is reported as an omission | .trd-state/plan-runs-refine-trd/evidence/regression-1/live/refine-direct/readout.txt | iteration 2 (regression pass 1) |
| FS-7 | The `/refine-trd` readout names the investigation record as SOURCE when that record was the source | .trd-state/plan-runs-refine-trd/evidence/live/ex-i2/refine-direct/readout.txt | 2 |
| FS-8 | When the chained `/refine-trd` returns STUCK, `/plan` builds nothing and ends on `COMMAND STUCK: /plan` with a reason that names the contradiction | .trd-state/plan-runs-refine-trd/evidence/regression-1/live/plan-stuck/sequence.txt | iteration 2 (regression pass 1) |
| FS-9 | When the chained `/refine-trd` returns complete but open questions still stand in the TRD, `/plan` treats it as STUCK and builds nothing | .trd-state/plan-runs-refine-trd/evidence/FS-9/i2/fs9-stuck.txt | 2 |
| FS-10 | In chained mode `/refine-trd` prints no banner, does not run `notify-complete.sh`, and hands back one return line (complete, or STUCK with the reason) plus its OWNER-CALL decisions | .trd-state/plan-runs-refine-trd/evidence/live/ex-i2/chained-checks.txt | 2 |
| FS-11 | A chained `/refine-trd` run still records its artifact | .trd-state/plan-runs-refine-trd/evidence/regression-1/refine-chained/artifacts.json | iteration 2 (regression pass 1) |
| FS-12 | Refine closes an open question by moving it: the answer is written into the task or criterion it affects, the row leaves `## Open Questions`, and a `## Decided Questions` table records its id, question, decision, reasoning and verdict; the open-question count read by code is then zero | .trd-state/plan-runs-refine-trd/evidence/regression-1/refine-chained/closed-question.txt | iteration 2 (regression pass 1) |
| FS-13 | The final readout of a build chained from `/plan` puts refine's OWNER-CALL decisions first under DECISIONS, each described in words together with its id | .trd-state/plan-runs-refine-trd/evidence/live/ex-i2/decisions-readouts.txt | 2 |
| FS-14 | Both copies of `autonomy.md` (the template and the vendored one) name the auto flag as the non-interactive mode of `/refine-prd` and `/refine-trd`, and say a chained run ends on its caller's banner | .trd-state/plan-runs-refine-trd/evidence/FS-14/autonomy.txt | 1 |
| FS-15 | `/refine-trd` never edits the Objectives table of a TRD that carries a `**Source spec**:` header | .trd-state/plan-runs-refine-trd/evidence/regression-1/refine-chained/objectives-table-diff.txt | iteration 2 (regression pass 1) |
| FS-16 | When a sweep is folded back and `/audit-trd` runs a second time, the same refine rule applies before the objectives are rendered | .trd-state/plan-runs-refine-trd/evidence/regression-1/FS-16/fold-back.txt | iteration 2 (regression pass 1) |
| FS-17 | Each of 3 live runs of `/plan --implement` in the fixtures environment shows refine before the build, its questions closed, no sourced requirement struck, the build passing its gate and audit, and OWNER-CALLs leading the readout | .trd-state/plan-runs-refine-trd/evidence/regression-1/fs17.md | iteration 2 (regression pass 1) |
| FS-18 | The added wall time and tokens of the refine step are reported against the same change built without refine, and the build with refine is better in at least one of quality, time or tokens and worse in none | .trd-state/plan-runs-refine-trd/evidence/live/ex-i2/comparison.md | 2 |
| FS-19 | The four checks the source lists give their decided results: "non-interactive" no longer appears in the `autonomy.md` template, "never invoked" no longer appears in `plan.md`, and "chained" and "investigation.md" both appear in `refine-trd.md` | .trd-state/plan-runs-refine-trd/evidence/regression-1/FS-19/greps.txt | iteration 2 (regression pass 1) |
| FS-20 | A new prose test pins the refine rule, the invocation, the text checks and the ordering; it fails on the code before the change and passes after it | .trd-state/plan-runs-refine-trd/evidence/regression-1/FS-20/both.txt | iteration 2 (regression pass 1) |
| FS-21 | The full test battery stays green, including the size limit on `plan.md`, which did not grow | .trd-state/plan-runs-refine-trd/evidence/FS-21/i2/summary.txt | 2 |

## Not Met

_None._

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| refine-readout-omits-source-line | FS-7 | 1 (FS-7) | closed at iteration 2 |
| chained-refine-omits-return-line | FS-10 | 1 (FS-10) | closed at iteration 2 |
| owner-call-readout-omits-ids | FS-13 | 1 (FS-13) | closed at iteration 2 |
| refine-step-raises-token-cost | FS-18 | 1 (FS-18) | closed at iteration 2 |
| shipped-hashes-missing-v4.17.20 | FS-21 | 1 (FS-21) | closed at iteration 2 |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 2)

Scope: targeted — re-checked 14: covers-changed 9, no-covers 5

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | covers-changed | .claude/contracts/plan-refine.md, CHANGELOG.md, docs/reference/authoring.md, packages/core/commands/plan-refine-chain-prose.test.js, packages/core/contracts/plan-refine.md |
| FS-2 | covers-changed | .claude/contracts/plan-refine.md, CHANGELOG.md, docs/reference/authoring.md, packages/core/commands/plan-refine-chain-prose.test.js, packages/core/contracts/plan-refine.md |
| FS-3 | covers-changed | .claude/contracts/plan-refine.md, CHANGELOG.md, docs/reference/authoring.md, packages/core/commands/plan-refine-chain-prose.test.js, packages/core/contracts/plan-refine.md |
| FS-4 | covers-changed | .claude/contracts/plan-refine.md, CHANGELOG.md, docs/reference/authoring.md, packages/core/commands/plan-refine-chain-prose.test.js, packages/core/contracts/plan-refine.md |
| FS-5 | covers-changed | .claude/commands/refine-trd.md, CHANGELOG.md, docs/reference/authoring.md, packages/core/commands/refine-trd-chained-prose.test.js, packages/core/commands/refine-trd.md |
| FS-6 | covers-changed | .claude/commands/refine-trd.md, CHANGELOG.md, docs/reference/authoring.md, packages/core/commands/refine-trd-chained-prose.test.js, packages/core/commands/refine-trd.md |
| FS-8 | covers-changed | .claude/contracts/plan-refine.md, CHANGELOG.md, packages/core/commands/plan-refine-chain-prose.test.js, packages/core/contracts/plan-refine.md |
| FS-11 | covers-changed | .claude/commands/refine-trd.md, CHANGELOG.md, docs/reference/authoring.md, packages/core/commands/refine-trd-chained-prose.test.js, packages/core/commands/refine-trd.md |
| FS-12 | no-covers |  |
| FS-15 | no-covers |  |
| FS-16 | no-covers |  |
| FS-17 | covers-changed | CHANGELOG.md, test/smoke/README.md, test/smoke/check-plan-refine.js |
| FS-19 | no-covers |  |
| FS-20 | no-covers |  |

Caught: _none._

Not re-walked (covered files unchanged): FS-7, FS-9, FS-10, FS-13, FS-14, FS-18, FS-21

Changed files no criterion covers: .claude/lib/trd-parser.js, .claude/verification-notes.md, packages/core/lib/trd-parser.js, packages/core/lib/trd-parser.test.js, packages/core/templates/shipped-hashes.json, test/smoke/check-plan-refine.test.js

