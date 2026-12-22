VERDICT: proceed with these caveats: no test checks what the reference pages say about the two split commands (SVA-D001; the pages themselves are correct); three Could Not Verify claims are still open: the TRD snapshot's modification time on Linux, the fix loop's promoted-task status, and telling whether a workflow is still running after a compaction; there is no PRD, so the requirements came from docs/plan/split-verify-build-and-audit-build.investigation.md

# Audit report: split-verify-build-and-audit-build

- Date: 2026-12-22
- Audited commit: 9d6ef5cb83e298e2afd11e66fde8163472f9e3e8
- TRD: docs/TRD/split-verify-build-and-audit-build.md
- PRD: docs/plan/split-verify-build-and-audit-build.investigation.md
- Findings: 1 · applied: 1 · rejected: 0 · still unverified: 3 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/split-verify-build-and-audit-build.md    PRD: docs/plan/split-verify-build-and-audit-build.investigation.md

VERDICT: proceed with these caveats: no test checks what the reference pages say about the two split commands (SVA-D001; the pages themselves are correct); three Could Not Verify claims are still open: the TRD snapshot's modification time on Linux, the fix loop's promoted-task status, and telling whether a workflow is still running after a compaction; there is no PRD, so the requirements came from docs/plan/split-verify-build-and-audit-build.investigation.md

Coverage of this audit: 5 of 5 verifiers reported. The source was docs/plan/split-verify-build-and-audit-build.investigation.md. 30 requirements and 8 tasks were checked.

TRACEABILITY GAPS
- Reference-page content for /verify-build and /audit-build has no test (SVA-D001). This goes to /implement-trd --reconcile, because SVA-D001 covers it. The text is in the tree:
  - docs/reference/verification.md lines 26-33 and docs/reference/other-commands.md lines 282-288 say the index is the only list of step files, state the re-read rule and link the history page.
  - other-commands.md row 6 now uses the full `git rev-parse HEAD`.
  - Row 7a and the sequence diagram (line 319) say only the TRD is committed and that records go to the records ref.
  - The only test touching these pages is `unindexedReferences` in packages/core/commands/verify-build-split.test.js and audit-build-split.test.js. It checks only that each named step file exists.
  - implement-trd gets this kind of check from the "the reference docs describe the step files" block in implement-trd-split.test.js (around line 509).

NO ACTION
- The other 29 requirements are implemented, tested and sourced.
- All 8 tasks are recorded as successful.
- SVA-T001's live run passed 62 of 62 assertions.

Could Not Verify rewritten in docs/TRD/split-verify-build-and-audit-build.md. Three claims are removed as confirmed:
- Core sizes: verify-build.md is 16,020 bytes against an estimate of about 16,000. audit-build.md is 14,569 bytes against about 14,500.
- The full battery passed on the split tree.
- The live run reached Step 9, the `--chained --close-deferred` audit call.

Three claims are kept, each with the reason it was not checked. The fix-loop claim now points at packages/core/contracts/verify-build-fix-loop.md.

No findings rejected. No citations needed fixing. Nothing in the TRD changed except its Could Not Verify section.
