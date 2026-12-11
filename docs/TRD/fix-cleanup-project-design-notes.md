# TRD: fix-cleanup-project-design-notes

**Source PRD**: None — defect reported in the brief `docs/plans/fix-cleanup-project-design-notes/brief.md`

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | `/cleanup-project` recognises feature design and decision notes anywhere in `CLAUDE.md` (table rows, headed sections or bullets) and proposes moving each one, naming the note and `docs/claude-md-notes.md`. Rules, commands and anything unclear stay | the brief, Expected 1 and 2, 2026-12-10 | |
| O2 | A moved note is never lost or reworded: its lines are copied into `docs/claude-md-notes.md`, appended when that file exists, and confirmed there before the shorter `CLAUDE.md` is written. If the check fails, `CLAUDE.md` is unchanged and the failure is reported. At most one pointer line is left per section or table the notes came from | the brief, Expected 3 and Points to get right, 2026-12-10 | yes |
| O3 | The moves follow the pruning flow: backup first; the dry run lists them and changes neither `CLAUDE.md` nor `docs/`; the one existing confirmation question covers them; the auto option applies clear cases and skips ambiguous ones | the brief, Expected 4, 2026-12-10 | |
| O4 | The readout gives the size of `CLAUDE.md` before and after in bytes and says plainly when the file is still over the limit | the brief, Expected 5, 2026-12-10 | |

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

## Decision

size: 7 files touched (the command, its vendored copy in `.claude/`, one new prose test, three docs, the changelog)

predecessor: the CLAUDE.md size warning (merged 2026-12-10, d5fc46f6) already provides: `claude-md-size.js`, which owns the limit, its unit test, and `claude-md-growth-prose.test.js`. Nothing planned here rebuilds or re-tests them; the command calls the library.

**The change is to the command's text, with a few plain shell commands in Step 6 so the text is copied and not retyped.** Rejected: a new library that moves the notes. Deciding what is a design note is the model's job; what is left is copying line ranges, which `sed` and `grep` already do, and the brief asks for a small change in this one file.

**The order in Step 6 is the safety property:**

1. Choose the notes as line ranges of the backup made in Step 2.
2. Append those ranges to `docs/claude-md-notes.md` with `sed -n`, reading from the backup. Never retype them.
3. Confirm every moved line is in `docs/claude-md-notes.md`: pipe the same ranges into `grep -vxFf docs/claude-md-notes.md -`. Exit 1 with no output means every line is there. Exit 0 prints the missing lines; exit 2 or more is an error. On either of those, stop, leave `CLAUDE.md` unchanged and report it.
4. Only then build the shorter file: from the backup, with `sed` deleting exactly those ranges, into a temporary file, then add the pointers and the learnings pruning there. Every other line stays as it was.
5. Before replacing `CLAUDE.md`, compare the backup with the temporary file: every line that is gone must be in the notes file or be a planned learnings change. Anything else means stop, leave `CLAUDE.md` unchanged and report it. Step 3 proves what was copied; this proves what was removed.

**No `$` followed by a digit anywhere in the command file.** Claude Code replaces `$0`, `$1` and so on in a command with its arguments before the model sees the text. Tried on 2026-12-10 with a scratch command run with the auto option: `awk '... s[$0] ...'` arrived as `s[--auto]`, still ran, and reported every line missing. So `grep`, not `awk`.

**Destination:** one file, `docs/claude-md-notes.md`, created if absent, appended to if present (owner's call, default taken 2026-12-10). **Pointers:** one line per section or table the notes came from, not one per note (owner's call, default taken 2026-12-10). When whole sections move, sections at the same level share one pointer under their parent, or one for the whole file when they are top-level: 200 moved `##` sections leave one line, not 200.

**A pointer is a plain path, never `@docs/claude-md-notes.md`.** Claude Code treats `@path` in `CLAUDE.md` as an import and would load the moved text into every session again, while the file size looked fixed.

**What counts as a note:** text about how one feature or component works, or why it was built that way, that a session working on something else does not need. Text that mixes a note with a rule or command every session needs stays whole, and so does anything unclear. An entry under Learnings that is a design note is moved, never removed, the aggressive option included.

Not absorbed: `/audit-docs` will review `docs/claude-md-notes.md` as a loose document like any other. This fix works without changing that.

## Non-Goals

