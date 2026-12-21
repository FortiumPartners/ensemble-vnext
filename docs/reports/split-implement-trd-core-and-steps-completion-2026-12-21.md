# Completion Verification Report: split-implement-trd-core-and-steps

- TRD file: docs/TRD/split-implement-trd-core-and-steps.md
- TRD slug: split-implement-trd-core-and-steps
- Date: 2026-12-21
- Tracking mode: checkbox

## Task Inventory

| ID | Description | Status | Evidence |
|----|--------------|--------|----------|
| SPLIT-B001 | Write test/helpers/command-text.js (commandText, commandFiles) as specified in 3.4, with its unit tests in test/helpers/command-text.test.js | closed | implement.json status → success |
| SPLIT-B003 | Switch every existing test that reads implement-trd.md content to commandText('implement-trd'), and every byte-identity check of implement-trd.md to compare each path of commandFiles in both trees. Extend the directory walkers (command-heredocs.test.js, publish-switch-prose.test.js, records-ref-writers-prose.test.js, rm-shape.test.js) so that a split command's step files are checked as part of that command. The investigation's grounding lists the affected files (packages/core/commands/*-prose, -battery, -shipping, verify-command-surface, verify-build-criteria and others; packages/core/lib fix-template, owner-rules.wiring, task-graph; packages/core/workflows rm-shape, implement-phase, verify-functional-trd-sync). Re-grep before editing. One task because every edit is the same mechanical substitution, and splitting it would serialise on shared test files anyway | closed | implement.json status → success |
| SPLIT-B004 | Perform the split. (1) Create the 17 step files of 3.1 from the old file's line ranges, verbatim, removing the 3.5 passages. (2) Rewrite packages/core/commands/implement-trd.md as the core of D4: frontmatter, Usage and User Input unchanged, Execution Model, ## Step files (3.2) with its four rules, the D6 re-read rule and the 3.3 current-step rule with its list of files per step, then Output discipline and Autonomy unchanged. (3) Write docs/rules-history/implement-trd.md (3.5). (4) Write docs/plans/prompt-size-reduction/implement-trd-inventory.md (D8): its rows, its flag-path section (3.7) and, in its header, the one-time diff of the old file against commandText('implement-trd') with each hunk matched to a row. (5) Re-anchor tests whose anchors were retired text (TR4). (6) Mirror every file to .claude/ (D16). (7) Before the final commit, apply D17. One task because the core shrinking and the step files appearing must land together for any test to be green | closed | implement.json status → success |
| SPLIT-B005 | Split guards. (1) Write packages/core/commands/implement-trd-split.test.js implementing D12 (a) and (b), reading the index through commandFiles. (2) Make --refresh deliver the step files (D18): in copy_contracts, key the absent-folder skip on .claude/commands/, update the comment above refresh_skips_absent, and add one case to packages/core/scripts/scaffold-project.test.sh | closed | implement.json status → success |
| SPLIT-B006 | Write packages/core/commands/command-size.test.js implementing D11 with the 3.6 ceiling map | closed | implement.json status → success |
| SPLIT-D001 | Update docs/reference/implement-trd.md to describe the core-plus-step-files layout: where the step files live, that the index is the only list of them, the re-read rule, and where retired history went | closed | implement.json status → success |
| SPLIT-T001 | [LIVE] Extend test/smoke/scenarios/implement-one-task.sh with the assertions of 3.8, run it in the fixtures environment, and save the transcript and the assertion output under .trd-state/<feature>/evidence/live/SPLIT-T001/, listed in the live manifest | closed | implement.json status → success |
| AMEND-001 | [defect] SPLIT-B004: The inventory's one-time diff table misses hunks 152c189, 193c230, 1115c1171 and 2022c2055. Its rows 147-333, 1041-1176 and 2019-2672 overlap the changed rows 152, 193, 1115 and 2022. Six of the listed hunk numbers are one line off the current diff. Regenerate the table and split the parent rows so that 'every hunk matched, no gap or overlap' holds. Merges findings AC-B004 (traceability) — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: diff of git show c21a99d9:packages/core/commands/implement-trd.md against commandText('implement-trd'), re-run in this reconcile step, against the 'Hunk \| Row' table of docs/plans/prompt-size-reduction/implement-trd-inventory.md) | closed | implement.json status → success |
| AMEND-002 | [test-gap] O8: No test asserts rule 3 ('After a compaction, follow Re-reading after a compaction') or items (3) and (4) of '### Re-reading after a compaction' (re-read the files the flags and settings pulled in, and re-read the current step's files and its input files). — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/commands/implement-trd-split.test.js:221-281 checks only the session-log item, the current-step lines and the '\| Step 8 \|' row. The text is under '### Re-reading after a compaction' in packages/core/commands/implement-trd.md) | closed | implement.json status → success |
| AMEND-003 | [test-gap] AC-B004: No test checks that the Phase Loop state-write-before-dispatch line, Output discipline and Autonomous-execution discipline stay in the core file itself. The tests that cover them read the core and step files joined. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: git grep for 'state-write' and 'mark this phase' finds no assertion in *.test.js; implement-trd-split.test.js:221-242 is the only check that reads the core alone) | closed | implement.json status → success |
| AMEND-004 | [test-gap] AC-D001: No test checks what docs/reference/implement-trd.md says about the step files: their paths, the '## Step files' index and the rules-history link. This also covers O13. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: The only tests that read the page are implement-trd-review-tests-prose.test.js:55 and run-limit-reference-docs.test.js:13, and neither mentions the step files) | closed | implement.json status → success |

## Requirement Coverage

| REQ | Priority | Satisfying Task(s) | Status |
|-----|----------|---------------------|--------|
| D1 | - | SPLIT-B004 | informational only |
| D10 | - | SPLIT-B003 | informational only |
| D11 | - | SPLIT-B006 | informational only |
| D12 | - | SPLIT-B005 | informational only |
| D14 | - | SPLIT-B004 | informational only |
| D15 | - | SPLIT-T001 | informational only |
| D16 | - | SPLIT-B004 | informational only |
| D17 | - | SPLIT-B004 | informational only |
| D18 | - | SPLIT-B005 | informational only |
| D2 | - | SPLIT-B004 | informational only |
| D3 | - | SPLIT-B004 | informational only |
| D4 | - | SPLIT-B004 | informational only |
| D5 | - | SPLIT-B004 | informational only |
| D6 | - | SPLIT-B004 | informational only |
| D7 | - | SPLIT-B004 | informational only |
| D8 | - | SPLIT-B004 | informational only |
| D9 | - | SPLIT-B001 | informational only |
| O1 | - | SPLIT-B004, SPLIT-B005 | informational only |
| O10 | - | SPLIT-B004 | informational only |
| O11 | - | SPLIT-B005 | informational only |
| O12 | - | SPLIT-B001 | informational only |
| O13 | - | SPLIT-D001 | informational only |
| O2 | - | SPLIT-B004 | informational only |
| O3 | - | SPLIT-B004, SPLIT-B005 | informational only |
| O4 | - | SPLIT-B006 | informational only |
| O5 | - | SPLIT-B003 | informational only |
| O6 | - | SPLIT-T001 | informational only |
| O7 | - | SPLIT-B004, SPLIT-B005 | informational only |
| O8 | - | SPLIT-B004 | informational only |
| O9 | - | SPLIT-B004 | informational only |

## Gap Summary

Total gaps: 1

### PARSE-FAILURE (0)

### REQ-PRIORITY-UNPARSED (1)
- docs/plan/split-implement-trd-core-and-steps.investigation.md: 0 REQ(s), none with a MoSCoW priority (no REQ priority classifiable)

### TASK-OPEN (0)

### TEST-GAP (0)

### REQ-UNSATISFIED (0)

### TEST-SUITE-FAILURE (0)

## Test Suite Result

PASS — `npx jest --no-watchman && pytest packages/router/tests && bats test/integration/tests/smoke-registration.test.sh` — passed

---

**VERDICT: INCOMPLETE (1 gaps found)**
