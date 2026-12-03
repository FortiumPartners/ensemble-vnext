# Brief: Fix the three review findings left open by Optional beads tracking (issue #256, items 2 and 3)

The owner's list, verbatim:

> Three review findings left unfixed when Optional beads tracking shipped (PR #254, merged as bf599810; tracked in GitHub issue #256, items 2 and 3). Fix each: (1) `bead close` picks the feature from .trd-state/current.json instead of the run's own feature, so it can close a bead on the wrong feature when another feature is current; (2) the phase coverage fallback is wrong on resume of /implement-trd with ensemble.beads on; (3) apostrophes are quoted wrongly in the bead prose. Also add a test that the .claude/ copies of create-trd.md, plan.md, trd-authoring.md and create-trd.js match their package sources.

Background: with `ensemble.beads: true`, `/implement-trd` mirrors a TRD's tasks into a `br` (beads_rust) store. `packages/core/lib/beads.js` is the CLI (`scaffold`, `claim`, `settle`, `phase`, `close-epic`); `packages/core/hooks/beads-lifecycle.js` is the SubagentStop hook that closes a task's bead when its agent returns. Design: `docs/TRD/optional-beads-tracking.md` (D11 feature directory, D12 hook, D13 settle, D15 phase gate, D16 catch-up). The review's own text was not kept in the run records (`refs/ensemble/records/optional-beads-tracking`), so each finding below was re-derived from the code and reproduced on main at f9293069. Every `br` test runs against the project's stub, `test/helpers/br-stub.js`; no real `br` is needed or available.

## 1. Bead close uses the current feature, not the run's

### Steps

1. In a temp project with `ensemble.beads: true` and the stub `br` first on PATH, `beads.js scaffold` the fixture `test/fixtures/beads/two-phase-four-task.md` as feature `two-phase-four-task` (the setup `packages/core/hooks/beads-lifecycle.test.js` already uses).
2. Point `.trd-state/current.json` at another TRD (`docs/TRD/other.md`) and give `.trd-state/other/beads.json` a map that uses the same task id `FX-B001` for bead `OTHER-BEAD`.
3. Call the hook's `main()` with a SubagentStop payload whose agent `.meta.json` label is `task:FX-B001`.

### Expected

The hook closes the bead of the feature whose run dispatched the agent (`bd-4`), or, when it cannot tell which run that is, closes nothing and logs one line (the run's `settle` then closes it late, D13).

### Actual

`{"task":"FX-B001","id":"OTHER-BEAD"}`: the hook runs `br close OTHER-BEAD`, a bead of the other feature. With no matching id in the other feature's map it closes nothing and logs nothing, so the run's own bead is only closed late by `settle`.

### Where

- `packages/core/hooks/beads-lifecycle.js:50` (`featureDir(root)`, which reads `current.json`) and `:62` (the failure log, also from `current.json` via `beads.logFile`).
- The same rule in the CLI verbs `/implement-trd` calls during a run: `claim` (`packages/core/lib/beads.js:418-419`), `settle` (`:441-442`; it reads the state from `double-dash state .trd-state/<feature>/implement.json` but the bead map from `current.json`, so the two can name different features) and `phase` (`:484-485`). None of the three accepts `double-dash state-dir` (`SPECS`, `:552-560`); only `failures` and `close-epic` do.
- The calls in `packages/core/commands/implement-trd.md` (claim line in 3.5 near `:770`, `settle` and `phase` in 4.4 near `:1507-1511`, `phase` in 5.2 near `:1588`) and their `.claude/` copies.

### How to check

A Jest case in `beads-lifecycle.test.js` built from the Steps above: before the fix it receives `OTHER-BEAD`; after, `bd-4` (or no close plus one log line, per the rule chosen). A case in `beads.test.js` that `settle`, `claim` and `phase` with `double-dash state-dir .trd-state/two-phase-four-task` act on that feature's map while `current.json` names another. A prose test in `implement-trd-beads-prose.test.js` that the three calls pass `double-dash state-dir .trd-state/<feature>`.

## 2. Resume catch-up writes the wrong phase's coverage

### Steps

1. Scaffold the fixture as in issue 1.
2. Write `implement.json` with every task `success`, `completed_at: null` and `dispatched_at: null` (a feature whose state predates those fields, or beads turned on mid-feature, PRD OQ-8), and two checkpoints: phase 1 coverage unit 81 / integration 51 at 10:00, phase 2 coverage unit 92 / integration 62 at 11:00.
3. Run `beads.js scaffold` again, as `/implement-trd double-dash resume` does at Step 3.1b.

### Expected

Phase 2's bead gets its own checkpoint's line, `unit: 92% | integration: 62%`.

### Actual

Both phase beads get `Quality gate result: PASS | unit: 81% | integration: 51% | strategy: tdd`. With no task time, `timeOf` returns `-Infinity`, so "the earliest checkpoint after the phase's last task finished" is the first checkpoint of the whole run, and every phase is commented and closed with phase 1's coverage.

### Where

`packages/core/lib/beads.js:203-206` (`timeOf`'s `-Infinity` fallback) and `:240-243` (`catchUp` picking the checkpoint).

### How to check

A Jest case in `beads.test.js` from the Steps above, asserting phase 2's comment contains `unit: 92%`. It fails now (receives `81%`).

## 3. Coverage JSON is pasted inside single quotes in the beads prose

### Steps

1. Take the command `/implement-trd` tells the model to run in beads mode: `node .claude/lib/beads.js phase double-dash phase <group phases> double-dash result FAIL double-dash coverage '<gate.coverage>' double-dash strategy <strategy>` (and the PASS form with `'<stored coverage>'`).
2. Fill it with a coverage object whose free-text `reason` has an apostrophe, e.g. `{"unit":null,"integration":null,"reason":"the project doesn't report coverage"}`.
3. Run it in bash.

### Expected

The JSON reaches `beads.js` whole, as it does for the Sunstone gate call in 5.1, which passes `"$COVERAGE_JSON"`.

### Actual

`unexpected EOF while looking for matching '"'`: the apostrophe ends the single-quoted argument, so the phase comment is never written (or the model improvises a different quoting).

### Where

`packages/core/commands/implement-trd.md:1511` (`double-dash coverage '<gate.coverage>'`) and `:1588` (`double-dash coverage '<stored coverage>'`), and the same lines in `.claude/commands/implement-trd.md` (identical today).

### How to check

A prose test in `implement-trd-beads-prose.test.js` that no `beads.js phase` command line carries a single-quoted `double-dash coverage` placeholder and that both pass the coverage through a double-quoted shell variable (`"$COVERAGE_JSON"`, set from `gate.coverage` on FAIL and from the stored checkpoint coverage on PASS). It fails now.

## 4. Test that the .claude/ copies match their package sources

### Steps

Run `npx jest packages/core/commands/create-trd-beads-prose.test.js`.

### Expected

A test asserts that `.claude/commands/create-trd.md`, `.claude/commands/plan.md`, `.claude/contracts/trd-authoring.md` and `.claude/workflows/create-trd.js` are byte-identical to their `packages/core/` sources.

### Actual

Already done: AMEND-001 (commit e646952e, on main) added it at `packages/core/commands/create-trd-beads-prose.test.js:99-110`; 16 of 16 tests pass today. Issue #256 item 2 is stale. Nothing to build; this fix extends the same equality check to `packages/core/commands/implement-trd.md`, `packages/core/lib/beads.js` and `packages/core/hooks/beads-lifecycle.js` if their copies are not already covered, since issues 1 to 3 change them.

### Where

`packages/core/commands/create-trd-beads-prose.test.js:99`.

### How to check

`npx jest packages/core/commands/create-trd-beads-prose.test.js` passes (it does now), and after the fix the copies of every file this fix changes are checked equal to their sources.

## Open questions

- Owner's call (default taken): how the hook finds the run's feature. Default: it looks for the `.trd-state/<feature>/` whose `implement.json` has that task `in_progress` and whose `beads.json` maps it; exactly one match closes that bead, zero or several close nothing and log one line (the run's `settle` closes it late, already the D13 fallback). `current.json` is no longer read by the hook. The CLI verbs take `double-dash state-dir`, as `close-epic` does.
- Owner's call (default taken): which checkpoint a phase uses when none of its tasks has a time. Default: the earliest checkpoint whose `phase` is at or above the phase's number (a group's checkpoint carries one of the group's numbers and none is written before its phase); never the run's first checkpoint by default.
- When done, close items 2 and 3 of issue #256 with a comment; items 1 (live `br` run) and 4 (`br` in stack.md, owner decision) stay open.

Decisions: hook feature resolution: default above taken under unattended planning (owner's call, 2026-12-03). Catch-up checkpoint with no task time: default above taken (owner's call, 2026-12-03). Ship path: CI `.github/workflows/ci.yml` exists and references no secrets; checked, no decision needed.
