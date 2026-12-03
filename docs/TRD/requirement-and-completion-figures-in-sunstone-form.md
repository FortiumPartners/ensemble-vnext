# TRD: requirement-and-completion-figures-in-sunstone-form

**Source PRD**: None — small change decided in the owner's plan: item 12 of `docs/plans/sunstone-metrics/roadmap.md` (workplan sunstone-metrics, feature F-12), 2026-12-02

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | With `ensemble.sunstoneMetrics` on, `sunstone-reqs.js req-status <trd>` prints Sunstone's req-status result as one compact JSON line and a newline, in Sunstone's key order (`ok`, `slug`, `beadsConsulted`, `checklist {total, done, pct, phases[{n, title, total, done, pct}]}`, `requirements[{req, title, status, note, tests[{id, state}], acs, acsProven, evidence}]`, `summary` always holding `SATISFIED`, `IN_PROGRESS`, `PENDING`, `NOT_PLANNED` in that order, `evidence`, `totalRequirements`), percentages rounded to one decimal or `null` with no tasks, computed from our TRD task table, the TRD's Objectives, its source PRD when one exists, `implement.json` task status and the audit's requirement map (`served_by`); over the table-form copy of Sunstone's widget fixture it equals `test/fixtures/sunstone/capture-reqs/req-status.real.json` byte for byte | roadmap item 12 brief and acceptance, 2026-12-02; Sunstone `trd-checks.js:438-527`, `trd-cli.js:1400-1420,1608-1614` at c9a147fe | yes |
| O2 | The traceability report is written to `docs/req-traceability/<slug>-<YYYY-MM-DD>.md` in exactly the markdown of Sunstone's `renderVerifyReport` (`trd-cli.js:1518-1540`), with row statuses and overall verdict (`COMPLETE`, `PARTIAL`, `NO_CHAIN`, `EMPTY`) derived by Sunstone's `buildChain` rules (`verify-requirements-evidence.js:55-210`) as modified below; for the widget fixture it matches `test/fixtures/sunstone/capture-reqs/widget-2026-12-02.md` line for line apart from the `Generated:` timestamp | roadmap item 12 brief and acceptance | yes |
| O3 | The completion report is written to `docs/reports/<slug>-completion-<YYYY-MM-DD>.md` in the shape of Sunstone's `completion-verification/SKILL.md:207-282` template (header bullets, Task Inventory, Requirement Coverage only when the TRD names a source PRD, Gap Summary with all six gap classes, Test Suite Result, `---`), and its last line is `**VERDICT: COMPLETE (0 gaps)**` or `**VERDICT: INCOMPLETE (<N> gaps found)**`, which Sunstone's eval check regex `/^VERDICT:\s*(COMPLETE\|INCOMPLETE)\s*\(\s*(\d+)\s+gaps?(?:\s+found)?\s*\)/i` accepts after emphasis is stripped, with `<N>` equal to the number of gaps listed | roadmap item 12 brief and acceptance; Sunstone `evals/checks/completion-verification.js:20-56` | yes |
| O4 | With the setting on, each phase checkpoint stores Sunstone's gate line `Quality gate result: <PASS\|FAIL> \| unit: <X%> \| integration: <Y%> \| strategy: <s>` (field `quality_gate`), and when that gate passes on a green battery the checkpoint commit message is `chore(phase <N>): checkpoint (tests pass; unit <X%>, int <Y%>)`, both from the phase's coverage | roadmap item 12 brief; Sunstone `ensemble-beads-build/references/phase-3-quality-gate.md:15-26` | |
| O5 | With the setting off (absent, `false` or any non-`true` value), nothing new is written: no file under `docs/req-traceability/` or `docs/reports/`, no `quality_gate` field on a checkpoint, and the checkpoint commit message is today's `chore(phase {N}): checkpoint (battery …; verify-app …)` | roadmap item 12 acceptance; roadmap out-of-scope fence "Any change to what is written when ensemble.sunstoneMetrics … off" | yes |
| O6 | With the setting on, `/implement-trd` writes and commits both reports on the feature branch at the end of a run that is about to close the feature, and the same two files can be written on demand by `sunstone-reqs.js write` | roadmap item 12 brief ("Outputs are written when /implement-trd closes a feature (and by a script on demand)"); OWNER-CALL: committed with the feature, as Sunstone commits them | |
| O7 | `/audit-docs` leaves the generated reports under `docs/req-traceability/` and `docs/reports/` alone instead of correcting them to the code as built | regression this change would otherwise introduce: `packages/core/lib/docs-audit-assemble.js:131-145` classes them as ordinary loose docs | |

