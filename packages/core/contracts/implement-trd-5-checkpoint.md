## Step 5: Phase Checkpoint

After a phase's `Workflow` call returns `status: "complete"` and the resolved battery is green (or was skipped):

### 5.1 Git Checkpoint — product code only

**Sunstone quality gate (only with `ensemble.sunstoneMetrics` on).** Before the commit, run
`node .claude/lib/sunstone-reqs.js gate --phase "$N" --coverage "$COVERAGE_JSON" --strategy <strategy> --unit-floor <Step 1.1 unit floor> --int-floor <Step 1.1 integration floor> --battery <green|skipped|baseline>`
(strategy as §1.4 resolved it, `tdd` by default; floors as Step 1.1 read them; `--battery` is the
Step 4 result). It prints one JSON line. Only `enabled: true` with a non-null `commit` changes the
message: use that `commit` string as the commit message instead of the line below, and keep the
printed `line` for 5.2 as `qualityGate`. `enabled: false` (the setting is off), a null `commit`
(gate failed, or battery not green) or a gate call that errors leaves the commit message below
exactly as it is; an error is one ISSUES line and never blocks the checkpoint.

```bash
git add -A -- . ':(exclude).trd-state'
git diff --cached --quiet || git commit -m "chore(phase {N}): checkpoint (battery {green|red|skipped}; verify-app {status})"
COMMIT_SHA=$(git rev-parse HEAD)
```

**Beads (only with `ensemble.beads` on).** The stage line becomes
`git add -A -- . ':(exclude).trd-state' ':(exclude).beads'`, so the beads store (`.beads/`, which
`br init` only partly ignores) never enters the checkpoint commit. With `ensemble.beads` off the
line above is unchanged. `.beads/` stays untracked for the life of the feature; `/ship-build`'s
readout will list it as an untracked path.

`.trd-state/` is git-ignored and excluded from the add (records a project still tracks from
before the cutover would otherwise be staged): this commit carries product code only, and no
staging or commit step in this command names a run-record path. A phase that changed nothing has
nothing staged, so the commit is skipped and `COMMIT_SHA` is the previous commit. A commit
that fails for any other reason (a hook, signing) is a real failure: never record the
previous commit as this phase's checkpoint. Read `COMMIT_SHA` after the commit, never before.

Commit only — no branch push here. Pushing the branch after every phase buys nothing but network
round-trips: nobody reads a phase-N branch mid-run, and the branch is pushed once, at Step 9,
after the whole run (including Step 7.2's review fixes) is on it. (The records-ref write in 5.3
does push, but only the feature's records ref, never the branch.)

### 5.2 Update State

```bash
node -e '
  const { load, checkpoint, save } = require("./.claude/lib/implement-state");
  const parse = (s) => { if (!s) return undefined; try { return JSON.parse(s); } catch (e) { return undefined; } };
  const state = load(process.argv[1]);
  checkpoint(state, Number(process.argv[2]), { commit: process.argv[3], review: parse(process.argv[4]), coverage: parse(process.argv[5]), qualityGate: process.argv[6] });
  save(process.argv[1], state);
' ".trd-state/<trd-name>/implement.json" "$N" "$COMMIT_SHA" "$REVIEW_JSON" "$COVERAGE_JSON" "$QUALITY_GATE_LINE"
```

`$QUALITY_GATE_LINE` is the gate's printed `line` from 5.1 when the setting is on, and empty
otherwise; an empty one leaves the checkpoint record without a `quality_gate` field.

`$COVERAGE_JSON` is the JSON of the workflow's `gate.coverage` (`$REVIEW_JSON` likewise of
`gate.review`). An empty or unparsable argument never aborts the checkpoint: a bad coverage
argument leaves `checkpoint()` to record nulls with its default reason, a bad review one is
stored as `null`. The state file is read with `load()`, not `require()`, because `require`
treats a path starting `.trd-state/` as a package name and fails.

Advance `phase_cursor`.

**Beads (only in beads mode; with `ensemble.beads` off this call is not made).** After
`checkpoint()` and `save()` above, write the gate comment and close each phase bead of the group
(`<group phases>` is the comma list of every phase number in the group, Step 4.4):

