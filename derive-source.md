## Reproduction

### Steps

Scratch repo with a bare remote (run 2026-12-05 under the session scratchpad, never in this checkout):

```bash
git init -q --bare remote.git && git init -q -b main w && cd w
mkdir .claude && echo notes > .claude/verification-notes.md && git add . && git commit -qm base
git remote add origin ../remote.git && git push -q origin main
git switch -qc feature/x && echo a > a.js && git add a.js && git commit -qm checkpoint
echo learned >> .claude/verification-notes.md      # what the verification loop's Exercise agent does
git push -q -u origin feature/x                     # exactly what ship-primitive-push.md step 3 does for a feature
git status --porcelain; git diff --name-only origin/main...origin/feature/x
```

### Actual

```
STATUS:
 M .claude/verification-notes.md
PR DIFF:
a.js
```

### Expected

`git status --porcelain` is empty and the PR diff lists both `a.js` and `.claude/verification-notes.md`.

**Root cause** [ran]: the Exercise agent of the verification loop (`.claude/workflows/verify-functional.js:746`) appends to `.claude/verification-notes.md` during /implement-trd Step 8 or /verify-build, after the last checkpoint commit (/implement-trd Step 5.1). No later step commits it: `ship-primitive-push.md` step 1 commits only for sweep work, step 3 pushes without committing; `close-feature.md` step 5 calls `pull-request.js ensure`, which pushes (`pull-request.js:117`) with nothing committed; /implement-trd §9.0 pushes product code only; /verify-build commits nothing. The file stays dirty in the worktree and never reaches the PR.

