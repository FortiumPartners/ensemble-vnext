# Brief: /ship-build merge-up sync-head defects from the moved-head fix's code review (GitHub issues #142, #143, #144, #139)

Owner-approved 2026-11-28 ("Lets also fix defects with clear issues"). The four issues are one change: all are in `packages/core/lib/merge-up.js`'s `sync-head` verb and the merge contract that reads it, so they land together in one PR. Code was re-read on main on 2026-11-28; line numbers below are current, and the issues' own line numbers are older.

## Issue 1: an unresolvable judged head reads as "another writer moved it" (#142)

- **Steps:** with `context.judgedHead` recorded but missing locally or ambiguous, run `node packages/core/lib/merge-up.js sync-head` with the PR, branch, base, judged id and TRD flags (see the usage string at merge-up.js:48).
- **Expected:** sync-head says the head is unjudged (wait for CI), distinct from "another writer pushed".
- **Actual:** `merge-up.js:208-211`: an unresolvable judged id (the judged flag) gives `judgedFull = null`, so `moved = tip !== judgedFull` is true with `baseOnly: false, changed: []`. Because `judgedHead` is recorded, the merge contract's green-wait branch (`packages/core/contracts/ship-primitive-merge.md:153-155`) returns `moved`. That spends a fix-loop round and reports "another session's commits".
- **Where:** `packages/core/lib/merge-up.js:206-221`; `packages/core/contracts/ship-primitive-merge.md:132-155`.
- **Fix:** sync-head returns a separate field (for example `judged: "unknown"` or `unjudged: true`) next to `moved`. The contract reads that field instead of deciding in prose from whether `context.judgedHead` is recorded.

## Issue 2: resume stops when its own failed merge-in push is followed by another writer's push (#143)

- **Steps:** (1) the merge step makes a merge-in commit M and its push fails, so the step stops; (2) another session pushes B; (3) `/ship-build` resume runs sync-head with local = M and tip = B, which have diverged.
- **Expected:** the run sees that M is its own unpushed merge-in, drops it, and redoes the merge-in on top of B.
- **Actual:** `merge-up.js:181-197`: the "local strictly ahead" excuse covers only an unmoved origin. On divergence, the three-dot `tip...HEAD` diff includes the base's source files brought in by M, so `bad` is non-empty and sync-head fails with "Two writers on one branch is a conflict ... push or rebase them yourself".
- **Where:** `packages/core/lib/merge-up.js:181-204`.
- **Fix:** when every local-only commit is a merge whose first parent is on origin's branch history and whose second parent is on the base (the run's own merge-in), reset local to the tip (a hard git reset to the tip, on the run's own worktree branch only) and report `sync: "redo-merge-in"`, so the merge step merges the base in again. Any other diverged local commit still fails as today.

## Issue 3: five smaller findings (#144)

Check each against current code first. Fix the ones that still hold; for one already fixed, say so in the PR body and tick it on the issue.

1. The moved / issues-line / go-on decision is written in contract prose (`ship-primitive-merge.md:132-155`). Issue 1's new field removes most of it; move the rest into sync-head's output.
2. The trd flag is parsed and never read (`merge-up.js:24`, `:42` says so, `:237`). Drop it from the CLI and from the contract's call (`ship-primitive-merge.md:37`), keeping old callers working: an unknown trd flag is ignored, not an error.
3. Two `gh pr view` calls: `merge-up.js:156` asks for `state` after the contract already asked for `headRefName`. Ask once for `state,headRefName` in sync-head and read the branch from it; keep the branch flag only as a cross-check that fails loudly on a mismatch.
4. The base-excuse rule appears twice: `featureChanges`/`diffNames` (`merge-up.js:115-150`) repeat `custody.compare`'s rule. Share one helper with a class filter, because custody drops test files and sync-head counts them.
5. The saved `loop.on` snapshot stores only the first loop-on word (`packages/core/lib/ship-sequencer.js:274-277`, `loopOn` vs `loopOnAll`). Save the whole list in the snapshot written to `shipped.json`, keeping readers of the old string shape working.

## Issue 4: duplicate git wrapper (#139)

- **Actual:** `merge-up.js:50` has its own `run()`/`gitRun()` spawnSync wrappers, and `packages/core/lib/record-files.js:45` has the same wrapper unexported (`module.exports` at `:185`).
- **Fix:** export one wrapper from record-files.js (or a small shared module) and use it from both. No behaviour changes.

## Expected overall

All four issues fixed in one PR. `.claude/lib/` and `packages/full/lib/` copies of every changed library match `packages/core/lib/`, as the runtime-integrity test requires.

## How to check

- New unit tests in `packages/core/lib/merge-up.test.js`, each failing on main today:
  - an unresolvable recorded judged id gives the new unjudged answer, not a bare `moved`;
  - a diverged local whose only commit is the run's own merge-in is reset and reported `redo-merge-in`;
  - a diverged local with another non-record commit still fails as today;
  - sync-head makes one `gh pr view` call;
  - the snapshot keeps every loop-on word (in `ship-sequencer.test.js`).
- `npx jest packages/core/lib/merge-up.test.js packages/core/lib/ship-sequencer.test.js packages/core/lib/custody.test.js packages/core/lib/record-files.test.js` passes, and ci.yml is green on the PR and on main.
- Live: deferred. A real two-writer resume on `islayjames/ship-build-live-test` (the github-live-test environment in verification.md) is optional; if it is not run, say so in the PR and file it under the owner's waived-criterion rule.

## After merge

Comment on #139, #142, #143 and #144 naming the PR, and close each (#144 only once every item is fixed or recorded as fixed earlier).

## Open questions

none

Decisions: issue 2's remedy: reset to the tip and redo the merge-in, rather than stopping. This is the remedy the issue proposes, and it applies only to the run's own merge commit (PM's routine engineering call as the owner's delegate, OWNER-CALL, 2026-11-28).
