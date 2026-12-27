# TRD: phase-gate-narrow

**Source PRD**: None — small change from the owner's brief, 2026-12-27

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | The phase gate agent runs unit suites in full and integration and e2e suites only as far as the phase's changed files reach, going full on shared code, config, fixtures, a manifest or lockfile, a `full` rerun scope, or a runner that cannot narrow; it says which it ran and why | brief, Expected 1 | yes |
| O2 | Every suite has been run in full once per feature after the last phase, before the end-of-run audit; a feature cannot close while that record is missing, red on a new failure, or behind changes it was not rechecked against, whatever `ensemble.sunstoneMetrics` says; the same tree is never run in full twice | brief, Expected 2 | yes |
| O3 | A re-gate reruns the previous gate's failing tests plus the tests related to the files changed since that gate's tree, not the whole suite | brief, Expected 3 | |
| O4 | The gate agent is told a wait method that works inside a workflow agent | brief, Expected 4 | |

## Intended Change

size: 14 authored files (test-baseline.js, implement-start.js and their tests, eight command and contract text files, two prose tests), plus their vendored copies under `.claude/` and one CHANGELOG entry.

Root cause [read]: the gate prompt orders the full suite and the gate agent runs before the command's narrowing rule, so that rule only ever sees a finished full run.

predecessor: the battery fix for issue #156 (merged 2026-11-16, c245fd72) already provides: reuse of a same-tree run, related-test narrowing rules, background running, the base-branch baseline, and `implement-trd-battery.test.js`. This change reuses all of them and extends them to the gate agent's prompt.

What runs, before and after:

| Point | Before | After |
|---|---|---|
| Phase gate (gate agent) | every suite in full | unit in full; integration and e2e related to the phase's files (full on the triggers in O1) |
| Re-gate after a failed phase or a one-task fix | every suite in full again | unit in full; previous failures plus tests related to what changed since that gate |
| After the last phase, before review and audit | nothing | every suite in full (reused if this exact content already ran in full) |
| At an audited close | nothing (a battery run for the Sunstone report only, with the setting on) | the full record is reused, or rechecked for what changed since it |

Regression argument, and its limit: for the code the phases built, a test a phase gate ran before is still run by the narrowed gate or by the full run before review, so a regression there is caught before close, only later. Code changed **after** that run (review, audit and verification fixes) is rechecked narrowed by `rerun-scope.md`, not in full. An integration or e2e test that reaches the changed code with no import link (HTTP, database, spawned process, file read) can be missed there unless the recheck picks it. This is the brief's default, and the PR says so. Also outside the close check: `/close-feature` (the owner's say-so, including after the audit cap, whose last fix run is not re-audited), and `/ship-build`'s post-close fixes, which keep their narrowed gates, custody checks and CI.

Expected effect, **unmeasured**: in the reported run (36 to 40 minute integration suite, at least 5 full runs in one feature, about 3 to 3.3 hours of gate time on integration) this becomes one full run of 36 to 40 minutes plus the narrowed runs. Measure on that product's next run by summing the `duration` of every `record-run` for the integration suite, split by `scope`, and comparing with the 184 and 203 minute gate totals.

Live check of the wait method [ran 2026-12-27, Claude Code 2.1.358, a `verify-app` agent dispatched by `agent()` in a Workflow, headless fixture slot; transcript at `.trd-state/phase-gate-narrow/evidence/live/gate-agent-probe.jsonl`]: `Bash` with `run_in_background` is directly callable. `Monitor` is deferred and needed `ToolSearch` `select:Monitor` first. Both worked. `Monitor` returns at once and "is stopped when you give your final answer", so it cannot hold the agent's turn.

## Decision

