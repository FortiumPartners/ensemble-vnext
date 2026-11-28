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

