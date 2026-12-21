# Functional Verification Report: fix-always-loaded-context

**Source PRD**: docs/plan/fix-always-loaded-context.investigation.md
**Success definition**: .trd-state/fix-always-loaded-context/success-definition.md
**Outcome**: exit-satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 23 total — 23 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 23 of 23 proven — uncovered: none
**Must pass**: 13 of 13 proven

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | A user-run byte count shows the three rule files (command-status.md, autonomy.md, async-discipline.md) total at most 12,000 bytes in BOTH `packages/core/templates/claude-directory/rules/` and `.claude/rules/`; if either total is higher, a raised budget is stated beside the budget with the reason a rule would otherwise be lost | .trd-state/fix-always-loaded-context/evidence/FS-1-wc.txt | 1 |
| FS-2 | FRAMEWORK_HINT is at most 900 bytes, and FRAMEWORK_HINT plus IN_FLIGHT_HINT is at most 1,400 bytes, measured from `packages/router/hooks/router.py` and from `.claude/hooks/router.py` | .trd-state/fix-always-loaded-context/evidence/FS-2-hint-bytes.txt | 1 |
| FS-3 | The framework hint still names /plan, /sweep, /amend, /task, /ship-build, the new-feature pipeline and `.claude/rules/`, and carries a short "say it plainly" instruction; the in-flight hint still says an issue in the feature's path is an amendment | .trd-state/fix-always-loaded-context/evidence/FS-3-hints.txt | 1 |
| FS-4 | Every rule in command-status.md, autonomy.md and async-discipline.md as they stood at commit 2b58ee6e appears in a mapping table that says where it now lives, and at the place named the rule carries the same meaning; none is dropped | .trd-state/fix-always-loaded-context/evidence/FS-4-mapping.txt | 1 |
| FS-5 | The mapping table was checked against commit 2b58ee6e by a reviewer other than the agent that trimmed the rules, and that check is recorded | .trd-state/fix-always-loaded-context/evidence/FS-5-review.txt | 1 |
| FS-6 | The rules needed only at one step (run records, artifact publishing, notification setup) live in a shipped contract file present in `packages/core/contracts/` and `.claude/contracts/`; in the rule file each keeps a one-line obligation and a pointer to that contract | .trd-state/fix-always-loaded-context/evidence/FS-6-contract.txt | 1 |
| FS-7 | Every command that sends run records or publishes an artifact still, at that step, names the new contract file or carries the instruction itself, and each such pointer resolves to a file and section that exist | .trd-state/fix-always-loaded-context/evidence/FS-7-pointers.txt | 1 |
| FS-8 | A fresh scaffold of a new project contains the new contract file and every path the three rules point at | .trd-state/fix-always-loaded-context/evidence/FS-8-fresh-scaffold.txt | 1 |
| FS-9 | A refresh of a project scaffolded before this change leaves that project with the new contract file and every path the three rules point at | .trd-state/fix-always-loaded-context/evidence/FS-9-refresh.txt | 1 |
| FS-10 | History, measurements and recipes removed from the three rules are in `docs/rules-history/<rule>.md`, each rule links to its history file, and nothing already in that file is added a second time | .trd-state/fix-always-loaded-context/evidence/FS-10-history.txt | 1 |
| FS-11 | A size test fails when the rule files or the hint go over their budget, and it checks the template and vendored copies both; on the real files it passes | .trd-state/fix-always-loaded-context/evidence/FS-11-size-tests.txt | 1 |
| FS-12 | `discipline-stop.source.md` and `discipline-stop.prompt.md` are unchanged from commit 2b58ee6e | .trd-state/fix-always-loaded-context/evidence/FS-12-diff.txt | 1 |
| FS-13 | The sentence "A step listed in `.claude/rules/ship.md` is the owner's standing authorization for that act." is present word for word in the template and vendored copies of the rule file ship-sequencer.js reads | .trd-state/fix-always-loaded-context/evidence/FS-13.txt | 1 |
| FS-14 | Each template file and its vendored copy touched by this change is byte-identical: the three rules, the new contract, router.py and every edited command | .trd-state/fix-always-loaded-context/evidence/FS-14.txt | 1 |
| FS-15 | `npx jest` passes | .trd-state/fix-always-loaded-context/evidence/FS-15-jest.txt | 1 |
| FS-16 | `pytest` passes | .trd-state/fix-always-loaded-context/evidence/FS-16-pytest.txt | 1 |
| FS-17 | The BATS suites pass | .trd-state/fix-always-loaded-context/evidence/FS-17-bats-iter2.txt | 2 |
| FS-18 | Each of the 3 checks `check-test-suites.sh`, `lint-command-structure.js` and `generate-hooks-artifacts.sh --check` passes | .trd-state/fix-always-loaded-context/evidence/regression-1/FS-18-all-three.txt | iteration 2 (regression pass 1) |
| FS-19 | Every test assertion that pinned wording of the three rules at commit 2b58ee6e still exists, pointed at where that wording now lives; none is deleted | .trd-state/fix-always-loaded-context/evidence/FS-19.txt | 1 |
| FS-20 | The heading "Write for someone who was not in the session" still exists in command-status.md, so CLAUDE.md's citation of it resolves | .trd-state/fix-always-loaded-context/evidence/FS-20.txt | 1 |
| FS-21 | The description of the hint in `docs/reference/hooks.md` matches the new hint (it no longer says seven bullets unless the hint has seven) | .trd-state/fix-always-loaded-context/evidence/FS-21.txt | 1 |
| FS-22 | Edits to command files are limited to citations | .trd-state/fix-always-loaded-context/evidence/FS-22.txt | 1 |
| FS-23 | `should_skip` in router.py is unchanged from commit 2b58ee6e | .trd-state/fix-always-loaded-context/evidence/FS-23.txt | 1 |

## Not Met

_None._

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| rebase-engine-bats-failures | FS-17 | 2 (FS-17, FS-18) | closed at iteration 2 |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 2)

Scope: targeted — re-checked 1: cause-member 1

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-18 | cause-member |  |

Caught: _none._

Not re-walked (covered files unchanged): FS-1, FS-2, FS-3, FS-4, FS-5, FS-6, FS-7, FS-8, FS-9, FS-10, FS-11, FS-12, FS-13, FS-14, FS-15, FS-16, FS-17, FS-19, FS-20, FS-21, FS-22, FS-23

Changed files no criterion covers: packages/core/scripts/rebase-engine.test.sh, packages/core/templates/shipped-hashes.json

