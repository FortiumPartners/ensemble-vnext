## Step 2: Resume and Recovery

### 2.1 Handle --reset-state

If provided:
1. Display current progress summary
2. Require "confirm" to proceed
3. Delete state file and start fresh, then run
   `node .claude/lib/implement-start.js --trd <resolved TRD path> --reset` to write the new start
   file (Step 1.0); `--reset` stops the records ref from bringing the deleted file back

### 2.1a Handle --reconcile

**`--reconcile` is a different verb from `--resume`, and the difference is the whole point.**

`--resume` re-dispatches anything not `status: "success"`. A task *falsely* marked success is
therefore **skipped**, and the run reports a clean pass over a hole. Measured in
`lightning-lane-dining` on 2026-09-09: four tasks sat as success with no code behind them —
`engine/transports.ts` and `engine/acquire.ts` never written — and re-running could not repair
them. They had to be re-entered as new tasks by hand after `/audit-build` found them.

`--reconcile` disbelieves the claim:

```bash
node -e '
  const { load, reconcile, save } = require("./.claude/lib/implement-state");
  const p = ".trd-state/<feature>/implement.json";
  const state = load(p);
  const { reopened, checked } = reconcile(state);
  save(p, state);
  console.log(JSON.stringify({ reopened, checked }));
'
```

**First, promote blocking discoveries into the TRD.** This is what makes the in-flight
carve-out real: an issue found while reviewing or testing THIS feature was recorded as a
discovery, and this is where it becomes a task.

```bash
node -e '
  const d = require("./.claude/lib/discovered");
  const dir = ".trd-state/<feature>";
  const { added, skipped } = d.promoteToTrd("<trd-path>", d.readAll(dir));
  console.log(JSON.stringify({ added, skipped }));
'
```

A task promoted from an `/audit-build` discovery carries one extra instruction in its
description: find and fix every instance of this weakness across the feature's touched files,
and list each one fixed — the fix run fixes the class, not just the instance the audit saw.

Only `blocksFeature: true` discoveries promote, and `kind: risk` never does — a risk is
something to watch, not something to build. Everything else stays a reported finding. That
filter is the whole defence against a feature absorbing every bug anyone noticed while
working on it.

Then proceed as a normal run: Step 3 (after §2.3's state check in
`.claude/contracts/implement-trd-2-state-check.md`; Step 3 starts by reading
`.claude/contracts/implement-trd-3-parse.md`) rebuilds the graph from the TRD — so tasks **added since
the last run** (an `/audit-build` gap written in, a promoted discovery) enter through the
normal parse→graph→dispatch path with no special handling — and the phase loop (Step 4,
`.claude/contracts/implement-trd-4-phase-loop.md`) dispatches
everything outstanding, including whatever `reconcile` just reopened.

**Report what it reopened, in the DISPATCHED banner and the completion report.** A task moving
from success back to pending is the command admitting it was wrong, and hiding that is how the
original failure stayed invisible.

`reconcile` is narrow by design: a task is only reopened when **none** of its claimed files
exists. One missing file among several is a rename or a typo in the report, not a phantom.

### 2.2 Handle --resume/--continue

These flags have identical behavior:

**1. Load state:**

```bash
node -e '
  const { load } = require("./.claude/lib/implement-state");
  console.log(JSON.stringify(load(process.argv[1])));
' ".trd-state/<trd-name>/implement.json"
```

**2. Verify Git State**

```bash
git log --oneline -1 {checkpoint_commit}
```

If checkpoint commit missing, offer: "pull" / "ignore" / "reset"

**3. Resume point.** Set `phase_cursor` to the last incomplete phase (the first phase with any
task not `status: "success"`). There is no per-task TaskTools re-expansion step — Step 3 rebuilds
the graph from the TRD on every invocation (parsing is cheap and deterministic), and Step 4
re-dispatches whichever phase `phase_cursor` names. A task already `status: "success"` is
excluded from that phase's wave partition before the `Workflow` call is made, so a resumed
phase does not re-implement finished work — see Step 4.2 (`.claude/contracts/implement-trd-4-phase-loop.md`).

A task's `cycle_position` (`implement | checks | debug | complete`, per `implement-state.js`
`CYCLE_ORDER`) is a **diagnostic** field on resume, not a re-entry point: because dispatch is
per-phase (not per-task), there is no partial-phase resume finer than "this task is done" /
"this task is not done yet". A task stuck mid-cycle from a killed session is simply re-run
whole the next time its phase's `Workflow` call fires.

