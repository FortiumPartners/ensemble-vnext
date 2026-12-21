VERDICT: proceed with these caveats: the inventory's one-time diff table misses 4 of the diff's hunks and has rows that overlap, so it does not meet SPLIT-B004's "every hunk matched, no gap or overlap" rule, although no instruction is lost; the live run (SPLIT-T001) passes its 44 checks but read two step files one step early, against the core's "never ahead of that step" rule, and the owner should decide whether that is acceptable; three parts of the core have no test (the compaction re-read items, the state-write-before-dispatch line staying in the core, and the reference page's step-file text); Could Not Verify still has 4 open rows (run-id uniqueness, a live compaction, flag paths other than the default run live, and the verify-functional half of 3.8 item 3).

# Audit report: split-implement-trd-core-and-steps

- Date: 2026-12-21
- Audited commit: e90ec89bcfc5620a7c00e59ae9ec41e05cf62bce
- TRD: docs/TRD/split-implement-trd-core-and-steps.md
- PRD: docs/plan/split-implement-trd-core-and-steps.investigation.md
- Findings: 6 · applied: 1 · rejected: 1 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/split-implement-trd-core-and-steps.md    PRD: docs/plan/split-implement-trd-core-and-steps.investigation.md

VERDICT: proceed with these caveats: the inventory's one-time diff table misses 4 of the diff's hunks and has rows that overlap, so it does not meet SPLIT-B004's "every hunk matched, no gap or overlap" rule, although no instruction is lost; the live run (SPLIT-T001) passes its 44 checks but read two step files one step early, against the core's "never ahead of that step" rule, and the owner should decide whether that is acceptable; three parts of the core have no test (the compaction re-read items, the state-write-before-dispatch line staying in the core, and the reference page's step-file text); Could Not Verify still has 4 open rows (run-id uniqueness, a live compaction, flag paths other than the default run live, and the verify-functional half of 3.8 item 3).

Coverage of this audit: 5 of 5 verifiers reported. Source: docs/plan/split-implement-trd-core-and-steps.investigation.md. 26 requirements and 7 tasks indexed. I re-ran the full Jest suite myself: 180 suites, 7,210 passed, 2 skipped (the baseline was 177 suites and 7,075 passed). The core is 19,981 bytes, under the 20,000 limit. Unit coverage of command-text.js is 100% of lines, against a 60% floor.

MISMATCH (both chain to /implement-trd --reconcile)
- The inventory's hunk table is incomplete (SPLIT-B004; it was reported twice, as AC-B004 and SPLIT-B004). When I re-ran the diff it emitted 152c189, 193c230, 1115c1171 and 2022c2055. These are the two $ARGUMENTS rewordings and two "above" anchors, and none of them is in the table. Rows 147-333, 1041-1176 and 2019-2672 overlap the separate "changed" rows at old lines 152, 193, 1115 and 2022. Six of the listed hunk numbers are also one line off (for example the table says 811a849,867 where the diff now gives 810a848,866), because they were taken before code review changed the text. Each of those edits does have a "changed" row, so the point of O2 (nothing silently dropped) still holds. The fix is to regenerate the table and split the parent rows. The file is docs/plans/prompt-size-reduction/implement-trd-inventory.md. It is not the TRD, so I did not edit it.
- The live run read ahead of its step (SPLIT-T001). I confirmed this in run4/transcript.jsonl. implement-trd-7-review-audit.md was read at line 114, before the phase-1 checkpoint commit at line 122. implement-trd-9-completion.md was read at line 263, before Step 8's first command at line 270. The scenario implements the boundaries the TRD's 3.8 item 5 sets, and those are too coarse to catch either read. The owner has to choose between two options: tighten 3.8 and the core, or accept reading one step ahead.

TRACEABILITY GAPS (each has a covering task, so each chains to /implement-trd --reconcile)
- Compaction re-read (O8, SPLIT-B005). Rule 3 and items (3) and (4) of "Re-reading after a compaction" have no assertion. implement-trd-split.test.js checks only the session-log item, the current-step lines and the Step 8 row.
- What must stay in the core (AC-B004, SPLIT-B004/B005). No test checks that the Phase Loop's state-write-before-dispatch line, Output discipline or Autonomy stays in the core file itself. The tests that touch them read the core and step files joined together.
- Reference page (AC-D001, SPLIT-D001, also O13). Nothing tests what docs/reference/implement-trd.md says about step files.

REJECTED THESE FINDINGS
- None was wrong on the facts. I re-opened the inventory, implement-trd-split.test.js and the run4 transcript, and each claim holds. The one I did not follow was SPLIT-B004's proposed action: it asked for a citation fix, but the bad text is in the inventory, not the TRD, and the inventory is what SPLIT-B004 must deliver. I handled it as the mismatch above.

NO ACTION
- The other requirements are implemented and tested. The full suite is green, the split and size guards pass, and the step files in both trees are byte-identical.
- In the TRD I rewrote only the Could Not Verify section. 6 of its 8 earlier rows are now settled against the delivered tree, and I added 3 rows for what the live run could not reach. I fixed no citations.
- Outside this feature: `generate-shipped-hashes.sh --check` complains that the list has no entry for the v4.17.19 release tag. main has the same problem, and CI does not run this check.
