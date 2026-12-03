# TRD: span-traces-in-sunstone-form

**Source PRD**: None — small change decided in session (workplan sunstone-metrics, feature F-7,
roadmap item 7 in `docs/plans/sunstone-metrics/roadmap.md`; owner rulings of 2026-12-02)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | With `ensemble.sunstoneMetrics` on, every framework command run the run log closes (complete, stuck or cancelled) leaves exactly one trace at `<project root>/.ensemble/state/toolchain/trace-<runId>.jsonl`, `runId` being the command run log's run id, in the line form of Sunstone's `run-trace.js` at commit c9a147fe | your instruction, 2026-12-03 (roadmap item 7 brief) | yes |
| O2 | Every span time in that trace is a measured reading: the run log's start and end times (root span), dispatch-ledger start and stop rows (tasks, phase gates, other subagents), `implement.json` checkpoint times (phase ends), and the session file's `AskUserQuestion` tool-call and tool-result times (human waits). A span with no measured end is written unfinished (`span_start` only); a span with no measured start is not written | your instruction, 2026-12-03 | yes |
| O3 | `packages/core/scripts/run-trace-summary.js` (a port of `summarize`, `briefSummary` and `formatSummary` from Sunstone's `run-trace.js`, Apache-2.0, attributed) prints, for the same trace file, the same bytes as Sunstone's own code in its `--json`, `--brief` and text forms, with the same keys in the same order and no `health` key | your instruction, 2026-12-03 | yes |
| O4 | With `ensemble.sunstoneMetrics` off (absent, `false`, or anything but literal `true`), no trace and no `.ensemble/` directory is written, the trace writer is never started, and the run log's own lines and pointer are written exactly as before | your instruction, 2026-12-03; roadmap out-of-scope fence ("Any change to what is written when ... off") | yes |

## Intended Change

**Before** (checked 2026-12-03 on `feature/70-span-traces-in-sunstone-form` at `94353e44`): nothing
in this repository writes under `.ensemble/state/toolchain/`. The command run log
(`packages/core/hooks/lib/command-log.js`) writes a `start` and an `end` line per framework command
run to `.trd-state/_command-log.jsonl`, and an open-run pointer, and nothing else. There is no trace
summary script.

**After**:

1. When the run log closes a run (its three paths: `endRun` from `notify-complete.sh`;
   `cancelOpenRun` on SessionEnd; the `next-command` cancel inside `startRun`), and
   `ensemble.sunstoneMetrics` is literally `true` in `<root>/.claude/settings.json`, it starts the
   trace writer as a **detached background process** (`spawn` with `detached: true`,
   `stdio: 'ignore'`, `unref()`), handing it the closed run's id, command, session, start and end
   times, outcome, and (on SessionEnd) the payload's `transcript_path`. In `startRun` this happens
   only after the new run's `start` line and pointer are written. The writer builds the span tree from
   measured records only and writes it once to `<root>/.ensemble/state/toolchain/trace-<runId>.jsonl`,
   creating `<root>/.ensemble/state/.gitignore` = `*\n` on first use, as Sunstone's `ensureStateDir`
   does.
2. A trace written from a fixture `/implement-trd` run (root, two phases, tasks including a retried
   and a failed attempt, a gate, an unrelated subagent, an answered and an unanswered
   `AskUserQuestion`) passes `expectSameForm` against
   `test/fixtures/sunstone/conformance-samples/trace-run-sample-1.jsonl` with each line's `attrs`
   emptied on both sides, because `attrs` is an open object whose keys are ours. Separately, the test
   checks every `attrs` value is a string and each span carries the attrs keys the span table lists.
3. `node packages/core/scripts/run-trace-summary.js --run-id <id> [--project-root <dir>] [--json | --brief]`
   prints what Sunstone's `toolchain-cli trace summarize` prints for the same file. The proof is a
   differential test that loads a byte-for-byte vendored copy of Sunstone's `run-trace.js` (pinned by
   SHA-256), runs it through the same CLI recipe, and compares the bytes. It runs over our fixture
   trace and over Sunstone's captured `trace-run-sample-1.jsonl`, whose captured outputs
   (`trace-summary-outputs.txt`) our script must also reproduce once the capture's absolute path is
   substituted.
