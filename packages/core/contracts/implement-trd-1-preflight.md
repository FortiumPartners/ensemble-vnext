## Step 1: Preflight

### 1.0 Start the run — your first action, before anything else

Run this before 1.1, before any Skill, Workflow or Agent call, with the TRD path argument when
the user input (`## User Input`, in implement-trd.md) names one (omit `--trd` when it does not; the script then only prints the steps):

```bash
node .claude/lib/implement-start.js --trd <trd-path>
```

It restores the feature's records if this worktree lacks them, writes
`.trd-state/<feature>/implement.json` with every task `pending` (touching nothing when the file
shows work, the feature is closed, or the records ref could not be read), and prints one JSON
object: `created`, `stateFile`, `steps`, and `outcome` / `closed` / `error` where they apply.
**Follow `steps`, in order: this command's pipeline is Step 4's `Workflow(implement-phase, …)`
per phase group, Step 7's review and audit, Step 8's verification, and Step 9's readout. A run that
hands the tasks to an agent of its own choosing is not this command.** An `error` is not a stop:
Step 3 decides what a bad TRD means. Call it again, with the resolved path, after Step 1.3's branch
switch (so the file carries the branch the work is on) and, with `--reset`, after `--reset-state`
(Step 2.1).

**In this step, never print, read or load the resolved feature's `implement.json`.** The script
writes it and its JSON object says all this step needs: do not `cat` the file to check on it, alone
or at the end of another command. Its contents belong to the state check, which starts by reading its
own step files (the hand-off at the end of this file). The one thing here that looks inside
such files is 1.2's search for a TRD, and only when neither the argument nor the branch names one.

**1.0a Refuse an installed workflow that predates contracts by path.**

Right after 1.0, before 1.1, check that the installed workflows take their contracts, notes and
briefs by path: `implement-phase` always, plus `verify-functional` unless `--no-verify` or
`--chained` skips verification.

```bash
node .claude/lib/workflow-inputs.js check implement-phase verify-functional
```

With `--no-verify` or `--chained`, leave `verify-functional` off that line: verification is skipped, so
an old `verify-functional.js` is not a reason to refuse the run.

Exit 0 prints nothing: carry on. Any other exit (it prints one line per stale workflow; a missing
`.claude/lib/workflow-inputs.js` also exits non-zero) ends the run STUCK, quoting the printed line
(or "workflow-inputs.js missing") and naming /rebase-project, in the form the run is in:

- Ordinarily:
  ```
  ═══ COMMAND STUCK: /implement-trd ═══
  Reason: <the printed line>
  Next:   run /rebase-project
  ```
  then `.claude/hooks/notify-complete.sh "implement-trd" "stuck" "<the printed line>"`, as every STUCK
  ending does.
- Under `--chained` (§3.7) emit no banner — the caller owns the run's only terminator:
  ```
  [STATUS: /implement-trd] RETURN → STUCK: <the printed line> — run /rebase-project
  ```

### 1.1 Load Constitution

Read `.claude/rules/constitution.md`. Extract quality gates from its `## Quality Gates`
section: the unit and integration coverage floors.

**There is no default. If you cannot read a floor from the constitution, say so and carry
on with coverage unenforced** — report it in the phase gate's output as
`coverage floor unreadable — not enforced`, and never substitute a number.

A default here is worse than no gate. This text used to read *"default: 80%"* / *"default:
70%"* while the shipped constitution states 60% / 50%, so the one path that fires when the
parse fails silently imposed a gate 20 points stricter than the project's own standard —
invented strictness, in a document whose own authoring rules forbid exactly that
(`trd-authoring.md`: source the severity, not just the requirement). The floors are the
project's considered answer; if they cannot be read, that is a fact to report, not a gap
to fill.

### 1.2 TRD Selection (branch-derived, D13)

The legacy per-tree active-TRD pointer file under `.trd-state/` is not part of this chain,
and its absence is never an error — `.gitignore` untracks it deliberately; see that file's
comment for why a git-tracked pointer breaks two worktrees off one repo. **Priority order,
stopping at the first hit:**

