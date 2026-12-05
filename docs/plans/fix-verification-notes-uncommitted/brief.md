# Brief: the verifier's notes file is never committed, so it misses the PR and holds finished worktrees dirty

The functional-verification loop (run inside /implement-trd's Step 8 and by /verify-build)
lets its Exercise agent append what it learned about running the project to
`.claude/verification-notes.md`. Nothing after that loop commits the file. /implement-trd's
last commit is the phase checkpoint before verification; its final push sends product code
only; /ship-build's push step commits nothing for feature work (it commits only for sweep
work); /close-feature writes records to the records ref and opens the PR but commits nothing.
So the notes never reach main, and the uncommitted file leaves the feature worktree dirty,
which makes Forge's finished-session cleanup refuse to discard the worktree.

Evidence from Forge's PM (reported, not re-measured here): 5 of the 7 finished sessions Forge
skipped in the 48 hours before 2026-12-05 were held only by this file, across Forge and
Storybook features; in each the file was last written before the merge, held 2 to 9 added
lines the PR never carried, and the session was held between 3.5 hours and 2.3 days.

## Steps

1. On a feature branch, let the verification loop run (it appends to
   `.claude/verification-notes.md`).
2. Run /ship-build (feature work, policy `1. push` or longer), or /close-feature.
3. Run `git status` (porcelain format) in the worktree and look at the PR's file list.

Scripted equivalent, run 2026-12-05 in a scratch repo with a bare remote: base commit holding
`.claude/verification-notes.md`; feature branch with one checkpoint commit; one line appended
to the notes; then exactly what the push step does for a feature (`git push -u origin <branch>`).

## Expected

After a verification run plus /ship-build or /close-feature, whichever ran last:
`git status` (porcelain format) in the feature worktree is empty, and `.claude/verification-notes.md`
is in the PR diff (the names-only three-dot diff `origin/main...origin/<branch>`) whenever the run
changed it. The notes file is never left as the only uncommitted change after a verification
run.

## Actual

```
STATUS:
 M .claude/verification-notes.md
PR DIFF:
a.js
```

The notes edit stays in the worktree; the PR carries only the product code.

## Where

- `packages/core/contracts/ship-primitive-push.md:42` (Do, step 3): for `work.kind` feature or
  plan, nothing is committed before `git push -u origin <branch>`; step 1 commits only for
  sweep work. This is the main fix point: before the records-ref write and push, commit
  `.claude/verification-notes.md` by pathspec when it has uncommitted changes.
- `packages/core/commands/close-feature.md:122` (step 5, Open the pull request):
  `pull-request.js ensure` pushes the branch (`packages/core/lib/pull-request.js:117`) with
  nothing committed first. Commit the notes file by pathspec before it, on a feature branch.
- `packages/core/commands/implement-trd.md:2659` (§9.0 Final push): the verification loop
  (Step 8) runs after the last checkpoint commit (Step 5.1, `:1573`), so the notes written in
  Step 8 miss the push at `:2686`. Commit them by pathspec before that push (same place the
  Sunstone report commit already sits).
- `packages/core/commands/verify-build.md:485` (§5 Report): a standalone run also writes the
  notes and commits nothing; commit them by pathspec at the end of the run.
- Writers, for reference only (no change): `.claude/workflows/verify-functional.js:746`
  (the Exercise agent owns the file) and `.claude/agents/verify-app.md:334`.
- Each edit to a `packages/core/` command or contract has a `.claude/` and `packages/full/`
  mirror that must match.

One deterministic helper for "commit the notes file by pathspec if it changed, else do
nothing" (for example a subcommand of `packages/core/lib/record-files.js`, which already
defines `NOTES_FILE`) keeps the four call sites identical and makes the test a unit test; the
choice of where it lives is the build's. The helper commits only when the checked-out branch
is the work's own branch and is not the default branch: a resumed /ship-build after a merge
often runs from `main` (ship-build.md Step 3), and the notes must never be committed there
directly.

Checked against the run-records rule (`.claude/rules/command-status.md`, "Run records go to
the records ref"): it forbids committing `.trd-state/` paths only. The notes file is under
`.claude/`, and the run-records-off-branch roadmap
(`docs/plans/run-records-off-branch/roadmap.md:28` and `:48`) decided explicitly that it stays
on the branch as project knowledge. Committing it breaks no rule. It is also already safe for
the merge and custody machinery: `.gitattributes` gives it `merge=union`; `record-files.js`
`isRecordFile` and `custody.js` treat it as a record file, so a notes commit after the custody
anchor does not count as unshipped code; `ci-baseline.js:37` treats it as record-only.

## How to check

A new test (Jest, beside `packages/core/lib/record-files.test.js` or as a BATS test under
`test/integration/tests/`) that builds a scratch repo with a bare remote, appends a line to
`.claude/verification-notes.md` on a feature branch after a checkpoint commit, runs the
helper and push that /ship-build's push step (and, separately, /close-feature's PR step) now
performs, then asserts: `git status` (porcelain format) is empty, and
the names-only three-dot diff `origin/main...origin/<branch>` lists `.claude/verification-notes.md`.
It also asserts that no `.trd-state/` path was committed, that an unchanged notes file
produces no commit, and that on the default branch the helper commits nothing. Before the fix the scripted reproduction above prints
` M .claude/verification-notes.md` and omits the file from the diff. Prose tests
(`packages/core/contracts/ship-primitives.test.js`, the close-feature and implement-trd prose
tests) pin that each of the four sites calls the helper. The full battery stays green.

## Open questions

- Other uncommitted edits in the worktree (for example a late review's edits that
  /ship-build lists in DECISIONS) are out of scope: only the notes file is committed, by
  pathspec, never `git add -A`. Owner's call, default taken: notes only.
- `OWNER-CALLS.md` is the other record file kept on the branch and may leave the same dirty
  worktree. Owner's call, default taken: out of scope for this fix; noted for a follow-up if
  Forge's PM sees it holding sessions.
- Worktrees already held dirty by this file today are not cleaned up by this fix. Owner's
  call, default taken: no migration; they clear as their sessions are discarded by hand.

Decisions: ship path: `.github/workflows/ci.yml` exists and references no secrets; nothing to decide (checked 2026-12-05).
Decisions: scope beyond the notes file (other dirty files, OWNER-CALLS.md, existing held worktrees): notes file only (owner's call, default taken under double-dash auto, 2026-12-05).