- No change to the warning's limit or wording, or to the commands that show it.
- No new setting or option.
- No edit to any project's `CLAUDE.md` outside this command, this repository's own included.
- No splitting of the moved notes into topic files, no rewriting and no removing of duplicates among them.
- The "Outdated", "Temporary" and "Obsolete" removals and the aggressive option's 30-day rule stay limited to learning entries.

## Verification Artifacts

None apply — no screen, design or rendered data is involved; every criterion is a file, a command's output or a command's readout.

## Verification Environment

**Environment**: local for the prose test and `npx jest`; fixtures for the live `/cleanup-project` runs
**Refresh**: local needs none; fixtures use `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: the interactive question, because a headless session cannot answer `AskUserQuestion`; a session spawned through Forge can

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Which file under `docs/` receives the notes | one file, `docs/claude-md-notes.md`, created if absent; the brief records this default as taken on 2026-12-10 | owner-only |
| OQ-2 | How many pointers to leave | one line per section or table the notes came from; the brief records this default as taken on 2026-12-10 | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| CDN-001 | Backend prose: teach `cleanup-project.md` to move design notes to `docs/claude-md-notes.md` (Steps 1, 3, 4, 5, 6 and 7, the Readout, and every goal, expected output, error row, example and note that contradicts it); refresh the `.claude/` copy; add the Jest prose test; update the three docs and the changelog | O1, O2, O3, O4 | None | New Jest test `packages/core/commands/cleanup-project-notes-prose.test.js`, each assertion scoped to its own section. Failing before the edit: Step 3 covers design and decision notes, names `docs/claude-md-notes.md` and says unclear text stays; Step 4 lists the moves and calls the size after an estimate; the confirmation summary in Step 5 counts the moves; in Step 6 the append, the copy check, the build of a temporary file, the check of what is gone, and the replacing of `CLAUDE.md` appear in that order, with "leave `CLAUDE.md` unchanged" on either failed check; Step 3 says a design note under Learnings is moved, never removed; Step 6 says a pointer is never an `@` import; Step 7 applies clear moves through Step 6's order and skips ambiguous ones; the Readout asks for before and after in bytes and the still-over statement, and names `claude-md-size.js`; the text "Keep all non-learnings sections unchanged" and "This command only affects CLAUDE.md" are gone. Guards that must hold: Step 5 has exactly one `Question:`; the file does not contain `40960` or "40 KB", and has no `$` followed by a digit; the `.claude/` copy is byte-identical. Also, by hand: the Step 6 shell commands run as written on this machine against a sample file whose moved ranges include a blank line and a table, with a notes file that has no final newline: nothing is reported missing; with one moved line deleted from the notes file, that line is printed; with one unmoved rule line deleted from the temporary file, the second check prints it. `node packages/core/scripts/lint-command-structure.js packages/core/commands/cleanup-project.md` and `npx jest` pass |
| AMEND-001 | [test-gap] Add an assertion to cleanup-project-notes-prose.test.js that the Readout section says never to relay the size library's sentence, which tells the user to run /cleanup-project again — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/commands/cleanup-project.md:47 has the instruction; the Readout test in packages/core/commands/cleanup-project-notes-prose.test.js asserts only 'before and after in bytes', 'claude-md-size.js' and 'still over') | amendment — no objective recorded | None | [test-gap] Add an assertion to cleanup-project-notes-prose.test.js that the Readout section says never to relay the size library's sentence, which tells the user to run /cleanup-project again no longer holds |
| AMEND-002 | [test-gap] Expected says the readout names each pruned learning, but the command asks only for counts: add that instruction to the Readout section (and the .claude/ copy) with a prose assertion. The live auto-run outcome itself is for functional verification, not this fix — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: docs/TRD/fix-cleanup-project-design-notes.md Expected, first bullet ('a pruned learning the readout names'); packages/core/commands/cleanup-project.md Readout section does not mention pruned learnings, and the Step 6 and Step 7 reports give only 'Entries removed: [X]'; implement.json functional_verification.runs is empty) | amendment — no objective recorded | None | [test-gap] Expected says the readout names each pruned learning, but the command asks only for counts: add that instruction to the Readout section (and the .claude/ copy) with a prose assertion. The live auto-run outcome itself is for functional verification, not this fix no longer holds |

## Task Grounding

### CDN-001
- **Touches:** `packages/core/commands/cleanup-project.md`, `.claude/commands/cleanup-project.md`, `packages/core/commands/cleanup-project-notes-prose.test.js`, `docs/reference/other-commands.md`, `docs/reference/README.md`, `docs/guides/PROCESS.md`, `CHANGELOG.md`
- **Reuse:** `packages/core/lib/claude-md-size.js`, run as `node .claude/lib/claude-md-size.js`: prints one line when `CLAUDE.md` is over the limit, nothing otherwise, and always exits 0; it exports `LIMIT_BYTES`, which a dry run can compare its estimate with. The `read`, `flat` and `slice` helpers at the top of `packages/core/commands/claude-md-growth-prose.test.js`. [ran]
- **Replaces:** Step 6's "Keep all non-learnings sections unchanged" (line 231) and the note "This command only affects CLAUDE.md, not constitution.md or stack.md" (line 393): keep the half about the governance files. [read]
- **Follow:** `update-project.md` Step 2 for how a command calls the size library. `wc -c` for bytes. Keep the added text short: this file is a prompt. `packages/full/commands/core` is a symlink to `packages/core/commands`, so no third copy exists. [read]
- **Careful:** (1) Do not relay the library's sentence: it tells the user to run the command they just ran. Use it only as yes or no, and say what still takes the space. If it cannot run, still give both sizes. (2) Shell variables do not last between tool calls, so each command in Step 6 must stand alone or be one block. (3) When moved rows come from a table, repeat that table's header and separator rows above them in the notes file; when every row moves, the header goes too, and when some stay, put the pointer after the table with a blank line between, or it renders as a row. (4) The existing notes file may have no final newline: write a blank line before appending. (5) Top of a new notes file: a title and one sentence saying paths are relative to the repository root; if an existing file lacks that sentence, put it above the first text appended. (6) On a later run the pointer from an earlier run is not a note and is not added twice. (7) `grep -vxFf <notes> -` handles blank lines, table rows and an empty notes file correctly with macOS `grep`, and took about 1.4 s on a 436 KB file. [ran] (8) Line numbers must come from the backup, not from a half-edited file. (9) Do not add a second question to Step 5, do not touch the autonomy block, and do not edit this repository's `CLAUDE.md`. (10) In the docs change only the `/cleanup-project` lines: `docs/reference/other-commands.md` line 587, `docs/reference/README.md` lines 100 and 146, `docs/guides/PROCESS.md` line 577. Copy the command to `.claude/` after the last edit. [read] (11) CI runs `lint-command-structure.js` on every command file (list numbering, stranded table rows, code fences) and `npx jest` does not cover it. [ran]

### AMEND-001

- **Touches:** `packages/core/commands/cleanup-project-notes-prose.test.js`, `packages/core/commands/cleanup-project.md`, `.claude/commands/cleanup-project.md`

### AMEND-002

- **Touches:** `packages/core/commands/cleanup-project-notes-prose.test.js`, `packages/core/commands/cleanup-project.md`, `.claude/commands/cleanup-project.md`

## Could Not Verify

State after the `/audit-build` of 2026-12-10, at commit dcccd275.

- **No `/cleanup-project` run with the new text is recorded.** The audit read the command and ran its Step 6 shell commands on a small sample; it did not start a model session. Still to be shown by functional verification, against the criteria derived from Expected: the size after an auto run, unchanged Commands and Rules, at most one pointer per place, both sizes in bytes, the dry run, an existing notes file, and the still-over readout.
- **Whether the model stops when a Step 6 check fails.** The checks themselves print the lost line, as the audit saw on the sample. Obeying "stop, leave `CLAUDE.md` unchanged and report it" is the model's part, and no functional criterion covers it, because Expected does not describe a failed copy.
- **The check of what is gone compares line text, not how often a line occurs.** A wrongly deleted line that also appears elsewhere in `CLAUDE.md` or in the notes file is not reported. Found in the end-of-run review and accepted: the shorter file is built by deleting exact line ranges.
- The interactive confirmation was read, not run: a headless session cannot answer it.
- The 449 KB file that prompted the report belongs to another repository and was not seen. The fixture is about 43 KB, so behaviour on a file too large to read in one go is argued from the line-range copying, not measured.
- Which text counts as a design note is the model's judgment. The fixture holds clear cases only.
- **No PRD was supplied to the audit,** so it did not check this TRD for requirements lost or added against its source. The source is the brief named at the top.
