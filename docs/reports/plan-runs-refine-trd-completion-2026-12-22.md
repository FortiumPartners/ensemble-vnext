# Completion Verification Report: plan-runs-refine-trd

- TRD file: docs/TRD/plan-runs-refine-trd.md
- TRD slug: plan-runs-refine-trd
- Date: 2026-12-22
- Tracking mode: checkbox

## Task Inventory

| ID | Description | Status | Evidence |
|----|--------------|--------|----------|
| REFCH-B001 | In packages/core/lib/plan-weight.js, recommend refine for every kind at medium with open questions (§3.1); update the truth table in plan-weight.test.js | closed | implement.json status → success |
| REFCH-B002 | Rework packages/core/commands/refine-trd.md per §3.2: frontmatter (D1), --source and source resolution (D5), protected requirements (D6), Decided Questions (D4), --chained and its return lines (D7). One task because every edit is in one file. Add refine-trd-chained-prose.test.js beside it | closed | implement.json status → success |
| REFCH-B003 | Edit the autonomy.md and command-status.md templates per §3.5; pin the new wording in refine-design-prose.test.js, which already tests this section of autonomy.md | closed | implement.json status → success |
| REFCH-B004 | Write packages/core/contracts/plan-refine.md, replace the subsection in packages/core/commands/plan.md, add the fold-back clause and reword the four statements refine makes untrue (§3.3). Add plan-refine-chain-prose.test.js | closed | implement.json status → success |
| REFCH-B005 | Add the OWNER-CALL entry at the top of DECISIONS in packages/core/contracts/implement-trd-9-completion.md (§3.4). Add implement-trd-owner-calls-prose.test.js | closed | implement.json status → success |
| REFCH-T001 | Build the live-proof harness (§3.6): move the 14-handler fixture out of plan-medium-weight.sh into a shared file under test/smoke/lib/; add scenarios/plan-refine-chain.sh; add test/smoke/check-plan-refine.js with a Jest test; register the scenario as opt-in with a time budget in run-smoke.sh; make smoke_scaffold_project run the scaffold script of the plugin tree PLUGIN_DIR names; describe the scenario in test/smoke/README.md | closed | implement.json status → success |
| REFCH-D001 | Bring the docs in line: docs/reference/other-commands.md (/plan at medium), authoring.md (/refine-trd flags, who can start it, chained mode), docs/reference/README.md (chaining commands), docs/guides/ARCHITECTURE.md (who can start a command; one banner per run), docs/guides/QUICK-REFERENCE.md and PROCESS.md where they describe refine; the AMENDED notes of D12; an Unreleased entry in CHANGELOG.md | closed | implement.json status → success |
| REFCH-T002 | [LIVE] Run the scenario in the fixtures environment: three runs on this branch, three controls on the merge-base plugin (D11), and one direct /refine-trd <trd> --auto --chained --source <record> on a fixture TRD holding a planted contradiction. Write the comparison to .trd-state/plan-runs-refine-trd/evidence/live/REFCH-T002/, list it in the live-evidence manifest, and put the measured result in the CHANGELOG.md entry | closed | implement.json status → success |
| AMEND-001 | [defect] Chained /refine-trd must print one OWNER-CALL line per decision taken for the owner, then one [STATUS: /refine-trd] RETURN line. In all three live /plan --implement runs it printed neither, and in new-2 it also skipped its own artifact record step. Rework the instruction in refine-trd.md and plan-refine.md so the lines are printed when refine runs inside /plan (tasks REFCH-B002, REFCH-B00 — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: .trd-state/plan-runs-refine-trd/evidence/live/REFCH-T002/{new-1,new-2,new-3}/session.jsonl: no lead text block contains '/refine-trd] RETURN' or a line starting 'OWNER-CALL', while each trd.md has two OWNER-CALL rows. In new-2 the only TRD record call carries --command /plan. The same logs do contain '[STATUS: /audit-build] RETURN' lines. Rule: packages/core/commands/refine-trd.md 'Under --chained) | closed | implement.json status → success |
| AMEND-002 | [defect] plan-refine.md step 5 (TRD decision D8) says /plan must end COMMAND STUCK and build nothing when refine gives no return line. All three live runs had no return line and all three built. The recount did read 0 each time, so no build started over open questions. Fix together with O3: enforcing the stop alone would end good runs STUCK (task REFCH-B004). — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/plan-refine.md steps 4-5; new-1, new-2 and new-3 session.jsonl each show Skill(refine-trd) followed by Skill(implement-trd) with no RETURN line in between; verdict-rejudged.json in each shows openAtBuildStart 0.) | closed | implement.json status → success |
| AMEND-003 | [test-gap] The live-run checker never looks for the refine return line or the OWNER-CALL lines, so it passed all three runs that dropped them. Add the assertion and a failing sample to its test (task REFCH-T001), and record the drop in comparison.md and the CHANGELOG entry. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/smoke/check-plan-refine.js has no check on RETURN; verdict-rejudged.json for new-1, new-2 and new-3 all report ok:true.) | closed | implement.json status → success |
| AMEND-004 | [test-gap] No live run shows /plan --implement receiving RETURN -> STUCK from refine and stopping with nothing built. /plan's half of this must-pass objective rests on wording tests. Needs a contradiction run through /plan (task REFCH-T002, whose current criteria ask only for a direct /refine-trd run). — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: REFCH-T002/comparison.md 'Contradiction run' is a direct /refine-trd --auto --chained --source call; test/smoke/scenarios/plan-refine-chain.sh has no contradiction arm; packages/core/commands/plan-refine-chain-prose.test.js only matches strings in plan-refine.md.) | closed | implement.json status → success |
| AMEND-005 | [defect] /plan must not depend on a typed line. plan-refine.md: the recount alone decides (zero: build; otherwise COMMAND STUCK); drop the print obligation and the missing-line stop. refine-trd.md under --chained: before any STUCK exit, the contradiction or failure stands as a row in the TRD Open Questions, so the recount stops the build; the RETURN line stays as a report. check-plan-refine.js: missing RETURN/OWNER-CALL lines are notes, not failures; OWNER-CALLs are judged from the Decided Questions table and the final readout; a STUCK run is judged on COMMAND STUCK naming the contradiction, no build, no commit. Find why normal-2's readout did not open with the OWNER-CALLs and fix that instruction if a cause is identifiable. OWNER-CALL (2026-12-22): /plan decides whether to build from the TRD's open-question count alone, not from a printed RETURN line. Live runs on the reworked wording still printed no line (AMEND-004 evidence: normal-1, normal-2, stuck-1, stuck-3). | closed | implement.json status → success |
| AMEND-006 | [test-gap] Two live proofs the second audit found missing, and one text correction. (1) A direct /refine-trd &lt;trd> --auto --chained --source &lt;record> run on a fixture TRD whose contradiction is NOT an open-question row (the TRD reads none there): afterwards node .claude/lib/trd-parser.js must report openQuestionCount above 0 with the contradiction as a row, which is what stops /plan. (2) One /plan --implement contradiction run (PLANREFINE_STUCK=1): the STUCK readout DECISIONS opens with each OWNER-CALL line and its id. (3) CHANGELOG.md and comparison.md: the two decisions in the earlier STUCK run were the first two DECISIONS bullets and only the ids were missing; do not claim refine recording a contradiction itself unless (1) shows it. | closed | implement.json status → success |

