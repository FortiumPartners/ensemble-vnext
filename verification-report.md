# Functional Verification Report: requirement-and-completion-figures-in-sunstone-form

**Source PRD**: docs/TRD/requirement-and-completion-figures-in-sunstone-form.md § Intended Change
**Success definition**: .trd-state/requirement-and-completion-figures-in-sunstone-form/success-definition.md
**Outcome**: exit-satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 28 total — 28 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 28 of 28 proven — uncovered: none
**Must pass**: 10 of 10 proven

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | With the setting on, `node packages/core/lib/sunstone-reqs.js req-status <trd>` prints Sunstone's req-status result for that TRD as exactly one line of JSON on stdout and exits 0 | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-1.txt | iteration 3 (regression pass 1) |
| FS-2 | In the req-status result a task's state is `closed` when its `implement.json` status is `success`, `in_progress` when it is `in_progress`, and `open` otherwise (`pending`, `failed`, `blocked`, or a task absent from `implement.json`) | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-2.txt | iteration 3 (regression pass 1) |
| FS-3 | The req-status result's per-requirement `acsProven` is always `[]`, `evidence` is always `closed-only`, and `beadsConsulted` is always `false` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-3.txt | iteration 3 (regression pass 1) |
| FS-4 | The requirement set is the source PRD's REQ headings (when the PRD resolves) plus the TRD's Objectives ids plus every id named in a task's `Serves` cell, in any id shape, sorted with JavaScript's default `sort()`; a requirement takes its PRD title and `AC-NNN-M` ids when the PRD declares it, else the Objectives row text and `[]` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-4.txt | iteration 3 (regression pass 1) |
| FS-5 | `req-status` with the setting off prints `{"error":"sunstoneMetrics is off"}` and a newline and exits 1; any other error (including an `implement.json` that cannot be found, which is never read as "all open") prints `{"error":"<msg>"}` and a newline and exits 1 | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-5.txt | iteration 3 (regression pass 1) |
| FS-6 | With the setting on, `sunstone-reqs.js write --trd <trd> --suite-result PASS\|FAIL\|NONE` writes a traceability report under `docs/req-traceability/` and a completion report under `docs/reports/`, and prints `{"written":true,"traceability":<path>,"completion":<path>,"verdict":…,"completionVerdict":…,"gapCount":N}` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-6.txt | iteration 3 (regression pass 1) |
| FS-7 | The traceability report's markdown is Sunstone's `renderVerifyReport` output (ported verbatim from `trd-cli.js:1518-1540`) for the chain `buildChain` returns, with `Mode:` always `checkbox` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-7.txt | iteration 3 (regression pass 1) |
| FS-8 | An objective no task serves reads `NOT PLANNED` in both the traceability and the completion report, never `ORPHAN` in one and `NOT_PLANNED` in the other | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/sunstone-reqs/FS-8-iter2-both-reports.txt | 2 |
| FS-9 | With `--suite-result NONE`, the completion report's test-suite result reads `FAIL — (none) — no project-wide test command resolved; nothing was run` and counts as one `TEST-SUITE-FAILURE` gap, so the report cannot say COMPLETE | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-9.txt | iteration 3 (regression pass 1) |
| FS-10 | The completion report ends in a verdict, and the `gapCount` that `write` prints equals the number of gaps the completion report lists | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-10.txt | iteration 3 (regression pass 1) |
| FS-11 | The completion report records a PARSE-FAILURE when `parseTrd` throws, when zero tasks parse, or when the parser emits a `Malformed table row` warning | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-11.txt | iteration 3 (regression pass 1) |
| FS-12 | The completion report has a Requirement Coverage section only when the TRD names a source PRD (a `**Source PRD**:` value not starting with `None`); priorities come from the PRD's MoSCoW tags; an unresolvable PRD reference is one `REQ-UNSATISFIED` gap; a PRD with no prioritised REQ yields the `REQ-PRIORITY-UNPARSED` gap | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-12.txt | iteration 3 (regression pass 1) |
| FS-13 | The completion report's tracking mode is `checkbox` and its Evidence column reads `implement.json status → <status>` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-13.txt | iteration 3 (regression pass 1) |
| FS-14 | `write` with the setting off prints `{"written":false,"reason":"sunstoneMetrics is off"}`, exits 0, and creates nothing | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-14.txt | iteration 3 (regression pass 1) |
| FS-15 | `write` exits 2 without `--suite-result`; it exits 1 and writes nothing when `docs/`, `docs/req-traceability/` or `docs/reports/` under the root is a symlink, or when `implement.json` cannot be loaded | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-15.txt | iteration 3 (regression pass 1) |
| FS-16 | With the setting on, `sunstone-reqs.js gate` prints `{"enabled":true,"passed":…,"line":…,"commit":…}` where `commit` is a message only when the gate passed and `--battery green`, and `null` when the gate failed or the battery was `skipped` or `baseline` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/sunstone-reqs/FS-16-iter2-gate-transcripts.txt | 2 |
| FS-17 | The gate compares each floor with its coverage figure, does not compare a `null` figure or an unreadable floor, always passes under strategy `characterization` or `flexible`, uses `tdd` when no strategy is given, and writes a figure as reported plus `%` (`87.5` → `87.5%`) or `n/a` for `null` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-17.txt | iteration 3 (regression pass 1) |
| FS-18 | `gate` with the setting off prints `{"enabled":false}` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-18.txt | iteration 3 (regression pass 1) |
| FS-19 | `checkpoint()` stores `quality_gate` on the checkpoint record only when given a non-blank string `qualityGate`; with none, or a blank or non-string value, the record is byte-for-byte what it is today (`{phase, commit, review, coverage, timestamp}`) | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-19.txt | iteration 3 (regression pass 1) |
| FS-20 | `/implement-trd` Step 5.1 runs `sunstone-reqs.js gate` once with the workflow's `gate.coverage`, the Step 1.1 floors, the run's strategy and the battery outcome, and commits with the gate's message only when it printed `enabled: true` and a non-null `commit`, otherwise with today's `chore(phase {N}): checkpoint (battery …; verify-app …)` line; Step 5.2 passes the gate's `line` as `qualityGate` only when `enabled: true` | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/sunstone-reqs/iter2-fs20-steps-5.1-5.2-both-copies.txt | 2 |
| FS-21 | `/implement-trd` Step 9 runs `sunstone-reqs.js write --run-tests` only when the run will attempt the held-back close (`audit.return` is `passed, close deferred` with fresh `satisfied` verification, or `--no-verify`), before §9.0's push, with the resolved battery's result (`NONE` when none resolves), then commits the two report files by pathspec as `docs(<feature>): requirement traceability and completion reports`; with the setting off nothing is run or committed; a failure is one ISSUES line and never blocks the close or changes the banner | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/sunstone-reqs/iter2-fs21-step-9-both-copies.txt | 2 |
| FS-22 | `/audit-docs` reviews no file under `docs/req-traceability/` or `docs/reports/`: `docs-audit-assemble.js` treats those paths as generated | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/sunstone-reqs/FS-22-iter3.txt | 3 |
| FS-23 | `sunstone-reqs.js` lives at `packages/core/lib/`, is symlinked from `packages/full/lib/`, has a byte-identical copy in `.claude/lib/`, and carries Sunstone's Apache-2.0 notice naming the Sunstone files it ports at c9a147fe and stating they were modified; the `.claude/commands/` copy of `implement-trd.md` carries the same changes | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-23.txt | iteration 3 (regression pass 1) |
| FS-24 | With `--run-tests`, jest runs over the primary test task's `Touches` files matching `/\\.(test\|spec)\\.[jt]sx?$\|__tests__\\//` as `npx --no-install jest -- <files>` with a 10-minute timeout per call, and a task with no such file reports `no_test_files_declared`; the primary test task is `<impl>-TEST` if present in the test index, else the impl task itself if self-tested, else the first test task | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/sunstone-reqs/FS-24-iter2-run-tests-both-cases.txt | 2 |
| FS-25 | A non-test task whose grounding `Touches` names a test file (`*.test.*`, `*.spec.*`, `__tests__/`, `test_*.py`, `*_test.py`, `*_test.go`) counts as self-tested: it appears in req-status's test set for the requirements it serves (after its `<id>-TEST` if that exists) and sits in both the impl and test index of the chain; a `-TEST` / `-TEST-S<k>` task keeps Sunstone's test-task meaning everywhere | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-25.txt | iteration 3 (regression pass 1) |
| FS-26 | The slug is Sunstone's `deriveSlug` (TRD filename stem, lowercased, non-alphanumeric runs to `-`, trimmed); `--state-dir` defaults to `.trd-state/<slug>` and `--date` to today's local date; the source PRD is resolved from the root, then from the TRD's directory, and `prdPath` is printed root-relative | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-26.txt | iteration 3 (regression pass 1) |
| FS-27 | The audit index (`<stateDir>/audit-index.json`, when present) adds `served_by` links only between ids that are already declared requirements and task ids that exist in the TRD; it never adds a requirement | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-27.txt | iteration 3 (regression pass 1) |
| FS-28 | Phases in the output are each Master Task List phase as `{n, title}` with the phase name, `''` when the heading has none, and a single `Implementation` phase for a TRD with no phase headings | .trd-state/requirement-and-completion-figures-in-sunstone-form/evidence/regression-1/FS-28.txt | iteration 3 (regression pass 1) |

