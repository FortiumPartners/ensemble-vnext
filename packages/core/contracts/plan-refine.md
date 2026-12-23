# `/plan`: closing open questions with `/refine-trd`

Read by `/plan` at medium weight only when open questions stand after `audit-trd`, by the zero rule
in `plan.md`. In order.

1. **Branch on `--implement` alone.** Do not ask `verification()` again: with a malformed row the
   count can read 0, and asking again would drop that question.

2. **Without `--implement`:** for every kind, the readout's NEXT names refine and how many
   questions remain, then continue; run nothing.

   ```
   NEXT: /refine-trd docs/TRD/<slug>.md — <n> open question(s) the audit could not resolve
   ```

3. **With `--implement`,** call it, at most once per audit and never a retry:

   ```
   Skill({ skill: "refine-trd", args: "docs/TRD/<slug>.md --auto --chained --source docs/plan/<slug>.investigation.md" })
   ```

   Append ` --publish` to `args` only when this run carried it. `Skill()` runs in this session, so
   control returns here in the same turn.

4. **Record refine's document, print its result, then count again.** When refine's last step is done
   (turns later, if its agents ran in the background), run its artifact section before counting (publish
   where on, record always, `--url` as that section says). Run all of this in one call, leaving out only
   what refine's own steps already ran:

   ```bash
   node .claude/lib/artifacts.js record --state-dir .trd-state/<slug> --kind trd --path docs/TRD/<slug>.md --command /refine-trd --url "<published URL or empty>"
   node .claude/lib/trd-parser.js docs/TRD/<slug>.md --refine-return
   node .claude/lib/trd-parser.js docs/TRD/<slug>.md
   ```

   The second command prints refine's result and the decisions it took for the owner. A later
   `--command /plan` record does not replace it. Then count with `plan.md`'s zero rule, on the
   third command's output. Zero: continue where `plan.md` left off.

5. **Otherwise end `COMMAND STUCK: /plan`**: the count is not zero, or cannot be read. End through
   `plan.md`'s "Output discipline" section. `Reason:` gives the contradiction or failure an open row
   records, in words, or names the questions still open. `Next:` is
   `/refine-trd docs/TRD/<slug>.md`, then `/implement-trd docs/TRD/<slug>.md`. Do not go on to Step 7:
   do not call `plan()`, so no state pointer is written.

   On the spec path, first run Step 6a's `render-objectives` and `check` (library calls, no model),
   so the TRD keeps its locked Objectives and `**Source spec**` header. When a sweep file was
   written, `Next:` is then
   `/refine-trd`, then Step 7's sweep order: `/sweep`, `/verify-build` on the sweep file, commit,
   `/implement-trd`. No swept criterion is dropped. With no sweep file (every criterion core),
   `Next:` stays the two commands above.

6. **In the sweep chain's fold-back,** a STUCK also says the swept fixes are uncommitted in the
   working tree, and names verifying and committing them ahead of `/refine-trd` and
   `/implement-trd`. Here too `render-objectives` and `check` run first, so a folded-back criterion
   is not left in neither file.

7. **When `/plan` prints its own readout after a refine,** DECISIONS opens with one line per
   `OWNER-CALL` row of the TRD's `## Decided Questions` table, on a `COMMAND STUCK` ending too:
   "Taken for you ({id}): {the decision in plain words}. Why: {reason}." Run
   `node .claude/lib/trd-parser.js docs/TRD/<slug>.md --owner-calls` just before writing it: it prints
   those lines. Shorten the wording, never the `Taken for you ({id}):` opening.