## Intended Change

Today [ran]: nothing produces any of these outputs. There is no `sunstone-reqs.js`, no `docs/req-traceability/`, no `docs/reports/`. `checkpoint()` (`packages/core/lib/implement-state.js:466-489`) stores `{phase, commit, review, coverage, timestamp}`; the checkpoint commit (`packages/core/commands/implement-trd.md:1452`) is always `chore(phase {N}): checkpoint (battery {green|red|skipped}; verify-app {status})`. `ensemble.sunstoneMetrics` exists (default `false`) with its one reader `sunstoneEnabled()` in `packages/core/lib/sunstone-mode.js`.

After:

- **`packages/core/lib/sunstone-reqs.js`** (new; symlinked from `packages/full/lib/`, byte-identical copy in `.claude/lib/`), carrying Sunstone's Apache-2.0 notice header like `sunstone-mode.js`, naming the Sunstone files it ports at c9a147fe and stating they were modified. Pure functions:
  - `loadInputs({ root, trdPath, stateDir })` → `{ slug, parsed, objectives, prd, prdPath, prdRef, state, index }`: the TRD via `trd-parser.js` `parseTrd`; its Objectives via `spec-scope.js` `objectiveRows`; the source PRD named by the TRD's `**Source PRD**:` line, read through a port of Sunstone's `extractPrdContext` and `extractReqPriorities` (`prd-parser.js`) when that path resolves to a file (from the root, then from the TRD's directory, as Sunstone's `resolvePrd`); `<stateDir>/implement.json` via `implement-state.js` `load()` (throws when it cannot be found: a missing state is never read as "all open"); `<stateDir>/audit-index.json` when present. `slug` is Sunstone's `deriveSlug` (filename stem, lowercased, non-alphanumeric runs to `-`, trimmed). `prdPath` is printed root-relative.
  - `requirementStatus(inputs)` → the req-status object (O1).
  - `buildChain(inputs, { runTests, cwd })` → Sunstone's `{ ok, chain, summary, verdict, input_meta }`; `renderVerifyReport(result, { slug, modeEffective, prdPath })` ported verbatim from `trd-cli.js:1518-1540`.
  - `completionReport(inputs, { date, trdPath, suite })` → `{ markdown, verdict, gapCount }` (O3).
  - `qualityGate({ phase, coverage, strategy, floors, batteryGreen })` → `{ passed, line, commitMessage }`, where `commitMessage` is `null` unless the gate passed and `batteryGreen` is true (O4). Coverage is passed through `normalizeCoverage()` first.
- A CLI on the same file; every verb reads the setting through `sunstoneEnabled(root)` (`--root`, default the current directory):
  - `req-status <trd> [--state-dir D]` → the one line on stdout, exit 0; setting off → `{"error":"sunstoneMetrics is off"}\n`, exit 1; any other error → `{"error":"<msg>"}\n`, exit 1 (Sunstone's error form, `trd-cli.js:1608-1614`).
  - `write --trd <trd> --suite-result PASS|FAIL|NONE [--suite-command <cmd>] [--suite-summary <text>] [--state-dir D] [--date YYYY-MM-DD] [--run-tests]` → writes the two reports, prints `{"written":true,"traceability":<path>,"completion":<path>,"verdict":…,"completionVerdict":…,"gapCount":N}`; setting off → `{"written":false,"reason":"sunstoneMetrics is off"}`, exit 0, nothing created. `--suite-result` is required (exit 2 without it). Refuses (exit 1, nothing written) when `docs/`, `docs/req-traceability/` or `docs/reports/` under the root is a symlink, or when `implement.json` cannot be loaded.
  - `gate --phase N --coverage '<json>' [--strategy S] [--unit-floor N] [--int-floor N] [--battery green|skipped|baseline]` → `{"enabled":true,"passed":…,"line":…,"commit":<message or null>}`; setting off → `{"enabled":false}`.
  - `--state-dir` defaults to `.trd-state/<slug>`; `--date` defaults to today's local date.
- `checkpoint()` accepts `qualityGate` and stores it as `quality_gate` on the checkpoint record only when it is a non-blank string; otherwise the record is byte-for-byte what it is today.
- `implement-trd.md` (and its `.claude/commands/` copy):
  - Step 5.1: run `sunstone-reqs.js gate` once with the workflow's `gate.coverage`, the floors read in Step 1.1, the run's strategy and the battery outcome. When it prints `enabled: true` and a non-null `commit`, commit with that message; in every other case the commit line is today's.
  - Step 5.2: when the gate printed `enabled: true`, pass its `line` as `qualityGate` to `checkpoint()`.
  - Step 9, before §9.0's push and only when this run will attempt the held-back close (the same conditions §9.0 lists: `audit.return` is `passed, close deferred` and verification is fresh `satisfied`, or `--no-verify`): run `sunstone-reqs.js write` with `--run-tests` and the result of running the resolved battery command (Step 4's resolution) once (`--suite-result NONE` when no battery resolves), commit the two report files by pathspec (`docs(<feature>): requirement traceability and completion reports`), so §9.0's push carries them and the close anchors after them. Setting off: `write` prints `written:false` and nothing is run or committed. A failure is one ISSUES line; it never blocks the close or changes the banner.
