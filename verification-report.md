# Functional Verification Report: requirement-status-counts-separate-test-tasks

**Source PRD**: docs/TRD/requirement-status-counts-separate-test-tasks.md § Reproduction
**Success definition**: .trd-state/requirement-status-counts-separate-test-tasks/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 6 total — 6 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 6 of 6 proven — uncovered: none
**Must pass**: 6 of 6 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Running the reproduction steps reports every requirement satisfied: the counts are exactly `{"SATISFIED":4,"IN_PROGRESS":0,"PENDING":0,"NOT_PLANNED":0}` | .trd-state/requirement-status-counts-separate-test-tasks/evidence/exercise-1/summary.txt | 1 |
| FS-2 | In that same output, O1, O2 and O3 (served only by FIX-001, which has no test of its own) each list FIX-002 in `tests` and have state `closed` | .trd-state/requirement-status-counts-separate-test-tasks/evidence/exercise-1/summary.txt | 1 |
| FS-3 | O4, served by FIX-002 which holds its own tests, is unchanged by the fix: same `tests`, same state, still satisfied | .trd-state/requirement-status-counts-separate-test-tasks/evidence/exercise-1/summary.txt | 1 |
| FS-4 | The req-status output has the same keys in the same order as before the fix; only values change | .trd-state/requirement-status-counts-separate-test-tasks/evidence/exercise-1/summary.txt | 1 |
| FS-5 | A requirement whose task is a `-TEST` task, has a `-TEST` sibling, or touches a test file reports the same `tests` as before the fix, even when another task that touches a test file depends on that task | .trd-state/requirement-status-counts-separate-test-tasks/evidence/exercise-1/summary.txt | 1 |
| FS-6 | A requirement whose task has no test of its own does not gain tests from unrelated tasks: a task that touches a test file but does not depend on it, or a task that depends on it but touches no test file, is not listed, and with no other test the requirement is not reported as satisfied | .trd-state/requirement-status-counts-separate-test-tasks/evidence/exercise-1/summary.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._