```bash
COVERAGE_JSON=$(node -e '
  const s = require("./.claude/lib/implement-state").load(process.argv[1]);
  const c = s.checkpoints[s.checkpoints.length - 1];
  process.stdout.write(JSON.stringify(c.coverage));
' ".trd-state/<feature>/implement.json")
node .claude/lib/beads.js phase --phase <group phases> --result PASS --coverage "$COVERAGE_JSON" --strategy <strategy> --state-dir .trd-state/<feature>
```

Run it as one shell call. `$COVERAGE_JSON` is the stored `coverage` of the checkpoint just
saved, double-quoted so the shell keeps it as one argument, not a figure re-measured. A failed call is one ISSUES line and never blocks the checkpoint.

### 5.3 Write the Phase Checkpoint to the Records Ref

```bash
node .claude/lib/record-ref.js write --state-dir .trd-state/<feature> --command /implement-trd --step "phase N checkpoint"
```

Under `--shipping` the same write happens (records are not product code). Outcome handling is
in `.claude/contracts/command-completion.md`, "Run records go to the records ref": report a bad outcome
as one ISSUES line, never STUCK.

### 5.4 Context Management at Phase Boundary — DO NOT PAUSE

**Phase boundaries are NOT user-pause points.** After a phase checkpoint, emit the PHASE
banner (per `.claude/rules/command-status.md`) and **immediately spawn the next phase in
the same orchestration loop** (Step 4, `.claude/contracts/implement-trd-4-phase-loop.md`) — no "Run /compact" prompt, no waiting for user input.

```
[STATUS: /implement-trd] PHASE {N}/{M} COMPLETE → {completed-task-count} tasks success, battery {green|skipped}, commit {sha}
```

**Then print the discovery channel**, which is separate from review findings — a review
finding is about code that was written; a discovery is about work that was NOT done:

```bash
node -e 'process.stdout.write(require("./.claude/lib/discovered").render(".trd-state/<feature>", {phase: <N>}))'
```

It prints nothing when nothing was recorded, deliberately: an empty "DISCOVERED: none"
section reads as "checked, found none", and that is a different claim from "nothing was
recorded". Do not synthesise one.

**Discoveries are NOT a pause condition and NOT auto-actioned.** Print them and continue.
To act on one, it goes into the TRD and the next `--resume` picks it up through the normal
parse → graph → dispatch path — never by injecting a task into a dispatch already in
flight, which would leave the wave partition, the file-conflict serialization and the phase
gate all computed against a task set that no longer exists.

Then continue into the next phase, at Step 4 again (`.claude/contracts/implement-trd-4-phase-loop.md`,
already read in this run). After the last phase, go to Step 7: read
`.claude/contracts/implement-trd-7-review-audit.md` now, before anything else in that step. Pause ONLY on the explicit conditions enumerated in
Step 10 (`.claude/contracts/implement-trd-10-stuck-errors.md`) (STUCK with retry exhaustion, unrecoverable error, user `Ctrl+C`). Routine phase
transitions are NOT pause conditions.

**Compaction is automatic, not user-driven.** `/compact` will auto-fire at ~95% context;
the `precompact.js` hook captures the in-flight task + recent decisions into
`.trd-state/<feature>/session-log.md` before summarization. The state file (`implement.json`)
preserves all task-level progress across compaction independently. The loop survives both.

**Decision-trail durability (PreCompact hook).** When `/compact` runs — or auto-compaction
triggers at ~95% context — the `precompact.js` hook appends a structured checkpoint to
`.trd-state/<feature>/session-log.md` capturing the in-flight task, retry context, and
recent completions. After compaction, **re-read `session-log.md` first** to recover the
reasoning trail; if you have decision rationale or open questions from the just-summarized
turns that aren't captured in `implement.json`, append them under the most recent
**Decisions & rationale** section of the log before continuing the loop. Treat the log as
the durable companion to `implement.json` — state records *what* happened, the log records
*why*.

---

