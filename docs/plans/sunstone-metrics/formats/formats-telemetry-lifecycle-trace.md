# Sunstone ensemble: telemetry, lifecycle and trace file formats

Source: read-only clone of `Sunstone-Partners/ensemble` at `c9a147fedb5b1ec25a51e6e3b29930bc99f701ac`
(paths below are relative to that clone). Every sample marked **captured** was produced by running
Sunstone's own code on 2026-12-02 in a throwaway dir under the scratchpad; copies are in
`/private/tmp/claude-501/-Users-james-dev-fortium-ensemble-vnext/4b3e761d-350e-4fe8-a284-b3531d78f123/scratchpad/conformance-samples/`.

General convention across all three writers: `JSON.stringify(obj)` with **no spacing**, one
object per line, `'\n'` after every line (including the last), key order = object-literal order
in the writer. Timestamps are `new Date(...).toISOString()` → `YYYY-MM-DDTHH:MM:SS.sssZ` (UTC,
millisecond precision, `Z` suffix). Durations are integer milliseconds unless stated.

---

## 1. Usage telemetry (`packages/telemetry`, v5.2.1)

### Writer: `packages/telemetry/hooks/record.js`

- **Hook wiring** (`hooks/hooks.json`): `UserPromptSubmit` (no matcher) and `PostToolUse` with
  `matcher: "Skill|Task|Agent"`; both run `node "${CLAUDE_PLUGIN_ROOT}/hooks/record.js"`, `timeout: 5`.
- **Project dir** (`record.js:46-49`): `path.resolve(CLAUDE_PROJECT_DIR || payload.cwd || process.cwd())`.
  No upward root discovery.
- **File** (`record.js:67,77`): `<projectDir>/.ensemble/telemetry/usage.jsonl`, created with
  `mkdirSync(recursive)` then `appendFileSync(line + '\n')`. No `.gitignore` is written.
- **Opt-in** (`record.js:68`): `process.env.ENSEMBLE_TELEMETRY === '1'` (exactly the string `1`)
  OR the file `<projectDir>/.ensemble/telemetry/enabled` exists (any content). Otherwise silent no-op.
- **Never writes stdout; always exit 0** (`record.js:80-85`); malformed/empty stdin → nothing.
- **Extraction** (`record.js:24-44`):
  - `UserPromptSubmit`: regex `/^\s*\/([^\s]+)/` on `prompt` → `kind:"command"`, `name` = text after
    `/` up to whitespace, verbatim (namespace kept, e.g. `ensemble:create-prd`).
  - `PostToolUse` + `tool_name === "Skill"`: `name = tool_input.skill || tool_input.name` → `kind:"skill"`.
  - `PostToolUse` + `tool_name` `"Task"` or `"Agent"`: `name = tool_input.subagent_type` → `kind:"agent"`.
  - Name must match `NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/` (`record.js:18`) or the event is dropped.
- **Line** (`record.js:74-75`):
  `JSON.stringify({ ts: new Date().toISOString(), session_id: sid, kind: rec.kind, name: rec.name })`

| key | type | notes |
|---|---|---|
| `ts` | string | ISO 8601 UTC ms (`toISOString`), time of hook run |
| `session_id` | string | `payload.session_id.slice(0,100)`; `""` if not a string (never null) |
| `kind` | string | `"command"` \| `"skill"` \| `"agent"` |
| `name` | string | raw component name, NAME_RE-valid, ≤100 chars |

**Captured** (`conformance-samples/usage.jsonl`):
```
{"ts":"2026-12-03T05:36:44.540Z","session_id":"sess-1","kind":"command","name":"ensemble:create-prd"}
{"ts":"2026-12-03T05:36:44.591Z","session_id":"sess-1","kind":"skill","name":"jest"}
{"ts":"2026-12-03T05:36:44.642Z","session_id":"sess-1","kind":"agent","name":"backend-developer"}
{"ts":"2026-12-03T05:36:44.693Z","session_id":"sess-1","kind":"agent","name":"backend-developer"}
```
Capture recipe: `echo '{"hook_event_name":"UserPromptSubmit","session_id":"sess-1","cwd":"<dir>","prompt":"/ensemble:create-prd build x"}' | ENSEMBLE_TELEMETRY=1 node packages/telemetry/hooks/record.js`
(likewise `PostToolUse` with `tool_name:"Skill", tool_input:{skill:"jest"}` and `tool_name:"Agent"|"Task", tool_input:{subagent_type:"..."}`).

