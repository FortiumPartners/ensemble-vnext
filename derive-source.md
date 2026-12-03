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

