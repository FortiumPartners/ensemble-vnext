# Brief: shrink what Ensemble loads into every session and every prompt

(Command-line options are written as "the implement option" and so on, each meaning the option spelled with two leading dashes, because this brief must not carry a literal double-dash token.)

Three framework rule files load into every session, and `docs/TRD/context-model-hygiene.md` (objective O4) records that every subagent loads them too. The router hook adds a long hint to every prompt that is not a slash command. Both cost context window on every turn. Keep in them only what every session needs, move the rest to where it is read on demand, and add a test that stops them growing back.

**What the original request did not know.** An earlier change (FIX-004 of `docs/TRD/context-model-hygiene.md`, 2026-09-29) already moved the long history into `docs/rules-history/`. Some rationale and measurements remain, but much of what is left is real rules, about 7 KB of it needed only at one step of a command. Moving history alone will not reach the target. Those rules cannot go to `docs/rules-history/` either: that folder does not exist in projects that use Ensemble. They need a file that ships.

## Steps
1. Measure the rules: `wc -c .claude/rules/command-status.md .claude/rules/autonomy.md .claude/rules/async-discipline.md`. The templates in `packages/core/templates/claude-directory/rules/` are byte-identical.
2. Measure the hint: import `packages/router/hooks/router.py` in Python and print the UTF-8 byte length of `FRAMEWORK_HINT` and `IN_FLIGHT_HINT`.
3. Send the hook an ordinary prompt from this repository, as JSON on standard input, and measure the `additionalContext` it returns.
4. Read the current ceilings in `test/integration/tests/runtime-integrity.test.sh:603`.

## Expected
1. **Rules:** the three files total at most 12,000 bytes, about 20 KB less than now, with no rule's meaning changed and none dropped.
2. **Hint:** `FRAMEWORK_HINT` is at most 900 bytes, and with `IN_FLIGHT_HINT` at most 1,400 bytes, about 3 KB less than now.
3. **Rules needed only at one step** (sending run records, publishing artifacts, notification setup) live in a shipped file that commands read at that step. The always-loaded rule keeps a one-line obligation and a pointer.
4. **History, measurements and recipes** live in `docs/rules-history/<rule>.md`, linked from each rule.
5. **A size test** fails if the three rules or the hint pass those budgets, in both the template and vendored copies.

## Actual
Measured 2026-12-21 on main at 2b58ee6e:
- `command-status.md` 14,820 bytes, `autonomy.md` 9,143, `async-discipline.md` 7,768: 31,731 in total.
- `FRAMEWORK_HINT` 3,744 bytes and `IN_FLIGHT_HINT` 743: 4,487 together. Step 3 returned 4,545 bytes, including the marker line.
- In `command-status.md`, the sections "Notification on completion", "Run records go to the records ref" and "Artifact links" are about 7,000 characters together.
- A size test exists, but its ceilings (17,000 bytes for the two discipline files together, 15,000 for `command-status.md`) allow today's sizes, and it passes. Nothing limits the hint's size.

## Where
- **Rules:** `packages/core/templates/claude-directory/rules/command-status.md:1`, `autonomy.md:1` and `async-discipline.md:1` beside it, and the same three files in `.claude/rules/`.
- **Hint:** `packages/router/hooks/router.py:55` (`IN_FLIGHT_HINT`) and `packages/router/hooks/router.py:69` (`FRAMEWORK_HINT`). The request named lines 210 to 240; that is `should_skip`, which decides when the hint is left out and does not need to change. `.claude/hooks/router.py` is a byte-identical copy; `packages/full/hooks/router.py` is a link.
- **Size test:** `test/integration/tests/runtime-integrity.test.sh:603`. Tighten this one; do not add a rival. `packages/core/commands/refine-design-prose.test.js:127` reads the two-file ceiling out of that script with a pattern, so change both together. The hint's budget fits in `packages/router/tests/test_router.py`.
- **On-demand rules:** suggested, a new file in `packages/core/contracts/`. `copy_contracts` (`packages/core/scripts/scaffold-project.sh:478`) already copies every contract there into a project's `.claude/contracts/`, on install and refresh. Add the copy in this repository's `.claude/contracts/` too.
- **History:** `docs/rules-history/{command-status,autonomy,async-discipline}.md`. They already hold the full pre-September text, so check before adding anything twice.
- **Description of the hint:** `docs/reference/hooks.md:170` says it has seven bullets; update it.

