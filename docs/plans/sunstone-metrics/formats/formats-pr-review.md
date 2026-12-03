# Sunstone PR-review writer formats (pinned from the writers' code)

Source: read-only clone `Sunstone-Partners/ensemble` @ `c9a147fedb5b1ec25a51e6e3b29930bc99f701ac`
(`$S` = `.../scratchpad/sunstone`, `$L` = `$S/packages/development/lib`). All citations are `file:line` in that clone.

Conformance samples were captured by running Sunstone's OWN code (a copy of `packages/development` at
`.../scratchpad/work/development`; the clone itself was not touched). Only dependency needed: `js-yaml`, taken from
ensemble-vnext's `node_modules` via `NODE_PATH` — **no npm install was needed**. Capture scripts:
`.../scratchpad/capture/run-capture.js` and `.../scratchpad/capture/cohort-capture.js`. Outputs:
`.../scratchpad/capture/out-run/` and `.../scratchpad/capture/out-cohort/` (full scratchpad prefix:
`/private/tmp/claude-501/-Users-james-dev-fortium-ensemble-vnext/4b3e761d-350e-4fe8-a284-b3531d78f123/scratchpad`).

Global serialization conventions (apply to every file below unless stated):

| Artifact | Serializer | Indent | Trailing newline | Writer |
|---|---|---|---|---|
| `final.json`, `run.json` | `JSON.stringify(redact(x), null, 2) + '\n'` | 2 spaces | yes, one `\n` | `pr-review-run.js:2008`, `:299` |
| trace `trace-<runId>.jsonl` | `JSON.stringify(record) + '\n'` per line, `appendFileSync` | none | yes per line | `run-trace.js:117` |
| `pr-review-cli <sub>` stdout (timing, walltime, metrics, metrics-compare) | `JSON.stringify(redact(result)) + '\n'` | **none (compact)** | yes | `pr-review-cli.js:1205-1211` |
| `node pr-review-timing.js <runId> --json` | `JSON.stringify(result) + '\n'` (no redact) | none | yes | `pr-review-timing.js:1127` |
| `node pr-review-timing.js <runId>` | `formatReviewTiming(result) + '\n'` (text) | — | yes | `pr-review-timing.js:1127, 1061` |
| committed baselines (`docs/guides/*.json`) | hand/script-written, 2-space indent, trailing `\n` | 2 | yes | (no writer in lib) |

Key order is JS insertion order of the object literal (cited per record). Files are mode `0o600`, dirs `0o700`
(`pr-review-run.js:298-299, 2008`). `redact` (`pr-review-state.js`, injected as `deps.redact`) is a deep, key-aware
credential redaction: it does not change shape, only values that look like credentials.

---

## 1. Review run `final.json`

### Path (pinned)

`<repoRoot>/.ensemble/pr-review/run/<runId>/final.json`

- `RUN_SUBDIR = path.join('.ensemble','pr-review','run')` — `pr-review-run.js:187`
- `runDirOf = (repoRoot, runId) => path.join(repoRoot, RUN_SUBDIR, runId)` — `:246`
- write — `:2008`: `deps.fs.writeAtomic(path.join(runDirOf(run.repoRoot, run.runId), 'final.json'), \`${JSON.stringify(redactor(deps)(answer), null, 2)}\n\`, 0o600)`
- `repoRoot` is the caller-supplied PREPARE payload key (`PREPARE_KEYS`, `:200`).
- Siblings in the same dir: `run.json` (state, same serializer, `:296-300`), `briefs/`, `slices/slice-<n>.diff`,
  `results/<round>/out-<name>.json` (agent-written), hidden `results/.<round>.collected/` copies.
- The state report is a different file: `<repoRoot>/.ensemble/pr-review/pr-<N>.json` (`statePath` in the answer).

### runId format

`pr-review-run.js:718`: default `` `pr${pr}-${headSha.slice(0,12)}-${Math.floor(startedAt/1000)}` `` (startedAt = epoch
ms → epoch **seconds**), e.g. `pr207-48c862c1a2b3-1762900000`. Caller may pass its own; validated by
`toolchain/run-id.js:33` `RUN_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/` (no dots). `traceRunId` defaults to `runId`.

### When written

Only by the verdict step (`finalise`/record-verdict, `pr-review-run.js:1936-2023`), for answers with `status` `DONE` or
`ADJUDICATE` (`:1975`). A replay `collect` of a done run returns `final.json` parsed, byte-for-byte unless a result file
changed (`:2223-2236`) — **final.json is itself a consumer contract** (the runner re-reads it; unparseable →
`RUN_FAILED final-unreadable`).

