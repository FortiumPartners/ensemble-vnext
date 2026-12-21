# Functional Verification Report: split-implement-trd-core-and-steps

**Source PRD**: docs/plan/split-implement-trd-core-and-steps.investigation.md
**Success definition**: .trd-state/split-implement-trd-core-and-steps/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: All 18 criteria met, including all 14 must-pass ones; no gaps remain.
**Criteria**: 18 total — 18 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 18 of 18 proven — uncovered: none
**Must pass**: 14 of 14 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | packages/core/commands/implement-trd.md is 20,000 bytes or less | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-1-wc.txt | 1 |
| FS-2 | Every step file the core names exists, as a flat `implement-trd-<step>.md` file, in both packages/core/contracts/ and .claude/contracts/ | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-2-step-files.txt | 1 |
| FS-3 | A written inventory maps every instruction of the old file to exactly one destination: the core, a named step file, or docs/rules-history/implement-trd.md; none is left unaccounted for | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-3-line-coverage.txt | 1 |
| FS-4 | Text that changed wording in the split (tightened rather than moved verbatim) appears in the inventory with its old and new location; no other line of the old file changed wording | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-4-diff-pairing.txt | 1 |
| FS-5 | The retired passages (Step 7.1, the removed reviewPrompt text, the "Historical, kept for the reasoning" passage, the retired session-coordination map note) are in docs/rules-history/implement-trd.md, and any live rule those passages carried is still in a step file | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-5-retired.txt | 1 |
| FS-6 | Each of the 8 flags (--resume, --continue, --reconcile, --verify, --no-verify, --include-deferred, --reset-state, --chained) reaches the same instructions as before: every section the old file applied on that flag's path is in the core or in a step file the core's index says is read on that path | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-6-flag-paths.txt | 1 |
| FS-7 | Sections that are not flag-dependent stay unconditional: 2.3 state validation and 2.4 repair are read on every start, and the --no-verify and --chained paths still reach Step 8's intro and Step 9's text on what a skipped run records | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-7-unconditional.txt | 1 |
| FS-8 | The core's step index maps every step and section number of the old file to its file, says when each file is read and when it is not (the flag or setting that makes it unnecessary), and says to re-read it after a compaction or resume, locating the current step from .trd-state/<feature>/implement.json | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-8-index.txt | 1 |
| FS-9 | Every section citation of /implement-trd from other files still resolves: verify-build.md (§3.6, §3.6a, §3.7, §8.1, §8.1a, §8.1b, §8.2, §8.3, §9.0a), audit-build.md (§3.7, §4.1a, §7.2, §9.0a), plan.md, contracts/task-delegation.md and contracts/trd-authoring.md each lead, through the index, to a file holding that section heading, and verify-build.md and audit-build.md are no larger than at c21a99d9 | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-9-citations.txt | 1 |
| FS-10 | /implement-trd's public surface is unchanged: its name, its frontmatter including argument-hint, its flags, step numbers, gates, banners and defaults, and `$ARGUMENTS` still substituted in the core file | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-10-surface.txt | 1 |
| FS-11 | The records /implement-trd writes are unchanged: every records-ref write, state-file field and artifact record the old file instructs is instructed by the core or a step file, at the same step | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-11-tests.txt | 1 |
| FS-12 | A size test in packages/core/commands/ fails when a command core exceeds 20,000 bytes | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-12-size-test.txt | 1 |
| FS-13 | The size test lists every command not yet split, by name, with its byte size at c21a99d9 as a ceiling, and fails when one grows past its ceiling | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-13-ceilings.txt | 1 |
| FS-14 | Jest, pytest and the two BATS files pass after the change, plus the new size test | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-14-summary.txt | 1 |
| FS-15 | No existing test is deleted or weakened: every test that read implement-trd.md content now reads it through the shared helper, byte-identity tests compare the core and every step file with its mirror, and directory walkers that walked packages/core/commands/ also cover the step files | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-15-test-changes.txt | 1 |
| FS-16 | The test that .claude/ matches packages/ passes and covers the new step files: each .claude/contracts/implement-trd-*.md is byte-identical to its packages/core/contracts/ original | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-16-integrity.txt | 1 |
| FS-17 | The shared test helper returns the core and its step files in the old file's section order, and picks up no contract that is not one of that command's step files | .trd-state/split-implement-trd-core-and-steps/evidence/fv1/FS-17-helper.txt | 1 |
| FS-18 | A headless fixture run of /implement-trd on a small TRD completes, and its transcript shows each step file read at its step | .trd-state/split-implement-trd-core-and-steps/evidence/FS-18-it1/step-read-pairing.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._