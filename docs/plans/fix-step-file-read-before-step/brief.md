# Brief: Split commands sometimes run a step without reading its step file first

## Steps

1. Five commands are split into a core (`packages/core/commands/<name>.md`) and step files (`packages/core/contracts/<name>-*.md`, mirrored byte-for-byte in `.claude/contracts/`): `/implement-trd`, `/verify-build`, `/audit-build`, `/create-trd`, `/create-prd`. Each core holds a "## Step files" table (sections, file, read when) and a rule to open a file only when its step starts.
2. Run `/implement-trd` headless on a fixture TRD with no flags (the 4.17.20 before/after comparison did this 14 times on the after side; records ref `refs/ensemble/records/task-measure-the-prompt-size-reduction`, `report.md` section 9 follow-up 2, and `results.json`, per-run `stepReads`).
3. List the contracts/ files the lead read, in order, from the lead's session transcript, and compare against the step files the run's flags pull in.

## Expected

Every step file the run's flags pull in is read before that step's first action. For a plain `/implement-trd` run (no flags, beads off, not chained) that is 14 files: `implement-trd-1-preflight`, `-2-state-check`, `-6-state`, `-3-parse`, `-3-delegation`, `-3-derive`, `-3-environment`, `-4-phase-loop`, `-5-checkpoint`, `-10-stuck-errors`, `-7-review-audit`, `-8-verify-intro`, `-8-verify`, `-9-completion`.

## Actual

3 of 14 after-side runs skipped a default-path step file while still running the step (from memory of the old monolithic text): `implement-trd-8-verify.md` in runs new-2 and fx-new-4 (verification ran and was satisfied; fx-new-4 also skipped `implement-trd-8-verify-intro.md`), and `implement-trd-5-checkpoint.md` in fx-new-1 (the checkpoint commit was still made). Outcomes were correct, so nothing failed visibly, but the step ran on text the model remembered rather than the text on disk.

Cause, read from the code: the core says "only when its step first starts" and "do not act on a step from memory", but nothing marks where a step starts. The hand-offs between steps live in the step files and name a step number, never the file to open:

- `packages/core/contracts/implement-trd-4-phase-loop.md:257`: "proceed to Step 5"
- `packages/core/contracts/implement-trd-7-review-audit.md:97`: "Then go to Step 8 whatever the last RETURN says" (and lines 17-18, "then Step 7 ... then Step 8")
- `packages/core/contracts/implement-trd-8-verify-intro.md:46`: "Running order: §8.1 ... → §8.4" with no instruction to open `implement-trd-8-verify.md`, which holds §8.1 to §8.5
- `packages/core/commands/implement-trd.md:153`: "then Step 4"

A model that already "knows" Step 8 from older text has no prompt at the boundary to open the file. None of the five cores contains a read-now instruction at a step boundary (`grep -c 'before anything else in this step'` returns 0 for all five).

## Where