### Reader: `packages/telemetry/bin/ensemble-stats.js`

Usage: `ensemble-stats [--dir <project>] [--inventory [--repo <root>]] [--json]` (`--dir` default
`process.cwd()`; `--repo` default = `--dir`). Unknown arg → stderr `ensemble-stats: Unknown argument: X`, exit 1.

- **Read** (`:35-52`): `<dir>/.ensemble/telemetry/usage.jsonl`; skips blank/unparseable lines and
  any record whose `kind` is not one of the three or whose `name` is not a string. `ts` and
  `session_id` are **not read** — only `kind` and `name` are load-bearing for this consumer.
- **Normalize** (`:30-33`): text after the LAST `:` (`ensemble:foo`, `ensemble-development:foo` → `foo`).
- **Ranking** (`:54-58`): `[{name, count}]` sorted by count desc, then `name.localeCompare` asc.
- **Inventory** (`:89-110`): for each `packages/<pkg>` except `full`, `pi`, `codex`, `opencode`:
  `commands/*.yaml` and `agents/*.yaml` → name from first line matching `/^\s*name:\s*["']?([^"'\n]+?)["']?\s*$/m`
  (anywhere in file, so `metadata:\n  name:` works) else basename; `skills/**/SKILL.md` → frontmatter `name:` else parent dir name.
  All normalized. No `packages/` dir → error `No packages/ directory under <repo>`, exit 1.
  `zeroUse[kind]` = inventory names with no usage, sorted with default `.sort()` (code-unit order).
- **JSON** (`:112-122,147`): `JSON.stringify(result, null, 2) + '\n'`; shape
  `{ "usage": { "command": [...], "skill": [...], "agent": [...] }, "zeroUse": null | { "command": [string], "skill": [string], "agent": [string] } }`.
- **Text** (`:124-138`): per kind in order command, skill, agent: header `<kind>s (by use):`, then
  `  ${String(count).padStart(5)}  ${name}` per row, or `  (none)` if empty. With inventory, per kind
  `zero-use <kind>s (<n>):` followed by `  <name>` lines (no `(none)` line when 0). Joined with `\n` + trailing `\n`.

**Captured** text (`conformance-samples/ensemble-stats-inventory.txt`):
```
commands (by use):
      1  create-prd
skills (by use):
      1  jest
agents (by use):
      2  backend-developer
zero-use commands (0):
zero-use skills (1):
  pytest
zero-use agents (1):
  frontend-developer
```
**Captured** JSON (`ensemble-stats-inventory.json`):
```json
{
  "usage": {
    "command": [{ "name": "create-prd", "count": 1 }],
    "skill": [{ "name": "jest", "count": 1 }],
    "agent": [{ "name": "backend-developer", "count": 2 }]
  },
  "zeroUse": { "command": [], "skill": ["pytest"], "agent": ["frontend-developer"] }
}
```
(real output is 2-space indented with one key/element per line; condensed above). Without
`--inventory`, `"zeroUse": null`.

Existing fixtures: `packages/telemetry/tests/stats.test.js:18-31` (synthetic `ts:"t"` usage lines + a
mini `packages/a/...` inventory; expected `zeroUse {command:['gamma'], skill:['sk2'], agent:['ag2']}`);
`packages/telemetry/tests/record.test.js` (opt-in, rejection, no-leakage cases).

---

## 2. Command lifecycle (`packages/lifecycle-claude` v7.1.1 + `packages/agent-core/src/lifecycle-hooks`)

