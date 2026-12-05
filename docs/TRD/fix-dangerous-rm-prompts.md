# TRD: fix-dangerous-rm-prompts

**Source PRD**: None — defect reported by the Forge PM from 14 days of session permission logs (owner's instruction, 2026-12-04)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | No removal command that Ensemble itself runs (a command file's fenced shell block) has a shape Claude Code's dangerous-removal check stops on: `rm` chained with `&&`/`;` to other work, inside `bash -c`, in the same command as a heredoc, or on a glob or unguarded built-up variable | the reproduction below; your instruction, 2026-12-04 | yes |
| O2 | Every prompt that sends an agent to do work where it may make or remove a scratch or fixture folder (verification Exercise lane note, verification Debug stage, /implement-trd per-task delegation, /sweep fixer, the six implementer/verify/debug agents, the design commands) carries the one plain shape sentence, so an agent's own Bash call does not trip the check | the reproduction below; your instruction, 2026-12-04 | yes |
| O3 | A deterministic Jest test fails when a workflow script under `packages/core/workflows/` contains `rm` inside `bash -c`, `rm` on the same line as a heredoc, or `rm` on a glob target; and when a fenced bash block in `packages/core/commands/*.md` contains any of those (heredoc anywhere in the same block), an `rm` chained with `&&` or `;`, or an `rm` on an unguarded `"$VAR"` target | your instruction, 2026-12-04 | yes |
| O4 | Every other behaviour of every command and workflow is unchanged, and this repository's own vendored `.claude/` copies carry the change | your instruction, 2026-12-04 | |

## Reproduction

### Steps
1. Over 14 days Forge sessions raised 129 permission dialogs; 91 (71%) were Claude Code's built-in dangerous-removal check, which asks a person even in bypass-permissions mode and refuses on its own after about two minutes, failing the step. All 91 came from scratch-folder cleanup: 51 from `rm` in the same command as a heredoc or unparseable quoting, 24 from `rm` inside `bash -c` (traced: an implementer task's own Bash call `bash -c "rm -rf <scratch>; mkdir -p ...; git init ..."`, refused 114 s later), 15 from a glob or built-up variable target (`rm -f $F/*`, `rm -rf $D`). [reported, not reproduced here]
2. `grep -nE 'rm -rf "\$WORK" &&' packages/core/commands/audit-docs.md` printed, before this fix, line 49: `rm -rf "$WORK" && mkdir -p "$WORK"`, in one block that builds WORK from RUN_DATE and RUN_ID (line 49 now reads `WORK="$(mktemp -d ...)"`). Line 205 (finish step; line 212 after the fix) told the run to `rm -rf "$WORK"` unguarded. [ran] Nothing ties any of the 91 dialogs to this block; it is the one removal Ensemble runs itself, so it is fixed as a cleanup of the same shape, not as a demonstrated cause.
3. `grep -c ':?}' packages/core/commands/implement-trd.md packages/core/workflows/sweep.js packages/core/workflows/verify-functional.js` printed 0 for each before this fix: none of the prompts that dispatch implementers, fixers, exercisers or the debugger says how to remove a folder. The verification lane note (verify-functional.js:681-690, teardown wording at 686) said the agent "MUST tear it down" and nothing about how. [ran]

### Actual
Ensemble's own audit-docs setup block, and agents following prompts with no removal guidance, issue removal commands in shapes the check stops on; unattended steps fail after ~2 minutes.

### Expected
Every removal Ensemble runs or tells an agent to run is `rm -rf "${d:?}"` or `rm -rf <literal path>`, as a command by itself (not in `bash -c`, not chained, never with a heredoc), never on a glob; where a folder is only scratch, it is made with `mktemp -d` and left. A test holds the line.

Root cause: [inferred] — the shapes in the dialog log match Claude Code's dangerous-removal heuristics; the dialog itself cannot be raised from this machine (it happens in Forge's sessions). The missing guidance and the audit-docs shapes are [ran].

## Decision