- `packages/core/commands/implement-trd.md:94-131`: "## Step files" rules 1-4 and the index table. Add the boundary rule here, and make the index say each step begins with its Read.
- Step hand-offs that must name the next step's file(s): `packages/core/contracts/implement-trd-4-phase-loop.md:257`, `implement-trd-7-review-audit.md:17-18,97`, `implement-trd-8-verify-intro.md:46` (and every other "go to / proceed to / then Step N" in `packages/core/contracts/implement-trd-*.md`).
- The other four cores' step indexes: `packages/core/commands/verify-build.md:79-84`, `audit-build.md:89-97`, `create-trd.md:51-52` (and the in-prose citations at 30, 141), `create-prd.md:42-44` (and 145, 165, 184, 209), with the hand-offs in their step files under `packages/core/contracts/`.
- Mirror every edit into `.claude/commands/` and `.claude/contracts/` (the existing mirror check in `packages/core/commands/implement-trd-split.test.js` fails otherwise).
- New test beside the existing split tests (`packages/core/commands/implement-trd-split.test.js`, `verify-build-split.test.js`, `audit-build-split.test.js`), using `test/helpers/command-text.js` (`stepIndex`, `commandFiles`) to walk every command whose core has a "## Step files" section.
- Proof tooling: no transcript extractor for step-file reads exists in the repo (the 4.17.20 measurement's lived in a scratchpad). The fixture runs use the `fixtures` environment of `.claude/rules/verification.md` (slots via `packages/core/scripts/scaffold-project.sh`, pattern `test/smoke/lib/project.sh`, at most 4 at once).

The wanted change, in outline (the session building it decides the exact wording):

1. Each core's step-file rules gain: at the start of every step, before any other action in that step, Read that step's file(s) with the Read tool, even if the step seems familiar; a step that starts with its file unread in this run is acting from memory, which rule 1 forbids.
2. Every hand-off in a step file that sends the run to another step names the file to open, in the form "Step N: read `.claude/contracts/<file>.md` now, before anything else in this step" (or equivalent wording, kept consistent across all five commands).
3. A test fails when (a) a core with a "## Step files" section lacks the boundary rule, or (b) a hand-off to another step in a core or step file ("go to / proceed to / continue to / then Step N", or a running-order line that crosses into another file's sections) does not name, within that sentence, a file the index lists for Step N. Each check takes a root so its failure can be shown on a temporary copy, as the existing split tests do.
4. A small extractor (for example under `test/smoke/`) that reads a lead transcript and prints the contracts/ files read, in order, with the tool used (Read or a shell `cat`), plus a check that each default-path file is read before its step's marker action.

## How to check

1. **Test, before and after.** The new test fails on the current tree (no core has the boundary rule; `implement-trd-7-review-audit.md:97` and `implement-trd-4-phase-loop.md:257` hand off without naming a file) and passes after the fix. The existing split tests and the full Jest battery stay green.
2. **Live proof, after only.** At least 3 headless fixture runs of plain `/implement-trd` (no flags) on a small fixture TRD in separate fixture slots, run as the `fixtures` row of `.claude/rules/verification.md` gives it (headless `claude` in print mode with the plugin dir `packages/full`, project setting sources and bypass-permissions mode; the `smoke_claude` helper in `test/smoke/lib/project.sh`). For each run, from the lead's transcript: all 14 default-path files above are read, and each is read before its step's marker action:
   - `-5-checkpoint` before the first phase checkpoint `git commit`;
   - `-7-review-audit` before the `/audit-build` Skill call;
   - `-8-verify-intro` and `-8-verify` before the `verify-functional` Workflow call;
   - `-9-completion` before the COMMAND COMPLETE banner;
   - `-4-phase-loop` before the first `implement-phase` Workflow call;
   - the Step 1-3 files before `-4-phase-loop`'s first read.
     Pass: 0 missing and 0 out-of-order reads across all runs. Record the run transcripts' paths and the extractor output in the feature's evidence.

## Open questions

- Owner's call, default taken: what counts as "a read" in the live proof. The core's rule 1 says Read tool only, yet 4.17.20 runs also opened step files with shell `cat` (the "bash:" entries in `results.json`). Default: a Read-tool read or a whole-file `cat` both count as read for pass/fail, as the 4.17.20 measurement counted them; `cat` reads are listed separately in the evidence and noted in ISSUES, not failed.
- Owner's call, default taken: the live proof covers `/implement-trd` only, as the report asked. The other four commands get the instruction change and the static test, no live runs.
- Not in scope: reducing the bytes read (report follow-up 1) or the double reads inside a run (follow-up 5).

Decisions: what counts as a read in the live proof: a Read-tool read or a whole-file shell cat, with cat reads listed separately (owner's call, default taken under unattended planning, 2026-12-21).
Decisions: live proof scope: /implement-trd only, at least 3 runs; the other four commands get the instruction change and the static test (owner's call, default taken, 2026-12-21).
Decisions: ship path: CLAUDE.md "Shipped" names `.github/workflows/ci.yml` on the push to `main`; the file exists, references no secrets, and this fix touches no migrations. No owner action needed (checked 2026-12-21).
