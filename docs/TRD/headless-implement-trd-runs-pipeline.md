# TRD: headless-implement-trd-runs-pipeline

**Source PRD**: None — defect decided in session

Fixes plan item F-1 of `fix-sunstone-conformance-followups`: a headless `/implement-trd` skipped its own pipeline.

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | A headless `/implement-trd` over the recorded TRD runs its own pipeline: the phase workflow, the end-of-run review, the audit, and verification (or a recorded `not-run`) | the reproduction below; the brief, 2026-12-03 | yes |
| O2 | No command file contains text that Claude Code reads as a request to call an agent (`@agent-<name>`) | the reproduction below | yes |
| O3 | `/implement-trd`'s first action is a script that writes `implement.json` and prints the run's steps, so a run that skips the pipeline leaves a trace | the brief's fix shape (1), 2026-12-03 | |
| O4 | A check over a session log flags a `/implement-trd` session that ended COMMAND COMPLETE without the phase workflow or without writing `implement.json`; it flags the recorded log | the brief's fix shape (2), 2026-12-03 | |

## Reproduction

### Steps
1. Scaffold a fixture repo with `ensemble.beads` and `ensemble.sunstoneMetrics` on, holding the recorded TRD (`docs/plans/fix-sunstone-conformance-followups/evidence/add-truncate-trd.md`, commit 441ab379).
2. Run `/implement-trd docs/TRD/add-truncate.md` with `claude --print --verbose --output-format stream-json --plugin-dir <repo>/packages/full --setting-sources project --permission-mode bypassPermissions`.
3. Read the session log and the saved transcript's attachments.

### Actual
Three of three runs on the unchanged command made one `Agent(agent-implementer)` call for both tasks and no `Workflow` call [ran 2026-12-03]. Each transcript holds an `agent_mention` attachment for `agent-implementer`, although the prompt names no agent.

**Root cause [ran]:** the example at `packages/core/commands/implement-trd.md:567` as of commit 12f76fb5, before the fix, read `- Agent: @agent-implementer` (now line 595, without the `@`). Claude Code treats `@agent-<name>` in an expanded slash command as the user asking for that agent, and tells the model so. Removing only the `@` in an otherwise identical plugin copy: three of three runs followed Steps 1 to 3 with no `agent_mention` attachment and no direct agent call. They then stopped correctly at Step 3.1b, because `br` on this machine is 0.7.6 and beads mode needs 0.6.0.

The brief's hypotheses: (a) size of the command and (b) no deterministic first step are ruled out as the cause of the first wrong step, since only one character changed between the two sets and both still held in the second. The untrusted-workspace line appeared in both sets, so it is ruled out too. (c) the Workflow tool's opt-in wording is NOT yet tested: every run without the `@` stopped before any Workflow call. The live runs over the finished fix settle it, using `br` 0.6.0 found at `/Users/james/.cargo/bin/br`, put first on PATH.

### Expected
The phase loop as one `Workflow(implement-phase, ...)` call per phase, the end-of-run `Skill(code-review)`, `Skill(audit-build ... --chained --defer-close)`, and `Workflow(verify-functional, ...)` or a recorded `not-run`. No per-task agent called directly.

## Decision

1. Remove the `@` from the example in `implement-trd.md` and guard every command and skill prompt against `@agent-` with a Jest test. The `@` in real TRDs stays: `trd-parser.js` and `agent-routing.js` already accept it and TRDs are read as files, not expanded as prompts. The example keeps its meaning without it, because the parser's `@?` makes the sigil optional.
2. New `implement-start.js`, called first in Step 1 as `node .claude/lib/implement-start.js --trd <path>`. It calls `record-ref.js ensure` BEFORE creating anything (creating first would block the restore), and writes nothing when `ensure` returns `mismatch`, `failed` or `refused` (records may exist elsewhere), when `closed.json` exists, or when `implement.json` shows any work (a task not `pending`, or a checkpoint). A file with every task `pending` and no checkpoint is its own start file: it is rebuilt from the current TRD and branch, keeping `functional_verification`. It is called again after Step 1.3's branch switch, so the branch is right, and after `--reset-state`. Otherwise it writes every parsed task as `pending` through `implement-state.save()`, keeping a `functional_verification` stub. It never fails the run: a bad TRD is reported and Step 3 decides.
3. New `test/smoke/check-implement-pipeline.js`, used by Jest on the recorded log and by the `implement-one-task` smoke scenario.

Rejected: rewording or shrinking the command (hypotheses a and c; not the cause, and shrinking is out of scope). Rejected: a hook that blocks direct agent calls, since the constitution forbids blocking hooks by default.

