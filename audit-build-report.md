VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (no PRD; the work comes from GitHub issues #142, #143, #144 and #139); no test pins the merge contract's two new rules for an unjudged head (step 0 polling the PR head, and the CI wait covering any unjudged head); this re-audit covered only last round's defects and the files changed since ea0770e9, so FIX-001 and FIX-007 stand on the earlier round; a real two-writer resume on GitHub and a live model following the contract were not exercised.

# Audit report: fix-merge-up-sync-head

- Date: 2026-11-28
- Audited commit: 3c2c68dc921f45bc34a4a8abf7d71ed2370656b4
- TRD: docs/TRD/fix-merge-up-sync-head.md
- PRD: none
- Findings: 4 · applied: 3 · rejected: 0 · still unverified: 7 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-merge-up-sync-head.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (no PRD; the work comes from GitHub issues #142, #143, #144 and #139); no test pins the merge contract's two new rules for an unjudged head (step 0 polling the PR head, and the CI wait covering any unjudged head); this re-audit covered only last round's defects and the files changed since ea0770e9, so FIX-001 and FIX-007 stand on the earlier round; a real two-writer resume on GitHub and a live model following the contract were not exercised.

TRACEABILITY GAPS — implemented, no test proving it
- An unjudged head (no recorded judged commit, or one git cannot resolve) must make the merge step wait for CI (objective O1, issue #142). The contract does say this in both copies: packages/core/contracts/ship-primitive-merge.md:56-57 and :141-142. No test pins either sentence, though. ship-primitives.test.js never mentions `unjudged`. The seam test decides whether to wait from `prHead() !== ctx.judgedHead` and never reads the contract wording, so deleting both sentences leaves 207 of 207 tests passing. Task FIX-006 covers this, so it goes to /implement-trd --reconcile.

FIXED THE CITATION
- FIX-001 grounding: `record-files.js` `git()` was cited at line 45. It was at line 44 when the work was planned and is at line 64 now, beside the exported `run` at line 52. The `merge-up.js` `run()` cited at line 50 was removed by this task, and the line now says so.
- FIX-002 grounding: `custody.compare` was cited at line 225. That was right when the work was planned; the function is at line 258 now. `diffNames` at line 213 was already correct.
Both citations were accurate before the code moved. Only the description changed; no requirement was edited.

NO ACTION
- Last round's defect is fixed: there were no tests for the two parent-ancestry checks in the rule that redoes a dropped merge-in, and no test for stacked unpushed merge-ins (AMEND-001). Deleting either check now fails a test (packages/core/lib/merge-up.test.js).
- The four .claude/lib copies (record-files, merge-up, custody, ship-sequencer) and the .claude/contracts merge copy are byte-identical to their packages/core sources (checked with cmp).

The Could Not Verify section of docs/TRD/fix-merge-up-sync-head.md has been rewritten. It now states the re-audit's limited scope and the missing PRD, and keeps the four rows that were out of scope: the live GitHub resume, a live model session, the duplicate resolution entry, and the shape-based redo rule. The TRD edits are not committed.
