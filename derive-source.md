## Reproduction

### Steps

1. Create an empty folder inside `.trd-state/fix-cleanup-project-design-notes/evidence/live/work/` and scaffold it with `packages/core/scripts/scaffold-project.sh --plugin-dir packages/full <folder>`.
2. Write its `CLAUDE.md` with `node .trd-state/fix-cleanup-project-design-notes/evidence/live/mk-claude-md.js <folder>/CLAUDE.md notes`: Commands, Rules, a 20-row "Key Components" table, a "Critical Design Decisions" section with 20 headed notes, and three learnings of which two are identical. That script is an untracked local file; the brief's Steps describe the same content if it is gone.
3. Make the folder its own git repository and commit, then run `/cleanup-project --auto` there in a headless session.
4. Compare `CLAUDE.md` with its backup and run `node .claude/lib/claude-md-size.js`.

### Actual

Run on 2026-12-10 on this branch (main at d5fc46f6 plus the plan commit) [ran]:

- One duplicate learning was removed and nothing else. `CLAUDE.md` went from 43462 to 43390 bytes.
- The size check still printed its warning, which sends the user back to `/cleanup-project`.
- The readout said it left every other section alone "because this command only prunes Learnings", told the user to delete the 20 design sections by hand, and gave sizes in characters.

**Root cause** [ran]: Step 3 of `packages/core/commands/cleanup-project.md` (line 111) analyses learning entries only, and Step 6 (line 231) says "Keep all non-learnings sections unchanged". The run quoted that limit as its reason.

### Expected

- **Auto run on the file above:** `CLAUDE.md` ends at or under 40960 bytes; the Commands and Rules sections are unchanged; every line in the backup that is gone from `CLAUDE.md` is either in `docs/claude-md-notes.md` word for word or a pruned learning the readout names; there is at most one pointer line for each of the two places notes came from; the readout gives both sizes in bytes.
- **Auto run where `docs/claude-md-notes.md` already exists:** its earlier content is still there, unchanged, at the start of the file.
- **Dry run on a fresh copy:** the moves are listed with their destination; `CLAUDE.md` and `docs/` are unchanged; the size after is called an estimate.
- **Still over:** with a `CLAUDE.md` whose Rules section alone is over 40960 bytes (`mk-claude-md.js <path> rules`), the rules stay and the readout says the file is still over the limit, without advising the user to run `/cleanup-project` again.