## Not Met

_None._

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| completion-report-omits-objectives | FS-8 | 1 (FS-8) | closed at iteration 2 |

## Not Verifiable

_None._

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 3)

Scope: targeted — re-checked 22: covers-changed 9, no-covers 13

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-1 | covers-changed | packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-2 | no-covers |  |
| FS-3 | no-covers |  |
| FS-4 | covers-changed | packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-5 | no-covers |  |
| FS-6 | covers-changed | packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-7 | covers-changed | packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-9 | covers-changed | packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-10 | covers-changed | packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-11 | no-covers |  |
| FS-12 | no-covers |  |
| FS-13 | no-covers |  |
| FS-14 | covers-changed | .claude/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-15 | no-covers |  |
| FS-17 | no-covers |  |
| FS-18 | covers-changed | .claude/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-19 | covers-changed | .claude/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js |
| FS-23 | no-covers |  |
| FS-25 | no-covers |  |
| FS-26 | no-covers |  |
| FS-27 | no-covers |  |
| FS-28 | no-covers |  |

Caught: _none._

Not re-walked (covered files unchanged): FS-8, FS-16, FS-20, FS-21, FS-22, FS-24

Changed files no criterion covers: .claude/lib/docs-audit-assemble.js, packages/core/lib/docs-audit-assemble.js, packages/core/lib/docs-audit-assemble.test.js

