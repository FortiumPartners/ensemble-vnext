# Completion Verification Report: phase-gate-narrow

- TRD file: docs/TRD/phase-gate-narrow.md
- TRD slug: phase-gate-narrow
- Date: 2026-12-27
- Tracking mode: checkbox

## Task Inventory

| ID | Description | Status | Evidence |
|----|--------------|--------|----------|
| FIX-001 | Teach test-baseline.js full versus related runs and the changes since a recorded tree | closed | implement.json status → success |
| FIX-002 | Narrow the gate prompt and re-gates, give the gate agent its wait method | closed | implement.json status → success |
| FIX-003 | Add the full-suite run (§7.1a), the close check and the Sunstone reuse | closed | implement.json status → success |
| AMEND-001 | [defect] A crashed or killed full run (status fail, no failing test ids) must force the whole suite to run again even when files have changed since. Today §7.1a step 4 and the close check's 'changedSinceFull lists files' case rerun only related tests, so a green narrowed run can close the feature. Fix both texts and replace the phrase-match test with one that fails without the rule in each place. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/implement-trd-7-review-audit.md:43-51 (steps 3-4); packages/core/contracts/audit-build-4-close.md:9-19 (the 'no failing ids, run the suite in full' rule is only in the [] case); docs/TRD/phase-gate-narrow.md Decision 'A full run that crashed or was killed ... counts as red and the suite is run again'; packages/core/commands/implement-trd-battery.test.js 'a suite that fail) | closed | implement.json status → success |
| AMEND-002 | [defect] The close step cannot reuse the §9.0 recheck as the TRD says. Reuse requires changedSinceRun to be [], but §9.0 commits the docs/ reports (and possibly the verification notes) after the recheck. Make the reuse condition tolerate those commits, or otherwise keep the recheck reusable. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/implement-trd-9-completion.md:20-34; packages/core/contracts/audit-build-4-close.md:17-19; packages/core/lib/test-baseline.js treeId excludes only .trd-state; docs/TRD/phase-gate-narrow.md FIX-003 Careful (1) 'the close step reuses it') | closed | implement.json status → success |
| AMEND-003 | [defect] A re-gate has no rule for a previous integration or e2e run that crashed or was killed (status fail, no failing test ids). It runs only tests related to later changes and can pass without rerunning the crashed suite. Add 'lastRun failed with no ids: run that suite in full' to the regate rule, with a test. Covered by FIX-002. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/implement-trd-4-phase-loop.md, the <regate> battery rule and <previous_failures> ('or "none"'); no crashed-run case there, and no such test in packages/core/commands/implement-trd-battery.test.js) | closed | implement.json status → success |

## Gap Summary

Total gaps: 0

### PARSE-FAILURE (0)

### REQ-PRIORITY-UNPARSED (0)

### TASK-OPEN (0)

### TEST-GAP (0)

### REQ-UNSATISFIED (0)

### TEST-SUITE-FAILURE (0)

## Test Suite Result

PASS — `npx jest && pytest packages/router/tests && SKIP_HEADLESS=true ./packages/core/scripts/check-test-suites.sh` — passed

---

**VERDICT: COMPLETE (0 gaps)**
