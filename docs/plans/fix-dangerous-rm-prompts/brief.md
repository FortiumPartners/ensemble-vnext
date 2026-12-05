# Brief: Ensemble's scratch-folder cleanup trips Claude Code's dangerous-removal prompt and fails unattended steps

Reported by the Forge product's PM (customer), triaged and accepted by the Ensemble PM: Claude Code's
built-in dangerous-removal safety check asks a person even in bypass-permissions mode, and refuses on
its own after about two minutes, which fails the step. Over 14 days Forge sessions raised 129
permission dialogs; 91 of them (71%) were this check, all from scratch-folder cleanup:

- 51 from an `rm` in the same command as a heredoc (`python3 - <<EOF`) or quoting Claude Code cannot parse;
- 24 from `rm` inside a `bash -c` script (traced: 2026-12-05 05:42 UTC, account dart, implement-phase
  workflow wf_c04b41ac-65e, `rm -rf <literal scratch path>; mkdir -p ...; git init ...` run through
  `bash -c`, refused 114 s later);
- 15 from a variable or glob target (`rm -f $F/*`, `rm -rf $D` where `$D` is built from other variables).

## Steps

1. `grep -nE 'rm -rf "\$WORK" &&' packages/core/commands/audit-docs.md` prints line 49:
   `rm -rf "$WORK" && mkdir -p "$WORK"` inside one bash block that also builds `WORK` from
   `RUN_DATE` and `RUN_ID`. That is the variable-built-from-variables shape, chained with `&&`. The
   finish step at line 205 says `rm -rf "$WORK"` again, unguarded.
2. `packages/core/workflows/verify-functional.js:683-687` (the lane-resource note given to each
   Exercise agent) tells the agent it "MUST tear it down again before you return" and says nothing
   about how. For the fixture-slot resource the owner's `.claude/rules/verification.md` §1a gives
   the destroy step as "`rm -rf` that slot folder", so the agent writes the removal itself, in
   whatever shape it likes.
3. The per-task delegation prompt that `/implement-trd` assembles
   (`packages/core/commands/implement-trd.md` §3.5, "Assemble each task's delegation prompt", line
   657) and the implementer agents (`packages/full/agents-lib/*.md`) contain no instruction on how
   to remove a scratch folder. `grep -nE "\brm\b|scratch|mktemp" packages/full/agents-lib/*.md`
   prints nothing. Implementers that build a scratch git repository for a check (the traced case)
   therefore improvise `bash -c "rm -rf ...; mkdir -p ...; git init ..."`.
4. `/sweep` (`packages/core/workflows/sweep.js`) and the verification Debug stage
   (`verify-functional.js`) dispatch agents with the same gap.
5. A rule already exists, but only for the design commands: `packages/core/contracts/design-commands.md:165`
   ("No `rm`... A wildcard `rm` raises Claude Code's dangerous-rm prompt, which hangs an unattended run"),
   repeated at `create-design.js:516`, `audit-design.js:293` and `refine-design.md:180`. Nothing
   enforces it, and nothing outside the design commands carries it.

