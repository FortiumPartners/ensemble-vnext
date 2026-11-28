# Functional Verification Report: fix-merge-up-sync-head

**Source PRD**: docs/TRD/fix-merge-up-sync-head.md § Reproduction
**Success definition**: .trd-state/fix-merge-up-sync-head/success-definition.md
**Outcome**: Stuck (no full-environment run declared)
**Reason**: 1 gap(s) still open when the run ended at iteration 3 of 3
**Criteria**: 14 total — 13 met, 1 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 13 of 14 proven — uncovered: FS-6
**Must pass**: 5 of 6 proven — unproven: FS-6 (not met)
**Diagnosis**: 1 open — 1 build defect — 1 judged failed
**Next**: refine the plan with `/refine-verification` (add `--auto` to let an agent answer), then run `/verify-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Running `merge-up.js sync-head` with a recorded judged head (`context.judgedHead`) that git cannot resolve locally reports, in a field of its own, that the head is unjudged, and that report is distinct from "another writer pushed": it does not come back as `moved: true` with `changed: []` | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-1-unjudged-vs-pushed.txt | iteration 3 (regression pass 1) |
| FS-2 | When the head is unjudged, the merge step waits for CI on it, spends no fix-loop round, and reports no other session's commits | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-2-unjudged-and-contract.txt | iteration 3 (regression pass 1) |
| FS-3 | When the only diverged local commit is the run's own unpushed merge-in of `origin/<base>`, and another writer has pushed to the branch, `sync-head` drops that merge commit and reports `sync: "redo-merge-in"` instead of `ok: false` "Two writers on one branch is a conflict" | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-3-redo-merge-in.txt | iteration 3 (regression pass 1) |
| FS-4 | After a `redo-merge-in`, the merge step merges the base in again on the new tip (the other writer's pushed commit) | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-4-redo-then-merge-in.txt | iteration 3 (regression pass 1) |
| FS-5 | Any diverged local commit other than the run's own unpushed merge-in still stops the run | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-5-other-commits-stop.txt | iteration 3 (regression pass 1) |
| FS-7 | The decision about what to do after the green wait is carried in `sync-head`'s output, not left to contract prose | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-7-ongreen-output.txt | iteration 3 (regression pass 1) |
| FS-8 | `sync-head` no longer takes `--trd`, and an old caller that still passes `--trd` gets the same result as one that does not | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-8-trd-flag.txt | iteration 3 (regression pass 1) |
| FS-9 | `sync-head` makes exactly one `gh pr view` call per run | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-9-gh-calls.txt | iteration 3 (regression pass 1) |
| FS-10 | The base-excuse rule (which changed files are excused because the base brought them in) exists in one place: `featureChanges` uses `custody.compare`'s rule rather than repeating it | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-10-base-rule.txt | iteration 3 (regression pass 1) |
| FS-11 | The `step.loop.on` snapshot that `ship-sequencer.js start` saves to `shipped.json` keeps every loop-on word, not only `red` | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-11-shipped-snapshot.txt | iteration 3 (regression pass 1) |
| FS-12 | `merge-up.js` and `record-files.js` use one shared git wrapper instead of each carrying its own copy | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-12-shared-wrapper.txt | iteration 3 (regression pass 1) |
| FS-13 | Sharing the git wrapper changes no behaviour: the existing tests of `merge-up.js` and `record-files.js` pass unchanged | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-13-jest.txt | iteration 3 (regression pass 1) |
| FS-14 | The `.claude/lib` copy of every library this work changed is identical to its `packages/core/lib` source | .trd-state/fix-merge-up-sync-head/evidence/regression-1/FS-14-mirror-cmp.txt | iteration 3 (regression pass 1) |

## Not Met

| ID | Statement | Kind | Tier 1 | Reason | Blocker | Attempts |
|----|-----------|------|--------|--------|---------|----------|
| FS-6 | Dropping the run's own merge-in loses nothing uncommitted: working-tree and index changes present before `sync-head` are still present after it | build defect | pass | The plain cases hold: an uncommitted edit, mixed staged and unstaged changes, rm --cached, and intent-to-add files (executable and empty) are unchanged, and the risky cases stop with ok:false and touch nothing. Two cases still change the index. (1) From a subdirectory (cwd local/src), HEAD moves, re-marking src/ita.js as intent-to-add fails (resolved as src/src/ita.js), and ok:false is returned: ' A src/ita.js' becomes '?? src/ita.js'. (2) An intent-to-add file named src/[ab].js is read as a glob, so the untracked src/b.js becomes intent-to-add. The intent-to-add restore uses pathspecs that depend on the cwd and are read as globs, not literal paths from the repo root. |  | iter 1: not_met; iter 2: not_met; iter 3: not_met |

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| unjudged-head-reports-moved | FS-1 | 1 (FS-1) | closed at iteration 2 |
| redo-merge-in-unstages-index | FS-6 | 1 (FS-6) | closed at iteration 2 |
| redo-merge-in-drops-intent-to-add | FS-6 | 1 (FS-6) | closed at iteration 3 |
| ita-restore-pathspec-cwd-and-glob | FS-6 | 1 (FS-6) | open |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 3)

Scope: targeted — re-checked 13: covers-changed 5, no-covers 8

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | covers-changed | .claude/lib/merge-up.js, packages/core/lib/merge-up.js, packages/core/lib/merge-up.test.js |
| FS-2 | covers-changed | .claude/contracts/ship-primitive-merge.md, .claude/lib/merge-up.js, docs/guides/ship-build.md, packages/core/contracts/ship-primitive-merge.md, packages/core/lib/merge-up.js, packages/core/lib/merge-up.test.js, packages/core/lib/ship-build.seam.test.js |
| FS-3 | covers-changed | .claude/contracts/ship-primitive-merge.md, .claude/lib/merge-up.js, docs/guides/ship-build.md, packages/core/contracts/ship-primitive-merge.md, packages/core/lib/merge-up.js, packages/core/lib/merge-up.test.js, packages/core/lib/ship-build.seam.test.js |
| FS-4 | covers-changed | .claude/contracts/ship-primitive-merge.md, .claude/lib/merge-up.js, docs/guides/ship-build.md, packages/core/contracts/ship-primitive-merge.md, packages/core/lib/merge-up.js, packages/core/lib/merge-up.test.js, packages/core/lib/ship-build.seam.test.js |
| FS-5 | covers-changed | .claude/contracts/ship-primitive-merge.md, .claude/lib/merge-up.js, docs/guides/ship-build.md, packages/core/contracts/ship-primitive-merge.md, packages/core/lib/merge-up.js, packages/core/lib/merge-up.test.js, packages/core/lib/ship-build.seam.test.js |
| FS-7 | no-covers |  |
| FS-8 | no-covers |  |
| FS-9 | no-covers |  |
| FS-10 | no-covers |  |
| FS-11 | no-covers |  |
| FS-12 | no-covers |  |
| FS-13 | no-covers |  |
| FS-14 | no-covers |  |

Caught: _none._

Not re-walked (covered files unchanged): _none._

Changed files no criterion covers: docs/TRD/fix-merge-up-sync-head.md