### Top-level shape and key order (`pr-review-run.js:1973-2006`)

```
ok            boolean  always true
status        string   "DONE" | "ADJUDICATE"
runId         string
headSha       string   40-hex lowercase
baseSha       string   40-hex
prState       string   "OPEN"
mode          object   selectMode answer {ok, mode:"light"|"full", tier, effectiveTier, securityLane, requires{depth,minReviewers,verifiersPerFinding}, reasons[]}
reReview      object   ONLY full mode, or light when run.reReview set (fullFields spread, :1946)
triage        object   ONLY full mode
tier          object   tier record (ok, tier, effectiveTier, humansRequired, originalTier, finalTier, characteristics[], paths{sensitive,high,uncited}, reasons[], raised[], lowered[], ignored[], waiver{}, soloMaintainer{}, refusals[], assignedBy, warnings[], at ISO-8601 ms Z)
depth         object   {mode:"quick"|"standard"|"deep", verifiersPerCandidate:int, reviewersPerSlice:int}
gate          object   {ok, mergeable:bool, blockers:[{code,message,nextAction,...}], ...}
reviewStatus  object   state-report status block
ledger        array    findings [{id, source, locationOrLink, severity, failureMode, disposition, evidence, originalTextOrLink, verification{outcome,reason,presented,tally{real,notReal,abstain,expected,needed},assigned[],incompleteVerifiers[],ignoredVotes[]}}]
carry         object   {appliedRange, carried, reverified, recorded, skipped[]}
votes         object   {verification, reason?, recoveryAction?, quorumFirst?, outcomes:[{id,outcome,reason,authorLabel?,tally, settledOnMajority?,missing?, quorumSettled?,unaskedVerifiers?}]}
security      object   {status, findings[]}
coverage      object   {complete:bool, unreviewedSlices[], uncovered[]}
notReviewed   object   {unreviewedSlices[], unreviewedPaths[], underReviewedPaths[], incompleteVerifiers[], unbriefable[], expiredAgents[], changedResults[]}
approvals     object
protection    object
precheck      object
unavailable   array
warnings      array<string>
reducedReview string|null
statePath     string   absolute path of .ensemble/pr-review/pr-<N>.json
metrics       object   see below
adjudicate    array    ONLY when status ADJUDICATE
adjudicatedBy "orchestrator"  ONLY when adjudications applied
adjudications array           ONLY when adjudications applied
rereadResults array    ONLY when non-empty
restated      object   ONLY on a restated replay
```

Note: keys whose value is `undefined` are dropped by `JSON.stringify` (e.g. `votes.reason` when unset).

### `metrics` (`pr-review-run-support.js:618-643`, `ORCHESTRATOR_TURNS_BASIS` at `:606`)

Computed at `pr-review-run.js:1972` as `S.computeMetrics(run, deps.now())`; also stored on `run.json` (`run.metrics`, `:2011`).

| Key (order) | JSON type | Unit | Nullable | Derivation |
|---|---|---|---|---|
| `wallMs` | int | ms | no | `max(0, endAt − min(calls[].startedAt))`; no calls → 0 |
| `runnerCalls` | int | count | no | `run.calls.length` (prepare + every collect, incl. replays logged) |
| `dispatchRounds` | int | count | no | waves with `status !== 'planned'` |
| `agentsDispatched` | int | count | no | agents across those waves |
| `agentsByRole` | object `{role:int}` | count | no | keys in **first-dispatch insertion order**; roles are `reviewer`, `security` (NOT `security-lane`), `verifier` |
| `adjudicationCalls` | int | count | no | calls with `adjudication === true` |
| `triageCalls` | int | count | — | **present only when `run.mode.mode === 'full'`** |
| `orchestratorTurns` | object | — | no | `{ atLeast: int (= runnerCalls + dispatchRounds), basis: string (fixed sentence, :606) }` |
| `runnerMs` | int | ms | no | Σ `max(0, endedAt − startedAt)` over calls |
| `agentActiveMs` | int | ms | no | union of `[dispatchedAt, arrivedAt ?? min(deadlineAt, endAt)]` |
| `orchestratorOnlyMs` | int | ms | no | `max(0, wallMs − runnerMs − agentActiveMs)` — **clamped subtraction, not a union**; overlap of runner and agent time drives it to 0 |

All epoch-ms integers come from `deps.now()` (`Date.now()`), so values are integers.