1. **Explicit path argument** — the user input names a TRD path that exists. This step is
   first because it is a user override (AC-F11.2): an explicit argument must win even when
   the branch would resolve to something else.
2. **Branch-derived** — read the current branch (`git branch --show-current`) and parse it
   against the two documented patterns from `.claude/rules/process.md`'s "## Branch Naming"
   (`<issue-id>-<session>`, `feature/<trd-name>/<session>`); match the derived slug against
   `docs/TRD/*.md` filenames and `.trd-state/*/` directory names. Skip any state directory
   whose `implement.json` has `trd_file` null or `"kind": "task"` — that is an interrupted
   `/task` run, never a TRD.
3. **Single in-progress** — exactly one `.trd-state/*/implement.json` exists with
   uncompleted tasks and no `closed.json` beside it; use its `trd_file`. Do not count an
   `implement.json` whose `trd_file` is null or whose `kind` is `"task"` (an interrupted
   `/task` run), nor one with every task `pending` and no checkpoint: that is a start file
   written by Step 1.0, not work in progress.
4. **STUCK** — emit `═══ COMMAND STUCK ═══` naming the current branch and every candidate
   TRD/state-dir found in steps 2–3. This is a legitimate `AskUserQuestion` case under
   `autonomy.md` case 2 (information that cannot be derived), but STUCK with the candidates
   listed is the cheaper answer and is preferred.

**Validation:** Must contain a "Master Task List" section, parsed by `trd-parser.js` (Step 3) —
see Step 3's Error Handling (`.claude/contracts/implement-trd-3-parse.md`, opened when Step 3
starts) for what a missing or unparseable section does.

**Closed-feature guard (D13, §3.5).** Whichever of steps 1–3 above resolved the TRD, and in
every mode this command runs in — plain, `--resume`, `--reconcile`, `--reset-state`,
`--chained` — stop right here, before `### 1.3` switches branches, before `### 1.3a` writes the
feature pointer, and before `### 2.1`'s `--reset-state` deletes state. **The one exception is
`--shipping`, and only together with `--reconcile --chained`** (§3.7): that combination passes
this guard and runs on, with no `### 1.3` branch switch, no `### 1.3a` write and `closed.json`
left exactly as it is; the run stays on the current branch. A lone `--shipping` — without
`--reconcile` and `--chained` both — gets no exception and meets this guard like any other run. `<feature>` is the TRD's
basename without its extension (the rule `/close-feature`'s §3.2 shares with `router.py`'s
`derive_feature()`). First restore the feature's records if this worktree lacks them, so a
closed feature reads as closed on a fresh checkout:

```bash
node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>
```

Any outcome but `present` or `restored` means no record: carry on as today. A `failed` outcome is one ISSUES line, "records ref could not be fetched". Then, if `.trd-state/<feature>/closed.json` exists:

