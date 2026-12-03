# Functional Verification Report: eval-results-in-sunstone-form

**Source PRD**: docs/plan/eval-results-in-sunstone-form.investigation.md
**Success definition**: .trd-state/eval-results-in-sunstone-form/success-definition.md
**Outcome**: exit-satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 31 total — 31 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 31 of 31 proven — uncovered: none
**Must pass**: 16 of 16 proven

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | A local eval session run against a stub claude whose stream ends in a `type:"result"` line with `total_cost_usd: 0.0123, num_turns: 3` records `cost_usd` 0.0123 and `num_turns` 3 in the session's `metadata.json` and in its variant entry in `sessions.json`, and does so both with the setting off and with it on | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g1-transcript.txt | iteration 2 (regression pass 1) |
| FS-2 | A local eval session whose stub claude emits no `type:"result"` line records `cost_usd` and `num_turns` as `null` (not `0`) in `metadata.json` and in `sessions.json` | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g1-transcript.txt | iteration 2 (regression pass 1) |
| FS-3 | When the stream holds several `type:"result"` lines, the values come from the LAST one; `costUsd` falls back to `cost_usd` when `total_cost_usd` is absent | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g1-transcript.txt | iteration 2 (regression pass 1) |
| FS-4 | A local session writes claude's stdout to `session.jsonl` as real JSONL (every line parses as JSON) and its stderr to a separate `stderr.log`; `metadata.json` also carries the `model` from the `system/init` line and `invoked_skills` showing a `Skill` tool_use was seen, and the `sessions.json` variant entry carries an integer `duration_ms` | .trd-state/eval-results-in-sunstone-form/evidence/h2-fs4.txt | 2 |
| FS-5 | A remote-mode session records `cost_usd` and `num_turns` as `null` | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g5-remote.txt | iteration 2 (regression pass 1) |
| FS-6 | A local session runs to completion on a machine that has neither `timeout` nor `gtimeout` | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g6-no-timeout.txt | iteration 2 (regression pass 1) |
| FS-7 | With the setting on, a stub-claude run of a spec with one baseline and one with-skill variant writes exactly one suite log under `evals/results/`, named by Sunstone's rule `<modelTag>-<stamp>.json`, serialized as 2-space-indented JSON with no trailing newline | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g7-13-transcript.txt | iteration 2 (regression pass 1) |
| FS-8 | The suite log's top level carries Sunstone's keys in Sunstone's order with the values the source fixes: `requestedModel` null, `model` "default", `cache` `{reused:0, executed:N, stored:0, enabled:false}`, `replay` null, `env` `{allowlisted: [], homeMode: "passthrough"}`, `concurrency` equal to `--parallel`, and totals `passed`, `failed`, `incomplete`, `providerErrored`, `total` that add up over the run's records | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g7-suite-log.json | iteration 2 (regression pass 1) |
| FS-9 | Each per-eval `results[]` entry carries Sunstone's arm stats for both arms, k-of-n reliability and uplift as a fraction: bar is the spec's `sunstone.bar` or `ceil(0.8 × repeats)`; `reliable` is true when passes ≥ bar, false when passes + (repeats − runs) < bar, else null; uplift = withSkill.passes/withSkill.runs − baseline.passes/baseline.runs, null when an arm has 0 runs or any provider error | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g7-suite-log.json | iteration 2 (regression pass 1) |
| FS-10 | Each per-run record's `outcome` follows the source's rules: `timed_out` when the session exit code is 124; `incomplete` with `incompleteReason` "provider error: <first stderr line>" when claude exited non-zero without a result line; `incomplete` with "unverifiable" when the spec has no binary checks; otherwise `pass` iff every binary check passed, else `fail`; graders are one `{type: "binaryCheck", pass, detail: <check name>}` per binary check, in spec order | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g10-16-transcript.txt | iteration 2 (regression pass 1) |
| FS-11 | Each record's identity fields follow the source: `evalId` = spec `name`; `skill` = spec `sunstone.skill` when set, else spec `name`; `invocationMode` "plain"; `runtime` "claude"; `run` = 1-based repeat index; `evalVersion` = sha256 of the spec file's bytes with CRLF normalised; `model` = the model from `system/init`, else "unknown" | .trd-state/eval-results-in-sunstone-form/evidence/h2-fs11.txt | 2 |
| FS-12 | Each record's `costUsd` is the session's `total_cost_usd`; `costEstimated: true` appears only when the cost is unknown and the run was charged its reservation; `durationMs` is the measured integer; `replay` is `{evalId, skill, runtime, model, arm, run}` with no `command`; `cached` is never set | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g18-22-transcript.txt | iteration 2 (regression pass 1) |
| FS-13 | When a session has a judge score file `<session_dir>/scores/<rubric>.json`, its record gains a judged grader `{type: "judge", pass: score01 >= 0.5, judged: true, score: (score − 1)/4}` and `judgeModel`, and the record's `outcome` is unchanged; `sunstone-evals.js write-log <run output dir>` rebuilds the suite log after judging | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g13-rebuilt-suite-log.json | iteration 2 (regression pass 1) |
| FS-14 | Records written to the suite log hold no absolute repository path, home directory, user name or host name: the repository root reads `<repo>` and home reads `~` | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g18-22-transcript.txt | iteration 2 (regression pass 1) |
| FS-15 | Our variants map onto Sunstone's arms by the stated rule: `is_baseline: true`, id `baseline` or `without_skill` → `baseline`; id `framework` or `with_skill`, or `sunstone_arm: with-skill` → `with-skill`; anything else (e.g. `full-workflow`) → no arm; an explicit `sunstone_arm` wins. A no-arm variant is absent from every Sunstone file and still present in `sessions.json` | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g10-16-transcript.txt | iteration 2 (regression pass 1) |
| FS-16 | A spec whose variants do not map to exactly one baseline and one with-skill arm writes no Sunstone files, prints one line on stderr saying why, and run-eval.js's exit code is unaffected | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g10-16-transcript.txt | iteration 2 (regression pass 1) |
| FS-17 | `evals/limits.json` holds Sunstone's committed values verbatim (`maxUsdPerSuite` 50, `timeoutSec` 900, `maxTimeoutSec` 7200, `runReserveUsd` 5, `maxRunUsd` 40, `judgeReserveUsd` 0.5, `concurrency` 4, `repeats` 5, `bar` 4) | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g17-25-transcript.txt | iteration 2 (regression pass 1) |
| FS-18 | With the setting on, the spend cap holds: no session starts whose reservation would take spent + reserved + its own reservation over `maxUsdPerSuite`; runs not started are `incomplete` with `incompleteReason` "budget exhausted"; the suite log reports `maxUsd`, `totalCostUsd` and `peakCommittedUsd` | .trd-state/eval-results-in-sunstone-form/evidence/h2-fs18.txt | 2 |
| FS-19 | With the setting on, a finished eval whose regression-check status is `no-baseline` or `ok` and whose model is known writes `evals/baselines/claude/<skill>.json` with Sunstone's keys in Sunstone's order, serialized as 2-space-indented JSON with a trailing newline | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g18-22-transcript.txt | iteration 2 (regression pass 1) |
| FS-20 | No baseline is written when the model is "unknown", or for an incomplete or provider-errored eval; `--update-baselines` writes one where the status rule alone would not | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g18-22-transcript.txt | iteration 2 (regression pass 1) |
| FS-21 | `node test/evals/framework/sunstone-evals.js compare` exits 0 when results match the baselines, 1 on a regression, 2 when a results or baseline file is unreadable or malformed, and 4 when an eval is incomplete or nothing was compared | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g18-22-transcript.txt | iteration 2 (regression pass 1) |
| FS-22 | The regression check's exit precedence is 2 > 1 > 4: inputs with both a regression and a malformed baseline exit 2; inputs with both a regression and an incomplete eval exit 1 | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g18-22-transcript.txt | iteration 2 (regression pass 1) |
| FS-23 | With the setting on, `run-eval.js` exits with Sunstone's run codes: 1 when an eval failed or regressed, 2 when a Sunstone file could not be written or read, 3 when the `claude` CLI is missing, 4 when an eval is incomplete, with precedence 2 > 1 > 4 | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g23-exit-codes.txt | iteration 2 (regression pass 1) |
| FS-24 | `sunstone-evals.js coverage --json` reports every skill listed in `packages/skills/framework-skills.txt` (comment and blank lines skipped) exactly once, sorted by skill, as `{skill, packages: ["skills"], status, …}` with status `evaluated`, `exempt` or `missing`, plus counts `{evaluated, exempt, missing, total}`; with the committed `evals/exemptions.json` of `{}` and no spec naming a skill, every listed skill is `missing`; `evals/coverage.json` is written only with `--out` | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g17-25-transcript.txt | iteration 2 (regression pass 1) |
| FS-25 | Coverage marks a skill `evaluated` when a spec under `test/evals/specs/` names it in `sunstone.skill`, and `exempt` when `evals/exemptions.json` gives it a non-blank reason; a stale or duplicate exemption, an exemption for an evaluated skill, or an invalid skill name exits 2 | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g17-25-transcript.txt | iteration 2 (regression pass 1) |
| FS-26 | The three Sunstone files produced by one stub-claude run (suite log, baseline, coverage file) each match their captured Sunstone counterpart in form | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g26-29-jest-conformance.txt | iteration 2 (regression pass 1) |
| FS-27 | `test/fixtures/sunstone/reference/evals/` holds Sunstone's `evals/compare.js`, `evals/coverage.js` and the `evals/lib` files they load, byte for byte unchanged, each pinned by SHA-256 in a test, and listed under "Not outputs" in `test/fixtures/sunstone/README.md` | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g26-29-jest-conformance.txt | iteration 2 (regression pass 1) |
| FS-28 | The vendored Sunstone `compare.js`, run as `--results <our suite log> --baselines <our baselines dir>`, exits with the same code as our regression check on each of four cases: ok, regression, malformed baseline, incomplete | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g28-differential.txt | iteration 2 (regression pass 1) |
| FS-29 | The vendored Sunstone `computeCoverage`, run on a staged tree holding our exemptions file and the listed skills in Sunstone's `packages/skills/skills/<name>/SKILL.md` layout, gives each skill the same status, and the same exit code, as our coverage report | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g26-29-jest-conformance.txt | iteration 2 (regression pass 1) |
| FS-30 | With the setting off, an eval run writes nothing under `evals/`, applies no spend cap, and `run-eval.js` keeps today's exit codes | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g30-31-off-vs-main.txt | iteration 2 (regression pass 1) |
| FS-31 | With the setting off, `sessions.json`, the session dirs, judge score files and reports are unchanged from today's except for the per-session capture of item 1 (`cost_usd`, `num_turns`, `model`, `invoked_skills`, `duration_ms`, the stream-json `session.jsonl` and `stderr.log`) | .trd-state/eval-results-in-sunstone-form/evidence/regression-1/g30-31-off-vs-main.txt | iteration 2 (regression pass 1) |

