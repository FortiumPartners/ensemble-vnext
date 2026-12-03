# TRD: per-agent-stats-from-subagent-session-files

**Source PRD**: None — small change decided in session (workplan sunstone-metrics, feature F-8,
roadmap item 8 in `docs/plans/sunstone-metrics/roadmap.md`; owner rulings of 2026-12-02)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | With `ensemble.sunstoneMetrics` on, every `kind: "agent"` span in a run trace that has an end (the `task` and `subagent` spans built from dispatch-ledger stop rows; `gate` spans keep Sunstone's gate form and get no figures) ends with Sunstone's attributes in Sunstone's order: `state`, `last_message_ts`, then `tool_calls`, `turns`, `retries`, `rate_limits`, `effort`, `model`, each followed by its `<figure>_reason` when, and only when, the figure is `null` | your instruction, 2026-12-03 (roadmap item 8 brief) | yes |
| O2 | Those figures are measured from the agent's own subagent transcript (the `agent_transcript_path` on its ledger stop row), counting only lines timestamped at or before that stop row's time, so `last_message_ts` never falls after the span's end: tool calls, turns (assistant API messages), the model and effort that actually ran, and rate limits (API error messages with status 429). `retries` is always `null` with a reason, since nothing counts retries. A figure that cannot be measured is `null` with a one-line reason of 1 to 300 characters, never `0` and never a guess | your instruction, 2026-12-03; owner ruling "metrics we cannot produce are left out or empty, never imitated" | yes |
| O3 | Sunstone's own `parseAgentStats` (`pr-review-run-support.js` at c9a147fe, vendored unmodified) accepts every figures payload we write and returns it unchanged, key for key and in the same order | your instruction, 2026-12-03 (acceptance) | yes |
| O4 | `node packages/core/scripts/token-usage.js` counts subagent transcripts (`<session>/subagents/**/agent-*.jsonl`, workflow agents included) in its totals, and `--by agent` groups tokens by agent type (the main session as `main`), with each group's measured agent time | your instruction, 2026-12-03 | yes |
| O5 | `token-usage.js` shows a USD figure per group computed from `packages/core/lib/model-prices.json`, a price table in which every row carries its source URL and the date it was read. A USD figure is never printed or written except beside the word "estimate" | your instruction, 2026-12-03; owner ruling recorded in the roadmap ("USD from a price table ... labelled an estimate") | yes |
| O6 | With `ensemble.sunstoneMetrics` off, no trace is written, exactly as before; nothing Sunstone reads from the omp harness's `proc://` job status is imitated | roadmap out-of-scope fence | |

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

## Decision

Measure from the subagent transcript the ledger already points at, in one pure module
(`agent-stats.js`) used by the trace writer; stamp only Sunstone's keys, in Sunstone's order,
under Sunstone's rules, and prove it against Sunstone's own unmodified `parseAgentStats`. Tokens
and duration are not stamped on the span, because Sunstone's span form has no place for them and
its parser refuses unknown keys; `token-usage.js` measures them in its own scan (it already
parses and deduplicates usage lines), so `agent-stats.js` returns only what the span needs.

OWNER-CALLs (Forge, as the owner's delegate, 2026-12-03; for the owner to review):

- **USD per agent comes from a price table we maintain**, each price dated and sourced, always
  labelled an estimate: the owner asked for it, and Claude Code reports USD only for a whole
  `claude -p` run. The estimate is the API list price (global routing, standard speed); on a
  subscription plan it is what the same tokens would cost on the API, not a bill.
- **Sunstone's owner decision not to read session files (its D8) is not followed**: our owner
  asked for measured figures; the form is unchanged.
- **`effort` and `model` are those of the last real turn.** Sunstone's figure is one name per
  agent; a subagent whose turns ran on more than one model reports its last. Chosen over "first"
  because the last turn is the one that produced the agent's result.
- **Gate spans get no figures.** A phase gate is run by an agent (`verify-app`), but Sunstone
  stamps figures only on `kind: agent` spans and ends its gate span with gate fields
  (`trace-run1.jsonl` line 17); stamping ours would depart from Sunstone's form.
- **`--by agent` groups by agent type** (`agentType` from the sibling `agent-<id>.meta.json`,
  `main` for a session's own file, `unknown` when no meta file exists), not by agent instance: a
  week holds hundreds of instances, and the question the view answers is which kind of agent
  spends what.
- **The differential test vendors Sunstone's `parseAgentStats` module and its seven sibling
  requires unmodified** (8 files, node built-ins only), pinned by SHA-256, rather than an
  excerpt: an excerpt could not be pinned to Sunstone's own bytes.
- **The captured trace `trace-run1.jsonl` is committed** as
  `test/fixtures/sunstone/capture/out-run/trace-run1.jsonl`. It was captured with the other
  `out-run` files on 2026-12-02 but never committed, because Sunstone's state directory writes a
  `.gitignore` of `*` beside it.

size: 27 files touched — 9 written by hand (`packages/core/lib/agent-stats.js` and its test,
`packages/core/lib/run-trace-writer.js` and its test, `packages/core/scripts/token-usage.js` and
its test, `packages/core/lib/model-prices.json`, `test/helpers/sunstone-agent-stats-reference.js`,
`test/fixtures/subagent-transcripts/` samples), 8 Sunstone files vendored byte for byte, the
committed capture `trace-run1.jsonl`, 2 mirror copies in `.claude/lib/` and 2 symlinks in
`packages/full/lib/`, `NOTICE`, `test/fixtures/sunstone/README.md`, `docs/reference/hooks.md`,
`CHANGELOG.md`

predecessor: span traces in Sunstone form (merged 2026-12-03, 767c59f7) already provides: the
trace writer (`buildTrace`, `collect`, ledger reading with rotations, the sunstoneMetrics gate),
`run-trace-writer.test.js` with its fixture project, the pinned-reference helper pattern
(`test/helpers/sunstone-run-trace-reference.js`), and the vendored `run-trace.js`. Sunstone mode
switch and conformance kit (merged 2026-12-02, f9b47ffc) provides `sunstone-mode.js` and the form
helper `test/helpers/sunstone-form.js`.
rebuilds: none — the writer is extended in place, its test fixture project gains stop rows with
transcript paths, and the new reference helper copies the existing helper's pattern for a
different set of files rather than re-creating that helper.

the description asks for a differential test against Sunstone's `parseAgentStats` beyond the change; kept - the owner marked it must-pass (it is in the item's stated acceptance)
the description asks for committed sample subagent files beyond the change; kept - the owner's "How it will be checked" names them, and the measurement rules cannot be shown to hold without real line shapes

absorbed: none
not absorbed: the two `rebase-engine.test.sh` failures (shipped-fingerprint list missing v4.17.14) — this feature works with them present; a release-process fix
not absorbed: six Jest failures from copying into `/tmp` ("Operation not permitted") — environment-only, not in this path

## Non-Goals

- Stamping tokens, duration or cost on a span, or any key Sunstone's span end does not carry.
- Imitating anything Sunstone reads from the omp harness's `proc://` job status, or a retry count.
- Changing what the dispatch ledger, the command run log or `implement.json` write.
- Fast-mode, US-only-inference (1.1x) and Batch prices in the estimate; partner-platform prices.
- Shipping `token-usage.js` into projects (it stays in `packages/core/scripts`).
- Review runs (`final.json`, roadmap item 9) and every other roadmap item: built separately.
- Modifying, pushing to or opening anything on Sunstone-Partners/ensemble.

## Verification Artifacts

None apply — the outputs are JSONL trace lines, a JSON price table and a CLI's text, proven by
Jest form, differential and fixture tests; no screen, design or user flow is involved.

## Verification Environment
**Environment**: local (verification.md §1): `npx jest` and `node packages/core/scripts/token-usage.js --by agent --json` against this machine's `~/.claude/projects`
**Refresh**: nothing — tests and libraries read the working tree
**Cannot be checked there**: nothing known

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| TRD-001 | Vendor Sunstone's `packages/development/lib/pr-review-run-support.js` and the seven files it requires (`pr-review-depth.js`, `pr-review-ledger.js`, `pr-review-state.js`, `pr-review-scope.js`, `pr-review-verify-assign.js`, `pr-review-votes.js`, `pr-review-briefs.js`) byte for byte under `test/fixtures/sunstone/reference/development/`; add `test/helpers/sunstone-agent-stats-reference.js` exporting `loadPinnedParseAgentStats()`, which checks all eight SHA-256 pins and throws naming the file and both hashes before requiring anything; commit the captured `trace-run1.jsonl` as `test/fixtures/sunstone/capture/out-run/trace-run1.jsonl`; list both in the fixture README | O3, O1 | None | A Jest test asserts the eight pins (values in Task Grounding) and the trace's SHA-256 `010d5a3ca8cc8b30720b816e470bd4d90743cf80a27769e365a49bc5756e7741`; the loaded `parseAgentStats` accepts the figures of all four stat-bearing agent `span_end` lines (`47b20ceeaef0`, `7c8f722ac433`, `14e4154f4fd6`, `2652d183bc00`; names taken from their `span_start` lines; `state` and `last_message_ts` stripped first) and returns each unchanged, `2652d183bc00` being the one with a figure left out entirely; it refuses `{a:{retries:null}}`; altering one byte of a vendored copy (in a temp copy of the folder) makes the loader throw |
| TRD-002 | New `packages/core/lib/agent-stats.js` (byte copy in `.claude/lib/`, symlink in `packages/full/lib/`):  `measureTranscript(text, {until})` returns `{tool_calls, turns, rate_limits, effort, model, last_message_ts}` by the figure table in Intended Change, over lines timestamped at or before `until`; `readTranscript(file)` validates the path (absolute, no `..` segment, a `subagents` directory in it, basename `agent-<id>.jsonl`, a regular file of at most 64 MiB) and returns `{ok: true, text}` or `{ok:false, reason}`; `sunstoneFigures(measure, why)` returns the six figures with reasons in `STAT_FIGURES` order (`measure` null → every measured figure null with `why`). Pure except `readTranscript`; never throws. Sunstone's Apache-2.0 header (as `run-trace-writer.js:1-17`) naming `pr-review-run-support.js:647-716`, and a line in the root `NOTICE`'s ported-code list. Commit trimmed, credential-free sample transcripts at `test/fixtures/subagent-transcripts/<session>/subagents/agent-<id>.jsonl` (and one under `subagents/workflows/<wf>/`), so they pass the path check. Take them from real files (content text and tool inputs replaced by placeholders; line types, ids, `model`, `effort`, `usage`, `timestamp`, `isApiErrorMessage`, `apiErrorStatus` kept) | O2, O3 | TRD-001 | Jest over the samples: a normal agent (several lines per `message.id`) gives turns = distinct ids and tool_calls = distinct `tool_use` ids, matching counts written in the test from a hand count; an agent with two 429 lines and one 403 line gives `rate_limits: 2` and turns that exclude all three; an error-only agent gives `turns: 0`, `tool_calls: 0` and `effort`/`model` null with `the subagent made no completed API call`; a line with no `effort` gives the "records no effort" reason; a model `claude-opus-5-5[1m]` gives the "not a short name" reason; a missing file, a path with `..`, a non-`agent-*.jsonl` name and an over-size file each give `null` figures with the read reason; a line timestamped after `until` changes no figure and is not `last_message_ts`. For every case, the vendored `parseAgentStats({x: figures})` returns `ok: true` and `Object.entries(stats.get('x'))` equals `Object.entries(figures)` exactly (values and order); a test that swaps two keys or adds `tokens` fails it |
| TRD-003 | Extend `packages/core/lib/run-trace-writer.js` (byte copy in `.claude/lib/`): `collect` reads, for each ledger stop row of the run's session that carries `agent_transcript_path`, the transcript through `agent-stats.js`, into `records.agentStats` keyed by `agent_id` (`{measure, why}`); `buildTrace` ends every `task` and `subagent` span that has an end, passing the stop row's `ts` as `until`, with `{state: 'arrived', last_message_ts, ...sunstoneFigures(...)}`; other spans (gate included) keep `attrs: {}`. Update the header comment and `run-trace-writer.test.js` (the "every attrs value is a string" check now covers `span_start` lines only); note the new records in `docs/reference/hooks.md` §10a and attribute the port in the root `NOTICE` | O1, O2, O6 | TRD-002 | Jest, in the existing fixture project with stop rows pointing at sample transcripts (one agent with a missing transcript, one stop row with no path): each agent `span_end`'s attrs keys equal Sunstone's canonical order filtered to the keys present (`state, last_message_ts, tool_calls[,_reason], turns[,_reason], retries, retries_reason, rate_limits[,_reason], effort[,_reason], model[,_reason]`) and its values equal literal figures written in the test from a hand count of each sample (never recomputed with `measureTranscript`); a resumed agent whose transcript has lines after the paired stop row gets `last_message_ts` at or before its `end_ts` and figures from the bounded lines only; the gate span's end keeps `attrs: {}`; the agent `span_end` passes `expectSameForm` against the captured `7c8f722ac433` line of `trace-run1.jsonl` with `attrs` compared separately (envelope keys, order and types identical; every `<x>_reason` a string, every count an integer or null, as on the captured line); the vendored `parseAgentStats` accepts the figures of every agent span end (with `state` and `last_message_ts` stripped), keyed by `agent_id`; `.claude/lib/run-trace-writer.js` and `.claude/lib/agent-stats.js` are byte-identical to the core files and `packages/full/lib/agent-stats.js` is a symlink to `../../core/lib/agent-stats.js` (as `sunstone-mode.test.js:239-241` checks its own mirror); root, phase and human-wait span ends keep `attrs: {}`; `run-trace-summary.js --json` still equals Sunstone's `summarize` over the written trace byte for byte; with the setting off no trace is written |
| TRD-004 | New `packages/core/lib/model-prices.json` (rows in Task Grounding, each with `source` and `as_of`; symlinked from `packages/full/lib/` like every other `packages/core/lib` file) and extend `packages/core/scripts/token-usage.js`: also scan `<project>/<session>/subagents/**/agent-*.jsonl` (same mtime pre-filter and line parse), tag each row with its project dir (the `<project>` folder, so `--by project` groups subagent rows with their session) and its agent type (sibling meta file's `agentType`, `main` for a top-level session file, `unknown` otherwise), add `--by agent` (each group also carries `durationMs`, the sum of its agents' first-to-last line spans), and compute a USD estimate per row from the price table (exact model id, or the id followed by `-YYYYMMDD`; Haiku 5.5's long-context row when a message's input + cache-create + cache-read exceeds 100,000; `cache_creation.ephemeral_5m/1h` split when present, else all 5-minute). Rows with no price are counted as unpriced, never priced at 0. USD, the unpriced count and `durationMs` live in a separate per-group accumulator: `blank()` and `add()` keep their exact current shape, so the existing exact-shape tests stay as they are. Replace the "NO PRICING" header and footer text | O4, O5 | None | Jest over a temp `CLAUDE_CONFIG_DIR`-style tree (the script gains a `--root <dir>` option for it, default `~/.claude/projects`): totals include tokens from a main session file, a subagent file and a workflow subagent file, each message counted once; `--by agent --json` has groups `main`, the meta file's agent type and `unknown`, with `durationMs`; the USD estimate for a priced fixture equals a value hand-computed in the test and that same value appears both in the text output (on a line containing `estimate`) and in the JSON under `usdEstimate`; a subagent row groups under its project under `--by project`; the existing `token-usage.test.js` cases pass unchanged; an unpriced model is reported in an `unpriced` count and adds nothing to USD. In the text output every line containing `$` or `USD` also contains `estimate`; in `--json` every USD number sits under a key containing `Estimate` (`usdEstimate`) beside `priceTable: {source, as_of}`; `--by project`, `--by model` and `--by day` output keeps its current columns plus the estimate. Run on this machine, `node packages/core/scripts/token-usage.js --by agent --json` shows at least one group named by a real `agentType` (not `main` or `unknown`) |

## Task Grounding

### TRD-001
- **Touches:** `test/fixtures/sunstone/reference/development/pr-review-run-support.js`, `test/fixtures/sunstone/reference/development/pr-review-depth.js`, `test/fixtures/sunstone/reference/development/pr-review-ledger.js`, `test/fixtures/sunstone/reference/development/pr-review-state.js`, `test/fixtures/sunstone/reference/development/pr-review-scope.js`, `test/fixtures/sunstone/reference/development/pr-review-verify-assign.js`, `test/fixtures/sunstone/reference/development/pr-review-votes.js`, `test/fixtures/sunstone/reference/development/pr-review-briefs.js`, `test/helpers/sunstone-agent-stats-reference.js`, `test/helpers/sunstone-agent-stats-reference.test.js`, `test/fixtures/sunstone/capture/out-run/trace-run1.jsonl`, `test/fixtures/sunstone/README.md`
- **Reuse:** `test/helpers/sunstone-run-trace-reference.js` (PINNED map, `pinMismatches`, throw-before-require) — copy its shape for the new file set [read]
- **Replaces:** nothing — no copy of `pr-review-run-support.js` exists in this repository [ran]
- **Follow:** copy from the read-only shallow clone of Sunstone-Partners/ensemble at c9a147fedb5b1ec25a51e6e3b29930bc99f701ac at `/private/tmp/claude-501/-private-tmp-ensemble-vnext-feature-80-per-agent-stats-from-subagent-session-files/979b6e72-aa5e-4c84-ad59-3301ccd4e121/scratchpad/sunstone/packages/development/lib/` (outside this checkout; never modify, push to or open anything on it). SHA-256 pins: `pr-review-run-support.js` 8fe46784648971f73e9e074f3d6afe72613f5f5adca2de9aacf7fdd7d9122c03, `pr-review-depth.js` c2f991376e613a6bca5bd31ac055b53fe366fb84e49b51924df7273f37666871, `pr-review-ledger.js` 2d6b9023a17220de171f28e573bcfc0544b7f49a6e520b357fe3c985bfec4f02, `pr-review-state.js` 52610918ca82867264f2be0d31bf5b74a69c80c127afed4e9d8639612caa7af1, `pr-review-scope.js` 4d61a6c90a14f19f94e88d4396ef17ee42585211a36d3c605a513fc2a6393edf, `pr-review-verify-assign.js` 7009107948e15519726214b4f892b6ddf458fdb416e4c00b6846d41e2c316a84, `pr-review-votes.js` 8b64e59626bef7d963fc73b356daeffecf4feef45ca26db6df782fd35bf0d7c0, `pr-review-briefs.js` bcb2ab24546dd57d320968eee4a2f6ace81966254fe4f887bc57f2b290649f6f. The closure requires only `crypto`, `fs`, `path` and loads cleanly [ran]. The captured trace is at `/private/tmp/claude-501/-private-tmp-ensemble-vnext-feature-80-per-agent-stats-from-subagent-session-files/979b6e72-aa5e-4c84-ad59-3301ccd4e121/scratchpad/trace-run1.jsonl` (also `~/dev/fortium/ensemble-vnext/docs/plans/sunstone-metrics/samples/capture/out-run/repo/.ensemble/state/toolchain/trace-run1.jsonl`); 20 lines, no absolute path in it [ran]
- **Careful:** the README lists vendored `reference/` files as not outputs so fixture-walking tests skip them; add the new ones to that list, and the capture under `capture/out-run/` beside its siblings. Do not place the trace under `repo/.ensemble/state/`, where Sunstone's own `.gitignore` of `*` would hide it again [read]

### TRD-002
- **Touches:** `packages/core/lib/agent-stats.js`, `packages/core/lib/agent-stats.test.js`, `.claude/lib/agent-stats.js`, `packages/full/lib/agent-stats.js`, `test/fixtures/subagent-transcripts/`, `NOTICE`
- **Reuse:** Sunstone's `STAT_FIGURES` order and patterns, copied as constants with an Apache-2.0 attribution line naming `pr-review-run-support.js:647-716` [read]
- **Replaces:** nothing [ran]
- **Follow:** a `packages/core/lib/` module is mirrored by a byte copy in `.claude/lib/` and a relative symlink in `packages/full/lib/` (`run-trace-writer.js` is the pattern: `packages/full/lib/run-trace-writer.js -> ../../core/lib/run-trace-writer.js`) [ran]. Real sample sources: any `~/.claude/projects/*/*/subagents/agent-*.jsonl`; a 429 example is in `~/.claude/projects/-private-tmp-storybook-feature-2-editor-pass-research-based-review-that-improves-the-draft-on-screen/6d0014df-c01d-46cb-aa60-2ea0713a36d9/subagents/workflows/wf_d9a65ce4-c4e/agent-aba0c8ed336f4c882.jsonl` [ran]
- **Careful:** transcripts hold prompts, file contents and command output; the committed samples must keep no text, tool input, path under a home directory, email address or token. Reasons must be single-line and 1-300 characters or Sunstone's parser refuses the payload. A transcript path may belong to another OS user and be unreadable: that is a `null` with the read reason, never a throw [ran]

### TRD-003
- **Touches:** `packages/core/lib/run-trace-writer.js`, `.claude/lib/run-trace-writer.js`, `packages/core/lib/run-trace-writer.test.js`, `docs/reference/hooks.md`, `NOTICE`
- **Reuse:** `collect`'s existing ledger read (`readLedgerRows`, every feature's ledger plus `_dispatch.jsonl`, rotations) and `buildTrace`'s agent pairing by `agent_id` (last stop row wins) — add the transcript path to the stop record, do not re-read the ledger [read]; `expectSameForm` from `test/helpers/sunstone-form.js` [read]
- **Replaces:** the `attrs: {}` literal on agent span ends in `buildTrace` (`run-trace-writer.js:166`) [read]
- **Follow:** `buildTrace` stays pure: all file reading happens in `collect`, which passes `records.agentStats`; nothing exported throws; the trace is written only when `sunstoneEnabled(root)` [read]
- **Careful:** the existing test asserts every attrs value is a string on every line; narrow it to `span_start` lines rather than deleting it. The writer runs detached at command close and may read hundreds of transcripts: read each stop row's file once, and only for rows in the run's session and window [read]

### TRD-004
- **Touches:** `packages/core/lib/model-prices.json`, `packages/full/lib/model-prices.json`, `packages/core/scripts/token-usage.js`, `packages/core/scripts/token-usage.test.js`, `CHANGELOG.md`
- **Reuse:** `aggregate`, `groupKey`, `add` and the message-id deduplication already in `token-usage.js` [read]
- **Replaces:** the "NO PRICING" header paragraph and the "No dollar figures" footer line of `token-usage.js`, and the "Subagent turns are NOT counted" paragraph (lines 25-32, 154) [read]
- **Follow:** prices read 2026-12-03 from `https://platform.claude.com/docs/en/about-claude/pricing` (USD per million tokens; columns input, cache_write_5m, cache_write_1h, cache_read, output) [ran]: `claude-fable-5-2` and `claude-mythos-5-2` 8, 10, 16, 0.20, 40; `claude-fable-5-1` and `claude-mythos-5-1` 10, 12.50, 20, 0.25, 50; `claude-fable-5` and `claude-mythos-5` 10, 12.50, 20, 1, 50; `claude-opus-5-5` 4, 5, 8, 0.20, 20; `claude-opus-5`, `claude-opus-4-8`, `claude-opus-4-7`, `claude-opus-4-6`, `claude-opus-4-5` 5, 6.25, 10, 0.50, 25; `claude-opus-4-1` 15, 18.75, 30, 1.50, 75; `claude-sonnet-5-5` 2, 2.50, 4, 0.10, 10; `claude-sonnet-5` 2, 2.50, 4, 0.20, 10; `claude-sonnet-4-6` and `claude-sonnet-4-5` 3, 3.75, 6, 0.30, 15; `claude-haiku-5-5` 0.10, 0.125, 0.20, 0.01, 0.50, and above 100,000 prompt tokens 0.50, 0.625, 1, 0.05, 2.50; `claude-haiku-4-5` 1, 1.25, 2, 0.10, 5. Every row: `"source": "https://platform.claude.com/docs/en/about-claude/pricing"`, `"as_of": "2026-12-03"`
- **Careful:** the table is an estimate of API list price — say so in the JSON (`note`) and the text footer; a model with no row (including `<synthetic>`) is unpriced, never 0. In this machine's transcripts every subagent message id also appears in the main session file, but only inside `data-flow-records` lines, which carry no `message.usage`, so message-id deduplication still counts each message once [read, per the review]. Subagent dirs are nested (`subagents/workflows/<wf>/`), so walk them recursively under each session folder; keep the mtime pre-filter for them [ran]

## Could Not Verify

Rewritten by `/audit-build` on 2026-12-03 (5 of 5 verifiers reported; 6 objectives and 4 tasks
checked, every one found built and tested). What remains is what that audit could not or did not
check:

- **No source PRD.** This TRD came from `/plan` on owner rulings in the sunstone-metrics roadmap
  (item 8), so the audit checked the code against this TRD only. Whether the TRD's objectives
  match what the owner wanted, and whether anything the owner asked for was left out, was not
  checked.
- Out of scope for a code audit (a property of Claude Code, not of the delivered code): the
  figure rules are drawn from transcripts written by Claude Code 2.1.335 on this machine; a
  later Claude Code that renames `effort`, `isApiErrorMessage` or `apiErrorStatus` would turn
  those figures into nulls with a reason (the safe direction), and nothing here detects it.
- Out of scope for a code audit (needs a transient 429 to occur during a live run): whether a
  429 that Claude Code retried internally appears in the subagent transcript at all, or only the
  final failure does. The 188 measured 429 lines are all final failures (weekly limit), so
  `rate_limits` may undercount transient 429s.
- A stated limit, not a gap (see Non-Goals): the USD estimate ignores fast mode, US-only
  inference (1.1x), Batch and partner-platform prices; for a subscription plan it is not what
  was paid.
