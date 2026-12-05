VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; a real /ship-build or /close-feature run against GitHub was not exercised (a scratch repo with a bare remote stood in for origin)

# Audit report: fix-verification-notes-uncommitted

- Date: 2026-12-05
- Audited commit: 204a9e391dc50ad8f48a3c2ee29851e9dbafa453
- TRD: docs/TRD/fix-verification-notes-uncommitted.md
- PRD: none
- Findings: 5 · applied: 4 · rejected: 3 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-verification-notes-uncommitted.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; a real /ship-build or /close-feature run against GitHub was not exercised (a scratch repo with a bare remote stood in for origin)

Audit coverage: 5 of 5 verifiers reported. 17 requirements and 2 tasks were indexed. No PRD exists for this defect, so the delivered code was checked against the TRD only. Nobody checked whether the TRD captured everything the source brief asked for.

FIXED THE CITATION
- The TRD said the test that keeps `.trd-state/` paths out of every `git add` in the push contract was at `ship-primitives.test.js` line 212. Line 212 now starts the new notes-ordering test. The assertion is at lines 221–225 (packages/core/contracts/ship-primitives.test.js:221). I corrected the TRD's FIX-002 grounding.
- I also fixed one sentence in the same grounding block that the code contradicted. It said the helper "refuses" on `main`. The helper returns `skipped` there, as the TRD's own Decision section says. Text corrected.

REJECTED THESE FINDINGS
- "`plan.md` Step 7a.5 does not exist and no notes commit is in Step 7a". plan.md numbers its sub-steps this way itself (line 1413 cites "(7a.6)" for item 6). Item 5 of Step 7a, `commit` (packages/core/commands/plan.md:1320–1330), commits every changed path by pathspec, and that includes the notes file /verify-build wrote. The verifier searched for the literal text "7a.5". I added "the `commit` item" to the citation to make it easier to find.
- "'finish the counted run' does not appear in verify-build.md". It does, with a capital F: "**Finish the counted run, on every ending that followed `start`**" at packages/core/commands/verify-build.md:538. The commit-notes call follows it at lines 551–554, "on the same line". The verifier's search was case-sensitive.
- "`OWNER-CALLS.md` does not exist at the repository root". The TRD names it as a record file kept on the branch. It does not claim the file exists now. packages/core/lib/record-files.js:11 and :32 define the root `OWNER-CALLS.md` as a record file that is created when first needed. It is out of scope under Non-Goals.

NO ACTION
- The other 17 indexed requirements and both tasks (the `commit-notes` helper, FIX-001, and its four call sites, FIX-002): no verifier raised a gap, a missing implementation or a mismatch against them.

Could Not Verify, in docs/TRD/fix-verification-notes-uncommitted.md, has been rewritten. It keeps the two out-of-scope items: notes written by the merge-time re-check stay uncommitted, and the Forge cleanup effect is inferred, not exercised. It adds two: the missing PRD, so validation is unchecked, and the GitHub run that was never exercised.
