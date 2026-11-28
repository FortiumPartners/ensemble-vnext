VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the rule that redoes an unpushed merge-in rests on two commit-ancestry checks that no test pins, and stacked merge-ins are untested (FIX-005); a real two-writer resume on GitHub was not run (deferred to islayjames/ship-build-live-test)

# Audit report: fix-merge-up-sync-head

- Date: 2026-11-28
- Audited commit: ea0770e9eaad4382652b3a1461c32f47ce507e53
- TRD: docs/TRD/fix-merge-up-sync-head.md
- PRD: none
- Findings: 3 · applied: 2 · rejected: 1 · still unverified: 6 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/fix-merge-up-sync-head.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked; the rule that redoes an unpushed merge-in rests on two commit-ancestry checks that no test pins, and stacked merge-ins are untested (FIX-005); a real two-writer resume on GitHub was not run (deferred to islayjames/ship-build-live-test)

Coverage: all 5 verifiers reported. 5 objectives/requirements and 7 tasks were checked against the delivered code. No PRD exists for this work, which comes from GitHub issues #142, #143, #144 and #139. So validation against product intent was not checked. Only the link between this TRD and the code was.

UNTESTED-IN-PRACTICE
- The redo-merge-in rule (FIX-005, objective O2) is built correctly but under-tested. The rule drops the run's own unpushed merge of the base when another writer has pushed. Two checks in packages/core/lib/merge-up.js `mergeInsToRedo` are not pinned by any test: the merge's first parent must be in the tip's history, and its second parent in the base's. Each "still stops the run" test leaves a single-parent commit in the dropped range, so the parent-count check alone rejects it. That includes the "merge of a non-base branch" case, whose side-branch commit trips it first. I re-ran the mutation in a scratch worktree: with both checks deleted, all 5 "unpushed merge-in" tests in packages/core/lib/merge-up.test.js still pass. Nothing tests two stacked unpushed merge-ins, which the Non-Goals say must still stop the run. Without those checks they would be silently dropped. FIX-005 covers this, so it goes to /implement-trd --reconcile.

REJECTED THESE FINDINGS
- The `shipped.json` citation at TRD line 26 is correct, not unresolved. It names a run record, not a repo file. packages/core/lib/ship-sequencer.js line 92 (`STATE_FILE = 'shipped.json'`) confirms that `start` writes it. No edit made.

NO ACTION
- Of the 7 tasks, 6 (FIX-001 to FIX-004, FIX-006, FIX-007) have no findings against them. A byte comparison at audit time also found the four `.claude/lib` copies and the `.claude/contracts/ship-primitive-merge.md` copy identical to their sources.

Could Not Verify, rewritten in docs/TRD/fix-merge-up-sync-head.md:
- Added: no PRD, so validation was not done.
- Kept, as out of scope for a local audit: the deferred live GitHub resume; no live model session; the duplicate `resolution` entry after a dropped graded merge; the commit-shape limit of the redo rule; no standing test of the mirror copies.
- Removed: the stacked merge-in claim. It is now the test gap above.