One shape sentence, used word for word everywhere an agent writes the command:

> To remove a scratch folder, run `rm -rf <literal path>` (or `rm -rf "${d:?}"`) as a command by itself: never inside `bash -c`, never in the same command as a heredoc or other commands, never on a glob. Where a folder is only scratch, make it with `mktemp -d` and leave it.

It leads with the literal path because shell variables do not carry from one Bash call to the next; the `${d:?}` form is kept for a variable set inside the one removal command (reviewer finding). Inside a JavaScript template literal write `\${d:?}` so the text reaches the agent as `${d:?}`, not as an interpolation.

- **audit-docs**: make the work folder unique with `mktemp -d` instead of removing and recreating it: `mkdir -p .trd-state/_docs-audit/work` then `WORK="$(mktemp -d ".trd-state/_docs-audit/work/${RUN_ID}.XXXXXX")"` then `echo "$WORK"`, with a line telling the run to use that printed literal path wherever later steps say `$WORK` (the random suffix cannot be rebuilt in a later Bash call — reviewer finding). A fresh folder can hold no earlier run's results, which is the only reason the `rm` existed. The finish step removes it with `rm -rf <the literal work path>` as a command by itself. Rejected: splitting the `rm` onto its own line in the same block — the block is still one Bash call that builds the target from other variables, the 15-case shape.
- **/implement-trd**: the sentence goes into the delegation contract `packages/core/contracts/task-delegation.md` as a fixed `<scratch_folders>` element of the per-task prompt (that contract is the prompt's complete text; §3.5 fills placeholders and does not restate content), and §3.5 gets one bullet saying `<scratch_folders>` is emitted verbatim in every task prompt, quoting the shape.
- **Agents**: each of the six agents (four implementers, verify-app, app-debugger) gets a short `## Scratch folders` section holding the sentence, placed immediately before its `## Context Awareness` heading. `.claude/agents/` copies carry generated skill sections, so the same section is inserted there by hand rather than copied over.
- **verify-functional Debug stage**: it already makes temp folders with `mktemp -d`; add "leave the temp folder; do not remove it" plus the sentence.
- **Design commands**: keep the existing "No `rm`" rule and its phrases (the existing `design-no-rm-prose.test.js` asserts them) and add the reason, worded as "not even" rather than a second rule: an `rm` inside `bash -c` or in the same command as a heredoc raises the same prompt.
- **Vendored copies**: copy each changed file from `packages/core/` to the same path under `.claude/` (`packages/full/workflows` is a symlink to `packages/core/workflows`, so it needs nothing).
- size: 15 source files touched plus their `.claude/` copies (audit-docs.md, implement-trd.md, task-delegation.md, verify-functional.js, sweep.js, design-commands.md, create-design.js, audit-design.js, refine-design.md, six agents-lib agents) and one new test.
- the description asks for the same check over `packages/core/commands/*.md` bash blocks beyond the change; kept - it is the only guard on the one removal Ensemble runs itself (audit-docs), and costs a few lines in the same test.
- predecessor: none recent on these files (last was #237, 2026-12-02, an unrelated setup-check fix). The design commands' rule (issue 151, `design-no-rm-prose.test.js`) is reused, not rebuilt.
- not absorbed: `rebase-project.md:161` quotes `rm -rf .claude/skills && mv ...` as a retired procedure in prose, not a command anyone runs.
- not absorbed: `.claude/rules/verification.md` §1a fixture-slot destroy cell ("rm -rf that slot folder") — owner-governed; the lane-note sentence governs the shape (owner's ruling, 2026-12-04).

## Non-Goals
- No edit to `.claude/rules/verification.md` or the shipped verification.md template.
- No edit to shell scripts (`packages/core/scripts/*.sh`, test scripts) or libraries in `packages/core/lib/` (their `git rm` calls are not filesystem removals).
- No change to what any command or workflow does other than the removal wording and the audit-docs work-folder name.
- Measuring whether the dialogs stop after ship (baseline 91 of 129 over 14 days) is the owner's / Forge PM's check, not this work.

## Verification Artifacts

None apply — prompt text and one lint test; no screen, data view or user journey.

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | audit-docs: make the work folder with `mktemp -d` instead of `rm -rf "$WORK" && mkdir -p "$WORK"`, update the paragraph that explains it, and make the finish step remove it with `rm -rf <the literal work path>` as a command by itself; copy to `.claude/commands/audit-docs.md` | O1, O4 | None | `grep -nE 'rm -rf "\$WORK"' packages/core/commands/audit-docs.md` prints nothing; the setup block contains `mktemp -d` and `echo "$WORK"` and says to reuse the printed path; the finish step names `rm -rf` as a command by itself on a literal path; `.claude` copy identical; existing audit-docs tests pass |
| FIX-002 | verify-functional.js: add the shape sentence to the lane-resource teardown note (createCommand branch) and "leave the temp folder; do not remove it" plus the sentence to the Debug stage's change-record step; copy to `.claude/workflows/` | O2, O4 | None | The built lane-note prompt for a lane with a createCommand contains `rm -rf "${d:?}"` and `bash -c`; the Debug prompt contains "do not remove it"; `grep -c ':?}' packages/core/workflows/verify-functional.js` >= 1; verify-functional tests pass |
| FIX-003 | /implement-trd delegation: add a fixed `<scratch_folders>` element carrying the shape sentence to the per-task prompt in `task-delegation.md` (before `<deliverables>`), and a §3.5 bullet in `implement-trd.md` saying it is emitted verbatim in every task prompt, quoting the shape; copy both to `.claude/` | O2 | None | `task-delegation.md` prompt block contains `<scratch_folders>` with the sentence; `grep -c ':?}' packages/core/commands/implement-trd.md` >= 1; `.claude` copies identical |
| FIX-004 | sweep.js: add the shape sentence to `fixPrompt`; copy to `.claude/workflows/sweep.js` | O2, O4 | None | A built fix prompt contains `rm -rf "${d:?}"`; `grep -c ':?}' packages/core/workflows/sweep.js` >= 1; sweep tests pass |
| FIX-005 | Six agents (backend-, frontend-, mobile-, agent-implementer, verify-app, app-debugger): add a `## Scratch folders` section holding the sentence immediately before `## Context Awareness`, in `packages/full/agents-lib/` and the same insertion in `.claude/agents/` | O2 | None | Each of the 12 files contains the section and `rm -rf "${d:?}"`; no other line of the `.claude` agents changes |
| FIX-006 | Design commands: widen the existing no-rm rule in `design-commands.md` (§2 line 165 and §8 line 291), `create-design.js:516`, `audit-design.js:293`, `refine-design.md:180` to also say a removal is never inside `bash -c` or in the same command as a heredoc, keeping every phrase `design-no-rm-prose.test.js` asserts; copy all to `.claude/` | O2, O4 | None | Each of the four files mentions `bash -c` and heredoc in its rule; `npx jest packages/core/commands/design-no-rm-prose.test.js` passes |
| FIX-007 | New `packages/core/workflows/rm-shape.test.js`: scans every non-test `.js` under `packages/core/workflows/` for the three shapes, and every fenced `bash`/`sh` block in `packages/core/commands/*.md` for those plus chaining and an unguarded variable target (heredoc checked across the whole block), with its own fixtures, and asserts the shape sentence is present at every O2 site | O3, O2 | FIX-001, FIX-002, FIX-003, FIX-004, FIX-005, FIX-006 | Fixtures `bash -c "rm -rf x; mkdir x"`, `rm -rf "$d" <<EOF`, `rm -f $F/*`, a block with a heredoc on one line and `rm` on another, and `rm -rf "$WORK" && mkdir -p "$WORK"` are each flagged; `rm -rf "${d:?}"` alone and the shape sentence itself are not flagged; `npx jest packages/core/workflows/rm-shape.test.js` passes on the fixed tree and fails if the old audit-docs line 49 is restored; full `npx jest`, BATS and `pytest packages/router/tests` as green as on main |
| AMEND-001 | [test-gap] sweep.js fixPrompt is checked only by a source-substring test; no test asserts the built fix prompt contains rm -rf "${d:?}" as FIX-004's acceptance criterion requires — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/workflows/rm-shape.test.js SITES (norm(read(f)) toContain SENTENCE); packages/core/workflows/sweep.test.js has no fixPrompt assertion) | amendment — no objective recorded | None | [test-gap] sweep.js fixPrompt is checked only by a source-substring test; no test asserts the built fix prompt contains rm -rf "${d:?}" as FIX-004's acceptance criterion requires no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/commands/audit-docs.md`, `.claude/commands/audit-docs.md`
- **Reuse:** the existing step-1 block (lines 46-50) and its explanatory paragraph (lines 52-55) [read]
- **Replaces:** `rm -rf "$WORK" && mkdir -p "$WORK"` at line 49 (pre-fix) and the unguarded `rm -rf "$WORK"` in the Finish paragraph at line 205 (now line 212) [ran]
- **Follow:** later steps pass `"$WORK"` to `docs-audit-deliver.js prepare/finalize` and `docs-audit-apply.js`; they take the path as an argument [read]
- **Careful:** `docs-audit-deliver.js` checks only the run id, never the work path, and every test builds its own work path (reviewer, [read]); the random suffix cannot be rebuilt in a later Bash call, so the block must print it; line 173 "On COMMAND COMPLETE, delete it" stays true; existing tests under `packages/core/commands/` may assert audit-docs prose — run them

### FIX-002
- **Touches:** `packages/core/workflows/verify-functional.js`, `.claude/workflows/verify-functional.js`
- **Reuse:** `laneNote` (lines 681-690) and `changeStep` (around line 1257) [read]
- **Replaces:** nothing; "you MUST tear it down again before you return" gains the shape [read]
- **Follow:** the file's template-literal string concatenation style; escape `\${d:?}` [read]
- **Careful:** `verify-functional.test.js:1854` asserts `/MUST tear it down/` and :5173 asserts `/mktemp -d/` — keep both phrases [ran]

### FIX-003
- **Touches:** `packages/core/contracts/task-delegation.md`, `packages/core/commands/implement-trd.md`, `.claude/contracts/task-delegation.md`, `.claude/commands/implement-trd.md`
- **Reuse:** the per-task prompt XML block (task-delegation.md lines 39-198) and §3.5's placeholder bullet list (implement-trd.md around 657-700) [read]
- **Replaces:** nothing [read]
- **Follow:** §3.5 states it fills placeholders and does not restate the contract; the new bullet names the element and quotes only the shape [read]
- **Careful:** prose tests may pin the contract's element list or §3.5 wording; run `npx jest packages/core/commands packages/core/contracts` [inferred]

### FIX-004
- **Touches:** `packages/core/workflows/sweep.js`, `.claude/workflows/sweep.js`
- **Reuse:** `fixPrompt` (line 240) [read]
- **Replaces:** nothing [read]
- **Follow:** fixPrompt's capitalised-lead paragraph style; escape `\${d:?}` inside the template literal [read]
- **Careful:** `sweep.test.js` may snapshot or pin fixPrompt text [inferred]

### FIX-005
- **Touches:** `packages/full/agents-lib/backend-implementer.md`, `packages/full/agents-lib/frontend-implementer.md`, `packages/full/agents-lib/mobile-implementer.md`, `packages/full/agents-lib/agent-implementer.md`, `packages/full/agents-lib/verify-app.md`, `packages/full/agents-lib/app-debugger.md`, `.claude/agents/backend-implementer.md`, `.claude/agents/frontend-implementer.md`, `.claude/agents/mobile-implementer.md`, `.claude/agents/agent-implementer.md`, `.claude/agents/verify-app.md`, `.claude/agents/app-debugger.md`
- **Reuse:** each file's `## Context Awareness` heading as the insertion anchor (all six have one) [ran]
- **Replaces:** nothing [read]
- **Follow:** `.claude/agents/` copies add a generated skills frontmatter list and an `ENSEMBLE:SKILLS` block; insert the section by hand, never copy agents-lib over them [ran]
- **Careful:** agent-shape tests (e.g. heading or size checks) may exist under `packages/core` or `test/`; run them [inferred]

### FIX-006
- **Touches:** `packages/core/contracts/design-commands.md`, `packages/core/workflows/create-design.js`, `packages/core/workflows/audit-design.js`, `packages/core/commands/refine-design.md`, `.claude/contracts/design-commands.md`, `.claude/workflows/create-design.js`, `.claude/workflows/audit-design.js`, `.claude/commands/refine-design.md`
- **Reuse:** the existing "No `rm`" sentences at design-commands.md:165 and :291, create-design.js:516, audit-design.js:293, refine-design.md:180 [ran]
- **Replaces:** nothing; each sentence is widened [read]
- **Follow:** `design-no-rm-prose.test.js` asserts `mktemp -d`, `never run(s) rm on a glob or an unresolved path`, `cleanup to the scratchpad`, and identical `.claude` copies — keep all [ran]
- **Careful:** the widened text in the two `.js` files must not itself trip FIX-007's lint (it mentions `rm`, `bash -c` and heredoc in prose) [inferred]

### FIX-007
- **Touches:** `packages/core/workflows/rm-shape.test.js`
- **Reuse:** the read/flatten helpers pattern of `packages/core/commands/design-no-rm-prose.test.js` [read]
- **Replaces:** nothing [read]
- **Follow:** shape rules for workflow `.js` — (1) `bash -c` followed by a quoted body containing an `rm -` command; (2) a line with an `rm` command (`rm` followed by a flag or path) and `<<`; (3) an `rm` command whose target token holds `*` or `?` outside a `${...}` expansion. For fenced blocks in command `.md` files, add: (4) an `rm` command followed on the same line by `&&` or `;` and another command; (5) an `rm` target `"$X"` or `$X` with no `:?`; (2) applies to the whole block. Prose that names `rm` without a command shape (`never run rm on a glob`) and the shape sentence itself must not be flagged [inferred]
- **Careful:** `${d:?}` contains `?` — rule (3) must skip `${...}`; only scan fenced `bash`/`sh` blocks in the command `.md` files, not prose; exclude `*.test.js` and `test-harness.js` from the workflow scan only if they hold fixtures [inferred]

### AMEND-001

- **Touches:** `packages/core/workflows/sweep.test.js`
- **Reuse:** `test-harness.js` (`runWorkflow`, `makeAgentStub`) as the other sweep tests use it, to run the workflow and capture the prompt each fixer agent receives [read]
- **Careful:** the test must assert the prompt each fixer agent actually receives (the `fix:<id>` calls on the agent stub), not the source text of `sweep.js`; `verify-functional.test.js` already asserts its built lane-note and change-record prompts, so `sweep.js` was the one O2 workflow site checked only by source substring [read]

## Could Not Verify

Rewritten by /audit-build, 2026-12-05 (5 of 5 verifiers reported). Everything the tasks require of the code and tests was checked and is built; what remains below was outside what this audit could check.

- That these shapes are exactly what triggers Claude Code's dangerous-removal check: inferred from the reported dialog log; the dialog cannot be raised from this machine, so no audit here can check it. The owner / Forge PM measures dialog counts after ship (baseline 91 of 129 over 14 days).
- That agents follow the shape sentence: prompt guidance is non-deterministic; only its presence in each prompt is tested, and agent behaviour was not exercised by this audit.
- Fidelity to the source: no PRD exists (the source is the Forge PM's defect report from 14 days of permission logs), so the audit's check of the delivered work against product requirements, and for anything the source asked for that the TRD dropped, did not run. Only TRD-to-code traceability was checked.
