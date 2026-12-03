# Functional Success Definition: requirement-status-counts-separate-test-tasks

**Source**: .trd-state/requirement-status-counts-separate-test-tasks/derive-source.md (TRD §Reproduction, extracted)
**Source kind**: reproduction
**Derived**: 2026-12-03T20:16:38Z
**Criteria**: 6

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | Running the reproduction steps reports every requirement satisfied: the counts are exactly `{"SATISFIED":4,"IN_PROGRESS":0,"PENDING":0,"NOT_PLANNED":0}` | Reproduction, Expected, line 23 (steps: lines 5-11) | Saved command transcript of the reproduction steps run in a fresh scratch folder, containing that counts object | [read] | locator | | O1 |
| FS-2 | In that same output, O1, O2 and O3 (served only by FIX-001, which has no test of its own) each list FIX-002 in `tests` and have state `closed` | Reproduction, Expected, line 23; Root cause, lines 17-19 | The same saved req-status JSON, with the O1, O2 and O3 entries each showing FIX-002 in `tests` and state `closed`; paired against the pre-fix output, where all three have `tests: []` | [read] | locator | 3 | O1 |
| FS-3 | O4, served by FIX-002 which holds its own tests, is unchanged by the fix: same `tests`, same state, still satisfied | Reproduction, Actual, line 15 (the one SATISFIED requirement, since O1 to O3 have no tests) and line 19; Expected, line 23 | The O4 entry from the reproduction run by the pre-fix and by the fixed script, saved together and shown equal | [read] | locator | | O3 |
| FS-4 | The req-status output has the same keys in the same order as before the fix; only values change | domain-derived: the defect is wrong values (empty `tests`, wrong counts), and the counts keys and their order are the same in Actual (line 15) and Expected (line 23), so a correction has no reason to alter the shape that readers of the output parse | Key-order listing of the whole JSON, counts and every requirement entry, from the pre-fix and fixed scripts on the reproduction input, saved with a diff showing no difference | domain-derived | locator | | O3 |
| FS-5 | A requirement whose task is a `-TEST` task, has a `-TEST` sibling, or touches a test file reports the same `tests` as before the fix, even when another task that touches a test file depends on that task | domain-derived: the root cause (lines 17-18) confines the defect to a task with none of these three; a task that has one is outside the defect, so its result must not move | req-status output from the pre-fix and fixed scripts on a scratch TRD covering the three cases, each with an extra dependent test task, saved with a diff showing the same `tests` per requirement | domain-derived | locator | 3 | O3 |
| FS-6 | A requirement whose task has no test of its own does not gain tests from unrelated tasks: a task that touches a test file but does not depend on it, or a task that depends on it but touches no test file, is not listed, and with no other test the requirement is not reported as satisfied | domain-derived: the link the source names is that FIX-002 both holds the tests and depends on FIX-001 (lines 18-19); counting a task that lacks either half would report untested work as satisfied, the opposite error | req-status output on a scratch TRD with both near-miss cases, showing empty `tests` and a not-satisfied status for each requirement | domain-derived | locator | | O1 |

Line numbers refer to the source file above. A criterion carrying a `Parts` count cannot pass
incrementally: it is `met` only when every part is proven.

The source never mentions Sunstone's own req-status, so no criterion compares against it directly:
FS-4 shows only that the output keeps the shape it had before the fix.