## Not Met

_None._

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| capture-omits-model-skills-duration-when-off | FS-4 | 1 (FS-4) | closed at iteration 2 |
| cap-unstarted-runs-get-no-record | FS-18 | 1 (FS-18) | closed at iteration 2 |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 2)

Scope: targeted — re-checked 28: covers-changed 17, no-covers 11

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/run-session.sh, test/evals/framework/run-session.test.sh |
| FS-2 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/run-session.sh, test/evals/framework/run-session.test.sh |
| FS-3 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/run-session.sh, test/evals/framework/run-session.test.sh |
| FS-5 | no-covers |  |
| FS-6 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/run-session.sh, test/evals/framework/run-session.test.sh |
| FS-7 | covers-changed | test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-8 | covers-changed | test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-9 | covers-changed | test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-10 | covers-changed | test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-12 | no-covers |  |
| FS-13 | no-covers |  |
| FS-14 | no-covers |  |
| FS-15 | no-covers |  |
| FS-16 | no-covers |  |
| FS-17 | no-covers |  |
| FS-19 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-20 | no-covers |  |
| FS-21 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-22 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-23 | no-covers |  |
| FS-24 | no-covers |  |
| FS-25 | no-covers |  |
| FS-26 | covers-changed | test/evals/framework/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/run-session.sh, test/evals/framework/run-session.test.sh, test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-27 | covers-changed | test/evals/framework/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/run-session.sh, test/evals/framework/run-session.test.sh, test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-28 | covers-changed | test/evals/framework/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/run-session.sh, test/evals/framework/run-session.test.sh, test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-29 | covers-changed | test/evals/framework/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js, test/evals/framework/run-session.sh, test/evals/framework/run-session.test.sh, test/evals/framework/sunstone/suite.js, test/evals/framework/sunstone/suite.test.js |
| FS-30 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js |
| FS-31 | covers-changed | test/evals/README.md, test/evals/framework/run-eval.js, test/evals/framework/run-eval.sunstone.test.js |

Caught: _none._

Not re-walked (covered files unchanged): FS-4, FS-11, FS-18

Changed files no criterion covers: docs/TRD/eval-results-in-sunstone-form.md