size: 11 files touched (implement-trd.md and its vendored copy; implement-start.js, its vendored copy, the packages/full/lib symlink and its test; a prompt guard test; check-implement-pipeline.js, its test and fixture; implement-one-task.sh)

predecessor: several recent merges changed implement-trd.md (beads #254, #257); none provides a start script or a pipeline check, so nothing is rebuilt

absorbed: none

not absorbed: `@backend-implementer`, `@technical-architect` and the like in other command files — not the `@agent-` form, and no `agent_mention` was seen for them; changing them is not needed for this fix.

The description asks for (1) and (2) beyond the one-character cause; kept - the owner chose that fix shape, and they are the trace and the regression test.

## Non-Goals

- Shrinking `implement-trd.md`.
- The other items of the plan (F-2 to F-5).
- Judging `--resume`, `--reconcile` or chained sessions in the log check: such a run may rightly have nothing to dispatch. The check is for fresh runs; callers pass only fresh-run logs, because a headless log does not record the prompt's flags.
- Changing what TRDs may write in their `Agent:` line.

## Verification Artifacts

None apply — prompt text, a Node script and a log check; no screen, data view, design or flow.

## Verification Environment
**Environment**: fixtures
**Refresh**: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir <absolute path>/packages/full <slot folder>`
**Cannot be checked there**: whether a later Claude Code release reads other `@` forms as agent requests

## Open Questions

None.

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Remove the agent-request text from the implement-trd command and guard all prompts against it | O1, O2 | None | The example in `packages/core/commands/implement-trd.md` section 3.3 names the agent with no `@`; `.claude/commands/implement-trd.md` is byte-identical; a Jest test scans every `.md` under `packages/core/commands`, `packages/full/commands/plugin-only` and `packages/skills/*/SKILL.md` for `@agent-` followed by a letter, names file and line on a match, and fails against the file as it is at HEAD |
| FIX-002 | Add implement-start.js and make it the first action of Step 1 | O3 | FIX-001 | On a fresh feature the CLI writes `.trd-state/<feature>/implement.json` with `version`, `trd_file`, `trd_hash`, `branch`, `strategy` null, `phase_cursor` 1, `checkpoints` [] and each parsed task `pending` with its phase, and prints one JSON object with `created`, `stateFile` and `steps`; with an existing `implement.json` holding any non-pending task or a checkpoint the file is byte-identical after the call; an all-pending file with no checkpoint is rebuilt from the edited TRD and the current branch, keeping `functional_verification`; when `ensure` returns `mismatch`, `failed` or `refused` nothing is written and the outcome is printed; with `closed.json` nothing is written and `closed` is true; a stub holding only `functional_verification` keeps it; records on the ref are restored, not overwritten; a missing or unparseable TRD writes nothing, prints `error` and exits 0; a path outside the project root is refused; Step 1 of `implement-trd.md` calls it before 1.1, the command calls it again after Step 1.3 (and after `--reset-state`), the text in 3.1b and 3.6 that says no `implement.json` exists on a fresh run is corrected, Step 2 says a file with every task `pending` and no checkpoint is a fresh run, and Step 1.2 item 3 does not count such a file as in progress; with no `--trd` (argument omitted) it prints the steps and writes nothing |
| FIX-003 | Add the session-log check, its recorded fixture and the smoke hook-up | O4 | FIX-001 | `node test/smoke/check-implement-pipeline.js <log.jsonl>` exits 1 on the trimmed recorded log, naming the missing phase workflow, the missing `implement.json` write and the direct `agent-implementer` call; exits 0 on a synthetic log holding both; exits 0 with `applies: false` when the log does not end `COMMAND COMPLETE: /implement-trd`; a `cat` of `implement.json` is not a write, an `implement-start.js` call is, and tool calls inside a subagent are ignored; the smoke scenario asserts exit 0 |
| AMEND-001 | [test-gap] No test checks the start-script text in implement-trd.md: the Step 1.0 call before 1.1, the second call after the Step 1.3 branch switch, the --reset call after --reset-state, the corrected 3.1b and 3.6 text, the Step 2 fresh-run sentence, and the Step 1.2 item 3 exclusion. Merges AC-FIX-002 with the test-quality finding on FIX-002. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: Text present at packages/core/commands/implement-trd.md lines 149-167, 205, 259, 342, 446, 546 and 923. A git grep for implement-start in test files finds only packages/core/lib/implement-start.test.js and test/smoke/check-implement-pipeline.test.js; neither reads implement-trd.md. agent-mention-prose.test.js checks only the at-sign form and that the two copies match.) | amendment — no objective recorded | None | [test-gap] No test checks the start-script text in implement-trd.md: the Step 1.0 call before 1.1, the second call after the Step 1.3 branch switch, the --reset call after --reset-state, the corrected 3.1b and 3.6 text, the Step 2 fresh-run sentence, and the Step 1.2 item 3 exclusion. Merges AC-FIX-002 with the test-quality finding on FIX-002. no longer holds |
| AMEND-002 | [test-gap] The acceptance criteria state exit codes for the command node test/smoke/check-implement-pipeline.js (1 on the recorded log, 0 on a good or not-applicable log). The Jest tests call checkRecords() only and never run the command. Found by the reconcile step while re-opening the files. A hand run on the recorded log exits 1. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/smoke/check-implement-pipeline.test.js holds no spawnSync, execFile or exit assertion; node test/smoke/check-implement-pipeline.js test/fixtures/implement-trd-skipped-pipeline.jsonl gave rc=1) | amendment — no objective recorded | None | [test-gap] The acceptance criteria state exit codes for the command node test/smoke/check-implement-pipeline.js (1 on the recorded log, 0 on a good or not-applicable log). The Jest tests call checkRecords() only and never run the command. Found by the reconcile step while re-opening the files. A hand run on the recorded log exits 1. no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`, `packages/core/commands/agent-mention-prose.test.js`
- **Reuse:** the prose-test pattern in `packages/core/commands/implement-trd-run-limit-prose.test.js` [read]
- **Replaces:** the `@agent-implementer` in the Session Details example [ran]
- **Follow:** keep the example and the paragraph around it otherwise unchanged; do not write the literal form anywhere else in a command file, comments included
- **Careful:** the test file itself must build the pattern without needing an exemption; it scans `.md` files only, so it does not match itself [inferred]

### FIX-002
- **Touches:** `packages/core/lib/implement-start.js`, `packages/core/lib/implement-start.test.js`, `.claude/lib/implement-start.js`, `packages/full/lib/implement-start.js`, `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`
- **Reuse:** `implement-state.js` `save()`, `trd-parser.js` `parseTrd`, `record-ref.js` `ensure` [read]
- **Replaces:** the statement in Step 3.6 that `implement.json` does not exist yet on a fresh run [read]
- **Follow:** `packages/full/lib/<name>.js` is a symlink to `../../core/lib/<name>.js`; `.claude/lib` holds a plain copy [ran]
- **Careful:** `ensure` must run before any write, or a fresh worktree never restores its records; `beads.js` catch-up and `settle` act on `success` tasks only, so pending tasks are inert [read]; `verification-runs.js` stubs have `functional_verification` and no `tasks` [read]; never interpolate the TRD path into a shell string

### FIX-003
- **Touches:** `test/smoke/check-implement-pipeline.js`, `test/smoke/check-implement-pipeline.test.js`, `test/fixtures/implement-trd-skipped-pipeline.jsonl`, `test/smoke/scenarios/implement-one-task.sh`
- **Reuse:** the JSONL reading in `test/smoke/analyze-session.js` (skip lines that are not JSON) [read]; the recorded log, readable with `git show 441ab379:docs/plans/fix-sunstone-conformance-followups/evidence/implement.jsonl` [ran]
- **Replaces:** nothing [read]
- **Follow:** smoke assertions use `assert_pass_raw` / `assert_fail_raw` [read]
- **Careful:** trim the fixture to assistant text and tool calls, dropping thinking signatures, rate-limit lines and home paths; Jest must find the test (`test/smoke` is not in the ignore lists) [ran]; the fresh-run Workflow name may be `implement-phase` or `ensemble-vnext:implement-phase`, or a `scriptPath` ending `implement-phase.js`

### AMEND-001

- **Touches:** `packages/core/commands/implement-trd-start-prose.test.js`
- **Follow:** the prose-test pattern in `packages/core/commands/implement-trd-run-limit-prose.test.js` [read]
- **Careful:** test only; do not edit `implement-trd.md`. Each sentence removed from the file must turn a test red

### AMEND-002

- **Touches:** `test/smoke/check-implement-pipeline.test.js`
- **Reuse:** the `FIXTURE`, `text` and `tool` helpers already in that test [read]
- **Careful:** run the command with `spawnSync` and array arguments; cover exit 1, 0, 0 with `applies: false`, and 2 for no argument

## Could Not Verify

- The exact rule Claude Code uses to read agent requests; only the `@agent-implementer` form was measured. Out of scope for the build audit: it is a rule inside Claude Code, not in this repository.
- Whether interactive runs were affected the same way; only headless runs were tried. Out of scope for the build audit: no interactive session was run.
- O1 end to end: the build audit reads code and tests, and only a live headless run can prove O1. Two live runs of the fixed command were still running when this section was written; the verification run judges them.
- Validation against product requirements: no PRD exists for this fix, so the build audit compared the code with this TRD only.