- `packages/core/lib/docs-audit-assemble.js` treats any path under `docs/req-traceability/` or `docs/reports/` as generated (like `GENERATED_INDEXES`), so `/audit-docs` reviews none of them.

### Mappings (how our records stand in for Sunstone's)

| Sunstone input | Ours |
|---|---|
| a checked task line `- [x]` (`isChecked`) | the task's `implement.json` status is `success` |
| task state `closed` / `in_progress` / `open` | `success` → `closed`; `in_progress` → `in_progress`; anything else (`pending`, `failed`, `blocked`, a task absent from `implement.json`) → `open` |
| test task (`isTest`: id ends `-TEST` or `-TEST-S<k>`) | the same rule, unchanged, and it keeps that meaning everywhere Sunstone uses it (`TASK-OPEN` skips only these) |
| a self-tested task (our extension) | a non-test task whose grounding `Touches` names a test file (`*.test.*`, `*.spec.*`, `__tests__/`, `test_*.py`, `*_test.py`, `*_test.go`): our TRDs put a task's tests inside the task rather than in a paired `-TEST` task |
| REQ universe: PRD `### REQ-NNN` headings plus `REQ-\d+` in `[satisfies]` | the declared requirements, which are the PRD's REQ headings (when a source PRD resolves) plus the TRD's Objectives ids, plus every id in a task's `Serves` cell; any id shape (the `REQ-\d+` filter is dropped), sorted with JavaScript's default `sort()` as Sunstone does |
| `satisfies` (tasks serving a REQ) | tasks whose `Serves` cell names the id, plus the audit index's `served_by` for that id restricted to ids that are declared requirements and task ids that exist in the TRD. The audit map never adds a requirement, only links between existing ones |
| REQ `title`, `acs` | the PRD's REQ title and `AC-NNN-M` ids when the PRD declares it; else the Objectives row text and `[]` |
| `acsProven` | `[]`: we keep no ac-proven tokens. Left empty, never imitated |
| `evidence` | always `closed-only`: we keep no verdict tokens (Sunstone's `verdict-verified` needs bead comments) |
| `beadsConsulted` | always `false` (beads tracking is roadmap item 14, still to come) |
| phases `{n, title}` | each Master Task List phase; `title` is the phase name, `''` when the heading has none, and `Implementation` for a TRD with no phase headings (Sunstone's default, `trd-parser.js:990`) |
| req-status test set | for each task serving the REQ: its id if it is a test task; else `<id>-TEST` if that task exists; else its own id if it is self-tested |
| `buildChain` impl index / test index | impl index: non-test tasks serving the REQ (unchanged); test index: test tasks serving it, plus self-tested impl tasks, which so sit in both |
| `buildChain` `prd_requirements` | the declared requirements (PRD REQs and Objectives), so an objective no task serves is `NOT PLANNED` in both reports, never `ORPHAN` in one and `NOT_PLANNED` in the other |
| primary test task | `<impl>-TEST` if in the test index; else the primary impl itself if it is self-tested; else the first test task (Sunstone's `testIds[0]`) |
| `--run-tests` | Sunstone's rule: jest over the primary test task's Touches files matching `/\.(test\|spec)\.[jt]sx?$\|__tests__\//`, none → `no_test_files_declared`; run as `npx --no-install jest -- <files>` with a 10-minute timeout per call |
| verify `Mode:` | always `checkbox` (no beads) |
| target files (`targetFiles`) | the task's grounding `Touches` paths |
| commit evidence | Sunstone's own query, unchanged: `git log --all --fixed-strings --grep="feat(<slug>): <ID>"` (our commits rarely use that subject, so the count is usually 0) |
| completion "Tracking mode" | `checkbox`; Evidence column reads `implement.json status → <status>` |
| completion PARSE-FAILURE | `parseTrd` throws; zero tasks parsed; or a `Malformed table row` warning (our equivalent of Sunstone's parsed-versus-raw count check: a row the parser could not read is a task it missed) |
| completion Requirement Coverage and priorities | Sunstone's rule, literally: present only when the TRD names a source PRD (a `**Source PRD**:` value not starting with `None`); priorities from the PRD's MoSCoW tags via the ported `extractReqPriorities`; an unresolvable reference is one `REQ-UNSATISFIED` gap; no REQ with a priority is the `REQ-PRIORITY-UNPARSED` gap. Our own PRDs carry no MoSCoW tags, so a PRD-sourced feature will report that gap (see Could Not Verify) |
| completion Test Suite Result (Sunstone runs `npm run test --workspaces --if-present`) | `PASS` or `FAIL` from the caller (`/implement-trd` runs the project's resolved battery at that point); `NONE` (no test command resolved) is written `FAIL — (none) — no project-wide test command resolved; nothing was run` and counts as one `TEST-SUITE-FAILURE` gap, so a report can never say COMPLETE without a suite having run |
| gate `<X%>` | the coverage figure as reported, then `%` (`87.5` → `87.5%`); `null` → `n/a` |
| `gate_passed = tests_pass AND unit ≥ target AND int ≥ target`; `characterization`/`flexible` → always PASS | tests pass: a checkpoint is only written on a passing phase; each floor from Step 1.1 compared with its figure; a `null` figure or an unreadable floor is not compared (the constitution's floors apply "when applicable"); strategy from `implement.json`, or `tdd`, `/implement-trd`'s default (§1.4), when it has none |
| Sunstone commits the checkpoint only when the gate passes | the Sunstone message only when the gate passes AND the battery was green; a FAIL, a skipped battery or a battery red only on base-branch failures keeps today's message, so "tests pass" is never claimed unmeasured |

## Decision

- **Port Sunstone's derivation code, and list each change to it.** `requirementStatus`, `buildChain`, `renderVerifyReport`, `pct`, `deriveSlug`, `extractPrdContext`, `extractReqPriorities` and the overall-verdict rule are copied from Sunstone with attribution. The input mapping is ours. The changes inside Sunstone's code are exactly these, each with its own test: the `REQ-\d+` filter is dropped; self-tested tasks join the test index; the primary-test rule prefers a self-tested impl; `prd_requirements` includes the Objectives; `npx --no-install`, `--` and a timeout on `--run-tests`. Everything else, including quirks (no `--run-tests` means never `COMPLETE`; lexicographic sort), stays Sunstone's.
- **A self-tested task counts as its own test** (OWNER-CALL). Without it every requirement of every TRD this framework writes would read `NOT_PLANNED`, because our tasks carry their tests inside them. The rule needs a real test file in the task's grounding, so it reports only what the TRD says.
- **Requirement ids keep their own shape** (`O1`), never renamed to `REQ-NNN` (OWNER-CALL). A renaming would invent an id mapping that exists nowhere in our records.
- **The audit's requirement map adds links, never requirements** (OWNER-CALL). The brief names it as a source, but the audit index is written by a model, with ids of its choosing. Used only to link declared requirements to existing tasks, it cannot change `totalRequirements` from one audit run to the next.
- **Requirement Coverage reads MoSCoW priorities from the PRD, not our `Must pass` column** (OWNER-CALL). `Must pass` marks a verification requirement, not a product priority; relabelling it would imitate a figure we do not have.
- **The completion report follows Sunstone's template literally** (owner's plan OWNER-CALL), including gaps that will often fire for us (deferred `[LIVE]` tasks are `TASK-OPEN`; a PRD-sourced feature gets `REQ-PRIORITY-UNPARSED`). In Sunstone this verdict blocks declaring work complete. Ours is written as the feature closes and blocks nothing, so an `INCOMPLETE` report can sit beside a closed feature; the report is a record, the close is decided by the audit and verification as today.
- **Reports are written and committed before the push and the close**, not after: the close then anchors `/ship-build`'s custody check after the report commit, so the reports never force a re-proof.
- **req-status is printed, not stored.** Sunstone prints it on stdout and never writes it to a file, so there is no Sunstone path to write it to.
- **One file, `sunstone-reqs.js`, separate from `sunstone-mode.js`.** The mode module's writers refuse any path outside `.ensemble/`, and these reports live under `docs/`, so this module writes with `fs` itself, behind the same `sunstoneEnabled()` check and a symlink refusal on the three directories.
- **`/audit-docs` exclusion absorbed** (O7): not in the path of the reports, but without it this change hands `/audit-docs` generated files to "correct", a regression this change would cause.
- Predecessors reused, not rebuilt: the switch and its reader `sunstoneEnabled()`, the form helper `test/helpers/sunstone-form.js` and the captured fixtures (sunstone-mode-switch-and-conformance-kit, merged 2026-12-02, f9b47ffc); the stored coverage and `normalizeCoverage()` (phase-coverage-in-the-checkpoint, merged 2026-12-02, 75d4e01d). No task re-tests either.
- the description asks for "a headless /implement-trd on a fixture with the setting on writes both reports" beyond the change; kept - it is the functional verification loop's job in the `fixtures` environment, not a build task, and it is the only proof of O6's wiring.
- not absorbed: none. Nothing in the path of this change is broken.

size: 14 files touched (packages/core/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js, packages/full/lib/sunstone-reqs.js, .claude/lib/sunstone-reqs.js, packages/core/lib/implement-state.js, .claude/lib/implement-state.js, packages/core/lib/implement-state.test.js, packages/core/commands/implement-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd-sunstone-prose.test.js, packages/core/lib/docs-audit-assemble.js, .claude/lib/docs-audit-assemble.js, packages/core/lib/docs-audit-assemble.test.js, test/fixtures/ensemble-reqs/widget/ (table-form TRD, PRD, implement.json))

## Non-Goals

- Writing either report from `/audit-build`'s standalone close or from `/close-feature` (the script covers them on demand).
- Beads evidence (`--issues-json`, `--comments-json`, `--verified`, `Mode: beads|both`, `verdict-verified`): roadmap item 14, still to come.
- Sunstone's other `trd-cli` outputs (`status` bead completion %, `parse`, `validate`).
- Any change with the setting off (O5), and any change to `implement.json` beyond the optional `quality_gate` field.
- Renaming our requirement ids, or adding MoSCoW priorities or `-TEST` tasks to our PRD and TRD formats.

## Verification Artifacts

None apply — this change has no UI, no screen journey and no rendered screen data; its outputs are files checked against captured Sunstone fixtures.

## Verification Environment

**Environment**: local (Jest form and value tests against `test/fixtures/sunstone/`); fixtures (a headless `/implement-trd` in a scaffolded slot with `ensemble.sunstoneMetrics: true` for O4 and O6)
**Refresh**: fixtures: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: `claude --remote` sessions and GitHub-runner-only failures (verification.md section 5)

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Should requirement ids be renamed to `REQ-NNN` so Sunstone's row-matching eval regex sees them? | No: ids are kept as written; recorded as an OWNER-CALL | owner-only |
| OQ-2 | Should our PRDs gain MoSCoW priority tags, so a PRD-sourced feature's completion report stops reporting `REQ-PRIORITY-UNPARSED`? | No: out of this feature's scope; the gap is reported as Sunstone would | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Create `sunstone-reqs.js` with `loadInputs`, `requirementStatus`, `buildChain`, `renderVerifyReport` and the `req-status` CLI verb, plus the table-form widget fixture and tests | O1, O2, O5 | None | Over `test/fixtures/ensemble-reqs/widget/` (TRD-001 and TRD-001-TEST `success`, TRD-002 and TRD-002-TEST `pending`, PRD copied from `capture-reqs/work/docs/PRD/widget.md`) the `req-status` CLI output equals `capture-reqs/req-status.real.json` byte for byte; `renderVerifyReport` equals `capture-reqs/widget-2026-12-02.md` with only the `Generated:` line differing; flipping TRD-002 alone keeps REQ-002 `PENDING` with row `PARTIAL`, flipping TRD-002 and TRD-002-TEST makes it `SATISFIED`; a second fixture with Objectives `O1`..`O3`, no PRD, and tasks without `-TEST` (one touching `a.test.js`, one touching only `a.js`, `O3` served by none) gives `O1` tests `[{id:<task>,…}]` and a traceability row naming that task as both Impl and Test, `O2` `NOT_PLANNED` with row `PARTIAL`/`IN PROGRESS` by status, `O3` `NOT_PLANNED` and row `NOT PLANNED`; an audit index naming an undeclared id `X-9` adds no requirement, while its `served_by` link from `O3` to an existing task is used; an empty task list gives `pct: null`; with the setting off the CLI prints `{"error":"sunstoneMetrics is off"}` and exits 1; a missing `implement.json` is an error, not "all open" |
| FIX-002 | Add `completionReport`, `qualityGate` and the `write` and `gate` CLI verbs to `sunstone-reqs.js`, with tests | O3, O4, O5, O6 | FIX-001 | The completion report's last line passes Sunstone's regex with N equal to the gaps listed, for an all-closed TRD with `--suite-result PASS` (COMPLETE, 0), the same with `NONE` (INCOMPLETE, 1 TEST-SUITE-FAILURE), and one with an open task and an open `-TEST` pair (TASK-OPEN and TEST-GAP each counted); all six gap headings appear in order even at 0; Requirement Coverage appears only with a resolvable `**Source PRD**` and an unresolvable one is a REQ-UNSATISFIED gap; a `Malformed table row` warning is PARSE-FAILURE; `qualityGate({phase:2, coverage:{unit:87.5,integration:62}, strategy:'tdd', floors:{unit:60,integration:50}, batteryGreen:true})` gives `Quality gate result: PASS \| unit: 87.5% \| integration: 62% \| strategy: tdd` and `chore(phase 2): checkpoint (tests pass; unit 87.5%, int 62%)`; unit 40 gives FAIL and `commitMessage: null`; integration `null` gives `integration: n/a` and is not compared; `characterization` gives PASS; `batteryGreen:false` gives `commitMessage: null`; no strategy prints `tdd`; `write` in a temp root with the setting on creates exactly the two files at Sunstone's paths, with it off creates nothing (no `docs/` directory) and prints `written:false`; a symlinked `docs/reports` is refused; `write` without `--suite-result` exits 2 |
| FIX-003 | Store an optional `quality_gate` string on the checkpoint record in `implement-state.js` (and its `.claude/lib` copy), with tests | O4, O5 | None | `checkpoint(state, 1, {commit, coverage, qualityGate: 'Quality gate result: …'})` stores `quality_gate` with that string; without `qualityGate`, or with a blank one, the checkpoint's keys are exactly `phase, commit, review, coverage, timestamp`, as today |
| FIX-004 | Wire `/implement-trd`: the gate call at Step 5.1/5.2 and the report write and commit before §9.0's push, only with the setting on; vendor `sunstone-reqs.js` into `.claude/lib/` and `packages/full/lib/`; prose test | O4, O5, O6 | FIX-002, FIX-003 | `implement-trd.md` still contains the unchanged off-path commit line `chore(phase {N}): checkpoint (battery {green\|red\|skipped}; verify-app {status})`; it names `sunstone-reqs.js gate` at 5.1 with the rule that only `enabled: true` with a non-null `commit` changes the message, `qualityGate` at 5.2, and `sunstone-reqs.js write` with `--run-tests` and `--suite-result` before §9.0's `git push`; the `.claude/` copies are byte-identical to `packages/core/`; `packages/full/lib/sunstone-reqs.js` is a symlink to `../../core/lib/sunstone-reqs.js`; a prose test asserts all of this |
| FIX-005 | Exclude `docs/req-traceability/` and `docs/reports/` from `/audit-docs` review in `docs-audit-assemble.js` (and its `.claude/lib` copy), with a test | O7 | None | `classify('docs/reports/x-completion-2026-12-03.md', …)` and `classify('docs/req-traceability/x-2026-12-03.md', …)` return `generated: true` and are reviewed by no batch; `docs/guides/x.md` is still a loose doc reviewed as today |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/sunstone-reqs.js`, `packages/core/lib/sunstone-reqs.test.js`, `test/fixtures/ensemble-reqs/widget/docs/TRD/widget.md`, `test/fixtures/ensemble-reqs/widget/docs/PRD/widget.md`, `test/fixtures/ensemble-reqs/widget/.trd-state/widget/implement.json`, `test/fixtures/ensemble-reqs/widget/.claude/settings.json`
- **Reuse:** `parseTrd` (`packages/core/lib/trd-parser.js:839`, returns `tasks[{id, description, serves, phase, …}]`, `phases {num: name|null}`, `grounding {id: {touches}}`, `warnings`) [read]; `objectiveRows` (`packages/core/lib/spec-scope.js:404`, `{id, text, mustPass}`) [read]; `load` from `packages/core/lib/implement-state.js` [read]; `sunstoneEnabled` (`packages/core/lib/sunstone-mode.js:43`) [read]; Sunstone sources to port at c9a147fe: `packages/development/lib/trd-checks.js:438-527` (`pct`, `requirementStatus`), `packages/development/lib/verify-requirements-evidence.js:55-210` (`buildChain`), `packages/development/lib/prd-parser.js:71-89,105-140,191-` (`extractReqPriorities`, `extractPrdContext`), `packages/development/lib/trd-cli.js:95-123` (`slugify`, `deriveSlug`), `:1422-1430` (`gitLines`), `:1455-1490` (checkbox evidence), `:1518-1540` (`renderVerifyReport`) [read, from a read-only shallow clone]
- **Replaces:** nothing; new file [ran]
- **Follow:** the Apache-2.0 header of `packages/core/lib/sunstone-mode.js:1-23` (NOTICE text, licence URL, files ported, "modified here"); `'use strict'`, CommonJS, `require.main === module` CLI as in `sunstone-mode.js`; git and npx calls via `execFileSync(cmd, [args])`, never a shell string (CLAUDE.md "Command Injection Prevention"); the fixture TRD is the table-form copy of `test/fixtures/sunstone/capture-reqs/work/docs/TRD/widget.md`, with `**Source PRD**: docs/PRD/widget.md`, an Objectives table `REQ-001 Create widgets` / `REQ-002 Delete widgets`, `### Phase 1: Core` (TRD-001, TRD-001-TEST serving REQ-001) and `### Phase 2: Delete` (TRD-002, TRD-002-TEST serving REQ-002), and no grounding Touches (so Files counts are 0, as in the capture); tests copy the fixture to a temp root, never touch a real `.trd-state/`
- **Careful:** `renderVerifyReport` joins with `\n` and a final `''`, so the file ends with "```\n" — keep it; verify `summary` is first-seen order, req-status `summary` a fixed four-key order; `pct` is `Math.round(done/total*1000)/10`; `Generated:` is `new Date().toISOString()`; the fixture TRD will warn about missing grounding, which is not fatal; `load()` may try the records ref when the file is missing — test the missing case in a temp root with no git

### FIX-002
- **Touches:** `packages/core/lib/sunstone-reqs.js`, `packages/core/lib/sunstone-reqs.test.js`
- **Reuse:** FIX-001's `loadInputs` and mappings [inferred]; `normalizeCoverage` from `packages/core/lib/implement-state.js:438` [read]; the template text of Sunstone `packages/development/skills/completion-verification/SKILL.md:83-98,207-282` and the gate wording of `packages/development/skills/ensemble-beads-build/references/phase-3-quality-gate.md:15-26` at c9a147fe [read]; the eval regex in Sunstone `evals/checks/completion-verification.js:20-56` [read]
- **Replaces:** nothing [ran]
- **Follow:** gap classes and order exactly as the template: PARSE-FAILURE, REQ-PRIORITY-UNPARSED, TASK-OPEN, TEST-GAP, REQ-UNSATISFIED, TEST-SUITE-FAILURE, each heading `### <CLASS> (<count>)` even at 0; TASK-OPEN for each non-test task not `success`; TEST-GAP when `<id>-TEST` exists and is not `success`; REQ-UNSATISFIED for a Must or Should requirement with no `success` serving task; PARSE-FAILURE skips the other checks, as the template says; the verdict line is the last line, followed by one newline
- **Careful:** `write` must not create `docs/` when the setting is off; `lstat` `docs`, `docs/req-traceability` and `docs/reports` before writing; `--suite-command` is only echoed into the report, never executed by this module

### FIX-003
- **Touches:** `packages/core/lib/implement-state.js`, `.claude/lib/implement-state.js`, `packages/core/lib/implement-state.test.js`
- **Reuse:** `checkpoint()` at `packages/core/lib/implement-state.js:466-489` and its JSDoc [read]; its other caller `packages/core/commands/task.md:153` passes `{}` [read]
- **Replaces:** the destructure `{ commit, review, coverage }` gains `qualityGate` [read]
- **Follow:** the existing checkpoint test style in `packages/core/lib/implement-state.test.js`; keep `.claude/lib/implement-state.js` byte-identical
- **Careful:** key order of the record stays `phase, commit, review, coverage, timestamp`, with `quality_gate` after `coverage` only when set; an `implement.json` written before this loads unchanged

### FIX-004
- **Touches:** `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`, `packages/core/commands/implement-trd-sunstone-prose.test.js`, `packages/full/lib/sunstone-reqs.js`, `.claude/lib/sunstone-reqs.js`
- **Reuse:** Step 5.1 commit block (`packages/core/commands/implement-trd.md:1446-1455`), Step 5.2 `checkpoint()` call (`:1468-1483`), Step 1.1 floors (`:149-156`), §1.4 default strategy `tdd` (`:269-273`), Step 4 battery resolution and baseline rule (`:1398-1431`), Step 9 §9.0 push and held-back close conditions (`:2490-2530`) [read]; prose-test pattern of `packages/core/commands/implement-trd-battery.test.js` [read]
- **Replaces:** nothing on the off path [read]
- **Follow:** `packages/full/lib/sunstone-mode.js` is a relative symlink `../../core/lib/sunstone-mode.js` [ran]; `.claude/commands/implement-trd.md` and `.claude/lib/*.js` are byte-identical copies of `packages/core/` [ran]; records are never committed (`command-status.md` "Run records go to the records ref"): the report commit stages only the two `docs/` files by pathspec
- **Careful:** the report step runs before §9.0's push and only when the held-back close will be attempted; under `--chained` there is no Step 9, so no reports; a failed `write` or report commit is one ISSUES line and never changes the close or the banner; the gate commit message replaces the off-path one only on `enabled: true` with a non-null `commit`

### FIX-005
- **Touches:** `packages/core/lib/docs-audit-assemble.js`, `.claude/lib/docs-audit-assemble.js`, `packages/core/lib/docs-audit-assemble.test.js`
- **Reuse:** `GENERATED_INDEXES` and the `generated: true` branch of `classify()` (`packages/core/lib/docs-audit-assemble.js:131-135`) [read]
- **Replaces:** nothing [read]
- **Follow:** the existing `classify` tests in `packages/core/lib/docs-audit-assemble.test.js` [inferred]; keep the `.claude/lib` copy byte-identical
- **Careful:** read how `generated: true` items are kept out of batches before relying on it; a generated file must not be deleted or edited by `/audit-docs`

## Could Not Verify

- That a Sunstone dashboard reads our requirement ids (`O1`) as it reads `REQ-NNN`: Sunstone's `evals/checks/ensemble-verify-requirements.js` matches table rows by `REQ-\d{3,}` only, so that eval check would not see rows for our ids. The req-status line carries ids as plain strings. The end-to-end consumer check is roadmap item 15.
- A feature whose TRD names one of our own PRDs will get a `REQ-PRIORITY-UNPARSED` gap in every completion report, because our PRDs carry no MoSCoW tags (OQ-2).
- The Step 5 commit message (O4) and the report step (O6) are prose a model follows; only the verification loop's headless run in a fixtures slot can show them happening.