### Wiring
`packages/lifecycle-claude/hooks/hooks.json`: `UserPromptSubmit`, `Stop`, `StopFailure`, `SessionEnd`,
each `node "${CLAUDE_PLUGIN_ROOT}/bundle/lifecycle.cjs"`, `timeout: 60`. `bundle/lifecycle.cjs` is
the committed bun build of `src/main.ts` + agent-core (runs with plain node, no install needed).

- **Project root** (`src/main.ts:266`): `path.resolve(CLAUDE_PROJECT_DIR || payload.cwd || process.cwd())`.
- **Config**: `<root>/.ensemble/hooks.yaml` (`agent-core/src/lifecycle-hooks/config.ts:39,268`), `version: 1`, `hooks`, `commands`.
  Absent file → nothing at all.
- **Trust gate**: `~/.ensemble/trusted-hooks.json` (`trust-store.ts:111-113`, `os.homedir()`, so `HOME`
  redirects it), written pretty (`JSON.stringify(..., null, 2) + '\n'`, `trust-store.ts:254`), mode 0600, dir 0700:
  `{"version":1,"projects":{"<realpath>":{"digest":"sha256:<hex>","trusted_at":"<ISO>"}}}`.
  Granted only by `node bundle/lifecycle.cjs trust [root]` on a TTY typing `yes`.
- **Command recognition** (`main.ts:53-65`): `/ensemble:<name>`, `/ensemble-<plugin>:ensemble:<name>`,
  `/ensemble-full:ensemble-<name>`; `command` becomes `ensemble:<name>`, `arguments` = trimmed rest
  (dispatchers resolve to target).

### Persisted to disk (only this, besides trust)
In-flight run state (`main.ts:67-87`): `<root>/.ensemble/lifecycle-state/<safe-session>.json`,
`safe = session_id.replace(/[^A-Za-z0-9_-]/g,"_").slice(0,128) || "session"`. Also writes
`.ensemble/lifecycle-state/.gitignore` = `*\n`. Body = `JSON.stringify(run)` **no trailing newline**:
```json
{"run_id":"17f3e32a-96c5-44c4-952e-d46d53f3538c","command":"ensemble:create-prd","arguments":"checkout redesign password=hunter2","cwd":"/…/proj","session_id":"sess-1","started_at":1796276245668}
```
`run_id` = `crypto.randomUUID()` (v4 UUID); `started_at` = `Date.now()` **epoch ms number**;
`arguments` here is **unredacted** (redaction happens only when building the event). The file is
deleted when the run ends. No event log or history is persisted by Sunstone — handlers decide that.

### Event payload (to handlers on stdin)
Built by `agent-core/src/lifecycle-hooks/payload.ts:184-219`, serialized by `serializeEvent`
(`payload.ts:226-241`): `JSON.stringify` with a fixed key order and **no whitespace, no newline**;
keys whose value is `undefined` are dropped by JSON.stringify.

Fixed key order: `event, run_id, command, arguments, cwd, session_id, timestamp, outcome, duration_ms, reason, artifacts, summary`.

| key | type | when | notes |
|---|---|---|---|
| `event` | string | both | `"command.start"` \| `"command.end"` |
| `run_id` | string | both | UUID v4, shared by start/end |
| `command` | string | both | `ensemble:<name>` (not redacted) |
| `arguments` | string | both | redacted (`redactText`), `""` if none |
| `cwd` | string | both | payload.cwd or project root (not redacted) |
| `session_id` | string | both | host session id (not redacted) |
| `timestamp` | string | both | ISO 8601 `toISOString()` of event build time |
| `outcome` | string | end | `succeeded` \| `failed` \| `cancelled` |
| `duration_ms` | integer | end | `max(0, Date.now() - started_at)` (`main.ts:137`) |
| `reason` | string | end, optional | redacted; Claude adapter strings below |
| `artifacts` | string[] | end, optional | never set by the Claude adapter (Pi only) |
| `summary` | string | end, optional | never set by the Claude adapter (Pi only) |

