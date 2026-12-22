# Functional Verification Report: split-create-trd-and-create-prd

**Source PRD**: docs/plan/split-create-trd-and-create-prd.investigation.md
**Success definition**: .trd-state/split-create-trd-and-create-prd/success-definition.md
**Outcome**: exit-satisfied (no full-environment run declared)
**Reason**: All 20 criteria are met. In this regression pass the 14 criteria whose files changed were captured again, and each is still proven.
**Criteria**: 20 total — 20 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 20 of 20 proven — uncovered: none
**Must pass**: 8 of 8 proven

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Both of the 2 command files, packages/core/commands/create-trd.md and packages/core/commands/create-prd.md, are 20,000 bytes or less | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-1.txt | iteration 2 (regression pass 1) |
| FS-2 | Neither create-trd nor create-prd is named in CEILINGS in packages/core/commands/command-size.test.js, and that test passes without them | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-2.txt | iteration 2 (regression pass 1) |
| FS-3 | A written inventory accounts for every instruction in the two old command files (as at 35444848) and, for each instruction kept in an authoring contract, names the contract section that now holds it | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-3.txt | iteration 2 (regression pass 1) |
| FS-4 | The TRD author agent (the technical-architect the create-trd workflow dispatches) still receives every rule it receives today: nothing is removed from packages/core/contracts/trd-authoring.md or from the author prompt in workflows/create-trd.js, and any rule that existed only in the old command now reaches the author | .trd-state/split-create-trd-and-create-prd/evidence/fs4-5-contract-workflow-diff.txt | 1 |
| FS-5 | The PRD author agent (the product-manager the create-prd workflow dispatches) still receives every rule it receives today: nothing is removed from packages/core/contracts/prd-authoring.md or from the author prompt in workflows/create-prd.js, and any rule that existed only in the old command now reaches the author | .trd-state/split-create-trd-and-create-prd/evidence/fs4-5-contract-workflow-diff.txt | 1 |
| FS-6 | A rule stated in both a command and its authoring contract is kept once, in the contract; where the two said different things, both meanings are kept and the difference is recorded, including the phase-table difference ("Integration" versus "Cross-seam integration + [LIVE]", "ships its own unit tests") and the 9a/9b summaries | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-6.txt | iteration 2 (regression pass 1) |
| FS-7 | Each of the 4 one-path concerns (design input, plan mode, the fallback path when the workflow is unavailable, the session fidelity check) is in a step file listed in a core command's "## Step files" table naming a file in .claude/contracts/, and the core directs that file to be read on that path, not on every run | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-7.txt | iteration 2 (regression pass 1) |
| FS-8 | On the fallback path (workflow unavailable), the main session can still write the document: the template it needs is reachable from that path through a step file or the authoring contract listed in the step table | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-8.txt | iteration 2 (regression pass 1) |
| FS-9 | Each of the 3 argument forms (--publish, --design, --boards) is still accepted by the command(s) that accepted it at 35444848, with the same meaning | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-9.txt | iteration 2 (regression pass 1) |
| FS-10 | The public surface of both commands does not move: the command names, frontmatter (including disable-model-invocation), the workflow call arguments, the paths and state updates (.trd-state/current.json) and the completion banners are the same as at 35444848 | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-10.txt | iteration 2 (regression pass 1) |
| FS-11 | Section names other commands cite still resolve, including the "Grounding report" section of create-trd.md that packages/core/commands/plan.md line 1086 cites, and plan.md does not grow | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-11.txt | iteration 2 (regression pass 1) |
| FS-12 | The split reuses the predecessor's mechanism rather than rebuilding it: every step file named in either new core exists in both packages/core/contracts/ and .claude/contracts/, and the check that proves this is the existing implement-trd-split.test.js extended to cover the two new splits, not a copy of it | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-12-jest.txt | iteration 2 (regression pass 1) |
| FS-13 | A scaffolded fixture project receives the new step files: after scaffold-project.sh (or its --refresh) a fixture slot's .claude/contracts/ contains every step file the two cores name | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-13-slot-contracts.txt | iteration 2 (regression pass 1) |
| FS-14 | A headless fixture run of /create-trd writes a TRD that packages/core/lib/trd-parser.js parses into tasks and phases without error | .trd-state/split-create-trd-and-create-prd/evidence/FS-14-trd-parser.txt | 1 |
| FS-15 | The TRD written by the headless /create-trd fixture run is accepted by the existing audit: /audit-trd runs over it to completion without rejecting its structure | .trd-state/split-create-trd-and-create-prd/evidence/fs15-audit-trd.txt | 1 |
| FS-16 | A headless fixture run of /create-prd writes a PRD that the existing audit accepts: /audit-prd runs over it to completion without rejecting its structure | .trd-state/split-create-trd-and-create-prd/evidence/fs16-audit-prd.txt | 1 |
| FS-17 | History that was in the two commands is moved to docs/rules-history/, and the new cores carry no history narrative | .trd-state/split-create-trd-and-create-prd/evidence/FS-17-it2.txt | 2 |
| FS-18 | No existing test is deleted or weakened: every test file present at 35444848 still exists, and the tests that read the command text directly (create-trd-grounding-prose, create-trd-design-prose, create-trd-beads-prose, plan-design-prose, verify-command-surface, waived-defect-wording and any create-prd equivalents) still make every assertion they made, ordering assertions re-anchored rather than dropped | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-18.txt | iteration 2 (regression pass 1) |
| FS-19 | All 6 named checks pass after the change: npx jest --runInBand; python -m pytest packages/router/tests -q; SKIP_HEADLESS=true ./packages/core/scripts/check-test-suites.sh; check-version-sync.sh; lint-command-structure.js over commands, contracts and rules; generate-hooks-artifacts.sh --check | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-19-jest.txt | iteration 2 (regression pass 1) |
| FS-20 | .claude/ matches packages/: every file this change adds or edits under packages/core (commands, contracts, workflows) has an identical copy at its .claude/ path | .trd-state/split-create-trd-and-create-prd/evidence/regression-1/FS-20.txt | iteration 2 (regression pass 1) |

