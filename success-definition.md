# Functional Success Definition: fix-cleanup-project-design-notes

**Source**: .trd-state/fix-cleanup-project-design-notes/derive-source.md § Reproduction
**Source kind**: reproduction
**Derived**: 2026-12-11T03:23:52Z
**Criteria**: 11

Line numbers in `Cites` are lines of the source file above.

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | After an auto run (`/cleanup-project --auto`) on the Reproduction file, `CLAUDE.md` is at or under 40960 bytes. | § Expected, line 22: "`CLAUDE.md` ends at or under 40960 bytes"; check named in § Steps, line 8 | Text log holding `wc -c` of `CLAUDE.md` and of its backup after the run, plus the output of `node .claude/lib/claude-md-size.js` in that folder | [read] | locator |  |  |
| FS-2 | After the same auto run, the Commands and Rules sections of `CLAUDE.md` are unchanged. | § Expected, line 22: "the Commands and Rules sections are unchanged" | Text log of a diff of each of the two sections, backup against the result, with a printed identical/different line per section | [read] | locator |  |  |
| FS-3 | After the same auto run, every line of the backup that is gone from `CLAUDE.md` is either in `docs/claude-md-notes.md` word for word or is a pruned learning that the readout names. | § Expected, line 22: "every line in the backup that is gone from `CLAUDE.md` is either in `docs/claude-md-notes.md` word for word or a pruned learning the readout names" | Text log of a line-by-line comparison of backup, `CLAUDE.md` and `docs/claude-md-notes.md`, counting occurrences so a removed duplicate shows; it lists each gone line that is not in the notes file, paired with the readout text that names it | [read] | locator |  | O2 |
| FS-4 | After the same auto run, `CLAUDE.md` holds at most one pointer line for each of the two places notes came from (the "Key Components" table and the "Critical Design Decisions" section). | § Expected, line 22: "there is at most one pointer line for each of the two places notes came from"; the two places are in § Steps, line 6 | Text log listing, with line numbers, every line of the resulting `CLAUDE.md` that was not in the backup or that mentions `docs/claude-md-notes.md`, with a count per place | [read] | locator | 2 | O2 |
| FS-5 | The auto run's readout gives the size of `CLAUDE.md` before and after, both in bytes. | § Expected, line 22: "the readout gives both sizes in bytes"; contrast § Actual, line 16 (sizes were in characters) | The run's saved final message showing both figures in bytes, beside the `wc -c` figures for the backup and the result so the two can be matched | [read] | locator |  |  |
| FS-6 | After an auto run in a project where `docs/claude-md-notes.md` already exists, that file's earlier content is still there, unchanged, at the start of the file. | § Expected, line 23 | Text log of a byte comparison: a copy of the notes file saved before the run against the same number of leading bytes of the file after it, plus the file's size before and after | [read] | locator |  | O2 |
| FS-7 | A dry run (`/cleanup-project --dry-run`) on a fresh copy of the Reproduction file lists the moves it would make, with their destination. | § Expected, line 24: "the moves are listed with their destination" | The dry run's saved final message, showing the notes to be moved and the destination path `docs/claude-md-notes.md` | [read] | locator |  |  |
| FS-8 | The dry run leaves `CLAUDE.md` and `docs/` unchanged. | § Expected, line 24: "`CLAUDE.md` and `docs/` are unchanged" | Text log of checksums of `CLAUDE.md` and a listing with checksums of `docs/` (or its absence) before and after the dry run, plus `git status --porcelain -- CLAUDE.md docs` in the fixture repository | [read] | locator |  |  |
| FS-9 | The dry run calls the size after the cleanup an estimate. | § Expected, line 24: "the size after is called an estimate" | The dry run's saved final message, showing the size-after figure labelled as an estimate | [read] | locator |  |  |
| FS-10 | After an auto run on a `CLAUDE.md` whose Rules section alone is over 40960 bytes, the rules are still there. | § Expected, line 25: "the rules stay" | Text log of a diff of the Rules section, backup against the result, with its byte size (file built with `mk-claude-md.js <path> rules`) | [read] | locator |  |  |
| FS-11 | The readout of that run says `CLAUDE.md` is still over the limit and does not advise the user to run `/cleanup-project` again. | § Expected, line 25: "the readout says the file is still over the limit, without advising the user to run `/cleanup-project` again"; contrast § Actual, line 15 | The run's saved final message in full, with the still-over statement, plus a listing of every line in it that mentions `/cleanup-project` | [read] | locator |  |  |

## Notes

- **FS-4 is whole or nothing.** It covers two places and resolves `met` only when both hold at most one pointer line.
- **Part of must-pass objective O2 has no criterion.** O2 also says the copy is confirmed before
  the shorter `CLAUDE.md` is written, and that a failed check leaves `CLAUDE.md` unchanged and is
  reported. The source states no expected behaviour for a failed copy, so no row was written for
  it. FS-3, FS-4 and FS-6 prove the rest of O2; passing them does not show the failure path works.