## Requirement Coverage

| REQ | Priority | Satisfying Task(s) | Status |
|-----|----------|---------------------|--------|
| D1 | - | REFCH-B002 | informational only |
| D10 | - | REFCH-B003 | informational only |
| D11 | - | REFCH-T001 | informational only |
| D12 | - | REFCH-D001 | informational only |
| D2 | - | REFCH-B004 | informational only |
| O1 | - | REFCH-B001, REFCH-B004, REFCH-D001 | informational only |
| O2 | - | REFCH-B002, REFCH-D001 | informational only |
| O3 | - | REFCH-B002, REFCH-B003, REFCH-D001 | informational only |
| O4 | - | REFCH-B004, REFCH-T002 | informational only |
| O5 | - | REFCH-B005 | informational only |
| O6 | - | REFCH-B003 | informational only |
| O7 | - | REFCH-T001, REFCH-T002 | informational only |

## Gap Summary

Total gaps: 1

### PARSE-FAILURE (0)

### REQ-PRIORITY-UNPARSED (1)
- docs/plan/plan-runs-refine-trd.investigation.md: 0 REQ(s), none with a MoSCoW priority (no REQ priority classifiable)

### TASK-OPEN (0)

### TEST-GAP (0)

### REQ-UNSATISFIED (0)

### TEST-SUITE-FAILURE (0)

## Test Suite Result

PASS — `npx jest; pytest packages/router/tests; check-test-suites.sh` — passed

---

**VERDICT: INCOMPLETE (1 gaps found)**
