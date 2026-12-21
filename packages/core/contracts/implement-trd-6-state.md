## Step 6: State Management

**Task vs Agent:** this command does not use the platform's `TaskCreate`/`TaskUpdate`/`TaskList`
work-list tools. The task graph — dependency chains, eligibility waves, file-conflict
serialization — is now computed deterministically by `packages/core/lib/task-graph.js`, and
dispatch is a single `Workflow` call per phase rather than a claimed-and-tracked TaskTools
item per stage. `constitution.md` Principle 1's "orchestrator owns the task list" still holds
for the **subagent-nesting** question this command answers by construction: it never lets a
subagent spawn a subagent, because it never spawns per-task subagents itself — the phase
workflow does, and workflow-started agents have no `Agent` tool at all (§1.3 of the TRD).

### State File Location

`.trd-state/<trd-name>/implement.json`

### State File Schema

```json
{
  "version": "4.0.0",
  "trd_file": "docs/TRD/<feature>.md",
  "trd_hash": "<sha256>",
  "branch": "<branch-name>",
  "strategy": "tdd|characterization|test-after|bug-fix|refactor|flexible",
  "phase_cursor": 1,
  "tasks": {
    "TRD-XXX": {
      "description": "Task description",
      "phase": 1,
      "status": "pending|in_progress|success|failed|blocked",
      "cycle_position": "implement|checks|debug|complete",
      "current_problem": "Description or null",
      "retry_count": 0,
      "files_changed": [],
      "commit": "sha or null",
      "dispatched_at": "ISO8601 - set by markDispatched (Step 4.1) before each dispatch",
      "started_at": "ISO8601 or null - the task subagent's ledger start row",
      "completed_at": "ISO8601 or null - its ledger stop row, on success"
    }
  },
  "checkpoints": [
    {
      "phase": 1,
      "commit": "sha",
      "review": { "findings": 0 },
      "coverage": { "unit": 87.5, "integration": 62, "reason": null },
      "timestamp": "ISO8601"
    }
  ],
  "recovery": {
    "last_healthy_checkpoint": "sha",
    "last_checkpoint_timestamp": "ISO8601",
    "interrupted": false,
    "interrupt_reason": null
  },
  "functional_verification": {
    "prd_resolved": true,
    "source_kind": "prd | reproduction | intended-change | behaviour-preserved | none",
    "prd_path": "docs/PRD/<feature>.md or null",
    "target": { "environment": "<name> | null", "source": "trd | none" },
    "environments": {
      "<environment name from verification.md §1>": {
        "status": "usable | unusable | needs-owner",
        "reason": "<one line>",
        "need": "<what the owner must do — needs-owner only>",
        "default": "criteria needing it resolve not_verifiable — needs-owner only"
      }
    },
    "runs": [
      { "n": 1, "command": "/implement-trd | /verify-build", "scope": "full | targeted",
        "started_at": "ISO8601", "finished_at": "ISO8601 | null", "outcome": "<outcome> | abandoned | null",
        "open": ["<criterion id not met>"] }
    ],
    "ruling": { "outcome": "ship | fix | drop", "criterion": "<id> | null", "by": "<who>", "recorded_at": "ISO8601" }
  },
  "audit": {
    "return": "<the text after RETURN → of Step 7.3's last call, or error: <why>>",
    "runId": "<the pending round's run id when return is passed, close deferred; else null>",
    "calls": 1
  }
}
```

**On `checkpoints[].coverage`:** the unit and integration percentages the phase gate reported, as the test runner printed them; a figure the project does not report is `null` with a `reason`. Checkpoints written before this field existed either lack it or carry an ad-hoc `{unit, integration}` with no `reason`, written as a fraction from 0 to 1 (`0.959` meant 95.9%) and with `0` standing for "not measured"; a reader must not treat those as percentages (no `reason` key marks them).