- Wait method: keep background `Bash` and `Monitor` (load it with `ToolSearch`), and hold the turn with foreground waits of at most 300 seconds each that check an exit-code file the suite command writes. Never one call that blocks for the whole suite, never a final answer before the exit-code file exists. The reason is in the live check above.
- The full run is a new §7.1a (§7.1 is the retired hardening pass), before the end-of-run code review and audit. Under `--chained` it is skipped; the close check covers those fixes. Its failures are fixed by `app-debugger` (at most 3 attempts) and committed by pathspec before the review, so the review reads them and the push carries them.
- The close check lives in `/audit-build`'s close step, which both the held-back close and a standalone pass go through, so one place covers every audited close.
- "Same tree" becomes a content identity: the git tree object of the working tree (built in a temporary index, `.trd-state/` excluded) replaces `treeId`'s sha-plus-hash, which changed on a commit of identical content and did not change on an edit to an untracked file [ran by the reviewer].
- A related run that changed code but selects no integration or e2e test runs that suite in full; an empty selection is never a pass.
- A related run reports integration coverage as null with a reason; §7.1a's full run supplies the figure.
- The gate agent cannot ask the owner, so `rerun-scope.md` gets an explicit exception for it: unsure means full, with the reason stated.
- `test-baseline.js` must record whether a run was full or related. Without that, a narrowed run would be reused as the full one, and a narrowed run's short duration would put the next full run in the foreground past the 600 second limit.
- The re-gate's "files changed since the last gate" needs the uncommitted tree that gate saw, which is not a commit. A new `last` subcommand diffs the recorded tree object against the tree now. `git stash create` was rejected: it leaves out untracked files.
- A failure found only at the full run may be missing from a baseline built from narrowed runs, so it is run on the merge base before it is called new.
- A full run that crashed or was killed recorded no failing test ids and did not test the whole suite, so it counts as red and the suite is run again. That is not a second full run of a tested tree.
- A regression now shows at the full run rather than at the phase that caused it: accepted (owner's call, default taken).

the description asks for a change to `implement-phase.js` only if the wait method needs one beyond the change; cut - the prompt text carries it

## Non-Goals

- No change to `implement-phase.js`, to the command's battery background rule, or to `/close-feature` (the owner's own say-so) and `/ship-build` (its CI reruns).
- No new test runner support and no change to how the baseline is first captured.

## Verification Artifacts

None apply — prompt text and one library; covered by Jest tests and the live check above.

## Verification Environment

