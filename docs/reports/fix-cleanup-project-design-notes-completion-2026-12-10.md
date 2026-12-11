# Completion Verification Report: fix-cleanup-project-design-notes

- TRD file: docs/TRD/fix-cleanup-project-design-notes.md
- TRD slug: fix-cleanup-project-design-notes
- Date: 2026-12-10
- Tracking mode: checkbox

## Task Inventory

| ID | Description | Status | Evidence |
|----|--------------|--------|----------|
| CDN-001 | Backend prose: teach cleanup-project.md to move design notes to docs/claude-md-notes.md (Steps 1, 3, 4, 5, 6 and 7, the Readout, and every goal, expected output, error row, example and note that contradicts it); refresh the .claude/ copy; add the Jest prose test; update the three docs and the changelog | closed | implement.json status → success |
| AMEND-001 | [test-gap] Add an assertion to cleanup-project-notes-prose.test.js that the Readout section says never to relay the size library's sentence, which tells the user to run /cleanup-project again — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/commands/cleanup-project.md:47 has the instruction; the Readout test in packages/core/commands/cleanup-project-notes-prose.test.js asserts only 'before and after in bytes', 'claude-md-size.js' and 'still over') | closed | implement.json status → success |
| AMEND-002 | [test-gap] Expected says the readout names each pruned learning, but the command asks only for counts: add that instruction to the Readout section (and the .claude/ copy) with a prose assertion. The live auto-run outcome itself is for functional verification, not this fix — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: docs/TRD/fix-cleanup-project-design-notes.md Expected, first bullet ('a pruned learning the readout names'); packages/core/commands/cleanup-project.md Readout section does not mention pruned learnings, and the Step 6 and Step 7 reports give only 'Entries removed: [X]'; implement.json functional_verification.runs is empty) | closed | implement.json status → success |

## Gap Summary

Total gaps: 0

### PARSE-FAILURE (0)

### REQ-PRIORITY-UNPARSED (0)

### TASK-OPEN (0)

### TEST-GAP (0)

### REQ-UNSATISFIED (0)

### TEST-SUITE-FAILURE (0)

## Test Suite Result

PASS — `npx jest --no-watchman` — passed

---

**VERDICT: COMPLETE (0 gaps)**