Claude Code event → outcome/reason (`main.ts:211-215`, `173`, `201`):
- `Stop` → `succeeded`, no reason
- `StopFailure` → `failed`, `"The turn ended with an API error."`
- `SessionEnd` → `cancelled`, `"No completion signal was received before the session ended."`
- next command while one in flight → `cancelled`, ``"No completion signal was received before the next command (<cmd>) began."``
- start handler blocked → `failed`, ``"Blocked by start handler \"<name>\"."``

Shell handler env (`shell-runner.ts:75-86,113-133`): only `PATH, HOME, USER, LANG, TMPDIR, TERM`
(if set) plus `ENSEMBLE_EVENT`, `ENSEMBLE_RUN_ID`, `ENSEMBLE_COMMAND`, `ENSEMBLE_PROJECT_ROOT`;
no shell, args array, cwd = project root, default timeout 5000 ms, output bound 64 KiB.
(Captured env on macOS also showed `__CF_USER_TEXT_ENCODING`, injected by the OS, not by Sunstone.)

`HandlerOutcome` (`types.ts:109-117`): `{handler, status: succeeded|failed|timed_out|blocked, duration_ms (Math.round of performance.now delta), exit_code?, truncated?, message?, findings?}` —
in-memory only; surfaced to Claude Code as stdout `{"systemMessage":"Ensemble lifecycle hook \"<h>\" <status> at <start|end> of <cmd>: <message>"}`
(one line per non-succeeded handler, `\n`-joined) or, on block, `{"decision":"block","reason":"Ensemble lifecycle hook \"<h>\" blocked <cmd>.\n…"}` (`main.ts:102-106,150-155,202-205`).

**Captured** handler stdin (`conformance-samples/lifecycle-events.jsonl`; handler appended stdin + `\n`):
```
{"event":"command.start","run_id":"17f3e32a-96c5-44c4-952e-d46d53f3538c","command":"ensemble:create-prd","arguments":"checkout redesign password=[REDACTED]","cwd":"/…/capture-lc/proj","session_id":"sess-1","timestamp":"2026-12-03T05:37:25.669Z"}
{"event":"command.end","run_id":"17f3e32a-96c5-44c4-952e-d46d53f3538c","command":"ensemble:create-prd","arguments":"checkout redesign password=[REDACTED]","cwd":"/…/capture-lc/proj","session_id":"sess-1","timestamp":"2026-12-03T05:37:26.975Z","outcome":"succeeded","duration_ms":1306}
{"event":"command.end","run_id":"33d31b96-…","command":"ensemble:create-prd","arguments":"again","cwd":"…","session_id":"sess-1","timestamp":"2026-12-03T05:37:27.270Z","outcome":"cancelled","duration_ms":149,"reason":"No completion signal was received before the session ended."}
{"event":"command.end","run_id":"f8594b4b-…","command":"ensemble:create-prd","arguments":"x","cwd":"…","session_id":"sess-2","timestamp":"2026-12-03T05:37:27.555Z","outcome":"failed","duration_ms":144,"reason":"The turn ended with an API error."}
```
Doc examples (with `artifacts`/`summary`, Pi form): `docs/guides/command-lifecycle-hooks.md:90,96`.

Capture recipe (no install): in a temp project write `.ensemble/hooks.yaml` with a `shell` handler
`command: node`, `args: ["./rec.js"]`, `on_error: continue`, selected under `ensemble:create-prd`
`start`/`end`; trust it with `(sleep 2; echo yes) | HOME=<tmphome> script -q /dev/null node packages/lifecycle-claude/bundle/lifecycle.cjs trust <proj>`;
then pipe `{"hook_event_name":"UserPromptSubmit","session_id":"s","cwd":"<proj>","prompt":"/ensemble:create-prd …"}`
and `{"hook_event_name":"Stop",…}` into `HOME=<tmphome> CLAUDE_PROJECT_DIR=<proj> node bundle/lifecycle.cjs`.
Existing test harness: `packages/lifecycle-claude/tests/lifecycle.test.js` (its `trust()` helper needs
`packages/agent-core/dist`, i.e. `tsc` — the TTY route above avoids that).