Captured (`capture/out-run/repo/.ensemble/pr-review/run/run1/final.json`):

```json
"metrics": {
  "wallMs": 290100,
  "runnerCalls": 3,
  "dispatchRounds": 2,
  "agentsDispatched": 6,
  "agentsByRole": { "reviewer": 2, "security": 1, "verifier": 3 },
  "adjudicationCalls": 0,
  "orchestratorTurns": {
    "atLeast": 5,
    "basis": "one model turn per runner call plus one per dispatch round (the model starts that round's agents): the turns this protocol itself requires. A lower bound, not a measurement of the model: the runner cannot see the dispatcher's transcript, so turns spent outside the protocol (reading the skill, retries, the final report) are not counted, and re-reading a finished run is not counted either."
  },
  "runnerMs": 7100,
  "agentActiveMs": 283800,
  "orchestratorOnlyMs": 0
}
```

Stale variant warning: committed `docs/guides/review-speedup-*/…/summary.json` files show an OLDER metrics shape
(`turnsAtLeast: 12`, no `orchestratorTurns`/`runnerMs`/…). Do not use them as the conformance target.

### Per-agent stats (collect payload `agentStats`) — NOT in final.json

`agentStats` is a COLLECT input (`COLLECT_KEYS`, `pr-review-run.js:201`), validated by `parseAgentStats`
(`pr-review-run-support.js:676-716`) and **stamped only on the agent's trace span END attrs** (`recordWave`,
`pr-review-run.js:1009-1011`). It never appears in `final.json` or `run.json`; it is read back by `pr-review-cli timing`.

Payload: `{ "<agent name>": { tool_calls, turns, effort, model, retries, rate_limits } }`

| Figure | Type | Rule |
|---|---|---|
| `tool_calls`, `turns`, `retries`, `rate_limits` | non-negative safe integer \| `null` | `STAT_COUNTS` `:647` |
| `effort` | string `/^[A-Za-z0-9][A-Za-z0-9._-]{0,31}$/` \| `null` | `:649` |
| `model` | string `/^[A-Za-z0-9][A-Za-z0-9._:/@+-]{0,99}$/` \| `null` | `:649` |
| `<figure>_reason` | string, 1..300 chars, no control chars / U+2028/2029 | required iff figure is `null`; forbidden otherwise (`:653-700`) |

Unknown keys, negatives, NaN, strings-for-counts, a `null` with no reason, or a name that is no agent of the run →
whole payload refused `RUN_FAILED invalid-input`. A figure left out is simply not stamped. Stamped attrs order on the span
end: `state, reason?, last_message_ts, tool_calls[,_reason], turns[,_reason], retries[,_reason], rate_limits[,_reason], effort[,_reason], model[,_reason]`
(`STAT_FIGURES` order `:650`, figures only as supplied). Captured span end:

```json
{"type":"span_end","run_id":"run1","span_id":"7c8f722ac433","end_ts":"2026-11-11T12:03:31.250Z","mono_ms":1794398611250,"status":"ok","attrs":{"state":"arrived","last_message_ts":"2026-11-11T12:03:31.250Z","tool_calls":null,"tool_calls_reason":"the harness job result reports no tool-call count","turns":null,"turns_reason":"not reported","retries":0,"rate_limits":null,"rate_limits_reason":"the harness does not report 429s","effort":"high","model":"claude-opus-4-5"}}
```

### omp / Pi-only (`proc://`) fields — leave null for us

