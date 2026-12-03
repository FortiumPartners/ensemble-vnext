## Intended Change

**Before** (checked 2026-12-03 on `feature/80-per-agent-stats-from-subagent-session-files` at
`ca34281a`, which equals `origin/main`):

- `packages/core/lib/run-trace-writer.js` (`buildTrace`, line 166) writes every `span_end` with
  `attrs: {}`. No figure about an agent's work appears in a trace. [read]
- The dispatch ledger's stop row already carries `agent_transcript_path`
  (`packages/core/hooks/dispatch-ledger.js:164`); 70 of 70 stop rows in a live ledger on this
  machine have it, and some point into another OS user's `~/.claude` (Forge runs agents as
  several users). [ran]
- `packages/core/scripts/token-usage.js` reads only top-level `~/.claude/projects/<dir>/*.jsonl`
  (its header, lines 30-32, says fan-out spend is understated), groups by `project|model|day`,
  and deliberately prints no dollar figure (lines 25-28). [read]

What a subagent transcript holds, measured on a real one
(`~/.claude/projects/-private-tmp-ensemble-vnext-feature-130-eval-results-in-sunstone-form/11bd8c12-.../subagents/agent-ad6bcd6d6f1567793.jsonl`,
91 lines) [ran]:

- One API message is written as several `type: "assistant"` lines, one per content block, each
  repeating `message.id` and the same `usage`: 23 assistant lines, 15 distinct `message.id`s,
  15 `requestId`s. **Turns = distinct `message.id` among real assistant lines.**
- Each `tool_use` content block has a unique `id`: 14 tool calls in that file.
- Each assistant line carries `message.model` (`claude-sonnet-5-5`) and top-level `effort`
  (`medium`), the values the API call actually ran with; the sibling `agent-<id>.meta.json`
  holds what was *requested* (`pickedEffortModel`), which is not what Sunstone's figure means.
- An API error is an assistant line with `isApiErrorMessage: true`, `apiErrorStatus`, `error`,
  and `message.model: "<synthetic>"`. Across every transcript on this machine: 188 with
  `apiErrorStatus: 429` (`error: "rate_limit"`), 16 with 403, 37 `invalid_request` with no
  status. These lines are not turns and their `<synthetic>` model is not a model that ran.
- Workflow agents' transcripts live one level deeper: `<session>/subagents/workflows/<wf>/agent-<id>.jsonl`.

Sunstone's form, read at commit c9a147fe in a read-only shallow clone [read]:

- `parseAgentStats` (`packages/development/lib/pr-review-run-support.js:676-716`) builds each
  agent's figures in `STAT_FIGURES` order (`tool_calls, turns, retries, rate_limits, effort,
  model`, line 650), each `<figure>_reason` directly after its null figure; counts must be
  non-negative safe integers, `effort` must match `/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/`, `model`
  `/^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,99}$/`; a reason is 1-300 characters, not blank, with no
  control character or U+2028/2029; a reason beside a known figure, or an unknown key, refuses
  the whole payload.
- `recordWave` (`pr-review-run.js:1011`) ends an agent span with
  `{ state, reason, ...lastMessage, ...figures }`, so on an arrived agent (`reason` undefined,
  dropped by `JSON.stringify`) the line is exactly the captured one:
  `{"type":"span_end",...,"status":"ok","attrs":{"state":"arrived","last_message_ts":"2026-11-11T12:03:31.250Z","tool_calls":null,"tool_calls_reason":"the harness job result reports no tool-call count","turns":null,"turns_reason":"not reported","retries":0,"rate_limits":null,"rate_limits_reason":"the harness does not report 429s","effort":"high","model":"claude-opus-4-5"}}`.
  Token counts and durations are **not** Sunstone span-end attributes, and `parseAgentStats`
  refuses unknown keys, so they are not stamped on the span.

**After**:

1. New `packages/core/lib/agent-stats.js` measures one subagent transcript and turns the
   measurement into Sunstone's figures object.
2. `run-trace-writer.js` `collect` reads, for each ledger stop row in the run, the transcript at
   its `agent_transcript_path`; `buildTrace` ends each `kind: "agent"` span (`task`, `subagent`) that has an end with
   `{ state: "arrived", last_message_ts, ...figures }`. Root, phase, gate and human-wait spans keep
   `attrs: {}`, as Sunstone stamps figures only on agent spans. Off means no trace at all, as before (the writer's existing gate).
3. `token-usage.js` also reads subagent transcripts (always, as the roadmap fence allows: "subagent
   tokens in token-usage.js" is our own measured data), gains `--by agent`, and prints a USD
   estimate per group from `packages/core/lib/model-prices.json`.

The figure rules, which every implementer must apply identically:

| Figure | Measured as | `null` when (reason text, verbatim) |
|---|---|---|
| `tool_calls` | count of distinct `tool_use` block ids across real assistant lines | transcript unreadable: `the subagent transcript could not be read`; no path on the stop row: `the dispatch ledger recorded no transcript path for this agent` |
| `turns` | count of distinct `message.id` among real assistant lines (a real line is `type: "assistant"`, not `isApiErrorMessage: true`, and `message.model` is not `<synthetic>`) | as `tool_calls` |
| `retries` | never measured | always: `Claude Code records no retry count for a subagent` |
| `rate_limits` | count of distinct `uuid` among assistant lines with `isApiErrorMessage: true` and `apiErrorStatus === 429` | as `tool_calls` |
| `effort` | top-level `effort` of the last real assistant line | as `tool_calls`; no real turn: `the subagent made no completed API call`; field absent: `the subagent transcript records no effort for its turns`; fails Sunstone's pattern: `the effort recorded in the transcript is not a short name Sunstone accepts` |
| `model` | `message.model` of the last real assistant line | as `effort`, with `model` in place of `effort` (`... records no model for its turns`, `the model recorded in the transcript is not a short name Sunstone accepts`) |

Every figure counts only transcript lines whose `timestamp` is at or before the span's stop row
`ts` (`buildTrace` pairs an agent's first start with its last stop; 45 of 3,227 local agents have
several stop rows, and a resumed agent may have written lines after the stop row being paired).
`last_message_ts`: the `timestamp` of the last assistant line within that bound (real or error),
as ISO-8601 with milliseconds; when there is none, the ledger stop row's `ts`.
`state` is always `"arrived"` (the span has a stop row) and no `reason` key is written. The
span's `status` stays `"ok"`.

