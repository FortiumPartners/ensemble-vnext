# Investigation: eval-results-in-sunstone-form

**Kind**: change
**Weight**: medium
**Route**: plan

Feature F-13 ("Eval results in Sunstone form", item 13) of the Forge workplan `sunstone-metrics`
(`docs/plans/sunstone-metrics/roadmap.md` § "13. Eval results in Sunstone form"). Builds on item 4,
"Sunstone mode switch and conformance kit" (merged, #243). Other items of the plan are built
separately: this TRD references them as existing or to-come and builds none of them.

size: about 16 files touched (2 framework scripts changed, 1 new library + its CLI, 1 new Jest
suite, 1 BATS suite extended, 3 new files under repository-root `evals/`, `.gitignore`, the
eval README, a vendored copy of Sunstone's evals reader under `test/fixtures/sunstone/reference/evals/`
(about 14 unchanged files counted as one unit), its README section, the root `NOTICE`, and a stub
`claude` for tests)

predecessor: sunstone-mode-switch-and-conformance-kit (merged 2026-12-02, f9b47ffc) already provides:
`sunstoneEnabled(root)` in `packages/core/lib/sunstone-mode.js` (the switch), the captured eval
fixtures in `test/fixtures/sunstone/capture-evals/out/` (suite log, baseline, coverage.json,
compare.json, cache entries), the stub claude used for the capture (`capture-evals/bin/claude`),
and the form comparator `test/helpers/sunstone-form.js` (`compareForm` / `expectSameForm`).
rebuilds: none planned. The form check reuses `expectSameForm`; the switch reuses `sunstoneEnabled`.
Not reused: the predecessor's writers (`writeAtomic`, `writeText`) refuse any path outside
`<root>/.ensemble/` (`guard`, sunstone-mode.js), and Sunstone's eval files live at `evals/`, so the
eval writer keeps its own path guard (inside `<root>/evals/`, no symlinked component).

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | Every eval session records the agent's cost in USD (`total_cost_usd`) and turn count (`num_turns`) from claude's own result, whatever the setting; a session whose result line is missing records both as null, never 0 | your instruction, 2026-12-03 (roadmap item 13 brief: "keep total_cost_usd and num_turns per session, always") | yes |
| O2 | With `ensemble.sunstoneMetrics` true, an eval run writes Sunstone's suite log at `evals/results/<modelTag>-<stamp>.json`: Sunstone's file name rule, 2-space JSON with no trailing newline, suite totals in Sunstone's key order, per-eval `results[]` entries with arm stats `{passes, runs, timedOut, unverifiable, providerErrors, setupFailures, notRun}`, k-of-n reliability, uplift as a fraction, and per-run `records[]` in Sunstone's key order with Sunstone's outcome values | roadmap item 13 brief; formats-evals-reqs.md §1.2-1.6 | yes |
| O3 | With the setting on, the run honours a spend cap read from `evals/limits.json` in Sunstone's form: no new session starts once spent plus reserved plus its own reservation would exceed `maxUsdPerSuite`, and the suite log reports `maxUsd`, `totalCostUsd` and `peakCommittedUsd` | roadmap item 13 brief; formats-evals-reqs.md §1.7 | |
| O4 | With the setting on, a finished eval writes a baseline summary at `evals/baselines/claude/<skill>.json` (Sunstone's keys and order, 2-space JSON with trailing newline) under Sunstone's write rules, and a regression check compares a suite log with the committed baselines and exits 0, 1, 2, 3 or 4 with Sunstone's precedence | roadmap item 13 brief; formats-evals-reqs.md §1.8-1.9 | yes |
| O5 | A coverage report over `packages/skills/framework-skills.txt` gives each listed skill one status, `evaluated`, `exempt` (a non-blank reason in `evals/exemptions.json`) or `missing`, in Sunstone's `--json` shape and text form, with Sunstone's exit codes | roadmap item 13 brief; formats-evals-reqs.md §1.10 | |
| O6 | Our variants map onto Sunstone's two arms by a rule the TRD states, and a variant with no Sunstone arm is left out of every Sunstone file while staying in our own `sessions.json` | roadmap item 13 brief ("Map our variants onto Sunstone's two arms and define the mapping in the TRD"); OWNER-CALL in the brief | |
| O7 | Conformance: a suite log, a baseline file and a coverage file from a run with a stub claude match the captured Sunstone files in form (`expectSameForm`), and vendored unchanged copies of Sunstone's `evals/compare.js` and `evals/coverage.js` accept our files and return the same exit code as our regression check and coverage report, case by case | roadmap item 13 acceptance | yes |
| O8 | With the setting off, nothing is written under `evals/` and our existing outputs (`sessions.json`, session dirs, judge scores, reports) are unchanged apart from O1's two added per-session fields | roadmap "Out-of-scope fence" (no change when the switch is off other than eval cost and turns) | yes |

## Intended Change

Today `test/evals/framework/run-session.sh` `execute_claude_session` (lines 368-399 [read]) runs
`claude --print --dangerously-skip-permissions --setting-sources local --session-id <id>` with
`> session.jsonl 2>&1`: plain text with stderr mixed in, so no cost, turns, model or tool use is
kept. `metadata.json` holds variant, fixture, times and exit code only. `run-eval.js` writes
`sessions.json` per run (status `completed|failed`, binary check results) and nothing per arm.
Nothing in the framework reads `session.jsonl` (grep for `session.jsonl` over
`test/evals/framework/*.js|*.sh`, excluding tests, finds no reader [ran]).

After the change:

1. **Always (O1).** Local sessions run with `--output-format stream-json --verbose` (Sunstone's own
   runner reads the same stream: `evals/lib/runners/claude.js:55-70`), stdout to `session.jsonl`
   (now real JSONL), stderr to `stderr.log`. From the LAST line with `type:"result"` the session
   keeps `turns = num_turns ?? null` and `costUsd = total_cost_usd ?? cost_usd ?? null` — Sunstone's
   exact rule — and from the `system/init` line the reported `model`, plus whether a `Skill`
   tool_use was seen (`invokedSkills`). These go into the session's `metadata.json`
   (`cost_usd`, `num_turns`, `model`, `invoked_skills`) and into each variant entry of
   `sessions.json`. Remote mode is unchanged and records both as null (its output is a URL).
   Measured `duration_ms` (integer wall clock around the session, from run-eval.js) is added too.
   Check: a stub claude that emits a result line with `total_cost_usd: 0.0123, num_turns: 3`
   produces exactly those values; a stub that emits no result line produces null, not 0.

2. **Sunstone mode (O2-O7)**, only when `sunstoneEnabled(repoRoot)` is true: after the sessions
   (and binary checks) finish, `run-eval.js` calls a new library that builds and writes the
   Sunstone files. Every rule below is ported from Sunstone at c9a147fe with Apache-2.0
   attribution in the file header, the same way `packages/core/lib/sunstone-mode.js` does it.

### The arm mapping (O6)

| Our variant | Sunstone arm |
|---|---|
| `is_baseline: true`, or id `baseline` or `without_skill` | `baseline` |
| id `framework` or `with_skill`, or `sunstone_arm: with-skill` set on the variant | `with-skill` |
| anything else (`full-workflow` in every dev-loop spec) | none: left out of every Sunstone file; kept in `sessions.json` and our reports |

A variant may also set `sunstone_arm: baseline | with-skill | none` explicitly, which wins. A spec
whose variants do not map to exactly one baseline and one with-skill arm writes no Sunstone files
and says why on stderr (one line), exit unaffected. Specs in use: 7 dev-loop specs with
`baseline`/`framework`/`full-workflow`, 5 skill specs with `with_skill`/`without_skill` [ran: grep of
`- id:` over `test/evals/specs/{dev-loop,skills}/*.yaml`].

### Identity fields

- `evalId` = the spec's `name`. `skill` = the spec's `sunstone.skill` when set (must match
  Sunstone's skill-name rule), else the spec's `name`. `invocationMode` = `plain` (we never name
  the skill in the prompt). `runtime` = `claude`. `run` = the 1-based repeat index.
- `skillHash` and `packageHash` = Sunstone's tree hash (`evals/lib/hash.js`) of what the
  with-skill arm loads: the skill's directory `packages/skills/<skill>/` when it exists, else
  `packages/full/` (the plugin a framework variant loads). `packageHash` = tree hash of
  `packages/full/`. `skillVersion` = SKILL.md front-matter `metadata.version`/`version`, else null.
- `evalVersion` = sha256 over the spec file's bytes (CRLF normalised), Sunstone's `evalHash`
  pattern applied to our definition file. Fixtures live outside this repository, so their bytes
  cannot be hashed; this is stated in the TRD, not imitated.
- `model` = the model the runs reported in `system/init`, else `"unknown"` (Sunstone's rule:
  an `unknown` model is never comparable and never writes a baseline).

### Outcomes and graders

- Per run: `timed_out` when the session exit code is 124 (`timeout`); `incomplete` with
  `incompleteReason: "provider error: <first stderr line>"` when claude exited non-zero without a
  result line; `incomplete` with `"unverifiable"` when the spec has no binary checks (Sunstone
  requires at least one non-judged check); otherwise `pass` iff every binary check passed, else
  `fail`. Graders = one `{ type: "binaryCheck", pass, detail: <check name> }` per binary check, in
  spec order.
- Judge (OWNER-CALL in the brief): our 1-5 rubric `scores.overall` is written as a judged grader
  `{ type: "judge", pass: score01 >= 0.5, judged: true, score: (score - 1) / 4, detail }` and
  `judgeModel` = the judge's model, only when a score file exists for the session at write time
  (`<session_dir>/scores/<rubric>.json`, judge.js:955-979 [read]); the 1-5 score stays in our own
  report. The judge never changes `outcome`. Because judge.js runs after run-eval.js, the library
  has a CLI (`write-log <run output dir>`) that rebuilds the suite log from `sessions.json`,
  `metadata.json` and score files, so a log can be re-written after judging.
- `costUsd` = the session's `total_cost_usd` (no judge cost: our judge is a separate later
  process whose cost is not measured; left out, not imitated). `costEstimated: true` only when the
  cost is unknown and the run was charged its reservation (Sunstone `run.js:202-204`).
  `durationMs` = the measured integer. `replay` = Sunstone's handle form
  `{ evalId, skill, runtime, model, arm, run }` with no `command` (Sunstone's replay command
  runs Sunstone's `evals/run.js`, which we do not have; `buildResult` omits it the same way when
  it has no replay context). `cached` never set (we have no run cache).
- Records pass through a port of Sunstone's `sanitize` (repo root → `<repo>`, home → `~`, user
  and host names) before writing.

### Per-eval summary, reliability, uplift, totals (O2)

Ported from Sunstone `arms.summarizeEval` (arms.js:130-169), `exec.armStats` (exec.js:281-294),
`exec.reliability` (exec.js:297-301) and `run.js:721-744`: repeats = `runs_per_variant`
(`repeatsSource` `"flag"` with `--runs`, else `"eval"`); bar = the spec's `sunstone.bar` when set,
else `ceil(0.8 × repeats)` (`barSource` `"scaled"`, or `"default"` when repeats is 5 and bar 4);
reliable = true when `passes >= bar`, false when `passes + (repeats − runs) < bar`, else null;
uplift = `withSkill.passes/withSkill.runs − baseline.passes/baseline.runs`, null when an arm has
0 runs or any provider error. Fields we cannot produce are null or empty with the key kept
(`evaluatedCopy.workingTreeDiffers`/`changedFiles` are produced from `git status`, so they are real;
`withSkillAdds` = `[]`; `loadedSource` etc. only appear on run-level objects where we have them).
Top level: `requestedModel` null (we pass no `--model` today), `model` = `"default"`, `runtime`,
`startedAt`, `maxUsd`, `cache: {reused:0, executed:N, stored:0, enabled:false}`, `replay: null`,
`timeoutSec`, `concurrency` (= `--parallel`), `totalCostUsd`, `peakCommittedUsd`,
`env: {allowlisted: [], homeMode: "passthrough"}`, `passed`, `failed`, `incomplete`,
`providerErrored`, `total`, `results`, `records`. File name per Sunstone `run.js:717-720`.

### Spend cap (O3)

`evals/limits.json` holds Sunstone's committed values verbatim
(`maxUsdPerSuite 50, timeoutSec 900, maxTimeoutSec 7200, runReserveUsd 5, maxRunUsd 40,
judgeReserveUsd 0.5, concurrency 4, repeats 5, bar 4`), read with Sunstone's loader
(exec.js:14-38). With the setting on, `launchSessions` reserves `runReserveUsd` per session, charges
the measured cost (or the reservation when unknown) when it finishes, and starts no session whose
reservation does not fit (`spent + reserved + r <= cap + 1e-9`); runs not started are `incomplete`
with `incompleteReason: "budget exhausted"`. Judge reservation is not added (our judge is not part
of the run). With the setting off, no cap is applied (today's behaviour).

### Baselines and the regression check (O4)

Ported `toBaselineSummary`, `validateBaseline`, `compareSummaries`, `checkAgainstBaseline`
(results.js:332-408, 551-586) and the compare loop/exit rules (`evals/lib/compare.js`). A
baseline is written only when the check status is `no-baseline` or `ok` and the model is not
`unknown` (Sunstone `run.js:684-693`), or with `--update-baselines`; never for an incomplete or
provider-errored eval. Regression check CLI:
`node test/evals/framework/sunstone-evals.js compare [--results FILE] [--baselines DIR] [--skill NAME] [--json]`,
exit 0 / 1 regression / 2 unreadable or malformed / 4 incomplete or nothing compared, precedence
2 > 1 > 4. `run-eval.js` in Sunstone mode exits with Sunstone's `run.js` codes: 1 an eval failed or
regressed, 2 a Sunstone file could not be written or read, 3 the `claude` CLI is missing, 4 an
eval incomplete; 2 > 1 > 4. With the setting off, run-eval.js keeps today's exit codes.

### Coverage (O5)

`node test/evals/framework/sunstone-evals.js coverage [--json] [--strict]` lists the skills in
`packages/skills/framework-skills.txt` (comment and blank lines skipped). `evaluated` = a spec
under `test/evals/specs/` whose `sunstone.skill` names it; `exempt` = `evals/exemptions.json` gives
a non-blank reason; else `missing`. Errors (exit 2) as Sunstone: stale or duplicate exemption, an
exemption for an evaluated skill, an invalid name. Rows `{ skill, packages: ["skills"], status, … }`
sorted by skill; counts `{evaluated, exempt, missing, total}`. `evals/exemptions.json` starts as
`{}` (no reasons invented); the report will honestly show the 16 skills `missing` until evals or
reasons exist. Also writes `evals/coverage.json` only when asked (`--out`), as Sunstone writes none.

### Vendored reference (O7)

Copy Sunstone's `evals/compare.js`, `evals/coverage.js` and the `evals/lib` files they load
(compare, coverage, results, hash, env, eval-def, graders, fixture, exec, setup, runners/*) to
`test/fixtures/sunstone/reference/evals/`, unchanged, byte for byte, pinned by SHA-256 in the
test as `usage-telemetry.test.js` pins `reference/telemetry/*`; listed under "Not outputs" in
`test/fixtures/sunstone/README.md`. The differential test calls their `main(argv, env)` /
`computeCoverage({ repoRoot, skillsDir, exemptionsFile })` on a staged temp tree:
`packages/skills/skills/<name>/SKILL.md` for each listed skill (Sunstone's `packages/<pkg>/skills/`
layout), our exemptions file, an `evals/skills/` dir holding a minimal valid `eval.json` per
evaluated skill. For compare: their `compare.js --results <our log> --baselines <our dir>` must
exit with our code on four cases (ok, regression, malformed baseline, incomplete).

## Decision

One library, `test/evals/framework/sunstone-evals.js`, holds every Sunstone rule (record builder,
validator, arm stats, reliability, uplift, totals, limits and spend accounting, baseline build and
compare, coverage, sanitize, tree hash, the suite-log writer and its CLI). Ported, not depended on:
a runtime dependency on a Sunstone checkout is ruled out (the clone is read-only and not present on
other machines). The vendored copies under `test/fixtures/` are used by tests only, as the referee.

`run-session.sh` asks for stream-json rather than `--output-format json`: the single JSON result
lacks `system/init.model` and tool-use events, so it could not give `model` or `invoked`, which
Sunstone's records carry. Rejected: parsing cost out of plain text (not available there).

The cost/turns capture (O1) is always on, per the roadmap fence; everything else is gated on
`sunstoneEnabled(repoRoot)` from `packages/core/lib/sunstone-mode.js`.

Paths (OWNER-CALL in the brief): repository-root `evals/results/` (gitignored, as Sunstone's
`evals/.gitignore:1`) and `evals/baselines/claude/` (committed). `evals/limits.json` and
`evals/exemptions.json` committed beside them.

Arms (OWNER-CALL in the brief): baseline → `baseline`, framework → `with-skill`, full-workflow → no
Sunstone arm. Judge (OWNER-CALL): `(score − 1) / 4`, never deciding pass or fail.

the description asks for "a spend cap read from a limits file in Sunstone's form" beyond the change;
kept - it is in the owner's brief for this item and the suite totals (`maxUsd`, `peakCommittedUsd`)
cannot be produced without it.
the description asks for "a regression check that exits 0, 1, 2, 3 or 4" beyond the change; kept -
the owner marked it in the item's acceptance ("give the same exit codes as our regression check").

absorbed:     no portable timeout — neither `timeout` nor `gtimeout` exists here, so no local session can run and O1 cannot be shown  [BLOCKS] (TRD D16)
absorbed:     `npm run test:evals` finds 0 tests — the must-pass conformance proof (O7) would have no command that runs it  [BLOCKS] (TRD D15)
not absorbed: the shipped-hashes list lacks the v4.17.14 entry (`rebase-engine.test.sh` cases 17
and 22 fail on main in a full clone) — release housekeeping; this work succeeds with it present.
not absorbed: four Jest suites fail with `EPERM` when the worktree's folders are group-shared
(setgid) and `TMPDIR` is in another group — environment; this work succeeds with it present.

## Grounding

- `test/evals/framework/run-session.sh` — `execute_claude_session` (368-436) builds `claude_args`
  and redirects `> "$output_file" 2>&1` [read]; `update_metadata_completion` (344-363) adds
  `end_time`/`exit_code` with jq, else a sed fallback [read]. Change: add
  `--output-format stream-json --verbose`, send stderr to `$SESSION_DIR/stderr.log`, and after the
  run extract cost/turns/model/invoked from the last result line with jq (fallback: a small
  `node -e` reader, never sed on JSON). Keep `--remote` untouched. Hazard: `set -e` is off around
  the call (lines 616-619); the extraction must not change `EXIT_CODE`. Tests:
  `run-session.test.sh` already mocks `claude` on PATH (line 25) [read].
- `test/evals/framework/run-eval.js` — `launchSession` (222-318) spawns run-session.sh and gets the
  session id on stdout; `launchSessions` (329-378) batches by `--parallel`; `run` (516-670) writes
  `sessions.json` [read]. Change: time each session (`Date.now()`), read cost/turns from the
  session's `metadata.json`, add `cost_usd`, `num_turns`, `model`, `duration_ms` to each variant
  entry; in Sunstone mode apply the spend cap inside `launchSessions` and call the library at the
  end. Reuse `runBinaryChecks` results as graders. Exports are used by `run-eval.test.js` (711
  lines) — keep every exported signature [read].
- `packages/core/lib/sunstone-mode.js` — `sunstoneEnabled(projectRoot)` reads
  `<root>/.claude/settings.json` `ensemble.sunstoneMetrics === true` [read]. Reuse as is. Its
  writers are `.ensemble/`-only and are not reused [read].
- `test/helpers/sunstone-form.js` — `expectSameForm(actualText, fixtureText, opts)`; strict on
  serializer, trailing newline, key order, types [read]. Reuse for O7's form checks; `nullable`
  for keys we fill with null where the capture has values.
- `test/fixtures/sunstone/capture-evals/out/` — the captured suite log
  `results/claude-stub-1-2026-12-03T05-38-10-780Z.json`, `baselines/claude/ensemble-create-prd.json`,
  `coverage.json`, `compare.json`; `capture-evals/bin/claude` stub emits stream-json init, a Skill
  tool_use and a result line [read README]. Reuse the stub pattern for our stub claude.
- `test/fixtures/sunstone/reference/` — holds `telemetry/` only today; pinned by SHA-256 in
  `packages/core/hooks/usage-telemetry.test.js` [read README]. New sibling `evals/`.
- Sunstone at c9a147fe (scratchpad clone, read only) — `evals/lib/results.js` (validateResult
  218-244, buildResult 252-285, validateBaseline 332-362, toBaselineSummary 379-408), `arms.js`
  130-169, `exec.js` 14-38/191-301, `run.js` 684-755, `lib/compare.js`, `lib/coverage.js`,
  `hash.js` 122-145 [read]. `coverage.js` and `compare.js` load eval-def → graders, fixture,
  exec, env, setup; results → env, hash, runners [ran: grep of `require(`]. Their coverage
  computes over `packages/<pkg>/skills/<skill>/SKILL.md` relative to a `repoRoot` option, so the
  differential test stages that layout [read].
- `packages/skills/framework-skills.txt` — 16 skills, `name role` per line, `#` comments [read].
  Our skills live at `packages/skills/<name>/` (not Sunstone's `packages/<pkg>/skills/<name>/`).
- `.gitignore` line 61 ignores `test/evals/results/` only [ran]. Add `evals/results/`.
- `test/evals/framework/judge.js` — writes `<session_dir>/scores/<rubric>.json` with
  `scores.overall` on 1-5 and `model` [read 955-979].
- `NOTICE` (root) — attributes Sunstone; add the ported evals files to its list.
- Never-unattended list (`verification.md` §5b): `Paths: none` [read].

## Open Questions

none