4. With the setting off, the same fixture run starts no writer, writes no trace and creates no
   `.ensemble/`.

**The span tree** (names and kinds are ours, inside Sunstone's kind vocabulary; every attrs value is a
string):

| Span | `name` | `kind` | parent | start / end from | attrs |
|------|--------|--------|--------|------------------|-------|
| command run | the bare command, e.g. `implement-trd` | `phase` | `null` | run-log start `ts` / end `ts` for `complete` and `stuck`; a `cancelled` run is left unfinished (see Decision) | `command`, `session_id`, `outcome` (`complete`, `stuck`, `cancelled`), all on `span_start` |
| `/implement-trd` phase | `phase` | `phase` | root | earliest start among its task and gate spans / the timestamp `implement-state.js` `checkpoint()` stamped when the checkpoint was recorded; no in-run checkpoint → unfinished; no task or gate span → not written | `phase` |
| task attempt | `task` | `agent` | its phase span, else root | ledger `start` / `stop` row of one agent whose stop row is labelled `task:<id>`; one span per attempt, so retries and failed attempts each appear with their own measured times | `task_id`, `phase` (from `implement.json` `tasks[id].phase`, when known), `agent` (agent_type), `agent_id` |
| phase gate | `gate` | `gate` | its phase span, else root | ledger `start` / `stop` row of one agent labelled `gate:<name>` | `gate` (the `<name>`), `phase` when known, `agent`, `agent_id` |
| other subagent | `subagent` | `agent` | root | ledger `start` row / `stop` row of one `agent_id`; no stop row → unfinished | `agent`, `agent_id`, `label` when present |
| human wait | `human-wait.ask-user-question` | `human-wait` | root | session-file `timestamp` of the assistant entry holding the `AskUserQuestion` `tool_use` / of the user entry holding its `tool_result`; no result → unfinished | `tool_use_id` |

