# Completion Verification Report: fix-scaffold-relative-plugin-dir

- TRD file: docs/TRD/fix-scaffold-relative-plugin-dir.md
- TRD slug: fix-scaffold-relative-plugin-dir
- Date: 2026-12-08
- Tracking mode: checkbox

## Task Inventory

| ID | Description | Status | Evidence |
|----|--------------|--------|----------|
| FIX-001 | Resolve and validate --plugin-dir for every mode in scaffold-project.sh, with BATS tests written first and a CHANGELOG entry under Unreleased | closed | implement.json status → success |
| FIX-002 | Add the v4.17.16 release to the shipped-file hash list with generate-shipped-hashes.sh --append v4.17.16 | closed | implement.json status → success |
| AMEND-001 | [test-gap] No test covers a --plugin-dir holding only agents/, hooks/, commands/, skills/ or a ../core/commands sibling; removing any of those five entries from the holds-a-plugin list would leave the suites green — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/scaffold-project.sh:291 loop; existing tests rely only on agents-lib or skills-lib; manual runs with each of the five alone exit 0) | closed | implement.json status → success |
| AMEND-002 | [test-gap] The relative --plugin-dir test checks only the agent count and that hooks is non-empty, not commands or the full tree, so it does not prove 'same content as the absolute form' — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/scaffold-project.test.sh:435-445; manual diff -rq of relative vs absolute scaffold targets showed no difference) | closed | implement.json status → success |
| AMEND-003 | [test-gap] No test checks that a nonexistent or unreadable --plugin-dir under --rebase ends with a REBASE_RESULT error line; the only new rebase test uses an empty folder and already passed on main — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/scripts/rebase-engine.test.sh:160-164; plugin_dir_error at scaffold-project.sh:268; manual --rebase --plugin-dir /nonexistent exits 1 with a REBASE_RESULT error last) | closed | implement.json status → success |

## Gap Summary

Total gaps: 0

### PARSE-FAILURE (0)

### REQ-PRIORITY-UNPARSED (0)

### TASK-OPEN (0)

### TEST-GAP (0)

### REQ-UNSATISFIED (0)

### TEST-SUITE-FAILURE (0)

## Test Suite Result

PASS — `npm run smoke` — passed

---

**VERDICT: COMPLETE (0 gaps)**
