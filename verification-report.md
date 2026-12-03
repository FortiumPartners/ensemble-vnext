# Functional Verification Report: span-traces-in-sunstone-form

**Source PRD**: docs/TRD/span-traces-in-sunstone-form.md § Intended Change
**Success definition**: .trd-state/span-traces-in-sunstone-form/success-definition.md
**Outcome**: exit-satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 23 total — 23 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 23 of 23 proven — uncovered: none
**Must pass**: 17 of 17 proven

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | With `ensemble.sunstoneMetrics` literally `true` in `<root>/.claude/settings.json`, a framework command run closed through `endRun` (called from `notify-complete.sh`) leaves one file `<root>/.ensemble/state/toolchain/trace-<runId>.jsonl`, where `<runId>` is the run id the run log recorded for that run | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs1-fs2-fs5-live.txt | iteration 2 (regression pass 1) |
| FS-2 | With the setting on, a run closed by `cancelOpenRun` on SessionEnd leaves one trace file named for that run's id, and the writer is handed the SessionEnd payload's `transcript_path` (so the trace's human-wait spans come from that session file) | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs1-fs2-fs5-live.txt | iteration 2 (regression pass 1) |
| FS-3 | With the setting on, when `startRun` cancels a still-open run because a next command started, the cancelled run gets its trace, and the writer is started only after the new run's `start` line and open-run pointer are written | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs3-fs4-spawn-order.txt | iteration 2 (regression pass 1) |
| FS-4 | The run log never waits on the trace writer: it is started as a detached background process (`detached: true`, `stdio: 'ignore'`, `unref()`) | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs3-fs4-spawn-order.txt | iteration 2 (regression pass 1) |
| FS-5 | On first use the writer creates `<root>/.ensemble/state/.gitignore` with content `*` followed by a newline, as Sunstone's `ensureStateDir` does | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs1-fs2-fs5-live.txt | iteration 2 (regression pass 1) |
| FS-6 | A trace written from a fixture `/implement-trd` run (root, two phases, tasks including a retried and a failed attempt, a gate, an unrelated subagent, an answered and an unanswered `AskUserQuestion`) has the same line form as Sunstone's `trace-run-sample-1.jsonl`: it passes `expectSameForm` against that sample with each line's `attrs` emptied on both sides | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-7 | In that fixture trace every `attrs` value is a string, and each span carries the attrs keys the span table lists for its kind (root: `command`, `session_id`, `outcome`; phase: `phase`; task: `task_id`, `agent`, `agent_id`, and `phase` when known; gate: `gate`, `agent`, `agent_id`, and `phase` when known; subagent: `agent`, `agent_id`, and `label` when present; human wait: `tool_use_id`) | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-8 | The root span is named for the bare command (e.g. `implement-trd`), kind `phase`, parent `null`; its start and end times are the run log's start and end `ts` for a `complete` or `stuck` run; `command`, `session_id` and `outcome` are on its `span_start`; its `span_end.status` is `ok` for `complete` and `error` for `stuck` | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs1-fs8-pairing.txt | iteration 2 (regression pass 1) |
| FS-9 | A `cancelled` run's root span is written unfinished: a `span_start` (with `outcome` `cancelled`) and no `span_end` | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-10 | Each `/implement-trd` phase span (name and kind `phase`, parent root) starts at the earliest start among its task and gate spans and ends at the time `implement-state.js` `checkpoint()` stamped for that phase; a phase with no in-run checkpoint is unfinished | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-11 | Each task attempt is its own `task` span (kind `agent`, parent its phase span, else root), timed by the dispatch-ledger `start` and `stop` rows of one agent whose stop row is labelled `task:<id>`; a retried task and a failed attempt each appear with their own measured times | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-12 | A phase gate is a `gate` span (kind `gate`, parent its phase span, else root), timed by the ledger `start` and `stop` rows of one agent labelled `gate:<name>`; its phase is the phase of the earliest in-run checkpoint stamped at or after the gate's stop time | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-13 | A subagent that is not a task or gate is a `subagent` span (kind `agent`, parent root), timed by its `agent_id`'s ledger `start` and `stop` rows; one with no stop row is written unfinished | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-14 | Each `AskUserQuestion` is a `human-wait.ask-user-question` span (kind `human-wait`, parent root) starting at the session file's timestamp of the assistant entry holding the `tool_use` and ending at the timestamp of the user entry holding its `tool_result`; an unanswered one is written unfinished | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-15 | A span with no measured start is not written: a phase with no task or gate span produces no phase span, and a ledger agent with a `stop` row but no `start` row produces no span | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-16 | Only records belonging to the run are in its trace: a record whose start time falls outside the run-log start-to-end window (inclusive), or a ledger row whose `session_id` is not the run's, produces no span | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-17 | Trace lines are in time order, with ties broken as starts before ends, a parent's start before its child's, and a child's end before its parent's; each line's `mono_ms` is the epoch milliseconds of that line's own timestamp; `pid` is the writer process's pid; the file is written by one append | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fixture-trace-checks.txt | iteration 2 (regression pass 1) |
| FS-18 | For our fixture trace, `node packages/core/scripts/run-trace-summary.js --run-id <id>` prints the same bytes as a byte-for-byte vendored copy of Sunstone's `run-trace.js` run through the same CLI recipe, in each of the 3 output forms: `--json`, `--brief` and text | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs18-19-21-differential.txt | iteration 2 (regression pass 1) |
| FS-19 | For Sunstone's captured `trace-run-sample-1.jsonl`, `run-trace-summary.js` prints the same bytes as the vendored Sunstone code, and reproduces the captured `trace-summary-outputs.txt` once the capture's absolute path is substituted | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs18-19-21-differential.txt | iteration 2 (regression pass 1) |
| FS-20 | The vendored copy of Sunstone's `run-trace.js` used by the differential test is pinned by SHA-256: the test refuses to compare if the file's hash differs from the pin | .trd-state/span-traces-in-sunstone-form/evidence/fs20-pin-jest-iter2.txt | 2 |
| FS-21 | `run-trace-summary.js --run-id <id> --project-root <dir>` reads the trace from `<dir>/.ensemble/state/toolchain/trace-<id>.jsonl` | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs18-19-21-differential.txt | iteration 2 (regression pass 1) |
| FS-22 | With `ensemble.sunstoneMetrics` not literally `true`, the same fixture run starts no writer, writes no trace and creates no `.ensemble/` directory, for each of the 3 off values: setting absent, `false`, and the string `"true"` | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs22-off-values.txt | iteration 2 (regression pass 1) |
| FS-23 | With the setting off, the run log writes its `start` and `end` lines to `.trd-state/_command-log.jsonl` and its open-run pointer exactly as before the change | .trd-state/span-traces-in-sunstone-form/evidence/regression-1/fs23-off-vs-precommit.txt | iteration 2 (regression pass 1) |

## Not Met

_None._

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| differential-tests-not-gated-on-sha-pin | FS-20 | 1 (FS-20) | closed at iteration 2 |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 2)

Scope: targeted — re-checked 22: no-covers 22

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | no-covers |  |
| FS-2 | no-covers |  |
| FS-3 | no-covers |  |
| FS-4 | no-covers |  |
| FS-5 | no-covers |  |
| FS-6 | no-covers |  |
| FS-7 | no-covers |  |
| FS-8 | no-covers |  |
| FS-9 | no-covers |  |
| FS-10 | no-covers |  |
| FS-11 | no-covers |  |
| FS-12 | no-covers |  |
| FS-13 | no-covers |  |
| FS-14 | no-covers |  |
| FS-15 | no-covers |  |
| FS-16 | no-covers |  |
| FS-17 | no-covers |  |
| FS-18 | no-covers |  |
| FS-19 | no-covers |  |
| FS-21 | no-covers |  |
| FS-22 | no-covers |  |
| FS-23 | no-covers |  |

Caught: _none._

Not re-walked (covered files unchanged): FS-20

Changed files no criterion covers: packages/core/lib/run-trace-writer.test.js, packages/core/scripts/run-trace-summary.test.js, test/fixtures/sunstone/README.md, test/helpers/sunstone-run-trace-reference.js

