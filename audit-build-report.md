VERDICT: proceed with these caveats: in the live run the model opened two step files one step early against the core's "never ahead of that step" rule, and the owner has not ruled on it; four Could Not Verify rows are unchecked (run-id uniqueness, behaviour after a compaction, non-default flag paths live, and the verification step file read before a verification dispatch)

# Audit report: split-implement-trd-core-and-steps

- Date: 2026-12-21
- Audited commit: 46dc61f693027dd3219e1513c54252160be686a1
- TRD: docs/TRD/split-implement-trd-core-and-steps.md
- PRD: docs/plan/split-implement-trd-core-and-steps.investigation.md
- Findings: 7 · applied: 1 · rejected: 2 (plus 2 rejected after checking, below) · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/split-implement-trd-core-and-steps.md    PRD: docs/plan/split-implement-trd-core-and-steps.investigation.md

VERDICT: proceed with these caveats: in the live run the model opened two step files one step early against the core's "never ahead of that step" rule, and the owner has not ruled on it; four Could Not Verify rows are unchecked (run-id uniqueness, behaviour after a compaction, non-default flag paths live, and the verification step file read before a verification dispatch)

Re-audit (round 2): checked only round 1's defects and the three files changed since e90ec89b. 5 of 5 verifiers reported. No fresh sample was taken. Jest at this commit (command tests): 48 suites, 1,436 passed.

OWNER QUESTION — the live run (SPLIT-T001) read the review/audit step file before the phase 1 checkpoint commit (transcript line 114 against 122), and the completion step file before Step 8's first command (263 against 270). The live check as the TRD's 3.8 item 5 defines it passed, 44 of 44. Either tighten 3.8 item 5, the scenario and the core, or accept reading one step ahead and reword rule 1.

REJECTED THESE FINDINGS
- "The inventory's diff table does not reproduce" (six hunk headers one line off): refuted by running the command the inventory records, in this worktree with /usr/bin/diff (Apple diff). Its hunk headers match docs/plans/prompt-size-reduction/implement-trd-inventory.md hunk for hunk, including 811a849,867, 1375,1391d1437, 1395,1405d1440, 1978a2005,2011, 2673a2707,2711 and 136,143c94 with 144a96,181.
- "No test asserts what the reference page says about the step files" (AMEND-004 claimed done, not delivered): refuted by packages/core/commands/implement-trd-split.test.js lines 497 onward, describe 'the reference docs describe the step files'; 9 of 9 pass.

NO ACTION — the other round 1 gaps are closed (compaction re-read wording tests; core-only tests; inventory hunks and row overlaps).

TRD edit: only the Could Not Verify section was rewritten.