Per `skills/pr-review-cycle/reference/review-run.md:245-259` and `docs/guides/pr-review-run.md:1003-1013`: on the omp
harness a finished `task` job (read via `read proc://<id>`) exposes only status, duration and output. Therefore on omp
`tool_calls`, `turns`, `rate_limits` are `null` with a reason; `effort`/`model` are "what you asked for, not what ran";
`retries` is the dispatcher's own count. The live `req` / `ctx` counts in the `proc://` list are not final and unused.
**Nothing in `final.json.metrics` is proc://-derived** — every metrics field is computed by the runner from its own call
log and agent times. The `proc:completed` detection (`completion.json` `how`) and `procs.json`, `jobs.json`,
`driverPeakTrackedActive` in the measurement dirs are driver artefacts of Sunstone's measurement harness, not writer
output. For a Claude Code dispatcher: `model`, `effort`, `retries` are knowable; `tool_calls`/`turns` are knowable only if
we read the subagent transcript (Sunstone's owner decision D8 forbids reading session files) — to stay form-compatible and
honest, supply them as `null` + `<figure>_reason` unless the harness reports them. Root span `turns`/`tool_calls` attrs
are never recorded by the runner ("the runner cannot see the model", `pr-review-run.js:100-101`) → timing reports them MISSING.

### Fixtures

- Committed golden, generated by Sunstone's real runner: `$S/packages/development/tests/fixtures/pr-review-agent-stats/collect-without-stats.golden.json`
  = `{ answers: [prepare, collect, finalCollect], spans: [...] }`, `JSON.stringify(...,null,2)+'\n'` with scratch paths
  replaced by `<ROOT>` (`tests/pr-review-agent-stats.test.js:203-207`). `answers[2]` is exactly what `final.json` holds
  (frozen clock, so all ms metrics = 0). Spans use the test's fake tracer shape (`{type:'start'|'end', id, ...}`), not jsonl.
- Freshly captured with real clock-stepping + real `run-trace` recorder (`capture/out-run/`):
  `repo/.ensemble/pr-review/run/run1/final.json` (10118 bytes, verified identical to 2-space re-serialization, ends `}\n`),
  `run.json`, `repo/.ensemble/state/toolchain/trace-run1.jsonl` (20 lines, includes agentStats incl. null+reason),
  `answer-{1-prepare,2-collect,3-final}.json`. Contains absolute scratch paths in `statePath`/`reviewStatus.reportPath`.

---

## 2. Review timing (`pr-review-timing.js`)

### Input: run trace

`<projectRoot>/.ensemble/state/toolchain/trace-<runId>.jsonl` (`run-trace.js:63-70`). Line records (`run-trace.js:13-16`):

```
{"type":"span_start","run_id","span_id"(12 hex, crypto.randomBytes(6)),"parent_id":null|id,"name","kind":"phase|io|agent|gate|human-wait","start_ts":ISO-8601 ms Z,"mono_ms":number,"attrs":{},"pid":int}
{"type":"span_end","run_id","span_id","end_ts":ISO,"mono_ms":number,"status":"ok|error|<agent state>","attrs":{}}
```

Stage span names (contract, `pr-review-timing.js:128-135`): `review` (phase, one per trace; attrs `pr, round, headSha`,
end attrs `phase, max_concurrent_agents`), `review.head-read` (io), `review.gate` (gate), `review.verdict` (phase),
`review.classifier|second-assessor|security-lane|reviewer|verifier` (agent; attrs `agent, role, round, wave`, optional
`refill, cap, running`; end attrs `state, reason, last_message_ts` + stats). Timestamps must match
`/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/` (`:152`). Optional host load:
`load-<runId>.jsonl` beside the trace (`pr-review-load.js:50-53`).

### Output JSON (`computeReviewTiming`, `:837-962`; `loadReviewTiming` adds `tracePath`, `:1000`)

A "figure" is `{ms:int, missing:false, ...extra}` or `{ms:null, missing:true, reason}` (`:159-165`). Key order:

```
ok                   true
runId                string|null
wall                 figure + {start: ISO, end: ISO}       (orchestrator window = the `review` span)
turns                figure (ms key holds a COUNT)         root attr `turns`; runner never records → missing
toolCalls            figure (ms key holds a COUNT)         root attr `tool_calls`; → missing
agents               {count, lingerMs, unusable:[{stage,name,reason}], byRole:{classifier|second-assessor|security-lane|reviewer|verifier: {count, slowest: step}}}
activeMs             figure [+ bound:'lower', unusableAgents]      ("agents active")
orchestratorOnly     figure + {pct:int|null} [+ bound:'upper', unusableAgents?, unusableVerdicts?]
beforeFirstDispatch  figure                                 ("time before first dispatch")
criticalPath         figure [+ lowerBound] + rounds:[{round:int|null, steps:[{stage, ms, missing, name?, wave?, clippedMs?, lowerBound?, rolling?, waves?}], ms, missing, reason?, lowerBound?, uncountedWaves?, outlasted?}]
stages               {"review.head-read"|"review.gate"|"review.verdict"|"review.classifier"|"review.second-assessor"|"review.security-lane"|"review.reviewer"|"review.verifier": {count, ms|null, missing, reason?, lowerBound?, unusable?}}   (per-stage table: SLOWEST span per stage)
warnings             string[]
hostLoad             {missing:true, reason} | {missing:false, samples, load1:{min,mean,max}, ...}
agentStats           {byRole:{<5 roles>: {count, toolCalls|turns|retries|rateLimits:{known,missing,total,min,max[,lowerBound]} or {known:0,missing,total:null,min:null,max:null,reason}, effort|model:{values:{v:n},missing}, without:[{figure,reason,agents[]}]}}, agents:[{role,name,round,wave,durationMs,toolCalls,turns,effort,model,retries,rateLimits,hostLoad:null|{samples,load1Max}}]}
tracePath            string (only via loadReviewTiming / CLI runId form)
```

Note role naming differs from final.json: timing uses `security-lane`; final.json `agentsByRole` uses `security`.
Captured: `capture/out-run/timing.json` (pretty) — key excerpt:

```json
{"ok":true,"runId":"run1",
 "wall":{"ms":289700,"missing":false,"start":"2026-11-11T12:00:00.400Z","end":"2026-11-11T12:04:50.100Z"},
 "turns":{"ms":null,"missing":true,"reason":"the review span does not record turns"},
 "toolCalls":{"ms":null,"missing":true,"reason":"the review span does not record tool_calls"},
 "activeMs":{"ms":283800,"missing":false},
 "orchestratorOnly":{"ms":5900,"missing":false,"pct":2},
 "beforeFirstDispatch":{"ms":5450,"missing":false},
 "criticalPath":{"ms":283800,"missing":false,"rounds":[{"round":1,"steps":[{"stage":"reviewer","ms":205400,"missing":false,"name":"reviewer-s1-a"},{"stage":"verifier","ms":78400,"missing":false,"name":"verifier-1"},{"stage":"verdict","ms":0,"missing":false}],"ms":283800,"missing":false}]},
 "stages":{"review.head-read":{"count":1,"ms":850,"missing":false}, "review.classifier":{"count":0,"ms":null,"missing":true,"reason":"no span recorded"}, ...}}
```

Note `wall` here (289700) ≠ `final.json.metrics.wallMs` (290100): the root span opens after the first PR read
(`pr-review-run.js:98-99`), while `wallMs` starts at the first runner call.

### Text output (`formatReviewTiming`, `:1061`; durations via `fmtMs`, `:1003`: `<1000` → `Nms`, `<60s` → `N.Ns`, else `MmSSs`)

Captured `capture/out-run/timing.txt`:

```
Review timing for run run1
  wall (orchestrator window):  4m50s
  orchestrator turns:          MISSING (the review span does not record turns)
  orchestrator tool calls:     MISSING (the review span does not record tool_calls)
  agents active (union):       4m44s
  orchestrator-only:           5.9s (2%)
  before first dispatch:       5.5s
  host load (1-minute average): MISSING (...)
  critical path:               4m44s
    round 1: reviewer 3m25s (reviewer-s1-a) -> verifier 1m18s (verifier-1) -> verdict 0ms
  dispatched agents: 6 (0 unusable)
  agent figures from the collect payload (a figure nobody supplied is MISSING, never 0):
    reviewer (2 agents)
      reviewer-s1-a  round 1 wave 1  3m25s  tool calls 31  turns 33  effort high  model claude-opus-4-5  retries 0  429s 0
      reviewer-s1-b  round 1 wave 1  3m25s  tool calls MISSING  turns MISSING  effort high  model claude-opus-4-5  retries 0  429s MISSING
      totals: tool calls 31 or more (1 of 2 have one), ...
      MISSING: tool calls: the harness job result reports no tool-call count; ...
  slowest per stage:
    review.head-read         1 span(s)  850ms
    ...
```

Consumers: `pr-review-cli timing` (`pr-review-cli.js:1027-1038`, payload `{runId, cwd?}|{spans}`), `walltime row`
(`rowFromTiming` reads `ok, criticalPath.rounds, wall, stages['review.gate'].count, runId`), `walltime compare`
trace checks (`pr-review-cli.js:1073-1088`), and the state report's `timing` key.

Other committed fixtures: `$S/packages/development/tests/fixtures/pr-review-timing/trace-review-pr234.jsonl` (real
trace, README beside it); real `timing*.json` + `trace*.jsonl` pairs under `$S/docs/guides/review-speedup-*/`.

---

## 3. Review wall time (`pr-review-walltime.js`)

### Cohort document / baseline file (`docs/guides/review-walltime-baseline-2026-11-07.json`)

Top-level keys (order as committed): `schema` (`"review-walltime-cohort/1"`, required exact, `:80, :211`),
`captured_on` (`YYYY-MM-DD`), `repository` (`owner/name`), `cohort` `{definition, measured_between:[ISO,ISO], note}`,
`runs[]`, `unmeasured[{stratum, reason}]`, `excluded[{what, reason}]`, `provenance{plan, sessions{root, layout,...}}`,
`metrics` (= `computeWalltimeCohort(doc)` minus `ok` — **verified byte-identical** by capture). Only `schema` and `runs`
are read; other top-level keys are free.

Row (`ROW_KEYS`, `:100-103`; unknown keys refuse the whole cohort):

```
id                 string (unique)              e.g. "pr225-first" / walltime row default `pr<N>-<round>-<runId>`
pr                 positive int
tier               "low"|"medium"|"high"        (effective tier)
round              "first"|"re-review"
origin             "real"|"stand-in"|"fixture"  (only real counts)
wall_min           number > 0 (MINUTES, round3 from timing) | null + wall_min_reason
chains             int >= 1
gate_runs          int >= 0 | null + gate_runs_reason   (local-CI gate runs; a trace never has them)
review_gate_spans  int >= 0 (optional)          count of review.gate spans
source             non-empty string (required)
notes              string (optional)
run_id             string (optional, unique; names trace-<run_id>.jsonl)
carry              {carried:int, head_sha:40hex, from_heads:[40hex]} (re-review only)
```

Captured `walltime row` from our run (`capture/out-run/walltime-row.json`):

```json
{"ok":true,"row":{"id":"pr7-first-run1","pr":7,"tier":"medium","round":"first","origin":"fixture","wall_min":4.828,"chains":1,"gate_runs":null,"gate_runs_reason":"a review trace records no local-CI gate starts (its 'review.gate' spans are merge-gate evaluations, see review_gate_spans)","review_gate_spans":1,"source":"pr-review-cli timing on run run1","run_id":"run1"}}
```

### `summarize` output (`computeWalltimeCohort`, `:364-368`; `summarize`, `:297-355`)

```
{ ok, runCount, prCount,
  strata: [{id:"tier/round", tier, round, required:bool, runs, prs, runsWithoutWall, medianMin:num|null, p75Min:num|null, reason:string|null}],
  tiers:  [{tier, prs, gateRunsPerPr:{prs, prsWithoutFigure, total|null, median|null, p75|null}, reviewChainsPerPr:{same}}],
  perPr:  [{pr, tier, runs:[id], reviewChains, gateRuns|null, gateRunsReason?, wallMinTotal|null, wallMinTotalReason?}],
  excluded: [{id, pr, origin, reason}] }
```

Strata always include `REQUIRED_STRATA = ['medium/first','high/first','high/re-review']` (`:86`), sorted low→high,
first→re-review. Medians/p75 rounded to 3 dp (`round3`); grading uses unrounded values (non-enumerable `raw`).
Floor: `wall_min < 1` → excluded (`MINIMUMS.wallMin`, `:89`).

### `compare` output (`compareWalltime`, `:568-698`)

Key order: `ok, minimums{prsPerStratum:3, wallMin:1}, speedupTarget:5, [rebased:true, targetFactors{}], strata[], counts[], perPr{baseline[],current[]}, carry{present, evidence[{id,pr,carried,headSha,fromHeads}], reason|null}, fiveX{claim, met, required[], reasons[], attestation{tracesChecked, rowsWithoutTraceCheck[], statement}}, excluded{baseline[],current[]}, warnings[]`.

Stratum grade (`gradeStratum`, `:497-527`): `{id, tier, round, required, [targetFactor, rebased], baseline{runs,prs,runsWithoutWall,medianMin,p75Min}, current{...}, target{medianMin,p75Min}|null (= baseline/factor, round3), status:"met"|"not-met"|"unknown", medianMet:bool|null, p75Met:bool|null, speedup:{median,p75}|null (= baseline/current, round3), reasons[]}`.

Grading: `unknown` when either side has `< 3` distinct PRs with a wall time (reasons `baseline-too-few-prs: n of the 3 needed`,
`current-too-few-prs: ...`); else `met` iff `current*factor <= baseline + 1e-9` for BOTH median and p75 (`:472`),
reasons `median-above-target` / `p75-above-target`. `counts[]` (`compareCount`, `:529-546`): `{tier, baselinePrs,
currentPrs, gateRunsPerPr:{status:"compared"|"unknown", baseline, current, change:{median,p75}|null, reasons}, reviewChainsPerPr:{...}}`, never graded.

`fiveX.claim`: `not-met` if any required stratum is rebased or not-met; `met` only if all three required strata `met`
AND a real `high/re-review` row with `carry.carried >= 1` and a wall time exists AND (when trace checks given) every
counted required-stratum current row re-derives from its trace; else `unknown`. The CLI (`pr-review-cli.js:1091-1100`)
always builds `traceChecks` from `<cwd>/.ensemble/state/toolchain/trace-<run_id>.jsonl` for every `origin:"real"` row.

Percentiles: `median` + **nearest-rank** `percentile` imported from `pr-review-metrics.js` (`:76`) — see §4.

Captured: `capture/out-cohort/walltime-summarize-baseline.json`, `walltime-compare-v26-no-tracechecks.json` (baseline vs
committed `docs/guides/review-speedup-v26-2026-11-11/cohort-new-chosen.json`, module call without traceChecks).
Committed real outputs: `docs/guides/review-speedup-*/walltime-compare*.json`, `walltime-row*.json`.

---

## 4. PR cohort metrics (`pr-review-metrics.js`, CLI `metrics` / `metrics-compare`)

### Input (CLI `metrics` = `computeMetrics(payload)` verbatim, `pr-review-cli.js:962-968`)

`{ prs: [...], bots?: string[], findingResponses?: [{findingId?, response}], revertCommitsOnDefaultBranch?: int, incidents?: int }`

Each PR is a `gh pr view --json number,title,author,createdAt,mergedAt,reviews,comments,commits` record (+ optional `tier`).
Fields actually read: `number` (only for `prsCommitDataTruncated`), `title` (startsWith `Revert`), `author.login`,
`createdAt` (required, ISO), `mergedAt`, `reviews[].{author.login, state, body, submittedAt}`,
`comments[].{author.login, body, createdAt}`, `commits[].committedDate`, `tier`.

**Doc/code mismatch:** the CLI header (`pr-review-cli.js:130`) advertises `botLogins?` but `computeMetrics` reads
`input.bots` (`:239`); `botLogins` is silently ignored and the default bot list applies.

Humans: not in bots list, no `[bot]` suffix, no `app/` prefix, and not the PR author (`:72-76, :107-114`).
Default bots: `github-actions, coderabbitai, dependabot, copilot-pull-request-reviewer, renovate` (`:43-49`).

### Output (`computeMetrics`, `:233-317`)

```json
{
  "ok": true,
  "cohort": {"prCount":22,"earliestCreatedAt":"2026-09-01T00:00:00Z","latestCreatedAt":"2026-10-13T00:00:00Z","spanDays":42,"meetsMinPrs":true,"meetsMinSpanDays":true,"bots":["github-actions","coderabbitai","dependabot","copilot-pull-request-reviewer","renovate"]},
  "metrics": {
    "humanApprovalsPerPr": {"median":0,"p95":1,"prsWithAny":4},
    "humanComments": {"total":9,"medianPerPr":0,"p95PerPr":1,"prsWithAny":8},
    "waitOnHumanHours": {"median":4,"p95":22,"prsWithHumanResponse":11,"prsWithNoHumanResponse":11},
    "roundsToPass": {"median":0,"p95":1,"mean":0.36363636363636365,"max":1,"prsCommitDataTruncated":[]},
    "shareNeeding5PlusRounds": {"count":0,"share":0},
    "noiseRate": {"value":null,"reason":"no per-finding author-response records were supplied; the noise rate is not estimated","counts":null,"presented":0},
    "reverts": {"revertPrsInCohort":1,"revertCommitsOnDefaultBranch":2},
    "incidents": {"value":null,"reason":"no incident count was supplied; it is never asserted"},
    "byTier": [{"tier":"medium","prs":11,"humanApprovalsMedian":0,"roundsMedian":0,"waitHoursMedian":4},{"tier":"untiered","prs":11,"humanApprovalsMedian":0,"roundsMedian":0,"waitHoursMedian":3.75}]
  }
}
```

Units: hours (float, unrounded) for waits = `(firstHumanResponse − createdAt)/3600`; counts are ints; `share` is a 0..1
float; `earliest/latestCreatedAt` are the input strings sorted lexically; `spanDays = floor((max−min created)/86400)`.
`noiseRate.counts` (when responses given) = `{fixed, wrong, intentional, unimportant, unclassified}`. `byTier` sorted
by tier name; missing tier → `"untiered"`. Failure: `{ok:false, reason, cohort:null, metrics:null}`.

### Percentile method (`:78-91`)

- `median`: classic (mean of two middles for even n).
- `percentile(values, p)`: **nearest rank**, `rank = floor((p*n + 99)/100) − 1` i.e. `ceil(p·n/100)` 1-indexed, clamped.
  NOT type 7 / linear interpolation. Verified: `percentile([1,2,3,4],75) = 3`; p95 of 1..20 = 19.
  (walltime reuses it: p75 of 3 runs = the slowest.)

### `compareCohorts` (`:548-596`, CLI `metrics-compare` verbatim)

Input `{baseline, current}`; each side may be a raw `{prs}` input, a `computeMetrics` result, or a committed baseline
file (snake_case, detected by `metrics.human_approvals_per_pr`, mapped by `fromBaselineFile`, `:435-461`).

Output key order: `ok, cohortOk, insufficient[{side, reason, prCount, spanDays}], targets[], targetsMet, guardrail, guardrailBreaches[{metric,baseline,current}], guardrailUnknown[{metric,baseline,current}], byTier{baseline[],current[]}, met`.

- Minimum cohort (`COHORT_MINIMUMS = {prs:20, days:30}`, `:54`): reasons `fewer-than-20-prs`, `shorter-than-30-days`,
  or `cohort size or span was not recorded`. When insufficient, `targets: []`, `targetsMet:false`, `met:false`
  (there is no "unknown" status per target; the cohort is simply not compared). Guardrail is still evaluated.
- Targets (`TARGETS`, `:393-399`), each `{id, metric, requiredReduction, baseline, current, achievedReduction, met, reason?}`:
  `rounds-to-pass` (roundsToPass.median, 0.3), `prs-needing-5-plus-rounds` (shareNeeding5PlusRounds.share, 0.5),
  `noise-rate` (noiseRate.value, 0.3), `human-approvals-median` (null = just lower), `wait-on-human-p95` (null = just lower).
  `achievedReduction = (b − c)/b`; reasons `baseline-value-unavailable`, `current-value-unavailable`,
  `baseline-is-zero-held-at-zero` (met), `baseline-is-zero-current-is-higher`.
- Guardrail (`GUARDRAIL_METRICS`, `:402-406`: revertPrsInCohort, revertCommitsOnDefaultBranch, incidents): any increase →
  `failed`; any null side → `unknown`; else `passed`. `met = cohortOk && targetsMet && guardrail === 'passed'`.

**Latent bug (form-relevant):** the committed baseline file stores `metrics.noise_rate_by_author_response_class`, but
`fromBaselineFile` reads `b.noise_rate` (`:451`), and reads `b.by_tier` which the file lacks. So against the committed
baseline the `noise-rate` target is always `baseline-value-unavailable` → `targetsMet:false` and `byTier.baseline: []`
(confirmed in `capture/out-cohort/metrics-compare-vs-committed-baseline.json`). Also `incidents.value` is null in the
baseline → guardrail is always `unknown`.

### `docs/guides/review-baseline-2026-10-27.json` shape (snake_case)

```
captured_on: "YYYY-MM-DD", repository: "owner/name",
cohort: {definition, note, pr_count:int, earliest_created_at:ISO, latest_created_at:ISO, span_days:int, meets_min_prs:bool, meets_min_span_days:bool},
bots: [string],
metrics: {
  human_approvals_per_pr: {median, p95, prs_with_any},
  human_comments: {total, median_per_pr, p95_per_pr, prs_with_any},
  wait_on_human_hours: {median, p95, prs_with_human_response, prs_with_no_human_response},
  rounds_to_pass: {median, p95, mean, max, prs_commit_data_truncated:[int]},
  share_needing_5plus_rounds: {count, share},
  noise_rate_by_author_response_class: {value:null, reason},
  reverts: {revert_prs_in_cohort, revert_commits_on_default_branch},
  incidents: {value:null, reason}
}  (+ further provenance keys after metrics in the file)
```

`checkAgainstBaseline` (`:327-376`) is the consumer that pins these snake_case names.

### Fixtures

No committed raw `gh` cohort exists (the reproduction test fetches it live with `gh`, `tests/pr-review-metrics.test.js:248-270`).
Captured with Sunstone's code over a synthetic 22-PR gh-shaped cohort: `capture/out-cohort/metrics-input-synthetic.json`,
`metrics-output-synthetic.json`, `metrics-compare-vs-committed-baseline.json`, `metrics-compare-thin.json` (5 PRs →
`insufficient`). These are pretty-printed for reading; the CLI emits the same objects compact + `\n`.
