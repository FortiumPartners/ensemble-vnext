VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the headless review path (O1) is not yet proven to give output Sunstone's timing reader accepts; O1's live headless fixture run has not been done, so the §7.2 ordering instruction and Sunstone's real pr-review-cli.js timing check are unproven

# Audit report: fix-review-timing-live-followups

- Date: 2026-12-03
- Audited commit: 14703d6322bce59fd68df96e88bbf091678fe0b6
- TRD: docs/TRD/fix-review-timing-live-followups.md
- PRD: none
- Findings: 7 · applied: 7 · rejected: 3 · still unverified: 5 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-review-timing-live-followups.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the headless review path (O1) is not yet proven to give output Sunstone's timing reader accepts; O1's live headless fixture run has not been done, so the §7.2 ordering instruction and Sunstone's real pr-review-cli.js timing check are unproven

Audit coverage: 5 of 5 verifiers reported; 8 requirements and 4 tasks indexed. No PRD was supplied, so validation against product requirements is UNCHECKED. Only traceability between this TRD and the delivered code was checked.

TRACEABILITY GAPS
- O1, a headless review found from its pending row: the code is built and its Jest cases pass, but no test runs Sunstone's timing reader over output written from an unlabelled review. In packages/core/lib/review-run-writer.test.js, the "[review-pending] row" block (lines 512-580) checks only that final.json and the trace file exist. The pinned loadReviewTiming check (lines 221 and 368) runs only on labelled fixtures. The risk is low because both paths build the descriptor through the same function, but it is unproven. FIX-001 covers it, so this chains to /implement-trd --reconcile. The smallest fix is to run loadPinnedReviewTiming on case (a).

FIXED THE CITATION (docs/TRD/fix-review-timing-live-followups.md, descriptive text only)
- Reproduction and Task Grounding now each say that their line numbers refer to the tree before this change (origin/main 784417a4). At that commit the cited resolveBase, codeReviews, runJest, testByReq and runWrite lines are correct. The verifier had compared them with the changed tree.
- The dispatch-ledger citation in FIX-001 is now packages/core/hooks/lib/dispatch-ledger.js:126-143. The old path, hooks/lib/..., did not resolve from the repository root.
- The label filter in FIX-001 Replaces moves from review-run-writer.js:285 to :287 (at the base commit, line 285 is the readPendingRows call).
- TEST_FILE_RE in FIX-003 Reuse moves from sunstone-reqs.js:46 to :49. The helpers in FIX-001 Reuse now start at review-run-writer.test.js:62 (the row helper), not :65.
- Could Not Verify was rewritten. It now covers: no PRD supplied; O1's live run not done (the §7.2 ordering, Sunstone's real CLI exit code and its figures); the Sunstone CLI and commit c9a147fe not cloned for this audit; the forked review transcript's contents not checked; the owner-reported agent type and timing not re-run.

REJECTED THESE FINDINGS
- "pr-review-cli.js does not exist" and "commit c9a147fe not in this repo's objects" (both citation checks on O1): the verifier looked in the wrong repository. The TRD places both in the read-only Sunstone-Partners/ensemble clone. This repository vendors the reader from that commit, hash-pinned, in test/helpers/sunstone-review-timing-reference.js (its header names c9a147fe). The only thing still open is that the real CLI has not been run, which Could Not Verify now records.

NO ACTION
- O2-O4 and FIX-002 to FIX-004 are implemented and tested. The PR #260 and #258 references, and every other cited in-repo path, resolve.

NEXT
1. Close the O1 test gap and run the live headless fixture check:
/implement-trd --reconcile docs/TRD/fix-review-timing-live-followups.md
