# TRD: fix-merge-up-sync-head

**Source PRD**: None — defects, GitHub issues #142, #143, #144 and #139 (FortiumPartners/ensemble-vnext)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | `merge-up.js sync-head` says in its own field that a head is unjudged (`--judged none`, or a recorded id git cannot resolve), distinct from "another writer pushed"; the merge step then waits for CI and spends no fix-loop round and reports no other session | issue #142; owner approval 2026-11-28 | yes |
| O2 | A resume whose own unpushed merge-in has diverged from another writer's push drops that merge commit and redoes the merge-in on the new tip; any other diverged local commit still stops the run, and nothing uncommitted is lost | issue #143; owner approval 2026-11-28 | yes |
| O3 | The five findings of issue #144 are fixed: the after-green-wait decision is a field of sync-head's output; the unread `--trd` flag is gone and still tolerated; sync-head makes one `gh pr view` call; the base-excuse rule exists once; the saved snapshot keeps every loop-on word | issue #144; owner approval 2026-11-28 | |
| O4 | `merge-up.js` and `record-files.js` use one git/process wrapper, with no behaviour change | issue #139; owner approval 2026-11-28 | |

## Reproduction

Code read on this branch (equal to main at the start of the work), 2026-11-28. None of these was
re-run live; each is reproduced by the new unit test its task writes first, which must fail before
the fix. `[inferred]` until then.

### Steps

1. #142: record a `context.judgedHead` that git cannot resolve locally; run `sync-head` with it.
2. #143: commit a merge of `origin/<base>` locally without pushing; push another commit to the
   branch from a second clone; run `sync-head`.
3. #144: read `merge-up.js`, `ship-primitive-merge.md` step 0 and the green-wait paragraph, and the
   `step.loop.on` that `ship-sequencer.js start` writes to `shipped.json`.
4. #139: compare `run()` in `merge-up.js` with `git()` in `record-files.js`.

### Actual

1. `moved: true, baseOnly: false, changed: []`; with a judged head recorded, a green wait returns
   `moved`, spending a round and reporting another session's commits.
2. `ok: false`, "Two writers on one branch is a conflict": the three-dot diff includes the base's
   files that the run's own merge-in brought in.
3. All five findings still hold: the decision is contract prose; `--trd` is parsed and never read;
   the contract and sync-head each call `gh pr view`; `featureChanges` repeats `custody.compare`'s
   base rule; the snapshot stores only `red`.
4. Two copies of the wrapper.

### Expected

1. #142: `sync-head` says the head is unjudged, in a field of its own, distinct from "another
   writer pushed". The merge step waits for CI on it, spends no fix-loop round and reports no other
   session's commits.
2. #143: `sync-head` sees that the only diverged local commit is the run's own unpushed merge-in of
   the base, drops it, reports `sync: "redo-merge-in"`, and the merge step merges the base in again
   on the new tip. Any other diverged local commit still stops the run, and nothing uncommitted is
   lost.
3. #144: the after-green-wait decision is in `sync-head`'s output; `--trd` is gone, and an old
   caller passing it still works; `sync-head` makes one `gh pr view` call; the base-excuse rule
   exists once; the saved snapshot keeps every loop-on word.
4. #139: one shared git wrapper, with no behaviour change.
5. The `.claude/lib` copy of every changed library matches `packages/core/lib`.

## Decision

size: 15 files touched (4 libraries and their 4 `.claude/lib` copies, 1 contract and its `.claude`
copy, 4 test files, 1 guide). `packages/full/lib` and `packages/full/contracts` are symlinks to core.