Probed fact that narrows the report: **no workflow script under `packages/core/workflows/` calls
`sh()` or runs a shell today**. `grep -nE "\bsh\(|bash -c|\brm -" packages/core/workflows/*.js`
(excluding tests) finds only prompt text, and `implement-phase.js` states "This script opens no
file and runs no shell". The traced `bash -c` removal inside implement-phase was therefore issued by
an agent the workflow dispatched (an implementer's own Bash call), not by the script. The lint below
still covers the scripts, including the prompt text they carry, so neither a future `sh()` call nor
a prompt that shows the bad shape can land.

## Expected

Every scratch or fixture-slot cleanup that Ensemble runs, or tells an agent to run, has the one
shape Claude Code's check accepts without a dialog:

- `rm -rf "${d:?}"` (a variable guarded with `:?`) or `rm -rf <literal path>`;
- as a command on its own: not inside `bash -c`, not chained with `;` or `&&` to other work, never
  in the same command as a heredoc;
- no glob target (`*`, `?`, `[...]`).

Where an agent writes the command, its prompt carries one plain sentence stating that shape (for
example: "To remove a scratch folder, run `rm -rf "${d:?}"` or `rm -rf <literal path>` as a command
by itself: never inside `bash -c`, never in the same command as a heredoc or other commands, never
on a glob."). Better still, where a folder is only scratch, the prompt says to make it with
`mktemp -d` in the scratchpad and leave it, as the design contract already does.

A deterministic test fails when a workflow script under `packages/core/workflows/` (code or prompt
text) contains `rm` inside `bash -c`, `rm` on the same line or command as a heredoc (`<<`), or
`rm` on a glob target. Behaviour of every command and workflow is otherwise unchanged.

## Actual

Cleanup appears in the shapes above. Unattended runs stop on "dangerous removal" dialogs that time
out after about two minutes and fail the step (114 s in the traced case); 91 of 129 dialogs in 14
days of Forge sessions.

## Where

Change sites (each probed; the fix session confirms none was missed with
`grep -rnE "\brm\b" packages/core packages/full/agents-lib packages/skills/verify-*`):

1. `packages/core/commands/audit-docs.md:49`: split the block so the removal is its own command,
   `rm -rf "${WORK:?}"`, then `mkdir -p "$WORK"` as the next command (or make the work folder
   unique with `mktemp -d` and drop the removal). Same at line 205, the finish step.
2. `packages/core/workflows/verify-functional.js:683-687` (lane-resource note): add the shape
   sentence to the teardown instruction.
3. `packages/core/workflows/verify-functional.js`, the Debug-stage prompt (around line 1257, which
   already has the agent make temp folders with `mktemp -d`): add "leave temp folders; do not
   remove them" or the shape sentence.
4. `packages/core/commands/implement-trd.md` §3.5 (line 657): add the shape sentence to the
   delegation prompt every implementer receives (the traced case).
5. `packages/core/workflows/sweep.js`: add the shape sentence to the fixer prompt.
6. `packages/full/agents-lib/` implementer, `verify-app` and `app-debugger` agents: one sentence
   each, or one shared place they all read, so ad hoc use is covered too.
7. `packages/core/contracts/design-commands.md:165` and the three copies at `create-design.js:516`,
   `audit-design.js:293`, `refine-design.md:180`: keep, and widen to name `bash -c` and heredocs.
8. New test, e.g. `packages/core/workflows/rm-shape.test.js` (Jest, the repo's runner), reading
   every non-test `.js` under `packages/core/workflows/` and failing on the three shapes; and, if
   cheap, the same check over `packages/core/commands/*.md` bash blocks.
9. The vendored copies under `.claude/` (refreshed the usual way) so this repository's own runs
   pick the change up.

Out of reach of an autonomous run: `.claude/rules/verification.md` §1a (owner-governed) words the
fixture-slot destroy step as "`rm -rf` that slot folder". The lane-note sentence (site 2) covers
how the agent runs it; see Decisions. The shipped template,
`packages/core/templates/claude-directory/rules/verification.md`, has no such row and needs no change.

Shell scripts (`packages/core/scripts/*.sh`, test scripts) are out of scope: an agent runs them
as one command (`bash scaffold-project.sh ...`), so Claude Code never sees the `rm` inside them.

## How to check

1. Before the fix: `grep -nE 'rm -rf "\$WORK" &&' packages/core/commands/audit-docs.md` prints line
   49; after, it prints nothing.
2. The new lint test fails before the fix if run against a seeded bad case (the test carries its own
   fixtures: `bash -c "rm -rf x; mkdir x"`, `rm -rf "$d" <<EOF` and `rm -f $F/*` each flagged,
   `rm -rf "${d:?}"` alone not flagged), and passes on the fixed tree: `npx jest packages/core/workflows/rm-shape.test.js`.
3. `grep -c ':?}' packages/core/commands/implement-trd.md packages/core/workflows/sweep.js packages/core/workflows/verify-functional.js`
   prints 0 for each file today; after the fix each is at least 1 (the shape sentence at Where 2 to 5).
4. Full battery unchanged: `npx jest`, `bats` suites and `pytest packages/router/tests` green as on `main`.
5. Waiting on the owner: whether the dialogs actually stop. That needs Forge's dialog count over a
   period after this ships (the PM's measurement, 91 of 129 over 14 days as the baseline); it cannot
   be run from this repository.

## Open questions

- The report calls the traced removal "an sh() call" in the implement-phase workflow. No Ensemble
  workflow has an `sh()` helper (probed above). **Owner's call, default taken:** treat it as an
  agent's own Bash call inside a dispatched task, fixed by the prompt sentence (Where 4 and 6), with
  the lint guarding the scripts against a future `sh()` regression.
- `.claude/rules/verification.md` §1a destroy wording. **Owner's call, default taken:** leave the
  owner-governed file alone; the lane-note sentence governs the shape. The owner may reword the
  cell with `/verification-setup` to "destroy: `rm -rf "${slot:?}"` as its own command".
- Whether the dialogs stop is measurable only by Forge (How to check 5). **Owner check, waiting on
  the owner.**

Decisions: sh() wording in the report: treated as an agent Bash call inside a dispatched task (owner's call, default taken under auto, 2026-12-04).
Decisions: verification.md fixture-slot destroy cell: left unchanged; the lane note states the shape (owner's call, default taken under auto, 2026-12-04).
Decisions: dialog-count confirmation after ship: owner check, waiting on the owner (Forge PM's measurement) (owner's call, default taken under auto, 2026-12-04).