## Not Met

_None._

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| history-left-in-step-files | FS-17 | 1 (FS-17) | closed at iteration 2 |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 2)

Scope: targeted — re-checked 14: covers-changed 10, no-covers 4

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | covers-changed | .claude/contracts/create-prd-fallback.md, .claude/contracts/create-trd-fallback.md, docs/rules-history/create-prd.md, docs/rules-history/create-trd.md, packages/core/commands/implement-trd-split.test.js, packages/core/contracts/create-trd-fallback.md |
| FS-2 | covers-changed | .claude/contracts/create-prd-fallback.md, .claude/contracts/create-trd-fallback.md, docs/rules-history/create-prd.md, docs/rules-history/create-trd.md, packages/core/commands/implement-trd-split.test.js, packages/core/contracts/create-trd-fallback.md |
| FS-3 | covers-changed | .claude/contracts/create-prd-fallback.md, .claude/contracts/create-trd-fallback.md, docs/rules-history/create-prd.md, docs/rules-history/create-trd.md, packages/core/commands/implement-trd-split.test.js, packages/core/contracts/create-trd-fallback.md |
| FS-6 | covers-changed | .claude/contracts/create-prd-fallback.md, .claude/contracts/create-trd-fallback.md, docs/rules-history/create-prd.md, docs/rules-history/create-trd.md, packages/core/commands/implement-trd-split.test.js, packages/core/contracts/create-trd-fallback.md |
| FS-7 | covers-changed | .claude/contracts/create-prd-fallback.md, .claude/contracts/create-trd-fallback.md, docs/rules-history/create-prd.md, docs/rules-history/create-trd.md, packages/core/commands/implement-trd-split.test.js, packages/core/contracts/create-trd-fallback.md |
| FS-8 | covers-changed | .claude/contracts/create-prd-fallback.md, .claude/contracts/create-trd-fallback.md, docs/rules-history/create-prd.md, docs/rules-history/create-trd.md, packages/core/commands/implement-trd-split.test.js, packages/core/contracts/create-trd-fallback.md |
| FS-9 | covers-changed | .claude/contracts/create-prd-fallback.md, .claude/contracts/create-trd-fallback.md, docs/rules-history/create-prd.md, docs/rules-history/create-trd.md, packages/core/commands/implement-trd-split.test.js, packages/core/contracts/create-trd-fallback.md |
| FS-10 | no-covers |  |
| FS-11 | no-covers |  |
| FS-12 | no-covers |  |
| FS-13 | no-covers |  |
| FS-18 | covers-changed | packages/core/commands/implement-trd-split.test.js |
| FS-19 | covers-changed | packages/core/commands/implement-trd-split.test.js |
| FS-20 | covers-changed | packages/core/commands/implement-trd-split.test.js |

Caught: _none._

Not re-walked (covered files unchanged): FS-4, FS-5, FS-14, FS-15, FS-16, FS-17

Changed files no criterion covers: packages/core/contracts/create-prd-fallback.md