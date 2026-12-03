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