---

## 3. Span tracing (`packages/development/lib/run-trace.js`; identical copies in `packages/full/lib`, `packages/pi/vendor/lib`)

### File
`<projectRoot>/.ensemble/state/toolchain/trace-<runId>.jsonl` (`run-trace.js:64-72`).
- `projectRoot` (CLI, `toolchain-cli.js:1118,1286-1292`): `--project-root <path>` (must be a git repo /
  linked-worktree root, realpath'd) > `ctx.projectRoot` > `process.cwd()`. **No env var tier** — `ENSEMBLE_PROJECT_ROOT` is deliberately ignored. No upward discovery.
- `ensureStateDir` (`toolchain/state-dir.js:25-32`) creates the dir and writes `<root>/.ensemble/state/.gitignore` = `*\n` (flag `wx`, never overwrites).
- **Run id** (`toolchain/run-id.js:33`): `^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$` (no dots). The
  pr-merge-trace skill generates `crypto.randomUUID()` and adopts preflight's `runId` if different.
- **Span id** (`run-trace.js:74-76`): `crypto.randomBytes(6).toString('hex')` → 12 lowercase hex chars.
- Append-only, `appendFileSync(JSON.stringify(record) + '\n')` (`:126`).

### Line shapes (key order as written)
`span_start` (`run-trace.js:144-155`):
`{"type":"span_start","run_id":str,"span_id":str(12 hex),"parent_id":str|null,"name":str,"kind":str,"start_ts":ISO,"mono_ms":number,"attrs":object,"pid":int}`

`span_end` (`run-trace.js:179-187`):
`{"type":"span_end","run_id":str,"span_id":str,"end_ts":ISO,"mono_ms":number,"status":str,"attrs":object}`

- `kind` ∈ `phase | io | agent | gate | human-wait` (default `phase`); other values rejected (no write).
- `status` default `"ok"`; skill uses `ok|error|skipped`; `withSpan` uses `error` with `attrs.error`.
- `mono_ms`: `Number(process.hrtime.bigint()/1000n)/1000` — float ms with µs precision, monotonic, arbitrary epoch (not comparable across machines/boots; the test fixture uses epoch-like values).
- `attrs`: plain object (non-object → `{}`); from the CLI `--attr k=v` values are always **strings**
  (`toolchain-cli.js:989`); programmatic writers (`review-run-cli.js`) may write numbers.
- `parent_id`: `parentId || null`.
- `endSpan` of an unknown or already-ended span writes nothing (notice only).

**Captured** (`conformance-samples/trace-run-sample-1.jsonl`):
```
{"type":"span_start","run_id":"run-sample-1","span_id":"b5269b58ff11","parent_id":null,"name":"preflight","kind":"phase","start_ts":"2026-12-03T05:38:41.593Z","mono_ms":15712981.038,"attrs":{},"pid":91299}
{"type":"span_end","run_id":"run-sample-1","span_id":"b5269b58ff11","end_ts":"2026-12-03T05:38:41.854Z","mono_ms":15713242.101,"status":"ok","attrs":{}}
{"type":"span_start","run_id":"run-sample-1","span_id":"94044786d9a6","parent_id":null,"name":"round","kind":"phase","start_ts":"2026-12-03T05:38:41.855Z","mono_ms":15713242.294,"attrs":{"round":"1"},"pid":91299}
{"type":"span_start","run_id":"run-sample-1","span_id":"35dd163a3617","parent_id":"deb5faa8d882","name":"subagent","kind":"agent","start_ts":"2026-12-03T05:38:41.855Z","mono_ms":15713242.457,"attrs":{"finding_id":"F1","agent":"backend-developer"},"pid":91299}
{"type":"span_end","run_id":"run-sample-1","span_id":"35dd163a3617","end_ts":"2026-12-03T05:38:42.281Z","mono_ms":15713668.901,"status":"ok","attrs":{"outcome":"fixed"}}
{"type":"span_start","run_id":"run-sample-1","span_id":"c8712f284e6d","parent_id":null,"name":"merge","kind":"io","start_ts":"2026-12-03T05:38:42.422Z","mono_ms":15713810.19,"attrs":{},"pid":91299}
```
(excerpt; full file has 11 lines, last span left unfinished deliberately).

### Reader: `readTrace` (`run-trace.js:258-358`)
Materialized span: `{run_id, span_id, parent_id, name, kind, start_ts, end_ts, duration_ms, status, attrs}`;
unfinished → `end_ts:null, duration_ms:null, status:"unfinished"`. End attrs merged over start attrs.
`duration_ms = round(mono delta)` if `0 ≤ mono ≤ wall+5000`, else wall delta; `attrs.clock_anomaly = true` on disagreement.
Bad lines → `warnings[]` strings like `line N: not valid JSON, skipped`. Returns `{spans, lastTs, warnings}`.
Other consumers: `pr-review-timing.js:965-967` (readTrace/tracePath), `pr-review-load.js:34` (stateDir).

### `summarize()` (`run-trace.js:365-564`) — key order as returned
```
run_id, path (omitted from JSON when undefined), wall_start (ISO), wall_end (ISO), wall_ms (int),
phases: [{name, total_ms, pct_of_wall, count, max_ms, lower_bound}],
unaccounted_ms, unaccounted_pct,
largest_gaps: [{start (ISO), end (ISO), ms}]   (top 5 by ms desc),
human_wait_ms, machine_ms, span_count, unfinished, orphan_spans, clock_anomalies,
inclusive: [{name, total_ms, count, max_ms, lower_bound}]  (all spans; sort total desc, name asc),
critical_path: [{name, span_id, start_ts, duration_ms, lower_bound, status, chain: [{name, span_id, duration_ms, lower_bound}]}],
top_spans: [{name, span_id, kind, duration_ms, lower_bound, status}]  (top 5),
slowest_subagent_per_round: [{round_span_id, round, span_id, finding_id, agent, duration_ms, lower_bound}]
```
plus the CLI appends `warnings: [string]` (`toolchain-cli.js:1196`). `pct_*` = one decimal
(`Math.round(x*1000)/10`), 0 when wall is 0. `round`/`finding_id`/`agent` are read from attrs and
dropped by JSON.stringify when absent. Phases = top-level spans (null or unknown parent; unknown
counted in `orphan_spans`) with a sweep-line partition so `Σ phases.total_ms + unaccounted_ms === wall_ms`;
`human_wait_ms` = union of `kind:"human-wait"` intervals; `machine_ms = wall_ms - human_wait_ms`.
Returns `null` for zero spans. **There is no `health` key** — the closest "health" signals are
`unfinished`, `orphan_spans`, `clock_anomalies`, `warnings`, and `lower_bound` flags.

`briefSummary()` (`:570-582`), embedded by the pr-merge-trace skill as report key `trace_summary`:
`{path, wall_ms, phases: {<name>: total_ms}, unaccounted_ms, human_wait_ms, machine_ms, unfinished}`.

### CLI output (`toolchain-cli.js:1115-1207`)
- `trace start …` → stdout span id + `\n` (or `{"ok":true,"span_id":"…"}` with `--json`, plus `"trace":"unavailable"` on failure). Always exit 0.
- `trace end …` → nothing (or `{"ok":true}` / `{"ok":true,"trace":"unavailable","reason":"…"}` with `--json`). Always exit 0.
- Failures: one stderr line `trace: unavailable (<reason>)`.
- `trace summarize --brief` → compact brief JSON + `\n`; `--json` → compact full summary JSON + `\n`; else `formatSummary` text.
  Missing/unreadable: `{"trace":"unavailable","reason":"cannot read <file> (ENOENT): no span was recorded"}` (json/brief) or stderr line; exit 1 (0 with `--brief`).

**Captured** brief:
```json
{"path":"/…/.ensemble/state/toolchain/trace-run-sample-1.jsonl","wall_ms":829,"phases":{"preflight":261,"round":427,"human-wait.merge-confirm":0,"merge":0},"unaccounted_ms":141,"human_wait_ms":426,"machine_ms":403,"unfinished":1}
```
**Captured** full JSON (abridged; full in `conformance-samples/trace-summary-outputs.txt`):
```json
{"run_id":"run-sample-1","path":"/…/trace-run-sample-1.jsonl","wall_start":"2026-12-03T05:38:41.593Z","wall_end":"2026-12-03T05:38:42.422Z","wall_ms":829,
 "phases":[{"name":"preflight","total_ms":261,"pct_of_wall":31.5,"count":1,"max_ms":261,"lower_bound":false}, …,{"name":"merge","total_ms":0,"pct_of_wall":0,"count":1,"max_ms":0,"lower_bound":true}],
 "unaccounted_ms":141,"unaccounted_pct":17,"largest_gaps":[{"start":"2026-12-03T05:38:42.282Z","end":"2026-12-03T05:38:42.422Z","ms":140}, …],
 "human_wait_ms":426,"machine_ms":403,"span_count":6,"unfinished":1,"orphan_spans":0,"clock_anomalies":0,
 "inclusive":[{"name":"human-wait.merge-confirm","total_ms":427,"count":1,"max_ms":427,"lower_bound":false}, …],
 "critical_path":[…,{"name":"round","span_id":"94044786d9a6","start_ts":"2026-12-03T05:38:41.855Z","duration_ms":427,"lower_bound":false,"status":"ok","chain":[{"name":"remediation","span_id":"deb5faa8d882","duration_ms":427,"lower_bound":false},{"name":"subagent","span_id":"35dd163a3617","duration_ms":426,"lower_bound":false}]}, …],
 "top_spans":[{"name":"round","span_id":"94044786d9a6","kind":"phase","duration_ms":427,"lower_bound":false,"status":"ok"}, …],
 "slowest_subagent_per_round":[{"round_span_id":"94044786d9a6","round":"1","span_id":"35dd163a3617","finding_id":"F1","agent":"backend-developer","duration_ms":426,"lower_bound":false}],
 "warnings":[]}
```
Text form (`formatSummary`, `:600-642`) — header lines `Trace <run>` / `Wall: …; spans=… unfinished=… orphans=… clock_anomalies=…` /
`Human wait: …  Machine: …`, then Phases table (`phase total % wall count max`, `*` = lower bound, `(unaccounted)` row),
`Largest gaps`, `Critical path` (`name dur  >  child(dur) > …`), `Top 5 longest spans`, `Slowest subagent per round`,
`Inclusive per-name totals`. `fmtMs`: `<1000 → "Nms"`, `<60s → "N.Ns"`, else `"MmSSs"`. Full captured text in the samples file.

### Fixtures / capture
- Existing: `packages/development/tests/fixtures/pr-review-timing/trace-review-pr234.jsonl` (synthetic, numeric attrs, epoch-like mono_ms);
  real runs: `docs/guides/review-speedup-ramp-2026-11-11/run*/trace.jsonl`, `docs/guides/review-speedup-measurement-2026-11-*/…/trace*.jsonl`, `review-speedup-v26-2026-11-11/incidents/…/trace.partial.jsonl` (truncated-file case).
  Tests: `packages/development/tests/run-trace.test.js`, `toolchain-cli-trace.test.js`.
- `toolchain-cli.js` itself needs `npm install` (requires `js-yaml` and `ajv` via `lib/toolchain/config.js`); `run-trace.js` needs only node built-ins.
  The capture here drove `run-trace.js` directly, one tracer per call with string attrs exactly like the CLI:
  `node /private/tmp/claude-501/-Users-james-dev-fortium-ensemble-vnext/4b3e761d-350e-4fe8-a284-b3531d78f123/scratchpad/drivers/trace-driver.js <clone>/packages/development/lib/run-trace.js <tmpProjectRoot>`.
