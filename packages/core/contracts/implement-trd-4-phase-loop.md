## Step 4: Main Execution Loop — Per Phase

The per-task cycle — `IMPLEMENT -> checks -> [DEBUG on fail]` — happens **inside**
`packages/core/workflows/implement-phase.js`, dispatched once per task with no
separate debugging agent (D8): the implementer runs its own targeted check battery and
self-corrects before returning. This command never spawns a per-task agent directly; it
computes the graph, writes every task's brief (Step 3.5) and the gate prompt the workflow needs, and dispatches one
`Workflow(implement-phase, …)` call per phase.

### 4.1 Mark phase tasks in progress (state-write-before-dispatch)

Before calling `Workflow`, for every task of the phase GROUP (Step 4.0) not already
`status: "success"`:

```javascript
implement-state.markDispatched(state, ids);  // in_progress + implement, stamps dispatched_at,
                                             // resets started_at / completed_at to null
```

`dispatched_at` is the lower bound `recordResult` uses to find this attempt's rows in the dispatch
ledger (Step 4.4); a re-dispatch of the phase (Step 4.4's retry branch) goes back through this step.

Write `implement.json` (`implement-state.save()`) **before** the `Workflow` call. The
`SubagentStop` hook (`status.js`) advances every `in_progress` task by one `CYCLE_ORDER` step
on each subagent completion it observes — this is a best-effort safety net, not the
authoritative write; it does not correlate a specific `SubagentStop` to a specific task
(parallel waves put more than one task `in_progress` at once by design).

### 4.0 Dispatch by PHASE GROUP, not by phase

Step 3.1 returns `phaseGroups` — adjacent phases with **no edge of either kind** between
them, e.g. `[[1,2],[3],[4,5]]`. **Iterate those groups, not the raw phase numbers.** A group
of several phases is ONE `Workflow(implement-phase, ...)` call over the union of their tasks,
with one gate, one checkpoint and one PHASE banner naming the range (`PHASE 1-2/5`).

Why this is safe, and why the obvious alternative is not: `buildGraph` computes waves across
the WHOLE TRD, so a single dispatch over the union still honours every dependency and every
file conflict. Running two phase *workflows* concurrently would not — each receives a
phase-filtered wave list and neither can see the other's file-conflict edges. That is the one
genuinely unsafe design, and `phaseGroups` exists to get the benefit without it.

Measured cause: a real run spent 4.4h of agent time inside 6.42h of wall clock — 0.69x, below
serial — with five phases awaited one after another. Across this repo's own TRDs the grouping
merges 3 of 7 and leaves the genuinely coupled ones untouched.

`phaseGroups` is conservative by construction: a group stops growing at the first declared
dependency or shared file, so when phases really do chain this degrades to exactly today's
behaviour.

### 4.1a Set deferred-by-design tasks aside — report them, never dispatch them

`parseTrd()` returns `deferred[]` and stamps `task.deferred = true` on each one. These are
tasks the TRD itself says cannot complete in a normal run — *"one deploy cycle after X
reaches the target environment"*, *`[LIVE]` on a real trip day*.

**Exclude them from the wave partition, and record them as `deferred` in `implement.json`**
(`recordResult`'s status passthrough accepts it). Name them in the PHASE banner and in the
final readout under `STATE`, with the reason the TRD gave.

This is planning, not refusing. Measured: `LSA-B016` and `LSA-T001` were dispatched into a
single 6.42-hour run that could not, by their own wording, finish them. They produced
`wip(phase 4)` commits and days of cleanup — because **a deferral that was predicted reads
as a plan, and the same deferral discovered reads as a failure.**

The owner can still force one: `/implement-trd --include-deferred` dispatches them like any
other task. Do not offer this unprompted — report the deferral and move on.

### 4.2 Compute this phase's wave partition and dispatch

```javascript
const phaseTaskIds = tasks.filter(t => t.phase === N && state.tasks[t.id].status !== "success").map(t => t.id);
const phaseWaves = graph.waves
  .map(wave => wave.filter(id => phaseTaskIds.includes(id)))
  .filter(wave => wave.length > 0);
```

Dispatch:

```javascript
Workflow({ name: "implement-phase", args: {
  trd: trdPath,
  phase: N,
  tasks: {
    waves: phaseWaves,
    records: phaseTaskIds.map(id => ({ ...taskRecord(id), brief: briefPath(id), agentType: agentTypeFor(id) }))
                                          // briefPath(id) = .trd-state/<feature>/briefs/<id>.md, written at Step 3.5
  },
  contractDir: ".claude/contracts",       // the workflow names task-implementer.md under it; no file text travels
  gate: { verifyPrompt },                 // Step 4.3 (reviewPrompt removed 2026-08-28)
  project: ""   // set only when the TRD targets a codebase other than this repo
} })
```

### 4.3 Assemble the phase-gate prompts

`implement-phase.js` runs one gate agent **inside** the workflow — `verify-app`, dispatched
by `agentType`, foreground. This command assembles its prompt; the workflow opens no file and
runs no `git`.

**`verifyPrompt`** — unit suites in full, integration and e2e as far as this phase's changed files
reach, checked against every acceptance criterion of every task in phase N:

```xml
<phase_verification phase="{N}">
  <tasks>{task ids in this phase}</tasks>
  <acceptance_criteria>{concatenated acceptance criteria for this phase's tasks}</acceptance_criteria>
</phase_verification>
<instructions>
Changed files are those in `git diff --name-only {last_checkpoint_commit_or_merge_base}` plus
those in `git ls-files --others --exclude-standard` (this phase is not committed yet), without
`.trd-state/`.

Which tests to run. Read .claude/contracts/rerun-scope.md and choose the scope. You cannot ask
anyone: if you cannot tell what a change reaches, the scope is `full`.
- Unit suites: run in full.
- Integration and e2e suites: run only the tests related to the changed files (Jest
  `--findRelatedTests <files>`, `vitest related <files>`, `pytest` on the test paths that import
  them). Run such a suite in full instead when the change touches shared code, config, fixtures,
  a package manifest or lockfile, when the rerun scope is `full`, or when the runner cannot narrow.
- When code changed but no test is selected for an integration or e2e suite, run that suite in
  full: an empty selection is never a pass.
In `notes`, say which suites ran in full and which ran related, and why.

Report pass/fail counts. Return coverage: {unit, integration, reason} — each value a percentage
from 0 to 100 exactly as the test runner reported it, or null with a reason when the project
reports none. Never return 0 for a figure you do not have. After a related integration run,
return `integration` coverage as null with a reason: part of a suite has no total.
Read .claude/rules/constitution.md's verification_level; if any task in this
phase carries [LIVE] or the level is live-required/e2e-required, start the service and
verify against a running instance — do not approve on mocked tests alone.
Return status "pass" only when every acceptance criterion above is met.

Battery rules (the command reads what you record; it does not take your word for it):
- After each suite you run, record it: `node .claude/lib/test-baseline.js record-run
  --state-dir .trd-state/{feature} --suite <unit|integration|e2e> --command "<the command>"
  --status <pass|fail> --scope <full|related> --duration <seconds>
  --failures-file <one failing test id per line>`. `--scope full` only when the whole suite ran.
  It stamps the exact tree the suite ran on, which is how the command knows not to run it again.
- Before a suite, ask `node .claude/lib/test-baseline.js background --state-dir
  .trd-state/{feature} --suite <suite> --kind <unit|integration|e2e>`. When it says
  `background: true`, never run the suite in the foreground: a result cut off at 600 s is lost.
  Wait for it this way:
  1. Start it with `Bash({run_in_background: true})` and a `timeout` above its runtime. The
     command writes its exit code to a new exit-code file:
     `<suite command> > <log> 2>&1; echo $? > <exit file>`. Put the log and the exit-code file in a
     directory from `mktemp -d`, never inside the repository: a file left there changes the tree id
     and reads as a changed file.
  2. You may also watch it with `Monitor` (load it first: `ToolSearch` with `select:Monitor`).
     `Monitor` returns at once and stops at your final answer, so it does not hold your turn.
  3. Hold your turn with foreground waits of at most 300 seconds each that check the exit-code
     file. Set each such `Bash` call's `timeout` to 320000: the default, 120000 ms, cuts it off.
     For example `for i in $(seq 1 58); do [ -f <exit file> ] && break; sleep 5; done;
     cat <exit file>`. Repeat until the file is there. Never one call that blocks for the whole
     suite.
  Never give your final answer before the exit-code file exists. The one exception: the run's
  timeout has passed and there is no file, so it was killed; report `fail` and say so.
- Failing tests already on the base branch are listed in `<baseline>`. A failure on that list is
  "already failing on {base}": report it as such, do not diagnose it, and do not fail the gate
  on it. A failure that is not on the list is new and fails the gate.
- When there is a `<regate>` block, this phase was gated before. Unit suites still run in full.
  For each integration and e2e suite, before you run that suite, run `node
  .claude/lib/test-baseline.js last --state-dir .trd-state/{feature} --suite <suite>`. Run the
  tests in `<previous_failures>` plus the tests related to `changedSinceRun`, in place of the
  phase's changed files. The full-run rules above apply to `changedSinceRun`. If it is null, the
  change cannot be read: run that suite in full. If `lastRun` is null, use the rules above.
  If `lastRun` has status `fail` and no failing test ids (crashed or killed), run that suite in
  full, whatever `changedSinceRun` says.
</instructions>
<baseline base="{base_branch}">{baseline failures per suite from
`.trd-state/{feature}/test-battery.json`, or "none captured yet"}</baseline>
<!-- only on a re-gate: a retried phase, or a one-task fix -->
<regate>
  <previous_failures>{per suite, `lastRun.failures` from `test-baseline.js last`, or "none"}</previous_failures>
  <changed_files>the gate reads `changedSinceRun` from `test-baseline.js last` itself: this
  phase's edits happen after this prompt is written</changed_files>
</regate>
```

On a re-gate, fill `<previous_failures>` before dispatching, from
`node .claude/lib/test-baseline.js last --state-dir .trd-state/<feature> --suite <suite>`. Leave
the `<regate>` block out of a phase's first gate.

The gate agent's `Bash` calls hit the same 600 s limit as the command's, which is why the
wait method is in its prompt too.

`{last_checkpoint_commit_or_merge_base}` is `state.checkpoints`'s last entry's `commit` when
one exists, else `git merge-base main HEAD` (phase 1, nothing checkpointed yet).

### 4.4 Interpret the phase result

`Workflow` returns `{ phase, tasks: [{id, status, filesChanged, filesDeleted?, error?}], gate:
{verifyApp, simplify, review: {findings}, coverage: {unit, integration, reason}}, status: "complete"|"failed" }`.

For every task in the result: `implement-state.recordResult(state, id, {status, filesChanged,
filesDeleted, error}, {projectRoot})`. For a task that `markDispatched` stamped, `recordResult`
takes `started_at` and `completed_at` from the dispatch ledger's measured `start` and `stop` rows
for that task's subagent (`task:<id>`); a row it cannot find leaves that time `null`. Never write
either time yourself.

**Then branch on the state `recordResult` wrote, NEVER on the status the workflow returned.**
They disagree exactly when it matters: the attestation check inside `recordResult` flips a
task to `failed` when none of its claimed files exist, and the workflow's own `status` still
says `"success"` because the agent said so. Reading the workflow's value here wrote
`cycle_position = "complete"` over a task the state file had just marked failed, while the
phase-failure branch below — also keyed on the workflow's `status` — never fired. The result
was a phase reported green with a hole in it: precisely the failure the attestation check was
added to catch, defeated by the code that consumes it.

```
after recordResult:
  state.tasks[id].status === "success"  -> set task.cycle_position = "complete"
  state.tasks[id].status === "failed"   -> treat the PHASE as failed; the retry branch
                                            below applies, and the banner names the task
                                            and its `current_problem`
```

Setting `cycle_position` explicitly on success is still this command's job — per
`implement-state.js`'s own documented ambiguity, `recordResult()` deliberately does not
perform the `checks -> complete` skip on a passing result, and this command is the
documented state-write owner.

**`filesDeleted` is not optional when a task's work was removal.** Deleted paths are attested
by ABSENCE; passing them as `filesChanged` fails the zero-of-N check, retries twice more, and
reaches STUCK on work that was done correctly.

**Choose the rerun scope first.** Read `.claude/contracts/rerun-scope.md` (`rerun-scope`): the
anchor is the tree the last green phase gate passed on (the task's own targeted checks, for the
first phase), and `node .claude/lib/rerun-scope.js changed --anchor <commit>` lists the change.
Put the contract's one-line `Rerun scope:` statement in the readout's DECISIONS. A
`full` choice runs the battery below as written; a narrower choice runs the tests that exercise
the changed files and says what it left out. The rules below
(reuse, narrowing, background, baseline) are how the battery then runs. Unsure: ask once with a default (interactive); under `--chained` stop with
`COMMAND STUCK` carrying the question and the default.

**Run the deterministic phase-gate battery** (D8: the command runs the project-wide battery
here; the per-task battery in Step 3.5 was targeted). The gate's `verify-app` already ran the
suite once on this tree, so this step is a check on top of it, never a repeat of it. Four rules
decide what actually runs, in this order:

1. **Reuse, do not run twice.** Before a suite runs, ask
   `node .claude/lib/test-baseline.js reuse --state-dir .trd-state/<feature> --suite <suite>`.
   `reuse: true` means that suite already ran on exactly this tree (same commit, no edit since):
   it is **not run again**, its recorded result stands, and the phase banner says so
   (`phase gate: unit reused from verify-app, same tree, not run again`). A different tree, an
   unrecorded suite or an unreadable tree runs it. So do two cases more: when `run.scope` is
   `related` and your chosen scope is `full`, do not reuse it; run the suite in full. Nor do you
   reuse a run with status `fail` and no failing test ids (crashed or killed): run it in full.
2. **Narrow integration and e2e to the related tests.** Where the runner can, run only the tests
   related to the files the phase changed: Jest `--findRelatedTests <files>`, `vitest related
   <files>`, `pytest` on the test paths that import them. Run the full suite when the rerun-scope
   choice above was `full`, when shared code changed (a shared helper, config, fixtures, a package
   manifest or lockfile), or when the runner cannot narrow. Say which in the banner. Unit suites
   run full: they are fast and a narrow unit run misses what a changed helper broke. Record each run
   with `--scope full` or `--scope related`.
3. **Long suites run in the background.** Ask `node .claude/lib/test-baseline.js background
   --state-dir .trd-state/<feature> --suite <suite> --kind <unit|integration|e2e>`. When it says
   `background: true` (the suite's last recorded duration is near the 600 s Bash limit, or none is
   recorded and the suite is integration or e2e), run it with `Bash({run_in_background: true})`
   and a `timeout` above its runtime (the `timeoutSeconds` it prints), then wait with `Monitor`
   (or the background-completion notice). A foreground call is cut off at 600 s and the result is
   lost. After every run, record it with `record-run` (suite, command, status, duration, failing
   test ids) so the next gate can reuse it and size it.
4. **A failure already on the base branch is not red.** The base branch's failing tests are the
   **baseline**, captured once per feature, on the first phase gate: run the resolved suites on the
   merge base (`git merge-base HEAD <base branch>`) in a temporary `git worktree`
   (`git worktree add --detach <tmp> <merge-base>`, then `git worktree remove --force <tmp>`
   after), and record each with `node .claude/lib/test-baseline.js record-baseline --state-dir
   .trd-state/<feature> --suite <suite> --base <merge-base> --command "<cmd>" --duration <s>
   --failures-file <ids>`. Later gates reuse it. If a suite is too slow to run twice, the first
   gate's failures that also fail on the merge base become the baseline instead. After each suite,
   `node .claude/lib/test-baseline.js compare --state-dir .trd-state/<feature> --suite <suite>
   --failures-file <ids>` splits the failures: those in `baselineFailures` are reported as
   "already failing on <base branch>" and not re-diagnosed; any in `newFailures` is a new failure
   and the gate is red. So is a run with status `fail` and no failing test ids, though
   `compare` reads it as green. `test-battery.json` is a run record: it goes to the records ref with the
   checkpoint write (Step 5.3), never in a commit of its own.

**Resolve the battery command for THIS project — do not assume one.** In priority order:

1. A command named by `stack.md` or `constitution.md` for the full suite.
2. A `package.json` script, preferred in this order: `smoke`, `test:ci`, `test`.
3. The language-conventional runner when its config is present: `pytest` (`pytest.ini`,
   `pyproject.toml`), `go test ./...`, `cargo test`, `bundle exec rspec`, `mvn test`.
4. **None found → SKIP the battery and say so** in the phase banner:
   `phase gate: no project-wide battery resolved — gate rests on verify-app alone`.

**A missing battery is not a phase failure.** Skipping is the correct behaviour: the phase
gate already ran `verify-app` inside the workflow, so the deterministic battery is a second,
project-wide check on top of it — not the only one.

This step read `npm run smoke` literally until 2026-08-16. That is this repository's own
script name, and `scaffold-project.sh` (`copy_contracts()`) ships this file verbatim to every
project while `templates/` carries no smoke harness. In any scaffolded project the command
was missing, Step 4.4 read the non-zero exit as phase failure, and the phase retried three
times and went STUCK — **blaming the tasks for a gate that never existed.** Step 3.5's
per-task `<check_battery>` had been marked "empty for THIS project"; the phase gate got the
same this-repo resolution with none of the marking.

It went undetected through four green end-to-end runs because the executing model routed
around it: one run's own log reads *"No `package.json` exists, so `npm run smoke` … does not
exist in this project"* and it proceeded anyway. **A prompt-based command masks its own
defects, because the executor adapts.** Passing runs are not evidence that a hardcoded path
is correct — only that the model papered over it.

**Red means a new failure.** A battery whose only failing tests are in the baseline (`compare`
returned `red: false`) is not red, and neither is a gate whose `notes` blame only baseline
failures: do not retry the phase for them.

**On phase success** (`status === "complete"` and the resolved battery green, or skipped, or
failing only on tests already failing on the base branch): proceed to Step 5 (`.claude/contracts/implement-trd-5-checkpoint.md`, read when Step 4 started), and list the
baseline-only failures once in the checkpoint's notes as "already failing on <base branch>".

**A stale workflow is not a failed phase.** If every task of the phase failed with "no record with
a prompt", the installed `implement-phase.js` predates briefs: do not retry, end STUCK naming
/rebase-project. Not under `--chained`: `═══ COMMAND STUCK: /implement-trd ═══`, `Reason:` that line,
`Next:` run /rebase-project. Under `--chained`: `[STATUS: /implement-trd] RETURN → STUCK: <that line>`
and no banner.

**On phase failure** (`status === "failed"`, or a *resolved* battery red): the workflow does not
retry itself (§3.4's Error Handling — retry policy is durable state and belongs to this
command). Increment a phase-level retry counter (stored per failed task's `retry_count`,
already incremented by `recordResult`). If every failed task's `retry_count < 3`: re-dispatch
the **whole phase** (back through Step 4.1, so `markDispatched` runs again, and rewriting each brief as Step 3.5 does, `.claude/contracts/implement-trd-3-delegation.md`) (AC-F16.6 — "a retried phase re-runs its whole task set", including tasks
that succeeded on the prior attempt, since `implement-phase.js` has no partial-retry input).
If any failed task's `retry_count >= 3`: STUCK (Step 10.1, `.claude/contracts/implement-trd-10-stuck-errors.md`), naming the task, the phase, and
whether the failure matches a documented risk (Step 1.6).

**Beads (only in beads mode; with `ensemble.beads` off, none of this runs and Step 4.4 is
unchanged).** `<group phases>` below is the comma list of every phase number in the group
(the phase group of Step 4.0) this call covered: `1,2` for the group `[1,2]`, `3` for `[3]`. One gate and one
checkpoint stand for the whole group, so each beads call takes the whole list.

1. After the `recordResult` loop and its `cycle_position` writes, save: `implement-state.save()`
   (Step 4.4 has no save of its own today, and `settle` reads `implement.json` from disk). Without
   it the file still holds the `in_progress` rows `markDispatched` wrote at Step 4.1 and `settle`
   would reopen every task the hook just closed. The `recordResult` results and `cycle_position`
   are saved before `settle` runs, never after.
2. `node .claude/lib/beads.js settle --phase <group phases> --state .trd-state/<feature>/implement.json --state-dir .trd-state/<feature>`
   reopens the bead of every task that is not `success` and closes late any `success` task whose
   close the stop hook missed.
3. On the retry or STUCK branch above, also record the failed gate on each phase bead with the
   block below, run as one shell call (a shell variable does not outlive its call). The quoted
   heredoc keeps an apostrophe in the coverage `reason` intact; never paste the JSON inside single
   quotes. `gate.coverage` is as the workflow returned it; strategy as Step 1.4 resolved it. Each
   failed attempt of a retried phase adds its own comment. The retry re-dispatches the whole phase
   through Step 4.1, so a task that succeeded before is claimed again and the stop hook closes it
   again.

```bash
IFS= read -r COVERAGE_JSON <<'COVERAGE_EOF'
<gate.coverage as one line of JSON>
COVERAGE_EOF
node .claude/lib/beads.js phase --phase <group phases> --result FAIL --strategy <strategy> --state-dir .trd-state/<feature> --coverage "$COVERAGE_JSON"
```

A failed beads call is one ISSUES line and never changes the phase result.

---

