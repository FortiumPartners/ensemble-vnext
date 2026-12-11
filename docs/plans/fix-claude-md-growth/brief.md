# Brief: stop a project's CLAUDE.md growing without limit

(Command-line options are written as "the rebase option" and so on, each meaning the option spelled with two leading dashes, because this brief must not carry a literal double-dash token.)

Claude Code loads CLAUDE.md into every session, so its size is a cost on every turn. Forge, a project that uses Ensemble, reported that its CLAUDE.md grew from 11 KB in September 2026 to 449 KB in December: 213 of its 304 TRDs name the file, so each feature planned a row in it, the build wrote the row and the audit checked it. (Those figures are the reporter's; they were not re-measured here.) Three small changes are wanted: one authoring rule and the same warning in two commands.

## Steps
1. Search the TRD authoring text for any mention of CLAUDE.md: `grep -n CLAUDE.md packages/core/contracts/trd-authoring.md packages/core/commands/plan.md packages/core/commands/create-trd.md packages/core/workflows/create-trd.js`.
2. Scaffold a scratch project with `packages/core/scripts/scaffold-project.sh` (the plugin-dir option set to `packages/full`), then overwrite its CLAUDE.md with 460000 bytes.
3. Run the same script on it with the rebase option, once with the dry-run option and once without, and read the last line of standard output (`REBASE_RESULT <json>`), the only line `/rebase-project` reads.
4. Read Step 2 of `packages/core/commands/update-project.md`, which appends session learnings to CLAUDE.md.

## Expected
1. **Authoring rule.** Anyone writing a TRD, through `/create-trd` or `/plan` at any weight, is told: feature design and decision notes go in `docs/`; a TRD plans a CLAUDE.md change only for a rule or command every session needs.
2. **Rebase warning.** When the project's CLAUDE.md is over 40 KB, `/rebase-project` shows one warning giving the size and pointing at `/cleanup-project`. The script decides and words it; the command only relays it. It never blocks: exit code, file changes and version stamp are the same with and without it. At or below 40 KB, or with no CLAUDE.md, there is no warning.
3. **Update warning.** `/update-project` shows the same warning, under the same condition, after it has written CLAUDE.md.

## Actual
Measured 2026-12-10 on main at b0c703ed:
- Step 1 finds nothing in any of the four files.
- Step 3 exits 0 both times. The result's keys are `categories`, `mode`, `pluginVersion`, `preserveAll`, `settings`, `steps`, `totals`; nothing reports the size of CLAUDE.md.
- Step 4: the command writes the file and reports the learnings added, with no size check (read, not run).

## Where
- **Rule, contract:** `packages/core/contracts/trd-authoring.md:96` ("TRD Document Structure"), or beside it. `/create-trd`, and `/plan` at medium weight, both author through `packages/core/workflows/create-trd.js:129`, which tells the author to read this contract.
- **Rule, light path:** `packages/core/commands/plan.md:643` (section 5a, "Light TRD"). `/plan` at trivial and small weight writes the TRD itself and does not read the contract (`plan.md:626` says so), so a contract-only rule would miss it. Put the same short rule in 5a.
- **Rebase, script:** `packages/core/scripts/scaffold-project.sh:3101`, where `rebase_project` prints the result. Because the command pipes output through `tail -n 1`, the warning has to be a field in that JSON, present only when there is something to say, as `derivedSkills` is just above it. A line printed earlier would be discarded, and a line printed after would break the result. Include it on a dry run too: it only reads.
- **Rebase, command:** `packages/core/commands/rebase-project.md`, Step 1 (the list of result fields) and Step 3 (the readout's ISSUES bullet): relay the field's text as one ISSUES line.
- **Update, command:** `packages/core/commands/update-project.md:114` (Step 2, item 5, "Write updated CLAUDE.md"): run the check after the write and put its output, if any, in ISSUES.
- **One source for the limit and wording:** suggested, a small module in `packages/core/lib/` that prints the warning or nothing, linked from `packages/full/lib/` like its neighbours. Projects receive it as `.claude/lib/`, where `/update-project` can run it, and the script can run it from the plugin. The builder may choose another shape if both commands still share one limit and one wording.
- **Vendored copies:** this repository's own `.claude/` copies of the contract and the three commands are byte-identical to `packages/core/` today; keep them so, and add the new module there if one is made.

## How to check
Each of these fails, or has nothing to test, before the change:
- **Limit:** the check prints nothing at 40960 bytes, below it, and with no CLAUDE.md; at 40961 bytes it prints one line containing the size and `/cleanup-project`, and exits 0.
- **Rebase** (`packages/core/scripts/rebase-engine.test.sh`): the result carries the warning at 40961 bytes and not at 40960, on an apply and on a dry run. With the warning present the exit code is 0, CLAUDE.md's bytes are unchanged, the version stamp is `ok`, and `REBASE_RESULT` is still the last line of standard output.
- **Rule reaches both paths** (Jest, beside the other command text tests): the rule is in `trd-authoring.md`, the `create-trd` workflow's author prompt names that contract, and the rule is in section 5a of `plan.md`.
- **Commands relay it:** `rebase-project.md` names the result field in its readout step, and `update-project.md` runs the check after the write step.
- **Nothing else broke:** `npx jest` and `bats packages/core/scripts/rebase-engine.test.sh packages/core/scripts/scaffold-project.test.sh` are green.

## Not wanted
- No new check in `/audit-trd`.
- No automatic edit or trim of any project's CLAUDE.md.
- No setting for the limit or to turn the warning off.
- No warning from other commands or from the session-start refresh.

## Open questions
- What "40 KB" means exactly. Owner's call, default taken: 40960 bytes (40 x 1024), file size in bytes, with the warning only above it.

Decisions: 40 KB is 40960 bytes (owner's call, default taken under auto, 2026-12-10). Ship path: checked, `.github/workflows/ci.yml` exists and references no repository secrets; nothing to decide.