**Environment**: local, fixtures
**Refresh**: none for local; fixture slots use scaffold-project.sh --refresh
**Cannot be checked there**: the wall-clock effect (this repository's suite takes minutes, not 36 to 40).

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Teach test-baseline.js full versus related runs and the changes since a recorded tree | O2, O3 | None | `record-run --scope full\|related` (default related) keeps the last full run separately, so a related run does not overwrite it; `last --state-dir D --suite S` prints the last run, the last full run, and the files changed since each one's tree, including uncommitted and untracked files, null when unknown; `background` sizes from the last full run's duration when there is one; the tree identity is unchanged by committing identical content and changes on an edit to an untracked file; `record-baseline --append` adds failures without replacing the suite's list; each behaviour has a test that fails without it |
| FIX-002 | Narrow the gate prompt and re-gates, give the gate agent its wait method | O1, O3, O4 | FIX-001 | The "Run the full test suite" sentence is gone; the gate slice of implement-trd-battery.test.js asserts: unit full, integration and e2e related with the full triggers, the ran-which-and-why statement, a re-gate block carrying the previous failing ids and the changed files from `last`, `--scope` on `record-run`, null integration coverage with a reason on a related run, full on an empty selection for changed code, the explicit exception in rerun-scope.md, ToolSearch for Monitor, foreground waits of at most 300 s on an exit-code file, no final answer before it; battery rule 1 does not reuse a related run when the chosen scope is full; rerun-scope.md says the gate agent follows it |
| FIX-003 | Add the full-suite run (§7.1a), the close check and the Sunstone reuse | O2 | FIX-002 | §7.1a runs every resolved suite in full after the last phase and before the code review, independent of `sunstoneMetrics` and `--no-verify`, reusing a full run of the same tree; a new failure is fixed by app-debugger (at most 3 attempts, narrowed reruns) and committed by pathspec, or the run ends STUCK; a failure found to fail on the merge base is added to the baseline with `record-baseline --append`; the full run's integration coverage is written to the last checkpoint; `/audit-build`'s close step refuses to close without a current green record and rechecks by rerun-scope what changed since the full run; the Sunstone `--suite-result` reads that record after bringing it up to date; `implement-start.js` and the command's step table list §7.1a; text tests assert each of these and fail without the change; CHANGELOG has an Unreleased entry |
| AMEND-001 | [defect] A crashed or killed full run (status fail, no failing test ids) must force the whole suite to run again even when files have changed since. Today §7.1a step 4 and the close check's 'changedSinceFull lists files' case rerun only related tests, so a green narrowed run can close the feature. Fix both texts and replace the phrase-match test with one that fails without the rule in each place. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/implement-trd-7-review-audit.md:43-51 (steps 3-4); packages/core/contracts/audit-build-4-close.md:9-19 (the 'no failing ids, run the suite in full' rule is only in the `[]` case); docs/TRD/phase-gate-narrow.md Decision 'A full run that crashed or was killed ... counts as red and the suite is run again'; packages/core/commands/implement-trd-battery.test.js 'a suite that fail) | amendment — no objective recorded | None | [defect] A crashed or killed full run (status fail, no failing test ids) must force the whole suite to run again even when files have changed since. Today §7.1a step 4 and the close check's 'changedSinceFull lists files' case rerun only related tests, so a green narrowed run can close the feature. Fix both texts and replace the phrase-match test with one that fails without the rule in each place. no longer holds |
| AMEND-002 | [defect] The close step cannot reuse the §9.0 recheck as the TRD says. Reuse requires changedSinceRun to be [], but §9.0 commits the docs/ reports (and possibly the verification notes) after the recheck. Make the reuse condition tolerate those commits, or otherwise keep the recheck reusable. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/implement-trd-9-completion.md:20-34; packages/core/contracts/audit-build-4-close.md:17-19; packages/core/lib/test-baseline.js treeId excludes only .trd-state; docs/TRD/phase-gate-narrow.md FIX-003 Careful (1) 'the close step reuses it') | amendment — no objective recorded | None | [defect] The close step cannot reuse the §9.0 recheck as the TRD says. Reuse requires changedSinceRun to be [], but §9.0 commits the docs/ reports (and possibly the verification notes) after the recheck. Make the reuse condition tolerate those commits, or otherwise keep the recheck reusable. no longer holds |
| AMEND-003 | [defect] A re-gate has no rule for a previous integration or e2e run that crashed or was killed (status fail, no failing test ids). It runs only tests related to later changes and can pass without rerunning the crashed suite. Add 'lastRun failed with no ids: run that suite in full' to the regate rule, with a test. Covered by FIX-002. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/implement-trd-4-phase-loop.md, the `<regate>` battery rule and `<previous_failures>` ('or "none"'); no crashed-run case there, and no such test in packages/core/commands/implement-trd-battery.test.js) | amendment — no objective recorded | None | [defect] A re-gate has no rule for a previous integration or e2e run that crashed or was killed (status fail, no failing test ids). It runs only tests related to later changes and can pass without rerunning the crashed suite. Add 'lastRun failed with no ids: run that suite in full' to the regate rule, with a test. Covered by FIX-002. no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/test-baseline.js`, `packages/core/lib/test-baseline.test.js`, `.claude/lib/test-baseline.js`
- **Reuse:** `load`, `save`, `ids`, `treeId` and the `main` flag parsing in the same file [read]
- **Replaces:** `treeId`'s `<sha>+<hash>` value with the working tree's git tree object, the one identity `reuse` and `last` both use; `runs.<suite>` gains fields, and a record without them reads as not full [read]
- **Follow:** header comment documents every subcommand; git through `spawnSync` argument arrays; dependency-free
- **Careful:** never touch the real index or the stash stack; a missing or gc'd tree object must give null, not an empty list, because empty means "nothing changed" [inferred]

### FIX-002
- **Touches:** `packages/core/contracts/implement-trd-4-phase-loop.md`, `packages/core/contracts/rerun-scope.md`, `packages/core/commands/implement-trd-battery.test.js`, `.claude/contracts/implement-trd-4-phase-loop.md`, `.claude/contracts/rerun-scope.md`
- **Reuse:** battery rule 2's wording and triggers; `rerun-scope.js changed`; `test-baseline.js last` from FIX-001 [read]
- **Replaces:** the "Run the full test suite against files changed since the last checkpoint" sentence in `verifyPrompt` [ran: grep prints 1]
- **Follow:** `.claude/` copies are byte-identical to `packages/core/` (implement-trd-split.test.js)
- **Careful:** the gate runs before the phase's commit, so changed files must include the working tree; `rerun-scope.js changed` lists committed files only [read]. The agent cannot ask the owner, so when it cannot tell the reach it runs full and says why. Battery rule 3 stays as it is

### FIX-003
- **Touches:** `packages/core/lib/implement-start.js`, `packages/core/lib/implement-start.test.js`, `.claude/lib/implement-start.js`, `packages/core/contracts/audit-build-close-deferred.md`, `.claude/contracts/audit-build-close-deferred.md`, `packages/core/contracts/verify-build-readout.md`, `.claude/contracts/verify-build-readout.md`, `packages/core/commands/implement-trd-sunstone-prose.test.js`, `packages/core/contracts/implement-trd-7-review-audit.md`, `packages/core/contracts/implement-trd-9-completion.md`, `packages/core/contracts/audit-build-4-close.md`, `packages/core/commands/implement-trd.md`, `packages/core/commands/implement-trd-battery.test.js`, `CHANGELOG.md`, `.claude/contracts/implement-trd-7-review-audit.md`, `.claude/contracts/implement-trd-9-completion.md`, `.claude/contracts/audit-build-4-close.md`, `.claude/commands/implement-trd.md`
- **Reuse:** the battery's command resolution, background, baseline and compare rules (§4.4), cited, not repeated; `test-baseline.js last`; the `RETURN → STUCK: close refused:` line of the waived-defect gate, with its own `Reason:` and `Next:` for a red suite [read]
- **Replaces:** "running the battery command Step 4 resolved once more" in §9.0 [read]
- **Follow:** a cited section number must be a `### 7.1 ` heading in a file whose step-table row lists `§7.1` (implement-trd-split.test.js); `.claude/` copies byte-identical
- **Careful:** (1) §9.0 writes the Sunstone report BEFORE the close call, so it must do the §7.1a recheck first and then read the record; the close step reuses it. (2) The three places that echo a refused close (§9.0, `verify-build-readout.md`, `audit-build-close-deferred.md`) assume a tracker failure; a red suite's `Next:` is "fix the named tests, commit, `/audit-build <trd>`". (3) `implement-start.js` `STEPS` prints the plan the run follows: add §7.1a before the review. (4) `implement-trd-sunstone-prose.test.js` asserts the sentence being replaced, in two tests. (5) `implement-trd.md` was 19,973 bytes before this change (19,993 as built) and command-size.test.js caps it at 20,000 or its recorded ceiling: add only `§7.1a` to the table row and the shortest flow text. §7.1a is skipped on `--chained` and on the `--resume --verify` path, so the close check must run the full suite when no record exists. Under `--chained` a STUCK ends with the RETURN line, not a banner

### AMEND-001

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-002

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-003

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Could Not Verify

- Fidelity to product requirements. No PRD exists for this change, so nothing was validated against one.
- That O1 to O4 match what the owner asked for. They cite "brief, Expected 1" to "Expected 4", and that brief is not in the repository.
- That the model follows the new prompt text in a real multi-phase run. The audits read the text and its tests, which check wording only; no phase gate, full-suite run or close was exercised.
- The wall-clock improvement. It is not measurable in this repository, whose suite takes minutes, not 36 to 40.
- Everything unchanged since commit e64332e9. The second audit was limited to the first round's defects and the files changed since that commit, so for the rest the first audit's result stands and was not checked again.