A record belongs to the run when its start time falls inside the run window (run-log start `ts` to
end `ts`, inclusive) and, for ledger rows, its `session_id` is the run's. A gate's phase is the phase
of the earliest in-run checkpoint stamped at or after the gate's stop time. Lines are written in time
order (at an equal time: starts before ends, a parent's start before its child's, a child's end
before its parent's), by one `appendFileSync`. `mono_ms` is the epoch milliseconds of that line's own
timestamp (owner call, below). `pid` is the writer process's pid. `span_end.status` is `ok`, except
the root of a `stuck` run, which ends `error`.

## Decision

**Build the trace after the fact, from measured records, when the run log closes the run, in a
detached process.** The run log's close is the one place every framework command run is known to
have ended, with its id, session and times in hand, so one call site covers all three close paths.
The build runs detached because two of those paths sit inside short hook budgets: the router kills
`command-log.js start` after 3 s (`router.py`, `log_command_start`), and SessionEnd allows 5 s
(`hooks.manifest.json`). An inline build that scanned a large session file could cost the new run its
`start` line or lose its own trace. Rejected: the model opening and closing spans as Sunstone's
pr-merge-trace skill does (owner call below); a separate Stop-time writer (a second trigger that
would have to rediscover which run ended); an inline build (the budgets above).

**Tasks and gates are the dispatch-ledger agents themselves, not `implement.json`'s per-task times
plus a duplicate subagent child.** `implement.json`'s `started_at`/`completed_at` are copied from the
same ledger rows (`dispatch-ledger.js` `taskTimes`, through `implement-state.js` `recordResult`), but
only for a task's last successful attempt: a failed attempt has no `completed_at`, and a retry
clears the earlier times. Reading the ledger directly gives the same measurement for the successful
attempt, and keeps the measured times of retried and failed attempts too. `implement.json` supplies
only each task's phase number and the checkpoint times.

OWNER-CALLs (taken by the planner, for the owner to review):
- Spans are written after the fact from measured records, not opened and closed by the model: same
  form, measured values.
- `mono_ms` is the epoch milliseconds (`Date.parse`) of the line's own timestamp, since a trace built
  after the fact has no live monotonic clock. Sunstone's golden traces already carry epoch-scale
  `mono_ms`, and with mono equal to wall, Sunstone's reader derives the same durations and flags no
  clock anomaly.
- **One root span wraps the run, as the brief specifies.** Sunstone's `summarize` divides wall time
  between top-level spans only, so with one root its phases table has a single row at 100%,
  `unaccounted_ms` is 0, `largest_gaps` is empty, and `--brief`'s `phases` is `{"<command>": wall}`.
  The per-phase, per-task and critical-path detail is still in `inclusive`, `critical_path` and
  `top_spans`. Sunstone has both shapes: its pr-merge sample keeps phases at the top level; its
  reconstructed review trace (`packages/development/tests/fixtures/pr-review-timing/trace-review-pr234.jsonl`)
  uses a single root. Making the phases top-level instead is a one-line change in the writer if the
  owner prefers Sunstone's headline readout.
- **A cancelled run's root span is left unfinished.** Its run-log end time is when the cancel was
  noticed (the next command's start, or SessionEnd), which can be hours of idle time after the work
  stopped; writing it as the end would report that idle time as machine time. Unfinished, Sunstone's
  reader ends it at the last measured record in the trace and marks it a lower bound.
- The root span of a `stuck` run ends with `status: "error"` (Sunstone's skill vocabulary is
  `ok | error | skipped`).
- Span names: `<command>`, `phase`, `task`, `gate`, `subagent`, `human-wait.ask-user-question`; the
  `agent` attr is Sunstone's own key. `slowest_subagent_per_round` comes out `[]`, because our runs
  have no `round` spans: an empty metric we cannot produce, never imitated (owner ruling 2026-12-02).
- One trace per run id: if the file already exists, nothing is appended.
- The session file is the SessionEnd payload's `transcript_path` when there is one, otherwise
  `<CLAUDE_CONFIG_DIR or ~/.claude>/projects/*/<session_id>.jsonl` (session ids are unique and already
  validated by the run log as `[A-Za-z0-9_.-]+`). No session file → no human-wait spans; the rest of
  the trace is still written.
- The command's own deterministic test battery at the phase gate records no start or end time, so it
  gets no span: left out, never imitated.

Every implementer of this change: **never write a timing that no record measured.** A missing end
stays missing (span_start only); a span with no measured start is not written at all.

## Non-Goals

- Changing anything the command run log, the dispatch ledger or `implement.json` write.
- Changing `router.py` (the start payload is not extended; the transcript is found by session id).
- Per-agent token or cost figures from subagent session files (roadmap item 8, built separately);
  lifecycle events (item 6); review-run traces (item 9).
- A `trace start`/`trace end` CLI for models to call, or any change to how commands are written.
- Shipping the summary script into projects: like `usage-stats.js`, it stays in `packages/core/scripts`.
- Modifying, pushing to or opening anything on Sunstone-Partners/ensemble.

## Verification Artifacts

None apply — the output is a JSONL file and a CLI's text, proven by Jest form and differential
tests; no screen, design or user flow is involved.

## Verification Environment

**Environment**: local (this working tree: `npx jest`)
**Refresh**: nothing — tests read the working tree
**Cannot be checked there**: a trace written at the end of a real live `/implement-trd` session (the
fixture run stands in for it).

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| TRD-001 | Vendor Sunstone's `packages/development/lib/run-trace.js`, `toolchain/run-id.js` and `toolchain/state-dir.js` at commit c9a147fe, byte for byte, under `test/fixtures/sunstone/reference/development/` (keeping the `toolchain/` subfolder so its requires resolve), and list them in the fixture README's "Vendored references" | O3 | None | A Jest test pins the three files' SHA-256 to the commit's (`run-trace.js` is `48668120d042ccf1893e2d8b0dc640bdc5e88084af314bd2681515416da8e77e`); the vendored `run-trace.js` loads, and its `summarize` over `conformance-samples/trace-run-sample-1.jsonl` reproduces the `---JSON` block of `trace-summary-outputs.txt` once the captured path is substituted |
| TRD-002 | Port `readTrace`, `tracePath`, `summarize`, `briefSummary`, `formatSummary` (with `fmtMs`, `table`) from Sunstone's `run-trace.js` into `packages/core/scripts/run-trace-summary.js`, with an Apache-2.0 header naming the source file and commit, plus the CLI of Sunstone's `toolchain-cli trace summarize` branch: `--run-id <id>` (required), `--project-root <dir>` (default cwd), `--json`, `--brief`; the JSON form appends `warnings`; failure texts and exit codes as Sunstone's | O3 | TRD-001 | A Jest differential test over Sunstone's captured trace and over a trace with malformed lines, an orphan, an unfinished span, a clock disagreement and a `round`/`subagent` pair: our `--json`, `--brief` and text stdout equal, byte for byte, the output of the same recipe run with the vendored Sunstone module; our JSON has exactly Sunstone's keys in Sunstone's order and no `health` key. Missing-trace cases match Sunstone's texts and exits for both a present trace directory (`... (ENOENT): no span was recorded`) and an absent one (`... (ENOENT): the trace dir is not writable (ENOENT)`): exit 1 with `--json` or text, 0 with `--brief`. The test fails if any key is renamed, reordered or added |
| TRD-003 | New `packages/core/lib/run-trace-writer.js` (byte copy in `.claude/lib/`, symlink in `packages/full/lib/`): `buildTrace(run, records)`, a pure function that turns measured records into ordered span lines per the span table in Intended Change; `collect(root, run)`, which reads the records (the feature's `implement.json` named by `current.json`, the feature and shared dispatch ledgers with their `.1` rotations, and the session file, scanned only on lines naming `AskUserQuestion` or a collected `tool_use_id`); `writeRunTrace(root, run)`, which checks `sunstoneEnabled` first, validates the run id with Sunstone's charset, and writes through `sunstone-mode.js` `ensureStateDir` and `appendLine`; and a CLI entry taking the run as one JSON argument, for the detached launch. Never throws | O1, O2, O4 | TRD-001 | Jest, over a fixture `/implement-trd` run in a temp project (sunstoneMetrics true, `CLAUDE_CONFIG_DIR` pointed at a temp folder holding the session file, so the session-id search is what finds it). The run has two phases with checkpoints, a task retried after a failed attempt, a gate, an unrelated subagent, a ledger row from another session and one outside the window, one answered and one unanswered `AskUserQuestion`, and a phase-2 task with no stop row. The trace passes `expectSameForm` against `trace-run-sample-1.jsonl` with `attrs` emptied on both sides; every attrs value is a string; every `span_id` matches `/^[0-9a-f]{12}$/`. Each span's start and end equal the fixture record's own timestamps: the failed attempt and the retry are two `task` spans with their own times; the stop-less task, the unanswered wait and phase 2 (no checkpoint) have a `span_start` and no `span_end`; the out-of-session and out-of-window rows give no span. Sunstone's vendored `summarize` over the written file equals `run-trace-summary.js --json` byte for byte. A run with no session file still writes every other span. With the setting absent, `false` or `"true"`, `writeRunTrace` writes no file and no `.ensemble/` |
| TRD-004 | Start the writer from the command run log. `packages/core/hooks/lib/command-log.js`: `writeEnd` returns the closed run, and each close path calls one `traceClosedRun(root, run, opts)` only when `sunstoneEnabled(root)`. That function spawns the writer's CLI detached with `stdio: 'ignore'` and `unref()`; a caller can inject `opts.launchTrace` (for tests). `startRun` launches the old run's trace only after the new run's `start` line and pointer are written. `cancelOpenRun` accepts and passes on `transcriptPath`, and `packages/core/hooks/command-log.js` passes the SessionEnd payload's `transcript_path`. Byte copies to `.claude/hooks/`. Update `docs/reference/hooks.md` §10a and the `router.py`, `command-log.js` and `notify-complete.sh` rows; attribute the port in the root `NOTICE` | O1, O4 | TRD-003 | Jest, with an injected `launchTrace` spy and clock. With the setting on: `endRun` (complete, then a separate stuck run), `cancelOpenRun` and a `startRun` that cancels a prior run each call the spy once with that closed run's id, command, outcome and times. In the `startRun` case the new run's `start` line and pointer already exist when the spy is called. With the default launcher, the detached writer then leaves the trace on disk (the test polls for the file with a bounded wait). With the setting off, the spy is never called and no `.ensemble/` exists. A launcher that throws still leaves the `end` line written and the pointer removed. The existing `command-log.test.js` and the core/`.claude` mirror parity checks stay green |

## Task Grounding

### TRD-001
- **Touches:** `test/fixtures/sunstone/reference/development/run-trace.js`, `test/fixtures/sunstone/reference/development/toolchain/run-id.js`, `test/fixtures/sunstone/reference/development/toolchain/state-dir.js`, `test/fixtures/sunstone/README.md`, `packages/core/scripts/run-trace-summary.test.js`
- **Reuse:** the vendored-reference pattern of `test/fixtures/sunstone/reference/telemetry/` (byte-for-byte copies at the pinned commit, pinned by SHA-256 in `packages/core/hooks/usage-telemetry.test.js`) and the README's "Vendored references" bullet [read]
- **Replaces:** nothing — no copy of `run-trace.js` exists in this repo [ran]
- **Follow:** copy from the read-only shallow clone of Sunstone-Partners/ensemble at c9a147fedb5b1ec25a51e6e3b29930bc99f701ac at `/private/tmp/claude-501/-private-tmp-ensemble-vnext-feature-70-span-traces-in-sunstone-form/e8af6397-5e5d-4984-8330-f20d5566b5a4/scratchpad/sunstone` (outside this checkout); never modify, push to or open anything on it. `run-trace.js` requires `./toolchain/run-id` and `./toolchain/state-dir` and nothing else beyond node built-ins [read]
- **Careful:** the README lists the vendored `reference/` files as "not outputs" so fixture-walking tests skip them; add the new ones to that list [read]

### TRD-002
- **Touches:** `packages/core/scripts/run-trace-summary.js`, `packages/core/scripts/run-trace-summary.test.js`
- **Reuse:** Sunstone `run-trace.js:247-358` (`parseTs`, `readTrace`), `:365-564` (`summarize`), `:570-582` (`briefSummary`), `:584-642` (`fmtMs`, `table`, `formatSummary`); Sunstone `toolchain-cli.js` `traceCommand` summarize branch (fail texts, the `accessSync` W_OK probe, exit codes, `summary.warnings = read.warnings`, the trailing `\n`) [read]; `packages/core/scripts/usage-stats.js` for this repo's port header and CLI conventions [read]
- **Replaces:** nothing [ran]
- **Follow:** port the functions verbatim apart from the module shape; keep `path` in the JSON (Sunstone includes it; `JSON.stringify` drops it only when undefined). The run-id pattern is `^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$` [read]
- **Careful:** byte equality depends on key insertion order and on `pct` rounding (`Math.round(x*1000)/10`); do not tidy either. The text form's final `\n` is added by the CLI, not by `formatSummary` [read]

### TRD-003
- **Touches:** `packages/core/lib/run-trace-writer.js`, `.claude/lib/run-trace-writer.js`, `packages/full/lib/run-trace-writer.js`, `packages/core/lib/run-trace-writer.test.js`
- **Reuse:** `packages/core/lib/sunstone-mode.js` `sunstoneEnabled`, `ensureStateDir`, `appendLine` (gated, containment-guarded writers; reuse, do not rebuild) [read]; `packages/core/hooks/lib/dispatch-ledger.js` `ledgerPath`, `readRows` (rows carry `ts`, `event`, `agent_id`, `agent_type`, `session_id`, and `label` on stop rows only) [read]; `implement.json` `tasks[id].phase` and `checkpoints[].phase` / `.timestamp` (`packages/core/lib/implement-state.js:468-488`) [read]; session-file entries carry a top-level `timestamp`; assistant `message.content[]` items `{type:"tool_use", id, name}`; user `message.content[]` items `{type:"tool_result", tool_use_id}` [ran]; `test/helpers/sunstone-form.js` `expectSameForm` (strict key lists, no open-object option, so the test empties `attrs` before comparing) [read]
- **Replaces:** nothing [ran]
- **Follow:** `packages/full/lib/*.js` entries are symlinks to `../../core/lib/<file>`, and `.claude/lib/` holds a byte copy, as for `sunstone-mode.js` and `sunstone-reqs.js` [ran]; a lib reached from a hook never throws (`dispatch-ledger.js` failure posture); `sunstone-mode.js`'s guard can throw on an unexpected `lstat` error (`:72`), so wrap the write [read]
- **Careful:** a session file can be tens of MB; read it once and parse only the lines that name `AskUserQuestion` or a collected `tool_use_id`. Ledger rows from other sessions share `_dispatch.jsonl`, so filter by `session_id`. A gate's or task's `label` is on its stop row only, so pair start and stop by `agent_id` before classifying; an agent with a start and no stop has no label and is written as `subagent`, unfinished [read]

### TRD-004
- **Touches:** `packages/core/hooks/lib/command-log.js`, `.claude/hooks/lib/command-log.js`, `packages/core/hooks/command-log.js`, `.claude/hooks/command-log.js`, `packages/core/hooks/command-log.test.js`, `docs/reference/hooks.md`, `NOTICE`
- **Reuse:** `writeEnd` (`packages/core/hooks/lib/command-log.js:199-226`, as delivered; `:195-211` before this change) already has `ptr.run_id`, `ptr.command`, `ptr.started_at`, the session, the status and `now` [read]; the hook entry's SessionEnd branch already parses the payload [read]
- **Replaces:** nothing [ran]
- **Follow:** the hook lib reaches the shared lib by relative path, as `usage-telemetry.js` does with `require('../lib/sunstone-mode')` and `implement-state.js` with `require('../hooks/lib/dispatch-ledger')`; from `hooks/lib/` the paths are `../../lib/sunstone-mode` and `../../lib/run-trace-writer`. Require them lazily inside a try, so a missing file never breaks the run log [read]
- **Careful:** the router runs `command-log.js start` with `capture_output=True` and a 3 s timeout (`packages/router/hooks/router.py`, `log_command_start`). A child that inherited stdout or stderr would hold those pipes open and stall the router, so the launch must use `stdio: 'ignore'`, `detached: true` and `unref()`. Write the `end` line and remove the pointer before the trace is launched; in `startRun`, write the new `start` line and pointer before launching the old run's trace [read]

## Could Not Verify

State after `/audit-build` (2026-12-03, 5 of 5 verifiers reporting; the four tasks' tests rerun
and passing, 83 of 83):

- **Not checked by this audit — out of scope for a local-only audit:** no live `/implement-trd`
  session has been traced end to end. The fixture run in `run-trace-writer.test.js` is built from the
  record shapes read in code and from one real session file, so a trace written at the close of a
  real run (with real ledger, checkpoint and session-file records) remains unproven. The Verification
  Environment lists it as not checkable in the local environment.
- **Could not be resolved — no PRD:** this TRD has no source PRD (a small change decided in session),
  so the audit checked only that the delivered code matches the TRD's tasks and objectives. Whether the
  objectives capture what was wanted, and whether anything was left out, was not checked.
