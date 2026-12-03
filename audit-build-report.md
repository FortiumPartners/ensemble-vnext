VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the original run record is gone, so the bug was reproduced on a rebuilt copy; the sample TRD used to reproduce it exists only on local `main` (commit 441ab379), so another clone may not be able to read it

# Audit report: requirement-status-counts-separate-test-tasks

- Date: 2026-12-03
- Audited commit: d769025951128c9d5a3b009a62891cb80654a39d
- TRD: docs/TRD/requirement-status-counts-separate-test-tasks.md
- PRD: none
- Findings: 7 · applied: 1 · rejected: 6 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/requirement-status-counts-separate-test-tasks.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the original run record is gone, so the bug was reproduced on a rebuilt copy; the sample TRD used to reproduce it exists only on local `main` (commit 441ab379), so another clone may not be able to read it

All 5 of 5 verifiers reported. No PRD was supplied, so checking against product requirements is UNCHECKED.

REJECTED THESE FINDINGS
- "docs/TRD/add-truncate.md" and ".trd-state/add-truncate/implement.json" do not resolve: these are not repository files. TRD lines 17-19 tell the reader to create them in a scratch folder. I did, and the command ran.
- The evidence TRD "has no git history": wrong. `git log --all` lists it in commit 441ab379, and the TRD's `git show 441ab379:...` command prints it.
- FIX-002 "has no source": it is a task in the sample TRD (the bug's test data), not a task of this TRD. Nothing is missing.
- FIX-001 "confirm wanted": not a problem. The finding itself says the task and its code references resolve. The cited lines, 343-348, are correct for the code before the change.
- Consistency finding: it reports no contradiction, so there is nothing to act on.

NO ACTION — all 3 requirements are implemented and tested
- Separate test tasks now count (O1): a task with no test of its own uses the tests in tasks that directly depend on it (packages/core/lib/sunstone-reqs.js, 344-355).
- The sample gives the required result (O2): 4 satisfied, 0 not planned. The old code gave 1 and 3.
- Output order and existing tests are unchanged (O3): the byte-for-byte comparison with Sunstone passes. Across this repository's TRDs, 127 of 129 could be compared; no requirement lost a test and no keys changed order. The TRD's own figures also hold: 75 requirements changed, 32 of which already had a test.
- Test strength: all 86 tests in packages/core/lib/sunstone-reqs.test.js pass. Against the old code, 5 fail, including the sample case. I broke the new code in 5 ways, one at a time, and the tests caught each one.
- Both real copies of the library are identical; the third is a symlink.

I rewrote the TRD's Could Not Verify section to say the above. No other TRD text changed. Nothing goes to /implement-trd --reconcile.
