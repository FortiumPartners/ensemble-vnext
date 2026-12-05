# Functional Verification Report: fix-verification-notes-uncommitted

**Source PRD**: docs/TRD/fix-verification-notes-uncommitted.md § Reproduction
**Success definition**: .trd-state/fix-verification-notes-uncommitted/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: All 6 must-pass criteria met on iteration 1 from the scripted scratch-repo transcript.
**Criteria**: 6 total — 6 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 6 of 6 proven — uncovered: none
**Must pass**: 6 of 6 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | After a verification run has appended to `.claude/verification-notes.md` on a feature branch, running /ship-build's push step leaves the worktree clean: `git status --porcelain` no longer lists `.claude/verification-notes.md` | .trd-state/fix-verification-notes-uncommitted/evidence/fs1-6-commit-notes-transcript.txt | 1 |
| FS-2 | After that push, the branch on origin carries the notes change alongside the feature's code: `git diff --name-only origin/main...origin/<branch>` lists both `a.js` and `.claude/verification-notes.md` | .trd-state/fix-verification-notes-uncommitted/evidence/fs1-6-commit-notes-transcript.txt | 1 |
| FS-3 | The same holds when the branch reaches origin through /close-feature's pull-request step instead of /ship-build: after a verification run changed the notes file, the worktree is clean of `.claude/verification-notes.md` and the pushed branch's diff against `origin/main` lists it | .trd-state/fix-verification-notes-uncommitted/evidence/fs1-6-commit-notes-transcript.txt | 1 |
| FS-4 | The commit that carries the notes change contains only `.claude/verification-notes.md`: no `.trd-state/` path and no other file that happened to be dirty in the worktree enters it | .trd-state/fix-verification-notes-uncommitted/evidence/fs1-6-commit-notes-transcript.txt | 1 |
| FS-5 | When the verification run did not change the notes file, the push step makes no commit for it and still pushes normally | .trd-state/fix-verification-notes-uncommitted/evidence/fs1-6-commit-notes-transcript.txt | 1 |
| FS-6 | The notes commit is made only on the work's own feature branch, never on the default branch or on any other branch | .trd-state/fix-verification-notes-uncommitted/evidence/fs1-6-commit-notes-transcript.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._