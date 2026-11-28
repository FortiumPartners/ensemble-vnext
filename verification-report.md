# Functional Verification Report: fix-merge-up-sync-head

**Source PRD**: docs/TRD/fix-merge-up-sync-head.md § Reproduction
**Success definition**: .trd-state/fix-merge-up-sync-head/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: All 14 criteria are met, including the 6 that must pass (FS-1 to FS-6). The 13 checked this time were proven by scratch-repo runs and source reads at HEAD b762d49b.
**Criteria**: 14 total — 14 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 14 of 14 proven — uncovered: none
**Must pass**: 6 of 6 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Running `merge-up.js sync-head` with a recorded judged head (`context.judgedHead`) that git cannot resolve locally reports, in a field of its own, that the head is unjudged, and that report is distinct from "another writer pushed": it does not come back as `moved: true` with `changed: []` | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-1.txt | 1 |
| FS-2 | When the head is unjudged, the merge step waits for CI on it, spends no fix-loop round, and reports no other session's commits | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-2.txt | 1 |
| FS-3 | When the only diverged local commit is the run's own unpushed merge-in of `origin/<base>`, and another writer has pushed to the branch, `sync-head` drops that merge commit and reports `sync: "redo-merge-in"` instead of `ok: false` "Two writers on one branch is a conflict" | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-3.txt | 1 |
| FS-4 | After a `redo-merge-in`, the merge step merges the base in again on the new tip (the other writer's pushed commit) | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-4.txt | 1 |
| FS-5 | Any diverged local commit other than the run's own unpushed merge-in still stops the run | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-5.txt | 1 |
| FS-6 | Dropping the run's own merge-in loses nothing uncommitted: working-tree and index changes present before `sync-head` are still present after it | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-6.txt | 1 |
| FS-7 | The decision about what to do after the green wait is carried in `sync-head`'s output, not left to contract prose | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-7.txt | 1 |
| FS-8 | `sync-head` no longer takes `--trd`, and an old caller that still passes `--trd` gets the same result as one that does not | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-8.txt | 1 |
| FS-9 | `sync-head` makes exactly one `gh pr view` call per run | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-9.txt | 1 |
| FS-10 | The base-excuse rule (which changed files are excused because the base brought them in) exists in one place: `featureChanges` uses `custody.compare`'s rule rather than repeating it | .trd-state/fix-merge-up-sync-head/evidence/FS-10-iter3-base-rule.txt | 1 |
| FS-11 | The `step.loop.on` snapshot that `ship-sequencer.js start` saves to `shipped.json` keeps every loop-on word, not only `red` | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-11-shipped-snapshot.txt | 3 |
| FS-12 | `merge-up.js` and `record-files.js` use one shared git wrapper instead of each carrying its own copy | .trd-state/fix-merge-up-sync-head/evidence/FS-12-iter3-shared-wrapper.txt | 1 |
| FS-13 | Sharing the git wrapper changes no behaviour: the existing tests of `merge-up.js` and `record-files.js` pass unchanged | .trd-state/fix-merge-up-sync-head/evidence/x1-b762d49b/FS-13.txt | 1 |
| FS-14 | The `.claude/lib` copy of every library this work changed is identical to its `packages/core/lib` source | .trd-state/fix-merge-up-sync-head/evidence/FS-14-iter3-mirror-cmp.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

## Fix run

| Round | Tasks promoted | Criteria closed | Still open |
|-------|-----------------|------------------|-------------|
| 0 | 1 | 1 | 0 |

_None still open._
