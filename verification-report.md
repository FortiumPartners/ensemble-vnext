# Functional Verification Report: step-file-read-before-step

**Source PRD**: docs/TRD/step-file-read-before-step.md ## Reproduction
**Success definition**: .trd-state/step-file-read-before-step/success-definition.md
**Outcome**: Stalled (no full-environment run declared)
**Reason**: iteration closed no gaps and no causes — remediation is not converging
**Criteria**: 6 total — 4 met, 2 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 4 of 6 proven — uncovered: FS-4, FS-6
**Must pass**: 4 of 6 proven — unproven: FS-4 (not met), FS-6 (not met)
**Diagnosis**: 2 open — 2 build defects — 2 judged failed
**Next**: refine the plan with `/refine-verification` (add `--auto` to let an agent answer), then run `/verify-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | In each of 3 live headless runs of plain `/implement-trd` on a fixture TRD, the lead reads all 14 default-path step files | .trd-state/step-file-read-before-step/evidence/regression-1/slot1-FS-1-reads.txt | iteration 3 (regression pass 1) |
| FS-2 | In each of 3 live headless runs of plain `/implement-trd` on a fixture TRD, every default-path step file is read before the first (marker) action of its step | .trd-state/step-file-read-before-step/evidence/regression-1/slot1-FS-2-order.txt | iteration 3 (regression pass 1) |
| FS-3 | Each of the five split commands tells the run, at the start of every step, to Read that step's file(s) before anything else in the step, even if the step seems familiar | .trd-state/step-file-read-before-step/evidence/regression-1/FS-3-boundary-rule-quotes.txt | iteration 3 (regression pass 1) |
| FS-5 | A test fails when a split command's core lacks the boundary rule (read the step's file before anything else in the step) | .trd-state/step-file-read-before-step/evidence/regression-1/FS-5-boundary-rule-test.txt | iteration 3 (regression pass 1) |

## Not Met

| ID | Statement | Kind | Tier 1 | Reason | Blocker | Attempts |
|----|-----------|------|--------|--------|---------|----------|
| FS-4 | Every hand-off from one step to another names the file to open next, not only a step number | build defect | pass | The gaps from the last round are fixed: verify-build's hand-offs into /implement-trd now name their file. The listing still finds hand-offs with no file, confirmed in the source: 'record it (see "Record the success definition", below)' (verify-build-3-derive.md:15), a section now held in verify-build-3-checks-lanes.md; 'exactly as the fix loop's step 2 records one' (verify-build-chained.md:10 and verify-build-2-preflight-inputs.md:20-21), held in verify-build-fix-loop.md, which a --chained run never opens; 'the step 1b refusal, handled exactly as there' (verify-build-4-dispatch.md:38-39) and 'as in step 1b' (verify-build-5-report.md:66-67), held in verify-build-1-resolve.md; 'see that step's Error Handling' (implement-trd-1-preflight.md:97), held in implement-trd-10-stuck-errors.md. |  | iter 1: not_met; iter 2: not_met; iter 3: not_met |
| FS-6 | A test fails when a hand-off names a step but no file | build defect | pass | The test passes 58 of 58 on the unmodified tree and fails, naming the hand-off, in all four reduced cases, and last round's two misses are now caught. Some hand-offs that name a step but no file still pass. (1) The unmodified tree passes while 'exactly as the fix loop's step 2 records one' (verify-build-chained.md:10) and 'the step 1b refusal, handled exactly as there' (verify-build-4-dispatch.md:39) are in it. (2) Reducing 'continue with no wait to §3.6a (.claude/contracts/implement-trd-3-environment.md)' (implement-trd-3-derive.md:7) to its section number is not caught; re-run on a scratch copy with the same result. The check's fixed verb patterns in test/helpers/step-boundary.js do not match these wordings. |  | iter 1: not_met; iter 2: not_met; iter 3: not_met |

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| create-cores-say-path-not-step | FS-3 | 1 (FS-3) | closed at iteration 2 |
| handoffs-without-file | FS-4 | 1 (FS-4) | open |
| handoff-check-verb-list-too-narrow | FS-6 | 1 (FS-6) | open |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 3)

Scope: full — re-checked 4: changes-unknown 3, covers-changed 1

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | changes-unknown |  |
| FS-2 | changes-unknown |  |
| FS-3 | changes-unknown |  |
| FS-5 | covers-changed | packages/core/commands/step-boundary.test.js, test/helpers/step-boundary.js |

Caught: _none._

Not re-walked (covered files unchanged): _none._

Changed files no criterion covers: .claude/commands/create-prd.md, .claude/commands/create-trd.md, .claude/contracts/audit-build-4-close.md, .claude/contracts/audit-build-audit.md, .claude/contracts/audit-build-close-deferred.md, .claude/contracts/audit-build-defer-close.md, .claude/contracts/implement-trd-2-resume-flags.md, .claude/contracts/implement-trd-2-state-check.md, .claude/contracts/implement-trd-3-chained.md, .claude/contracts/implement-trd-3-derive.md, .claude/contracts/implement-trd-3-environment.md, .claude/contracts/implement-trd-5-checkpoint.md, .claude/contracts/implement-trd-8-verify.md, .claude/contracts/verify-build-1-resolve.md, .claude/contracts/verify-build-3-derive.md, .claude/contracts/verify-build-5-report.md, .claude/contracts/verify-build-fix-loop.md, .claude/verification-notes.md, packages/core/contracts/audit-build-4-close.md, packages/core/contracts/audit-build-audit.md, packages/core/contracts/audit-build-close-deferred.md, packages/core/contracts/audit-build-defer-close.md, packages/core/contracts/implement-trd-2-resume-flags.md, packages/core/contracts/implement-trd-2-state-check.md, packages/core/contracts/implement-trd-3-chained.md, packages/core/contracts/implement-trd-3-derive.md, packages/core/contracts/implement-trd-3-environment.md, packages/core/contracts/implement-trd-5-checkpoint.md, packages/core/contracts/verify-build-1-resolve.md, packages/core/contracts/verify-build-3-derive.md, packages/core/contracts/verify-build-5-report.md, packages/core/contracts/verify-build-fix-loop.md

