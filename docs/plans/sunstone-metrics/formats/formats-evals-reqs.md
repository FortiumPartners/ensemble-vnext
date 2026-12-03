# Sunstone-Partners/ensemble output formats: evals + requirements/completion

Source: read-only shallow clone at commit `c9a147fedb5b1ec25a51e6e3b29930bc99f701ac`
(`<scratch>/sunstone`, where `<scratch>` = `/private/tmp/claude-501/-Users-james-dev-fortium-ensemble-vnext/4b3e761d-350e-4fe8-a284-b3531d78f123/scratchpad`).
All paths below are relative to that clone unless absolute. `git status --porcelain` on the clone is empty after all captures.

## Conformance fixtures captured (by running Sunstone's own code, no npm install)

| What | File | How produced |
|---|---|---|
| Suite log (per-run records, eval summary, suite totals) | `<scratch>/capture-evals/out/results/claude-stub-1-2026-12-03T05-38-10-780Z.json` | Sunstone `evals/run.js` `main()` unmodified, driven by `<scratch>/capture-evals/drive.js` with a stub `claude` (`<scratch>/capture-evals/bin/claude`) that emits stream-json `system/init`, a `Skill` tool_use and a `result` line with `num_turns`/`total_cost_usd`; and a stub judge reply `{"score":0.8}`. One monkeypatch: `sandbox.resolveWorkdir` (it refuses any `/tmp` path, `evals/lib/sandbox.js:15,37-43`, and the scratchpad is under `/private/tmp`). Args: `--skill ensemble-create-prd --repeats 2 --concurrency 1 --model claude-stub-1 --judge-model claude-judge-stub`. Exit 0. |
| Baseline summary | `<scratch>/capture-evals/out/baselines/claude/ensemble-create-prd.json` | same run (written via `results.writeBaseline`) |
| Cache entries (4) | `<scratch>/capture-evals/out/cache/claude/<sha256>.json` | same run |
| Coverage JSON | `<scratch>/capture-evals/out/coverage.json` | `node evals/coverage.js --json` on the clone (exit 0: 92 evaluated, 30 exempt, 0 missing, 122 total) |
| compare.js JSON | `<scratch>/capture-evals/out/compare.json` | `node evals/compare.js --json` against the captured log + baseline (exit 0, status `ok`) |
| req-status JSON (real CLI) | `<scratch>/capture-reqs/req-status.real.json` | real `packages/development/lib/trd-cli.js req-status` on fixture `packages/development/tests/fixtures/trd-checks/valid.md` + `valid-prd.md` (copied to `<scratch>/capture-reqs/work/docs/{TRD,PRD}/widget.md`). Needs `js-yaml` (taken from `/Users/james/dev/fortium/ensemble-vnext/node_modules`, v4.1.0, same major as Sunstone's `^4.1.0`, via `NODE_PATH`) and `ajv` (load-time only: `trd-cli -> beads-label -> toolchain/config.js:18`; a no-op stub in `<scratch>/capture-reqs/stub/ajv`; req-status/verify never call it). |
| req-status JSON (pure libs, no deps) | `<scratch>/capture-reqs/req-status.json` | `<scratch>/capture-reqs/req-status-driver.js` (trd-parser + prd-parser + trd-checks only); byte-identical to the real CLI output apart from the slug |
| verify JSON + traceability report | `<scratch>/capture-reqs/verify.json`, `<scratch>/capture-reqs/widget-2026-12-02.md` | real `trd-cli verify ... --mode checkbox --report-path docs/req-traceability/widget-2026-12-02.md` |

Existing Sunstone test fixtures worth reusing as golden inputs: `evals/baselines/claude/*.json` (4 committed real baselines),
`evals/tests/stub-suite.js` (their own stub-claude harness: the pattern I copied), `packages/development/tests/fixtures/trd-checks/{valid,cyclic,unresolved-dep,missing-section}.md` + `valid-prd.md`.

---

# Area 1: Eval framework (`evals/`)

## 1.1 What a "skill eval" is keyed on

- Definition file: `evals/skills/<skill>/eval.json` + `fixture/` (required) + optional `rubric.md` (`evals/lib/eval-def.js:4`, header of `run.js:18`). JSON, not YAML.
- Known keys (`eval-def.js` `KNOWN_KEYS`): `id, skill, description, runtimes, prompt, invocation, command, allowedTools, maxTurns, timeoutSec, repeats, bar, expectInvoked, checks, sharedPackages, sandboxPath, remote, branch, env, setup, runUsd`. Required: `prompt`, `fixture/`, `skill`, `checks` (at least one non-judged check: `eval-def.js:242-243`). `id` defaults to the skill name.
- `invocation` enum: `plain | explicit | explicit-both` (`results.js:89`).
- Legacy single-arm `evals/scenarios/<id>/scenario.json` still exist (no arms, no baseline).
- Identity of a result: `(runtime, skill)` for baselines; `(evalId, arm, run)` for records. Skill name regex `^[A-Za-z0-9._-]+$` (`results.js:85`).
- Hashes (all lowercase hex SHA-256, 64 chars): `skillHash` = tree hash of `packages/<pkg>/skills/<skill>/`; `packageHash` = tree hash of `packages/<pkg>/` (with `sharedPackages`: sha256 over `"<name>:<hash>\n"` lines, `results.js:65-66`); `evalVersion` = `hash.evalHash(evalDir)` over `eval.json`, `rubric.md` (or an "absent" marker) and `fixture/` (`evals/lib/hash.js:122-135`). Text files hashed with CRLF normalised to LF (`hash.js:32-35`).
- `skillVersion` = `metadata.version` (or top-level `version`) from SKILL.md front matter, else `null` (`hash.js:138-145`).

## 1.2 Results directory layout

```
evals/results/<modelTag>-<stamp>.json      suite log, one per run.js invocation (gitignored: evals/.gitignore:1)
evals/cache/<runtime>/<sha256-of-key>.json run cache (gitignored: evals/.gitignore:2)
evals/baselines/<runtime>/<skill>.json     committed baseline summaries
```
- Suite log path (`run.js:717-720`): `stamp = new Date().toISOString().replace(/[:.]/g, '-')`; `modelTag = (opts.model || 'default').replace(/[^A-Za-z0-9._-]/g, '_')`. Example: `claude-stub-1-2026-12-03T05-38-10-780Z.json`; without `--model`: `default-2026-...Z.json`.
- Overrides: `EVALS_RESULTS_DIR`, `EVALS_BASELINES_DIR`, `EVALS_CACHE_DIR`, `EVALS_SKILLS_DIR`, `EVALS_SCENARIOS_DIR`, `EVALS_REPO_ROOT` (`run.js:56-61`). When only `EVALS_RESULTS_DIR` is set, baselines and cache go to its sibling dirs.
- Serialisation: suite log `JSON.stringify(logged, null, 2)` with **no trailing newline** (`run.js:744`; captured file ends `]\n}`). Baselines `JSON.stringify(..., null, 2) + "\n"` (`results.js:493`). Cache entries **compact** `JSON.stringify(entry) + "\n"` (`cache.js:160`). Baseline and cache writes are atomic (temp file `.<tag>.<pid>.<ms>.tmp` + rename, `results.js:476-486`).
- Everything written is passed through `sanitize()` (`results.js:135-168`): credential values redacted, repo root -> `<repo>`, home -> `~`, `/Users/<x>`/`/home/<x>`/`/root` -> `~`, OS user name -> `<user>`, host name -> `<host>` (only for non-identifier strings of >=4 chars).

## 1.3 Outcome enums

- Stored per-run `outcome`: `pass | fail | timed_out | incomplete` (`results.js:87`). Pipeline-internal `unverifiable` and `aborted` are stored as `incomplete` with `incompleteReason` = that word (`results.js:253-268`).
- Run-level (in `results[].runs[]`) may also carry `unverifiable` / `aborted` (not stored as records that way).
- Eval-level `outcome`: `pass | fail | incomplete` (`arms.js:145`): `pass` iff with-skill reliable, `fail` iff bar unreachable, else `incomplete`. `verdict`: `"pass" | "fail" | null`; `pass`: `true | false | null`.
- `incompleteReason` strings start with `provider error: ...`, `setup failed: ...`, or `not run` / `budget exhausted`; `armStats` counts the first two as `providerErrors` (`exec.js:290-291`).
- Arms: `with-skill | baseline` (`results.js:88`).

## 1.4 Per-run stored record (`records[]` in the suite log; also `record` in cache entries)

Writer: `buildResult(run, ctx)` `evals/lib/results.js:252-285`; validator `validateResult` `results.js:218-244` (all of these keys must be present; `undefined` not allowed).

Key order and types (exact, as `buildResult` builds the object):

| # | key | JSON type | notes |
|---|---|---|---|
| 1 | `evalId` | string | no control chars |
| 2 | `skill` | string | skill-name regex |
| 3 | `skillVersion` | string \| null | from SKILL.md front matter |
| 4 | `skillHash` | string | sha256 hex |
| 5 | `evalVersion` | string | sha256 hex (`evalHash`) |
| 6 | `runtime` | string | `claude` \| `pi` |
| 7 | `model` | string | the model the runtime REPORTED (Claude: `system/init.model`), else `"unknown"` (`run.js:465-467`, `results.js:329`) |
| 8 | `arm` | string | `with-skill` \| `baseline` |
| 9 | `invocationMode` | string | `plain` \| `explicit` \| `explicit-both` |
| 10 | `run` | integer >= 1 | repeat index, 1-based |
| 11 | `outcome` | string | enum above |
| (12) | `incompleteReason` | string | only when `outcome === "incomplete"` |
| 13 | `invoked` | boolean \| null | skill invoked (Skill tool_use seen) |
| 14 | `costUsd` | number >= 0 \| null | **USD**, agent cost + judge cost(s) for this run |
| (15) | `costEstimated` | `true` | only present when true (cost unknown -> charged the reservation) |
| 16 | `durationMs` | number >= 0 \| null | milliseconds, wall clock of runScenario |
| 17 | `graders` | array | see below |
| 18 | `judgeModel` | string \| null | |
| 19 | `replay` | object \| null | see below |
| (20) | `cached` | `true` | only when the run was reused from cache |

Grader entry (`results.js:273`): `{ type, pass, [judged: true], [score], detail }` (in that order; `judged` only when true, `score` only when defined). Judge `score` is a **number in [0,1]** (`runners/judge.js:40,55`), default pass threshold `0.5` (`graders.js:178`). `judgeModel` and `costUsd` from the grader result are NOT kept in the stored grader (they are in `results[].runs[].graders`).

`replay` (`results.js:276-281`): `{ evalId, skill, runtime, model, arm, run, requestedModel: string|null, settings: { maxTurns: int|null, allowedTools: array|null, timeoutSec: number, runUsd: number } | null, [command: string] }`. `command` = `node evals/run.js --scenario '<id>' --runtime '<rt>' [--model '<m>'] --arm '<arm>' --run-index '<n>' --repeats '<N>' [--timeout '<s>'] [--run-usd '<usd>'] [--judge-model '<m>'] [--judge-usd '<usd>'] --refresh` (every value single-quoted, `results.js:191-201`), omitted when a value fails `^[A-Za-z0-9._:/@+=[\]-]{1,200}$`.

Captured example (`records[0]`, `detail` path shortened):

```json
{
  "evalId": "ensemble-create-prd",
  "skill": "ensemble-create-prd",
  "skillVersion": "2.7.0",
  "skillHash": "28ad39346ead122285785d3236d7a7a2e8ce02b1ada10a1fc7683c5ae959fa34",
  "evalVersion": "f541ac6aad77abb2546da805cdce809164035f00709db0c86bf1add2d80fee2d",
  "runtime": "claude",
  "model": "claude-stub-1",
  "arm": "with-skill",
  "invocationMode": "plain",
  "run": 1,
  "outcome": "pass",
  "invoked": true,
  "costUsd": 0.0143,
  "durationMs": 17,
  "graders": [
    { "type": "fileExists", "pass": true, "detail": ".../project/SUMMARY.md" },
    { "type": "judge", "pass": true, "judged": true, "score": 0.8, "detail": "judged 0.8 by claude-judge-stub: stub judge" }
  ],
  "judgeModel": "claude-judge-stub",
  "replay": {
    "evalId": "ensemble-create-prd", "skill": "ensemble-create-prd", "runtime": "claude", "model": "claude-stub-1",
    "arm": "with-skill", "run": 1, "requestedModel": "claude-stub-1",
    "settings": { "maxTurns": null, "allowedTools": [], "timeoutSec": 900, "runUsd": 5 },
    "command": "node evals/run.js --scenario 'ensemble-create-prd' --runtime 'claude' --model 'claude-stub-1' --arm 'with-skill' --run-index '1' --repeats '2' --timeout '900' --run-usd '5' --judge-model 'claude-judge-stub' --judge-usd '0.5' --refresh"
  }
}
```
(costUsd 0.0143 = agent `total_cost_usd` 0.0123 + judge 0.002: `run.js:240,250`.)

### Where cost/turns come from (Claude runner)
- `evals/lib/runners/claude.js:55-70` `summarizeTranscript`: from the LAST stream-json line with `type:"result"`: `turns = o.num_turns ?? null`, `costUsd = o.total_cost_usd ?? o.cost_usd ?? null`.
- `num_turns` is kept as `turns` on the run-level object (`results[].runs[].turns`, `run.js:201,209`) and in cache entries (`turns`), **not** in the stored record.
- `costEstimated: true` when the agent reported no cost (timeout/crash: charged the per-run budget `runUsd`) or a judge reported none (charged `judgeUsd`) (`run.js:202-204,212-214,227-228,239-251`); the scheduler also sets it for any null cost (`exec.js:225-230`).
- Pi-only: Pi's cost is the sum of `usage.cost.total` over assistant `message_end` events (`runners/pi.js:18,180-181`), turns = count of `turn_end` events; `0` is treated as unknown (`pi.js:204-210`). **No stored field is Pi-only**: for a Claude runtime `costUsd` is `total_cost_usd`. What differs for Pi is values, not keys: `granularity: "skill"`, `packageHash` may be absent/null in a skill-granularity baseline (`results.js:345-347`), `env.homeMode: "ci-temp"`. Nothing needs to be left null for us beyond normal nullables.

## 1.5 Per-eval (per-skill/arm) summary: `results[]` entry

Writer: `arms.summarizeEval` `evals/lib/arms.js:130-169`. Arm stats from `exec.armStats` `exec.js:281-294`. Key order (captured):

`id, type ("agent"), skill, runtime, arms (true), outcome, pass, verdict, repeats, repeatsSource ("flag"|"eval"|"default"), bar, barSource ("eval"|"default"|"scaled"), reliable (bool|null), invocationMode, withSkill, baseline, providerErrors, setupFailures, uplift, withSkillAdds ([] or [pkg]), upliftLabel, expectInvoked (bool|null), invokedRuns, invokedAsExpected (bool|null), [abort: string], evaluatedCopy, judgedScore, judgeModel, costUsd, [costEstimated: true], graders ([]), runs`

- Arm stats object (`withSkill`, `baseline`): `{ passes, runs, timedOut, unverifiable, providerErrors, setupFailures, notRun }` (all ints). `runs` = executed runs (excludes incomplete/aborted/unverifiable); `notRun = max(0, repeats - runs)`. `baseline` is `null` when aborted (leak).
- **Pass rate per arm** = `passes / runs` (a fraction; report prints `Math.round(100*rate)%`, `report.js:22`).
- **Uplift** = `withSkill.passes/withSkill.runs - baseline.passes/baseline.runs`, a fraction in [-1,1], `null` when an arm has 0 runs, aborted, or any provider error (`arms.js:118-121,154`). Label: Claude `"package-level (skills share a package)"`, or `"package-level (with-skill adds <pkg>)"` with sharedPackages; Pi `"skill-level"` (`results.js:92-104`).
- **k-of-n**: `reliability(stats, bar, repeats)` `exec.js:297-301`: `true` if `passes >= bar`; `false` if `passes + (repeats - runs) < bar`; else `null`. Defaults `repeats 5`, `bar 4` (limits.json); when repeats differs and eval sets no bar: `bar = ceil(4/5 * repeats)`, `barSource "scaled"` (`exec.js:257-268`). Runs scheduled baseline-first per pair: `[b1,w1,b2,w2,...]` (`exec.js:274-278`); `runs` array in the summary is with-skill runs then baseline runs (`arms.js:136`).
- `judgedScore` = mean of with-skill runs' judged scores, or null (`arms.js:139,162`); judged checks are skipped on the baseline arm (`run.js:235`). Per run: `judgedScore` = mean of that run's judged grader scores (`results.js:18-30`). Judged checks never change pass/fail.
- `evaluatedCopy` (`results.js:61-71`): `{ packagePath ("packages/<pkg>"), packageHash, skillHash, skillVersion, workingTreeDiffers (bool|null), changedFiles (<=20 repo-relative paths) }`.
- Run-level object (`results[].runs[]`) key order (captured): `id, type, skill, runtime, invoked, loadedSkills, invokedSkills, loadedPlugins[{name,path}], loadedSource ("startup-event"|"transcript-scan"|"system-prompt"), turns, claudeExitCode, timedOut, [stderr], pass, outcome, verdict, judgedScore, judgeModel, graders, costUsd, [costEstimated], [claudeResult], durationMs, evalId, arm, run, model, invocationMode` (`run.js:205-253,467`). Run-level graders keep `judgeModel` and `costUsd` for judge graders.

## 1.6 Suite totals (top-level of the suite log)

Writer `run.js:721-744`. Key order:

```
requestedModel   string|null       (--model)
model            string            (--model or "default")
runtime          "claude"|"pi"
startedAt        ISO-8601 UTC (Date#toISOString)  NB: computed at write time, end of run, not at start
maxUsd           number            suite cap (--max-usd or limits.maxUsdPerSuite)
cache            { reused, executed, stored, enabled }
replay           null | { scenario, arm, runIndex }
timeoutSec       number            (--timeout or limits.timeoutSec)
concurrency      integer
totalCostUsd     number            suite.spent (sum of charges; unknown cost charged at the reservation)
peakCommittedUsd number            max over time of spent + in-flight reservations (exec.js:212,221)
env              { allowlisted: [names], homeMode: "passthrough"|"ci-temp" }
passed           int   evals with outcome pass
failed           int   evals with outcome fail or timed_out
incomplete       int
providerErrored  int   arm evals not incomplete but with providerErrors > 0
total            int   evalResults.length
results          [eval-level results]
records          [stored per-run records]
```
Captured: `"totalCostUsd": 0.0376, "peakCommittedUsd": 5.5233` (reservation per with-skill run = runReserveUsd 5 + judgeReserveUsd 0.5).

## 1.7 limits.json (`evals/limits.json`, loader `exec.js:14-38`)

```json
{ "maxUsdPerSuite": 50, "timeoutSec": 900, "maxTimeoutSec": 7200, "runReserveUsd": 5, "maxRunUsd": 40,
  "judgeReserveUsd": 0.5, "concurrency": 4, "repeats": 5, "bar": 4 }
```
All USD / seconds. Spend cap: a run starts only if `spent + reserved + itsReservation <= capUsd + 1e-9`; the first item that does not fit stops all further starts (`exec.js:205-249`). Reservation = per-run budget (passed as `claude --max-budget-usd`) + judge allowance if the eval has an active judged check (`exec.js:191-194`).

## 1.8 Baseline summary file

Path: `evals/baselines/<runtime>/<skill>.json` (`results.js:317-324`); file name must equal `<skill>.json` and parent dir `<runtime>` or read fails (`results.js:512-514`). Writer `toBaselineSummary` `results.js:379-408` + `writeBaseline` `results.js:489-503`; validator `results.js:332-362`. 2-space JSON + trailing `\n`. Key order:

`skill, skillVersion (string|null), skillHash, [packageHash] (required for granularity "package"), [withSkillAdds] (non-empty array only), evalVersion, model, runtime, granularity ("package" for claude, "skill" for pi), repeats, bar, withSkill {passes, runs}, baseline {passes, runs}, reliable (bool; must equal withSkill.passes >= bar), uplift (number; must equal the arm-rate difference within 1e-9), recordedAt (ISO-8601 UTC, regex ^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$)`

Committed example (`evals/baselines/claude/ensemble-create-prd.json`):
```json
{
  "skill": "ensemble-create-prd",
  "skillVersion": "2.7.0",
  "skillHash": "28ad39346ead122285785d3236d7a7a2e8ce02b1ada10a1fc7683c5ae959fa34",
  "packageHash": "c789547cc9885b6ba1b235d33400dcece13300707b69c56f1d8951f160546005",
  "evalVersion": "0d1c87122839fa0d2a40455a1f3aaed5cdb7e1e553a15b28619c5ca2416d65f0",
  "model": "claude-opus-5-5",
  "runtime": "claude",
  "granularity": "package",
  "repeats": 5,
  "bar": 4,
  "withSkill": { "passes": 5, "runs": 5 },
  "baseline": { "passes": 0, "runs": 5 },
  "reliable": true,
  "uplift": 1,
  "recordedAt": "2026-11-13T19:53:56.023Z"
}
```
(nested objects are expanded over lines in the real file, standard 2-space `JSON.stringify`.)

Write rules (`run.js:684-693`): written only when check status is `no-baseline` or `ok` AND model is not `unknown`, or with `--update-baselines`. Never written for an incomplete/aborted/provider-errored/unverifiable eval (`results.js:381-388`).

Regression check (`compareSummaries`, `results.js:551-571`): `not-comparable` if runtime, model, evalVersion or repeats differ or either model is `unknown`; `regression` if committed `reliable` and current not; else `ok`. Skill/package hash or version change -> `notes`, not a refusal. `delta = { withSkillRate: {committed, current, change}, uplift: {committed, current, change|null} }`. `checkAgainstBaseline` adds `no-baseline` and `incomplete` (`results.js:577-586`).

## 1.9 Exit codes

- `run.js` (`run.js:10-13,747-755`): 0 all pass; 1 an eval failed/timed out or a regression; 2 usage / rejected definition / result or baseline not stored or read (2 outranks 1); 3 runtime CLI missing; 4 incomplete eval, provider-errored pass, or unfiltered run with zero evals (1 outranks 4).
- `compare.js` (`evals/compare.js:9-11`, `lib/compare.js:141-146`): 0 comparable no regression (or not-comparable/no-baseline notices); 1 regression; 2 log or baseline unreadable/malformed; 4 incomplete or nothing compared. Precedence 2 > 1 > 4. Read-only. Default log = newest `*.json` by mtime in the results dir. `--json` output: `{ log, entries: [{skill, evalId, runtime, status, reasons, notes, delta|null, committedAt}], storeErrors, skipped, exit }` (captured in `<scratch>/capture-evals/out/compare.json`).
- `coverage.js` (`evals/coverage.js:7-9,23-25`): 0 report produced; 1 `--strict` and >=1 missing; 2 usage or untrustworthy (stale/duplicate exemption, bad skill dir).

## 1.10 Coverage

- `evals/exemptions.json`: flat object `{ "<skill>": "<non-empty reason>" }` (`lib/coverage.js:31-56`; duplicates detected by a key scan).
- Statuses per shipped skill (`packages/<pkg>/skills/<skill>/SKILL.md`, excluding packages `full, pi, codex, opencode`): `evaluated` (a valid eval.json names it), `exempt` (non-blank reason), `missing` (`lib/coverage.js:116-151`).
- `--json` shape: `{ rows: [{ skill, packages: [..], status, evalId? ("a, b" joined), runtimes? (sorted), reason?, rejection?, note? }], errors: [..], counts: { evaluated, exempt, missing, total } }`, rows sorted by skill. Text: `EVALUATED: N` / `EXEMPT: N` / `MISSING (uncovered): N` blocks, then `total T: E evaluated, X exempt, M missing` (`lib/coverage.js:154-168`).

## 1.11 Text report (`report.js`)

Printed to stdout only (not a file). `formatReport` `lib/report.js:95-114`:
```
skill ensemble-create-prd [claude]
  with-skill rate 2/2 (100%); baseline rate 0/2 (0%)
  uplift +1.00 (package-level (skills share a package))
  reliability: reliable (with-skill bar 2 of 2)
```
Incomplete rows: `  INCOMPLETE: no score` / `  ABORTED: no score`, then reasons and `runs executed: with-skill n/N, baseline n/N`.

## 1.12 Consumers depending on the shape
- `lib/compare.js` `loadLog` requires top-level `results` and `records` arrays, validates every record with `validateResult`, and for `arms: true` results needs `id, skill, runtime, runs`, plus `evaluatedCopy.packageHash` for package granularity (`lib/compare.js:43-84`).
- `lib/cache.js` (`lookup`/`store`): entry `{ format: 1, key, inputs: {format, runtime, requestedModel, evalId, skill, evalVersion, skillHash, packageHash, arm, invocationMode, run, maxTurns, allowedTools, timeoutMs, runUsd, judgeModel}, storedAt, turns, isolation, record }`; key = sha256 of a sorted-key stable stringify of `inputs` (`cache.js:10,40-51,132-160`).
- `results.readRecords` reads `records` from any `evals/results/*.json` (`results.js:300-304`).
- CI: `evals/tests/regression-gate.test.js`, `ci-workflow.test.js` exercise exit codes.

---

# Area 2: Requirements / completion (`packages/development`)

## 2.1 TRD checklist line syntax (the only thing the parser recognises)

`packages/development/lib/trd-parser.js:67,73-75`; restated in `trd-checks.js:9-12`:

```
TASK_LINE_RE    = /^(\s*)- \[[ xX]\]\s+\*\*(TRD-[A-Za-z0-9-]+)\*\*\s*[-—–:]?\s*(.*)$/
PHASE_HEADING   = /^###\s+Phase\s+(\d+)\s*:?\s*(.*)$/i     (also ### PR N, ### Sprint N; priority PR > Phase > Sprint)
scope           = from "## Master Task List" to the next "## " heading (else whole doc, with a warning)
```
- So the id **must be bold**: `- [ ] **TRD-001**: Title (2h) [satisfies REQ-001] [depends: TRD-000]`. `- [ ] TRD-001 ...` (unbolded) is NOT a task. Heading-style `### TRD-001` is not a task.
- Done = `- [x]` or `- [X]` on the task's first line (`trd-checks.js:34-37`).
- Test tasks: id ending `-TEST` or `-TEST-S<k>` (`trd-parser.js:708`), linked via `[verifies TRD-NNN]` and `[satisfies REQ-NNN]` (one bracket may list several REQs, `trd-parser.js:472-480`). Nested `- [ ]` sub-items are ACs, not tasks.
- Parser-synthesised AC/XC tasks (`syntheticKind`) are excluded from counts (`trd-checks.js:18-20`).

## 2.2 Checklist completion + requirement satisfaction: `trd-cli req-status`

Command: `node packages/development/lib/trd-cli.js req-status <trd-path> [--prd P] [--issues-json F] [--verified REQ-001,...] [--comments-json F]` (`trd-cli.js:1388-1420`). Output: exactly one compact JSON line + `\n` on stdout (`trd-cli.js:1608-1614`), exit 0; on error `{"error":"<msg>"}\n`, exit 1.

Shape = `Object.assign({ ok: true, slug, beadsConsulted }, requirementStatus(...))` (`trd-cli.js:1416-1419`, `trd-checks.js:453-527`). Key order:

```
ok: true
slug: string                  filename stem, lowercased, non-alnum runs -> "-", trimmed (deriveSlug, trd-cli.js:119-123)
beadsConsulted: bool          --issues-json given
checklist: { total: int, done: int, pct: number|null, phases: [ { n: int, title: string, total: int, done: int, pct: number|null } ] }
requirements: [ { req: "REQ-NNN", title: string|null, status, note: string|null,
                  tests: [ { id: "TRD-NNN-TEST", state: "open"|"in_progress"|"closed", [verdict: "passed"|"failed"|null] } ],
                  acs: ["AC-NNN-M",...], acsProven: [...], evidence } ]
summary: { SATISFIED: int, IN_PROGRESS: int, PENDING: int, NOT_PLANNED: int }   (always all four keys, this order)
evidence: "closed-only" | "verdict-verified"
totalRequirements: int
```
- **Percent format**: `pct(done,total) = total === 0 ? null : Math.round(done/total*1000)/10` -> a JSON number with at most one decimal (`50`, `33.3`, `71.4`, `100`), `null` for empty (`trd-checks.js:438-440`).
- `checklist.done` and per-phase `done` count **checkboxes only**, even when bead statuses are supplied (`trd-checks.js:469-472`). Bead status (`--issues-json`, beads titled `[trd:<slug>:task:TRD-NNN]`) overrides only the test `state` used for requirement status (`trd-checks.js:462-465`, `trd-cli.js:1366-1388`).
- REQ universe = PRD `### REQ-NNN` headings plus every `REQ-\d+` named in a task's `satisfies`; sorted (`trd-checks.js:474-476`).
- Status rule (`trd-checks.js:478-503`): test set = test tasks satisfying the REQ, plus `<impl>-TEST` of each satisfying impl task.
  - no test tasks -> `NOT_PLANNED`
  - all tests closed -> `SATISFIED`, unless (with `--comments-json`) any lacks a `passed` verdict -> `IN_PROGRESS` with note `closed without PASSED verdict: TRD-x (failed)`, or (with `--verified`) REQ lacks a `req-verified` token -> `IN_PROGRESS` with note `test tasks closed but no req-verified token found`
  - all open -> `PENDING`; otherwise `IN_PROGRESS`.
- Evidence tokens in bead comments (`trd-checks.js:383-436`): `status:closed ... verdict:passed|failed req-satisfied:REQ-N ac-proven:AC-N-M,..`; epic: `req-verified:REQ-N by:TRD-N-TEST qa:<agent> ac-proven:...`.

Captured (`<scratch>/capture-reqs/req-status.real.json`, pretty-printed here; the real file is one line):
```json
{"ok":true,"slug":"widget","beadsConsulted":false,
 "checklist":{"total":4,"done":2,"pct":50,"phases":[{"n":1,"title":"Core","total":2,"done":2,"pct":100},{"n":2,"title":"Delete","total":2,"done":0,"pct":0}]},
 "requirements":[
  {"req":"REQ-001","title":"Create widgets","status":"SATISFIED","note":null,"tests":[{"id":"TRD-001-TEST","state":"closed"}],"acs":["AC-001-1"],"acsProven":[],"evidence":"closed-only"},
  {"req":"REQ-002","title":"Delete widgets","status":"PENDING","note":null,"tests":[{"id":"TRD-002-TEST","state":"open"}],"acs":["AC-002-1"],"acsProven":[],"evidence":"closed-only"}],
 "summary":{"SATISFIED":1,"IN_PROGRESS":0,"PENDING":1,"NOT_PLANNED":0},"evidence":"closed-only","totalRequirements":2}
```
Text rendering is model-written (skill `ensemble-requirement-status/SKILL.md:43`: per-phase checklist, a `REQ | title | status | tests | ACs proven | note` table, summary counts, evidence level); its eval check accepts `IN_PROGRESS`/`in progress`/`IN-PROGRESS` and expects e.g. `checklist 5/7 (71.4%), phase 1 4/4 (100%)` (`evals/checks/ensemble-requirement-status.js:5-22`). No fixed text format exists in code.

Related: `trd-cli status <slug>` gives `completion_pct` from **bead** counts (closed/total, `parseFloat(x.toFixed(1))`, null without beads) (`trd-cli.js:1088-1104`): a different number from `checklist.pct`.

## 2.3 Traceability report: `docs/req-traceability/<trd-slug>-<YYYY-MM-DD>.md`

- Path convention: skill `ensemble-verify-requirements/SKILL.md:29` ("under the git toplevel"); the CLI writes exactly the `--report-path` given (`trd-cli.js:1505-1510`, mkdir -p). Eval check regex: `^<slug>-\d{4}-\d{2}-\d{2}\.md$` in `docs/req-traceability` (`evals/checks/ensemble-verify-requirements.js:15,22`).
- Writer `renderVerifyReport` `trd-cli.js:1518-1540`; `lines.join('\n')` with a final empty element, so the file ends with "```\n". Exact captured output (`<scratch>/capture-reqs/widget-2026-12-02.md`):

````markdown
# Requirement Traceability: widget

Generated: 2026-12-03T05:39:51.798Z
Mode: checkbox
PRD: docs/PRD/widget.md

**Overall verdict: PARTIAL**

| REQ | Status | Impl | Test | Files | Commits | Tests |
|-----|--------|------|------|-------|---------|-------|
| REQ-001 | PARTIAL | TRD-001 | TRD-001-TEST | 0 | 0 | not_run |
| REQ-002 | IN PROGRESS | TRD-002 | TRD-002-TEST | 0 | 0 | not_run |

## Summary

```json
{
  "total": 2,
  "partial": 1,
  "in_progress": 1
}
```
````
- `Generated:` = `new Date().toISOString()`; `Mode:` = `beads|checkbox|both`; `PRD:` path or `none`; empty Impl/Test cells are `-`; Files/Commits are counts.
- Row status icons / verdicts (`verify-requirements-evidence.js:141-164`): `ORPHAN/orphan`, `VERIFIED/verified` (impl checked AND `--run-tests` passed), `IN PROGRESS/in_progress`, `PARTIAL/partial`, `MISSING FILE/missing_file`, `NOT PLANNED/not_planned`, `UNKNOWN/unknown`. `Tests` column: `not_run | pass | fail | no_test_files_declared`.
- Summary JSON: `{ total, <verdict>: count, ... }` in first-seen order (`:185-188`), 2-space.
- Overall verdict (`:191-202`): `EMPTY` (no REQs), `COMPLETE` (all verified), `PARTIAL`, `NO_CHAIN` (all not_planned). Without `--run-tests` it can never be COMPLETE.
- The CLI's stdout JSON (`verify.json`): `{ prdPath, warnings, reportPath, ok, chain: [{req_id, prd_description, prd_acs, impl_task_ids, primary_impl_task_id, test_task_ids, primary_test_task_id, target_files, commit_evidence: [{sha, subject, date}], bead_status, bead_verdict, test_result, verdict, status_icon}], summary, verdict, input_meta: {trd_slug, mode_effective, generated_at} }`. Commit evidence is found by `git log --all --fixed-strings --grep="feat(<slug>): <TRD-ID>"` (`trd-cli.js:1468-1473`), so it depends on that commit-subject convention.

## 2.4 Completion report: `docs/reports/<TRD_SLUG>-completion-<YYYY-MM-DD>.md`

Purely prompt-defined (no code writer): `completion-verification/SKILL.md:207-282`. One per TRD per day, overwritten. Template:

```markdown
# Completion Verification Report: <TRD_SLUG>

- TRD file: <TRD_FILE_PATH>
- TRD slug: <TRD_SLUG>
- Date: <YYYY-MM-DD>
- Tracking mode: <beads|checkbox>

## Task Inventory

| ID | Description | Status | Evidence |
|----|--------------|--------|----------|
| TRD-001 | <description> | closed / open | tracker.show TRD-001 work item → closed |

## Requirement Coverage
(omitted if trd.prdReference is empty)

| REQ-NNN | Priority | Satisfying Task(s) | Status |
|---------|----------|---------------------|--------|
| REQ-011 | Must | TRD-007 | SATISFIED |
| REQ-012 | Should | (none) | UNSATISFIED |
| REQ-013 | Could | — | informational only |

## Gap Summary

Total gaps: <N>

### PARSE-FAILURE (<count>)
### REQ-PRIORITY-UNPARSED (<count>)
### TASK-OPEN (<count>)
- TRD-NNN: still open
### TEST-GAP (<count>)
- TRD-NNN closed without TRD-NNN-TEST closed
### REQ-UNSATISFIED (<count>)
- REQ-NNN (Must): no closed satisfying task
### TEST-SUITE-FAILURE (<count>)

## Test Suite Result

<PASS|FAIL> — `npm run test --workspaces --if-present` — <brief output summary>

---

**VERDICT: COMPLETE (0 gaps)**        or        **VERDICT: INCOMPLETE (<N> gaps found)**
```
- The verdict line is always the last line. Return contract to the caller: `{verdict, gapCount, reportPath}` (`SKILL.md:286-288`).
- Note the Requirement Coverage status vocabulary here is `SATISFIED / UNSATISFIED / informational only`, keyed on MoSCoW priority (Must/Should gate), NOT the four req-status values.
- Consumer: `evals/checks/completion-verification.js:20-56`: file regex `^<slug>-completion-\d{4}-\d{2}-\d{2}\.md$`, exactly one per slug, sections by heading, a `Status` column in the tables, last non-empty line (emphasis stripped) matching `/^VERDICT:\s*(COMPLETE|INCOMPLETE)\s*\(\s*(\d+)\s+gaps?(?:\s+found)?\s*\)/i`.

## 2.5 Phase quality gate record (`ensemble-beads-build/references/phase-3-quality-gate.md`)

Prompt-defined, no code writer (`phase-3-quality-gate.md:23,25`):
- Tracker comment on the phase's story bead:
  `Quality gate result: <PASS|FAIL> | unit: <X%> | integration: <Y%> | strategy: <strategy>`
- Checkpoint commit message (only when the gate passes):
  `chore(phase <N>): checkpoint (tests pass; unit <X%>, int <Y%>)`
- Coverage `%` format is not pinned beyond `<X%>` (the test-runner's reported percentage); `gate_passed = tests_pass AND unit_cov >= target AND int_cov >= target`; strategy `characterization|flexible` makes it informational; blocking strategies `tdd|refactor|bug-fix` pause on failure (`:15-17,26`).

---

## Caveats
- Suite log `startedAt` is assigned when the log is written (end of run), not at start (`run.js:725`).
- Absolute temp paths inside grader `detail` are not sanitized unless under the repo or home.
- trd-cli needs `js-yaml` and (load-time only) `ajv`; neither is installed in the clone (no `node_modules`). The evals harness needs no npm packages (node builtins only).