**On `functional_verification` (present whenever verification runs — i.e. absent
`--no-verify` — FV-B005):**
`prd_resolved`/`source_kind`/`prd_path` (and `derive_dispatched`, set when the derive agent is dispatched) are written by Step 3.6 at PRD-resolution time, not by
the loop itself — `verification-state.json` and `verification-report.md` (both written by the
workflow's Judge agent, §3.3a) are the loop's own durable record; this field exists only to
carry facts that predate the loop and would otherwise be lost to it. Step 3.6 runs hundreds of
tool calls before Step 8, across a possible compaction, so `not run: no success definition derivable` cannot survive as in-context
memory (the same reasoning `.claude/rules/async-discipline.md`'s dispatch ledger exists for
— see its "Orchestration pattern" section). It is set on the in-memory `state` object, not
written to disk on its own, so that Step 4.1's `implement-state.save()` — which writes the
whole object — carries it forward rather than clobbering it. Step 8 reads `prd_resolved`
first and, only when it is `true` (or, defensively, the field is missing altogether, which
under the default verification pass can only mean the state write was lost), falls through to
checking whether `success-definition.md` exists on disk. This keeps the
three outcomes §3.1 requires distinct: `prd_resolved: false` → `not run: no success definition derivable`;
`prd_resolved: true` and the definition file absent → `not run: no definition produced`
(the derive agent died); `prd_resolved: true` and the file present with zero rows → AC-3's
legitimate empty definition, which Step 8 does NOT report as either `not run` case.

`environments` and `target` are written by §3.6a, added to the same object the same way — set in memory,
then persisted, never a bare `writeFileSync` — and read back at §8.1a (and, on the
`--verify --resume` path, by §8.2 first, to decide whether §3.6a needs to run at all). Its
keys are the environment names declared in `verification.md`'s §1 (the copy the path form prints); a name
absent from this map is a name §3.6a did not see declared.

**On `functional_verification.runs` and `ruling`** (cap-verification-runs-per-feature): `runs`
is the append-only list of counted verification runs and its length is the count; only
`verification-runs.js` writes it (`start`, `finish`), and `implement-state.save()` merges it back
from disk on every save of `implement.json`, so a stale in-memory `state` cannot shorten it.
This command copies the CLI's printed `runs` into `state` before its next save anyway. `ruling`
is the PM's recorded decision (`record-ruling`); this command never writes it. Both are absent
until a run is counted or a ruling is recorded, and `--reset-state` clears them.

**On `cycle_position`:** reduced to `implement-state.js`'s exported `CYCLE_ORDER` —
`implement | checks | debug | complete`. The v3.2.0 five-position enum
(`verify_red|verify|debug|simplify|verify_post_simplify|review`) no longer exists; `status.js`
imports `CYCLE_ORDER` from the same module (D5) so the two cannot drift.

### Beads mirror files (only with `ensemble.beads` on)

With `ensemble.beads` off neither file exists and no `br` call is made. In beads mode, `beads.js`
and the `beads-lifecycle.js` stop hook write two more run records beside `implement.json`; they go
to the records ref with the rest (Step 5.3, §9.1), never in a commit:

- `.trd-state/<feature>/beads.json`: the bead-id map,
  `{"version":1,"slug","epic","phases":{"<N>":"<id>"},"tasks":{"<ID>":"<id>"}}`, rebuilt by every
  `scaffold` and written atomically. `settle`, `phase`, `claim`, `close-epic` and the hook read it.
- `.trd-state/<feature>/beads-log.jsonl`: one JSON line `{ts, verb, task, argv0, args, exit,
  error}` per failed `br` call, appended by `beads.js` and the hook. `beads.js failures --since
  <ISO>` counts the lines since a time; the readout reads it. When no feature resolves, the lines
  go to the shared `.trd-state/_beads-log.jsonl` instead.

Neither file is read to decide anything about the build: `implement.json` stays authoritative.

### Session vs Persistent State

| Scope | Storage | Purpose |
|-------|---------|---------|
| Persistent | `.trd-state/*/implement.json` | Cross-session recovery, audit trail |

There is no session-scoped TaskTools mirror in this design — dispatch is per-phase via
`Workflow`, not per-task via claimed TaskTools items (see Execution Model in implement-trd.md).

---