- Ordinarily, end the run:
  ```
  ═══ COMMAND STUCK: /implement-trd ═══
  Reason: <feature> was closed on <date>
  Next:   delete .trd-state/<feature>/closed.json to reopen
  ```
  (`<date>` is the record's `closedAt`.)
- Under `--chained` (§3.7) emit no banner — the caller owns the run's only terminator — and
  report the same reason on the handoff line instead:
  ```
  [STATUS: /implement-trd] RETURN → STUCK: <feature> was closed on <date> — delete .trd-state/<feature>/closed.json to reopen
  ```

This is the one place the stop belongs: a resumed run that proceeded past here would repopulate
`.trd-state/current.json` and reopen the feature while its close record still says closed —
reopening is a decision (delete `closed.json`), never a side effect of resuming.

### 1.3 Git Branch Management

Branch naming: `<issue-id>-<session>` or `feature/<trd-name>/<session>` — the same two
patterns Step 1.2 parses to derive the active TRD, so a branch created here resolves
correctly on the next invocation with no argument.

1. Check `git status` for current branch
2. Switch to feature branch (create if missing)
3. Ensure working directory is clean (suggest `git stash` if dirty)
4. Run `node .claude/lib/implement-start.js --trd <resolved TRD path>` again, so `implement.json`
   carries the branch the work is on (Step 1.0). Do not open the file to confirm it.

### 1.3a Write the feature pointer — `.trd-state/current.json`

**Do this once the TRD and branch are both known, before Step 3 builds the graph.**

```json
{ "prd": "<path or null>", "trd": "<resolved TRD path>",
  "status": ".trd-state/<feature>/implement.json", "branch": "<branch>" }
```

Preserve any key you cannot determine rather than nulling it — a `--resume` run that
rediscovers the TRD from the branch must not blank a `prd` a previous run recorded.

**This is not bookkeeping.** Three consumers read this file and each degrades differently
without it:

- `dispatch-ledger.js` resolves the ledger path through it. With a null `trd` it falls back
  to `.trd-state/_dispatch.jsonl` — it still records, so nothing looks broken, but every
  feature's dispatches pile into one undifferentiated file.
- `notify-complete.sh` derives `NOTIFY_FEATURE` from it; a null yields an empty variable in
  the user's webhook payload.
- The SessionStart context banner reads it to answer "what are we working on?" — the whole
  point of the pointer.

Measured 2026-08-16: three real runs produced a populated
`.trd-state/<feature>/implement.json` alongside an all-null `current.json`, and the ledger
duly wrote to the fallback path. The rework dropped this step — the pre-rework command
wrote the pointer during branch management and no task in this TRD carried it forward.
**Silent degradation is what makes it worth an explicit step:** every consumer has a
fallback, so nothing fails loudly and the omission survives a full run looking like success.

### 1.4 Strategy Detection

**Priority:** Explicit argument > TRD declaration > Constitution default > Auto-detect > Default (`tdd`)

| Strategy | Behavior | Auto-detect Keywords |
|----------|----------|---------------------|
| `tdd` | Implementer writes the failing test and the fix in the same task; block on failures | (default) |
| `characterization` | Document AS-IS, failures informational | legacy, brownfield, untested |
| `test-after` | Implement then test | prototype, spike, POC |
| `bug-fix` | Reproduce -> failing test -> fix | bug fix, regression, defect |
| `refactor` | Tests pass before AND after | refactor, optimize, tech debt |
| `flexible` | No enforcement, log only | (explicit only) |

**Note on `tdd` (changed from v3.2.0):** the old model had `verify-app` write RED in a
separate stage before the implementer ran. The per-task cycle is now one agent invocation
(D8) — no separate RED dispatch exists in `implement-phase.js`. For `tdd` strategy, the
per-task prompt (Step 3.5) instructs the implementer to write the failing test and the
minimal fix **within its own task**, not to wait for a prior stage's output. This is a
documented deviation from `task-delegation.md`'s `<strategy_instructions>` text, which still
describes RED as something the implementer "receives" — see this task's deliverables for the
finding.

### 1.5 Concurrent Execution Check

Check for `.trd-state/<trd-name>/implement.lock`:
- If recent (<30 min): Warn user, offer "wait"/"force"/"abort"
- Create lock on start with session_id, timestamp
- Release lock on exit or staleness
- A lock whose `session_id` is this session belongs to the calling run: a `--chained` run in the
  same session proceeds without the wait/force/abort prompt and leaves the lock for its caller to
  release. Step 7.3's audit nests `/implement-trd --reconcile --chained` (its fix run) inside the
  run that holds the lock, and without this rule every default run with an audit gap would stop
  on its own lock.

### 1.6 Load Non-Goals and Risks

**Non-Goals (TRD Section 8):** Extract as hard boundaries. Agents MUST reject work in non-goal categories.

**Risks (TRD Section 7):** Extract PRD risks, technical risks, implementation risks, contingency plans. Used during self-debug (Step 3.5's check battery instruction) for risk matching.

**Preflight ends here.** Next is Step 2, and its first action is a Read, not a command: Read
`.claude/contracts/implement-trd-2-state-check.md` and then
`.claude/contracts/implement-trd-6-state.md` (with --reset-state, --reconcile, --resume or
--continue, Read `.claude/contracts/implement-trd-2-resume-flags.md` before both). Only after those
Reads open `implement.json`.

---

