# Brief: let /cleanup-project move design notes out of CLAUDE.md

(Command options are written as "the dry-run option", "the auto option" and so on, each meaning the option spelled with two leading dashes, because this brief must not carry a literal double-dash token.)

Claude Code loads CLAUDE.md into every session. Since PR #276, `/rebase-project` and `/update-project` warn when it is over 40960 bytes and tell the user to run `/cleanup-project`. That command prunes learning entries only, so a file that grew by a design or decision note per feature stays over the limit and the warning repeats. Wanted, kept small: `/cleanup-project` also recognises those notes and moves them, word for word, to a file under `docs/`.

## Steps
1. Scaffold a scratch project with `packages/core/scripts/scaffold-project.sh` (the plugin-dir option set to `packages/full`).
2. Give it a CLAUDE.md of about 43 KB: a Commands section, a Rules section, a "Key Components" table with 20 long rows (one per feature), a "Critical Design Decisions" section with 20 headed notes (one per feature), and a Learnings section holding three entries, two of them identical.
3. Run `/cleanup-project` with the auto option in a headless session there.
4. Compare the file with its backup, and run `node .claude/lib/claude-md-size.js`.

## Expected
1. **Recognise.** The analysis step also finds feature design and decision notes anywhere in CLAUDE.md: how one feature or component works, or why it was built that way. They may be table rows, headed sections or bullets. Rules and commands every session needs stay, and so does anything that is unclear.
2. **Propose.** The plan lists each note to move and the file under `docs/` it goes to.
3. **Move, never drop.** Moved text is kept word for word in `docs/`. At most a one-line pointer is left behind.
4. **Same flow as pruning.** The backup is made first. The dry-run option shows the moves and applies nothing. The interactive confirmation covers the moves along with the pruning, in the one question it asks today. The auto option applies the clear cases without asking and skips ambiguous ones, as it does for pruning.
5. **Readout.** It gives the size of CLAUDE.md before and after, in bytes. If the file is still over the 40960-byte limit, it says so plainly.

## Actual
Run on 2026-12-10 on main at d5fc46f6, with the steps above:
- The run removed one duplicate learning and nothing else. CLAUDE.md went from 43044 to 43003 bytes.
- The size check still printed: `CLAUDE.md is 43003 bytes, over 40 KB (40960 bytes). Claude Code loads it into every session; run /cleanup-project to prune it.`
- The readout said the size is nearly all in Key Components and Critical Design Decisions, "which this command doesn't edit", and sent the user to `/fold-prompt`. It gave sizes in characters, not bytes.

## Where
All in `packages/core/commands/cleanup-project.md`:
- **Line 111** (Step 3, "Categorize each learning entry"): the cause. Only learning entries are looked at. Add the recognition and the proposed moves here.
- **Line 231** (Step 6, "Keep all non-learnings sections unchanged"): forbids the move; must allow the planned moves and nothing more.
- **Line 162** (Step 4, dry run), **line 192** (Step 5, confirmation) and **line 258** (Step 7, auto): include the moves in what each shows or applies.
- **Line 39** (Readout): the sizes in bytes and the still-over-the-limit statement.
- **Line 393** (Notes, "This command only affects CLAUDE.md"): no longer true. Correct it, and the goals, expected output and examples where they contradict the new behaviour.

Also: the vendored copy `.claude/commands/cleanup-project.md` (byte-identical today; keep it so), the command's descriptions in `docs/reference/other-commands.md:587`, `docs/reference/README.md:146` and `docs/guides/PROCESS.md:577`, and `CHANGELOG.md` under Unreleased.

## Points to get right
- **Copy, do not retype.** The file that prompted this was 449 KB. Retyped text gets paraphrased or cut. Copy the original lines, confirm that every moved line is in the `docs/` file, and only then write the shorter CLAUDE.md. If that check fails, leave CLAUDE.md unchanged and report it.
- **Never overwrite.** If the `docs/` file exists, append to it.
- **A design note is moved, not pruned.** The "Obsolete" and "Outdated" removals, and the aggressive option's 30-day rule, stay limited to learning entries.
- **Pointers add up.** That file held a row or section for each of some 200 features, so a pointer for every note could keep it over the limit. Leave one pointer for each place notes were taken from, not one per note.
- **Table rows** need their table's header row repeated in the `docs/` file to stay readable.
- **Relative links** were written from the repository root and the text must not change, so say once at the top of the `docs/` file that paths are relative to the repository root.
- **The limit has one owner,** `packages/core/lib/claude-md-size.js`. The command should use that library for "is it still over", not repeat the number. Do not relay its sentence as the advice here: it would tell the user to run the command they just ran. If the library cannot run, still report the sizes.
- **On a dry run,** the size after is an estimate; say so.

## How to check
- **Fails now, cheap:** `grep -n "Keep all non-learnings sections unchanged" packages/core/commands/cleanup-project.md` prints line 231; after the change it prints nothing.
- **Prose test** (Jest, beside `packages/core/commands/claude-md-growth-prose.test.js`), failing before the change: Step 3 covers design and decision notes and names `docs/`; Steps 4, 5 and 7 each cover the moves; Step 6 confirms the copy before writing CLAUDE.md; the Readout section asks for before and after in bytes and for the still-over statement; the vendored copy is byte-identical.
- **Live run** in a fixture session, with the steps above and the auto option: CLAUDE.md ends at or under 40960 bytes; the Commands and Rules sections are unchanged; every line in the backup that is gone from CLAUDE.md is either in the `docs/` file word for word or a pruned learning the readout names; the readout gives both sizes in bytes.
- **Live dry run** on a fresh copy: the moves are listed, and CLAUDE.md and `docs/` are unchanged.
- **Live, still over:** with a CLAUDE.md whose Rules section alone is over 40960 bytes, the rules stay and the readout says the file is still over the limit.
- **Nothing else broke:** `npx jest` is green.

## Not wanted
- No change to the warning's limit or wording, or to the commands that show it.
- No new setting or option.
- No edit to any project's CLAUDE.md outside this command, this repository's own included.
- No splitting of the moved notes into topic files, and no rewriting of them.

## Open questions
- Which file under `docs/` receives the notes. Owner's call, default taken: one file, `docs/claude-md-notes.md`, created if absent.
- How many pointers to leave. Owner's call, default taken: one line for each section or table the notes came from, not one per note.

Decisions: notes go to `docs/claude-md-notes.md` (owner's call, default taken under auto, 2026-12-10). One pointer per section or table the notes came from (owner's call, default taken under auto, 2026-12-10). Ship path: checked, `.github/workflows/ci.yml` exists and references no repository secrets; nothing to decide.