## Constraints
- **No rule changes meaning.** If the text cannot fit a budget without losing a rule, keep the rule, raise that budget and state the reason beside it. The September change settled this: "no rule is deleted" outranks a size target.
- **The Stop judge must still match.** `packages/core/hooks/prompts/discipline-stop.source.md` enforces `async-discipline.md` and `autonomy.md`. The expected result is that it does not change at all; after trimming, compare each of its allow and block cases with the rules.
- **One sentence is read by code.** `packages/core/lib/ship-sequencer.js` looks in `autonomy.md` for "A step listed in `.claude/rules/ship.md` is the owner's standing authorization for that act." Without it `/ship-build` refuses every outward step. Keep it word for word.
- **Commands cite sections by name.** Before moving a section, search for its heading. "Run records go to the records ref" is cited in `sweep.md`, `plan.md`, `verify-build.md`, `task.md` and `implement-trd.md`; "Artifact links" in `audit-build.md`, `audit-docs.md` and `design-commands.md`, and the rule file is named for it in `create-prd.md`, `refine-prd.md`, `create-trd.md`, `refine-trd.md`, `plan.md` and `verify-build.md`; "Path A" and "Path B" in `verify-build.md` and `plan.md`; "Orchestration pattern" in `implement-trd.md` and `docs/reference/hooks.md`; "Write for someone who was not in the session" in `CLAUDE.md`. That list came from one search and may not be complete. Repoint each citation, or keep the heading.
- **A pointer must be followed.** Every command that sends run records or publishes must name the new file at that step, or carry the instruction itself, so moving the text does not lose the behaviour.
- **Tests pin some of the wording:** `verify-command-surface.test.js` (lines 464, 477, 1205, 2318), `records-ref-writers-prose.test.js:105`, `refine-design-prose.test.js:109`, `runtime-integrity.test.sh:591`, `notify-on-complete.test.sh` and `test_router.py` (lines 1005, 1180, 1450). Where a rule moves, point its assertion at the new file. Do not delete the assertion.
- **The hint still does its job.** It names the entry commands (`/plan`, `/sweep`, `/amend`, `/task`, `/ship-build` and the new-feature pipeline), points at `.claude/rules/`, and keeps a short form of "say it plainly", which `CLAUDE.md` says it carries on every turn. The in-flight text still says an issue in the current feature's path is an amendment, not a new plan.
- **Copies stay in sync.** Byte identity of templates and vendored rules is checked by `notify-on-complete.test.sh`, `runtime-integrity.test.sh` and the Jest tests above. The CI job named "Structure and generated-artifact drift" checks rule structure and the generated hook files, not that identity. Run both.
- **A parallel plan edits the same commands.** `prompt-size-reduction`, planned the same day, splits `implement-trd`, `verify-build`, `create-trd`, `audit-build` and `create-prd` into smaller files and leaves the rules and the hint to this change. Keep edits to those commands to the citations; whichever merges second repoints them again.
- **Out of scope:** `constitution.md`, `stack.md` and `verification.md` (owner-governed), and the other rules files, command files and agent descriptions, beyond repointing a citation.

## How to check
- **Budgets, failing today:** `cat .claude/rules/command-status.md .claude/rules/autonomy.md .claude/rules/async-discipline.md | wc -c` prints 31731 and must print 12000 or less, or the raised budget with its stated reason. The same holds for the templates. `FRAMEWORK_HINT` is 3,744 bytes and must be 900 or less; with `IN_FLIGHT_HINT` it is 4,487 and must be 1,400 or less.
- **The size test works:** it passes on the finished tree, and fails when any one of the rules or the hint is padded past its budget (a temporary change, not committed).
- **No rule lost:** the build records a table listing every rule in the three old files and where it lives now (kept, or moved to which file). A reviewer who did not do the trimming checks it against commit 2b58ee6e.
- **Judge unchanged:** `git diff` shows no change to `discipline-stop.source.md` or `discipline-stop.prompt.md`. If a change proves necessary, re-score it with `test/discipline-corpus/replay/`.
- **It ships:** a project scaffolded into a temporary folder, and an older one refreshed, both have the new on-demand file, and every path the rules point at exists there.
- **Nothing else broke:** `npx jest`, `pytest packages/router/tests`, `packages/core/scripts/check-test-suites.sh`, `packages/core/scripts/lint-command-structure.js` over the rules, contracts and commands, and `generate-hooks-artifacts.sh` with its check option all pass.

## Open questions
- **Exact budgets.** Owner's call, default taken: 12,000 bytes for the three rules, 900 for the hint, 1,400 for the hint with the in-flight text. These come from the request's "about 20 KB" and "about 3 KB".
- **Where rules needed only at one step go.** Owner's call, default taken: a shipped contract file, not `docs/rules-history/` as the request said, because projects using Ensemble do not have that folder.
- **Whether 12,000 bytes is reachable with every rule kept.** Not proven; no trimmed draft was written. If it is not, the first constraint decides.

Decisions: budgets are 12,000, 900 and 1,400 bytes (owner's call, default taken under auto, 2026-12-21). Rules needed only at one step move to a shipped contract file (owner's call, default taken under auto, 2026-12-21). Ship path: checked, `.github/workflows/ci.yml` exists and references no repository secrets, and no migrations are involved; nothing to decide.
