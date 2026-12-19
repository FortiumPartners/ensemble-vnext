# Functional Verification Report: fix-no-prd-objectives-criteria

**Source PRD**: docs/TRD/fix-no-prd-objectives-criteria.md ## Reproduction
**Success definition**: .trd-state/fix-no-prd-objectives-criteria/success-definition.md
**Outcome**: Setup Failure
**Reason**: the setup check failed before Exercise -- local: the last Debug pass's refresh (`for s in .trd-state/fix-no-prd-objectives-criteria/evidence/live/work/slot-*; do [ -d "$s" ] && packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full "$s"; done; true`) exited 1, so the running build may not include its fixes
**Setup**: local — the last Debug pass's refresh (`for s in .trd-state/fix-no-prd-objectives-criteria/evidence/live/work/slot-*; do [ -d "$s" ] && packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full "$s"; done; true`) exited 1, so the running build may not include its fixes; fix: run `for s in .trd-state/fix-no-prd-objectives-criteria/evidence/live/work/slot-*; do [ -d "$s" ] && packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full "$s"; done; true` by hand and fix what stops it
**Criteria**: 11 total — 10 met, 0 not met, 1 not verifiable, 0 unbuilt
**Coverage**: 10 of 11 proven — uncovered: FS-2
**Must pass**: 7 of 8 proven — unproven: FS-2 (not verifiable)
**Next**: fix the environment named above, then run `/verify-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | When the success definition is derived from a TRD section (source kind `reproduction`, `intended-change` or `behaviour-preserved`), the deriver is handed every row of the TRD's Objectives table, as id and text only, in two labelled lists: must-pass objectives and other objectives | .trd-state/fix-no-prd-objectives-criteria/evidence/fs1-fs2-derive-instructions.txt | 1 |
| FS-3 | Every objective, must-pass or not, ends the derive with at least one criterion naming it or with a note in `success-definition.md` naming its id and the reason it is untestable; none is dropped silently | .trd-state/fix-no-prd-objectives-criteria/evidence/fs3-fs6-derived-success-definition.md | 1 |
| FS-4 | One criterion may prove several objectives, provided it names each of them | .trd-state/fix-no-prd-objectives-criteria/evidence/fs4-fs5-contract.txt | 1 |
| FS-5 | On the TRD-section path an objective is a legitimate `Cites` source: a criterion written for an objective the section does not restate cites that objective's id | .trd-state/fix-no-prd-objectives-criteria/evidence/fs4-fs5-contract.txt | 1 |
| FS-6 | A criterion's `Must pass` cell names only objectives the TRD marks `Must pass`; a criterion written for an unmarked objective leaves `Must pass` blank and names the objective in `Cites` instead | .trd-state/fix-no-prd-objectives-criteria/evidence/fs3-fs6-derived-success-definition.md | 1 |
| FS-7 | A must-pass objective whose only coverage is an untestable note is still reported uncovered and still keeps the run from `satisfied` | .trd-state/fix-no-prd-objectives-criteria/evidence/fs7-must-pass-coverage.txt | 1 |
| FS-8 | The untestable notes are named in the closing readout of both `/implement-trd` and `/verify-build` | .trd-state/fix-no-prd-objectives-criteria/evidence/fs8-readout-instructions.txt | 1 |
| FS-9 | The PRD path and the spec path of deriving a success definition are unchanged by this fix | .trd-state/fix-no-prd-objectives-criteria/evidence/fs9-diff.txt | 1 |
| FS-10 | `npx jest packages/core/commands/no-prd-objectives-prose.test.js` passes, and `verify-command-surface.test.js`, `functional-verification.test.js` and `verification-not-run-prose.test.js` still pass | .trd-state/fix-no-prd-objectives-criteria/evidence/fs10-jest-run.txt | 1 |
| FS-11 | A live derive in a fixture session, from a no-PRD TRD with one unmarked objective its section does not mention and one objective that cannot be tested, produces a criterion that cites the first objective with a blank `Must pass` cell, and an untestable note for the second | .trd-state/fix-no-prd-objectives-criteria/evidence/live/fs11-success-definition.md | 1 |

## Not Met

_None._

## Not Verifiable

| ID | Statement | Kind | Reason |
|----|-----------|------|--------|
| FS-2 | On that same path the deriver still receives no Source column, no plan, no task list, no TRD excerpt beyond the section, and no TRD path | evidence gap | not exercised: the setup check failed — local: the last Debug pass's refresh (`for s in .trd-state/fix-no-prd-objectives-criteria/evidence/live/work/slot-*; do [ -d "$s" ] && packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full "$s"; done; true`) exited 1, so the running build may not include its fixes |