predecessor: the moved-head fix (#98, PR #141, merged 2026-11-13) is the code being corrected; it is
not within the last day or two, so nothing is flagged. Its tests and the seam-test harness are reused.

absorbed: none. not absorbed: `custody.js` keeps its own `run()` wrapper, a third copy; issue #139
names only the other two, and the fix works without it.

**One PR, all in `sync-head` and the contract that reads it.**

- **sync-head output.** `{ ok, branch, head, judged, moved, unjudged, sync, baseOnly, changed,
  onGreen, dropped, issues }`. `--judged` is resolved with `custody.resolveCommit`, which fetches a
  full id this checkout lacks, so a judged head that was force-pushed over is compared rather than
  called unknown. `unjudged` is true when `--judged` is `none` or still does not resolve; `moved` is then `null` (unknown, which is not "another writer pushed"), and CI is still waited on, because the contract waits on every head that is not the judged one and polls the PR head when `moved` is true or `unjudged` is. `onGreen` is what to do after a green
  wait: `go-on` when not moved, unjudged, or base-only; otherwise `moved` when `--rounds-left` is a
  number above 0, else `merge-with-issue`. `--rounds-left <n|none>` is the loop's remaining rounds;
  absent means none. `issues` is a list of plain
  sentences the contract adds to `data.issues` as they are (empty when there is nothing to say): the
  merge going ahead with another writer's commits and no findings collected (`merge-with-issue`); a
  recorded judged head that could not be resolved, so no findings were collected on what changed
  since it (never for `none`, and it names no other writer); a dropped merge-in. The contract reads `onGreen` and stops deciding from whether
  `context.judgedHead` is recorded. A red wait is unchanged.
- **Redo the merge-in (owner-approved remedy, OWNER-CALL 2026-11-28).** On divergence, take the
  commits in `HEAD` that are in neither the tip nor `origin/<base>`. If there is at least one and
  every one has exactly two parents, the first an ancestor of the tip and the second an ancestor of
  `origin/<base>`, move the branch to the tip and report `sync: "redo-merge-in"` with `dropped`
  holding the full ids. Before the move each dropped commit is kept at
  `refs/ensemble/dropped/<full id>` (local only), and an `issues` sentence names it, because the
  shape also matches an unpushed hand merge or hand repair of the base. The merge step then asks `merge-up.js decide` as it always does: GitHub never
  saw the unpushed merge, so its verdict says whether the base still has to be merged in. Anything
  else takes today's path unchanged.
- **`git reset --keep`, not `--hard`.** Same result on a clean tree; with an uncommitted edit that
  the move would overwrite, git refuses and sync-head returns `ok: false` instead of destroying it.
- **One `gh pr view --json state,headRefName`.** sync-head takes the branch from it. `--branch`
  becomes optional: given and different, `ok: false` naming both. The checked-out-branch guard stays.
  The contract's step 0 drops its own `headRefName` call and the `--branch` and `--trd` flags.
  Unknown flags (an old caller's `--trd`) are ignored.
- **One base rule.** `custody.js` exports a helper that diffs two commits, applies a caller-supplied
  class filter, and splits what is left into "came from the base" and the rest. `compare` filters out
  ignored and test-only and adds its clean-merge excuse on top; sync-head filters out record files
  only and adds nothing. A new module is not created.
- **One wrapper.** `record-files.js` exports `run(cmd, args, cwd, input)`, whose `err` is stderr
  or the spawn error, as merge-up reports it today; `record-files.js`'s own `git()` calls it and
  appends stdout on a non-zero exit, as it does today.
- **Snapshot.** `step.loop.on` is written as the whole list. No library code reads the snapshot's
  value (`next` and `record` read the live contract), so a record saved with the string still resumes.

## Non-Goals

- No change to `decide`, `preCi`, the graded merge, the custody gate's verdicts or the loop's bound.
- No widening of the redo rule to stacked merge-ins or record commits made after one.
- No release, version bump or shipped-hashes entry.
- Commenting on and closing #139/#142/#143/#144 happens after the merge, outside this TRD.

## Verification Artifacts

None apply — a library and contract change with no UI, data screen or flow; unit and seam tests over real git repositories are the check.

## Verification Environment

**Environment**: local (verification.md section 1)
**Refresh**: none needed; tests read the working tree
**Cannot be checked there**: a real two-writer resume on GitHub (islayjames/ship-build-live-test); deferred, not run by this work

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Export one process wrapper from record-files.js and use it in merge-up.js | O4 | None | merge-up.js has no `spawnSync` of its own; `run` is exported by record-files.js; record-files and merge-up tests pass unchanged; `.claude/lib` copies are byte-identical |
| FIX-002 | Move the base-excuse rule into one exported custody.js helper with a class filter; use it from compare and sync-head | O3 | FIX-001 | merge-up.js has no `diffNames` or base-rule code of its own; custody tests pass unchanged; sync-head still reports a test-only commit as not base-only; `.claude/lib` copies identical |
| FIX-003 | sync-head: one `gh pr view --json state,headRefName`, branch read from it, `--branch` an optional cross-check, `--trd` removed | O3 | FIX-002 | New tests, failing before: one sync-head run makes exactly one `gh` call; a mismatching `--branch` is `ok: false` naming both and moves nothing; no `--branch` works; passing `--trd x` on the CLI still succeeds; `.claude/lib` copy identical |
| FIX-004 | sync-head returns `unjudged` and `onGreen`, taking `--rounds-left` | O1, O3 | FIX-003 | New tests, failing before: an unresolvable recorded judged id gives `unjudged: true, onGreen: "go-on"`; `none` the same; a resolvable moved head with non-base changes gives `unjudged: false` and `onGreen: "moved"` with rounds left 1, `"merge-with-issue"` (with one `issues` sentence) with 0, `none` or absent; base-only and not-moved give `"go-on"`; a full judged id present on origin but not yet in the checkout is fetched and compared; the unresolvable case has one `issues` sentence naming the id, `none` has none; `.claude/lib` copy identical |
| FIX-005 | sync-head drops the run's own unpushed merge-in on divergence and reports redo-merge-in | O2 | FIX-004 | New tests, failing before: local = own merge-in of the base (base brought a source file), tip = another clone's push gives `ok: true, sync: "redo-merge-in"`, HEAD equals the tip, `dropped` names the merge, `refs/ensemble/dropped/<id>` points at it and `issues` names it. Still `ok: false` with HEAD unmoved: a local source commit; a merge-in followed by a source commit; a merge of a non-base branch; an uncommitted edit that the move would overwrite (the edit survives). `.claude/lib` copy identical |
| FIX-006 | Merge contract reads sync-head's fields; update contract tests, seam test and the ship-build guide | O1, O2, O3 | FIX-005 | Step 0 passes no `--branch`/`--trd`, passes `--rounds-left`, and asks `gh` for no branch name of its own; the green-wait paragraph acts on `onGreen` and no longer conditions on whether `context.judgedHead` is recorded; step 0 names `redo-merge-in`; every sentence in `issues` goes into `data.issues` of the step's result; seam test plays `onGreen` and adds an unresolvable-judgedHead case (no `moved`, no round, no issues line) and a failed-push-then-peer-push resume that ends merged; guide's "A moved head" paragraph no longer says nothing is reset; `.claude/contracts` copy identical; `npx jest packages/core/contracts/ship-primitives.test.js packages/core/lib/ship-build.seam.test.js` passes |
| FIX-007 | ship-sequencer.js writes every loop-on word into the saved snapshot | O3 | None | New test in ship-sequencer.test.js, failing before: after `start` with a `red, moved` contract, `shipped.json` has `loop.on` equal to `["red","moved"]`; a record hand-edited to the old string `"red"` still loops on `moved`; `.claude/lib` copy identical |
| AMEND-001 | [test-gap] No test pins the two parent-ancestry conditions of the redo-merge-in rule (first parent in the tip's history, second in the base's), and no test covers stacked unpushed merge-ins, which must still stop the run — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/lib/merge-up.js mergeInsToRedo lines 127-134 (isAncestor(first, tip) && isAncestor(second, baseRef)); packages/core/lib/merge-up.test.js describe 'an unpushed merge-in on a diverged branch' (lines 376-452) has no stacked case, and its 'not the base' case also leaves a single-parent side commit in range. Mutation re-run on a scratch worktree with both clauses deleted: 5 passed, 0 fail) | amendment — no objective recorded | None | [test-gap] No test pins the two parent-ancestry conditions of the redo-merge-in rule (first parent in the tip's history, second in the base's), and no test covers stacked unpushed merge-ins, which must still stop the run no longer holds |
| AMEND-002 | sync-head redo-merge-in: stop restoring intent-to-add (git add -N) entries; when any exist return ok:false naming them before any ref or index change; detect repo-wide from any cwd (--no-relative); failing-first tests (subdirectory; src/[ab].js beside untracked src/b.js) (`packages/core/lib/merge-up.js`, `packages/core/lib/merge-up.test.js`, `.claude/lib/merge-up.js`) — promoted from a gap discovery found by verify-build --fix [plan:B1 @ 2026-11-28T22:08:57Z] (observed: verification-plan.md blocker B1; FS-6 iteration 3) | plan blocker B1 | None | sync-head redo-merge-in: stop restoring intent-to-add (git add -N) entries; when any exist return ok:false naming them before any ref or index change; detect repo-wide from any cwd (--no-relative); failing-first tests (subdirectory; src/[ab].js beside untracked src/b.js) no longer holds |
| AMEND-003 | [test-gap] No test pins the merge contract's two unjudged-head clauses (step 0 polls the PR head when unjudged is true; the CI wait covers any head when step 0 said unjudged); deleting both leaves 207/207 passing. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/ship-primitive-merge.md:56-57 and :141-142; no 'unjudged' in packages/core/contracts/ship-primitives.test.js; ship-build.seam.test.js:547 waits on prHead() !== ctx.judgedHead without reading the contract text. Covering task: FIX-006.) | amendment — no objective recorded | None | [test-gap] No test pins the merge contract's two unjudged-head clauses (step 0 polls the PR head when unjudged is true; the CI wait covers any head when step 0 said unjudged); deleting both leaves 207/207 passing. no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/record-files.js`, `packages/core/lib/merge-up.js`, `.claude/lib/record-files.js`, `.claude/lib/merge-up.js`
- **Reuse:** `record-files.js` `git()` (line 44 when planned; line 64 now, beside the exported `run` at line 52) and `merge-up.js` `run()` (line 50 when planned; removed by this task) are the two copies. [read]
- **Replaces:** `merge-up.js` `run()` and its `child_process` import. [read]
- **Follow:** record-files.js must not require custody.js (its header: that would be a cycle). [read]
- **Careful:** the two wrappers build `err` differently: record-files appends stdout on a non-zero exit, merge-up does not. The shared `run` takes merge-up's form and record-files' `git()` adds the stdout part itself. record-files also returns `status` and `raw`; merge-resolve.js and ci-baseline.js require this file, and ci-baseline.js is copied elsewhere with only record-files beside it, so add no new require. [read]

### FIX-002
- **Touches:** `packages/core/lib/custody.js`, `packages/core/lib/merge-up.js`, `.claude/lib/custody.js`, `.claude/lib/merge-up.js`
- **Reuse:** `custody.compare` (line 225 when planned; line 258 now) and `custody.diffNames` (line 213, `-z` output). [read]
- **Replaces:** `featureChanges` and `diffNames` bodies in merge-up.js (lines 115-140). [read]
- **Follow:** sync-head passes `merge-base(tip, origin/<base>)` as the base commit, which is what `featureChanges` computes today. [read]
- **Careful:** `compare`'s error returns differ (`names: []` only on the first diff's failure); keep them. When git cannot answer, sync-head keeps reporting every non-record path as changed. [read]

### FIX-003
- **Touches:** `packages/core/lib/merge-up.js`, `packages/core/lib/merge-up.test.js`, `.claude/lib/merge-up.js`
- **Reuse:** the `gh` stub at the top of merge-up.test.js (extend it to count calls) and the sync-head describe block's two-clone setup. [read]
- **Replaces:** `--trd` in `USAGE`, the header, `main()` and the doc comment. [read]
- **Follow:** every verb prints one JSON line and exits 0. [read]
- **Careful:** existing sync-head tests stub only `state`; the stub now needs `headRefName`. Reject a `headRefName` that is empty or starts with `-` before any git call. [inferred]

### FIX-004
- **Touches:** `packages/core/lib/merge-up.js`, `packages/core/lib/merge-up.test.js`, `.claude/lib/merge-up.js`
- **Reuse:** `custody.resolveCommit` (line 182, already exported) and the test "an unresolvable --judged is moved, with no base excuse" (line 310). [read]
- **Replaces:** the `rev-parse` resolve of `--judged` (lines 207-211). [read]
- **Follow:** the early `MERGED` return carries the new fields too (`unjudged: false, onGreen: "go-on"`). [read]
- **Careful:** a judged head that resolves but whose diff git cannot compute stays `unjudged: false`, as today's "not base-only". [read]

### FIX-005
- **Touches:** `packages/core/lib/merge-up.js`, `packages/core/lib/merge-up.test.js`, `.claude/lib/merge-up.js`
- **Reuse:** the divergence branch at lines 181-204; tests (e) and (f) at lines 246-275 pin the paths that must not change. [read]
- **Replaces:** nothing; the new check runs first inside the diverged branch and falls through. [read]
- **Follow:** only after the checked-out-branch guard (line 169), so only the run's own branch is moved. [read]
- **Careful:** `git reset --keep`, never `--hard`. `moved` and the judged comparison are computed from the tip afterwards, unchanged. The rule cannot tell the run's own merge-in from an unpushed hand merge of the base with the same shape; the dropped ids are reported and stay in the reflog. [inferred]

### FIX-006
- **Touches:** `packages/core/contracts/ship-primitive-merge.md`, `.claude/contracts/ship-primitive-merge.md`, `packages/core/contracts/ship-primitives.test.js`, `packages/core/lib/ship-build.seam.test.js`, `docs/guides/ship-build.md`
- **Reuse:** the seam test's `playMerge` (line 482), `peerPushes` (line 454) and case (f) (line 995). [read]
- **Replaces:** contract lines 34-52 (the headRefName call and the old argument list) and the prose decision at lines 153-167; the assertions at ship-primitives.test.js lines 350-377 that pin that prose; guide lines 85-95. [read]
- **Follow:** step 1 still reads `headRefName,headRefOid` for merge-base-in; that call is unrelated and stays. [read]
- **Careful:** `onGreen` comes from step 0 and applies to the head finally waited on, including a merge-in commit step 1 pushed on top of another writer's head. The `moved` result's data and the `results`, `stops-on`, `loop-on` frontmatter do not change. Case (f) asserts `owner.loop.on` is `"red"`; after FIX-007 it must set that string itself to stand for an old record. [read]

### FIX-007
- **Touches:** `packages/core/lib/ship-sequencer.js`, `packages/core/lib/ship-sequencer.test.js`, `.claude/lib/ship-sequencer.js`, `packages/core/lib/ship-build.seam.test.js`
- **Reuse:** `loopOnAll` (line 277) and the "a loop-on list" describe block (ship-sequencer.test.js line 1049 on). [read]
- **Replaces:** `on: c.loopOn` in `attachLoop` (line 446) and the header comment at lines 274-275. [read]
- **Follow:** the live contract still decides looping (line 995). [read]
- **Careful:** ship-sequencer.test.js line 1080 and seam test line 1003 expect the string; update both. [read]

### AMEND-001

- **Touches:** `packages/core/lib/merge-up.test.js`
- **Reuse:** the describe block "an unpushed merge-in on a diverged branch" and its two-clone helpers. [read]
- **Careful:** each new test must fail when the ancestry clause it pins is deleted from `mergeInsToRedo`, and pass with it. Tests only; no behaviour change.

### AMEND-002

- **Touches:** `packages/core/lib/merge-up.js`, `packages/core/lib/merge-up.test.js`, `.claude/lib/merge-up.js`

### AMEND-003

- **Touches:** `packages/core/contracts/ship-primitives.test.js`
- **Follow:** the file's existing merge-contract assertions (`step 0 …`, `CI is awaited …`), which slice the flattened contract text. [read]
- **Careful:** each new assertion must fail when the sentence it pins is deleted from `ship-primitive-merge.md`, and pass with it. Tests only; no contract or behaviour change.

## Could Not Verify

State after the delivered-code re-audit of 2026-11-28 (five of five verifiers reported). That re-audit was limited to whether the previous round's defects were fixed and to the files changed since commit ea0770e9; it took no fresh sample, so a requirement it did not reach was not re-checked by it.

- **No PRD exists for this work** (it comes from GitHub issues #142, #143, #144 and #139), so the delivered code was checked against this TRD's objectives and tasks only. Whether it does what the issues' authors wanted was not validated.
- **Requirements outside the re-audit's scope were not re-checked.** Objectives and tasks whose code did not change since ea0770e9 (the process wrapper, FIX-001; the loop-on snapshot, FIX-007) stand on the earlier audit round, not on this one.
- **A real two-writer resume on GitHub was not run.** It is deferred to islayjames/ship-build-live-test and is out of scope for a local audit; the PR must say so, and it is filed under the owner's waived-criterion rule.
- **No model session follows the new contract text.** The audit read the contract and its tests, which pin most of the text and play it from a harness; a live model following it was not exercised.
- **A dropped graded merge leaves its `resolution` entry in `shipped.json`, and the redone merge writes a second one.** This is a known limitation of the design and was not exercised by the audit.
- **The redo rule works from the commit's shape (the owner-approved remedy), not from a recorded id**, so an unpushed hand merge of the base is dropped too, recoverable from `refs/ensemble/dropped/`. This is a design limit, not something a test can close.
- **The runtime-integrity test's mirror list does not name these libraries.** Copy equality rests on each task's own criterion; a byte comparison after this re-audit found the four `.claude/lib` copies (record-files, merge-up, custody, ship-sequencer) and the `.claude/contracts` merge copy identical to their sources, but no standing test keeps them so.
