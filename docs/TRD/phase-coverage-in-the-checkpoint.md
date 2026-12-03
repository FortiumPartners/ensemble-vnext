# TRD: phase-coverage-in-the-checkpoint

**Source PRD**: None — small change decided by the owner's plan (workplan sunstone-metrics, feature F-2; `docs/plans/sunstone-metrics/roadmap.md` item 2)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | When the phase gate (verify-app) reports unit and integration coverage, that phase's checkpoint in `implement.json` stores them as `coverage.unit` and `coverage.integration`, each a number from 0 to 100 as reported | roadmap item 2 acceptance, 2026-12-02 | yes |
| O2 | When the gate reports no coverage (the project reports none, the agent omits it, or the gate agent died), the checkpoint stores `coverage.unit` / `coverage.integration` as `null` with a non-empty `coverage.reason` — never `0` for unknown | roadmap item 2 acceptance and its OWNER-CALL, 2026-12-02 | yes |
| O3 | An `implement.json` written before this change (checkpoints with no `coverage` key) still loads, and checkpointing onto it works | roadmap item 2 acceptance, 2026-12-02 | yes |
| O4 | Coverage is always captured, whatever any setting says, and the vendored copies under `.claude/` stay byte-identical to `packages/core/` | roadmap item 2 brief, 2026-12-02 | |

## Intended Change

**Today** [read]:
- `implement-trd.md` §4.3 (`packages/core/commands/implement-trd.md:1250-1252`) tells verify-app to "Report pass/fail counts and unit/integration coverage %".
- The gate agent's return schema (`packages/core/workflows/implement-phase.js:233-240`) is `{status, notes}` with `additionalProperties: false`, so coverage has nowhere to go.
- The workflow keeps only `verifyResult.status` (`:244`) and returns `gate: {verifyApp, simplify, simplifyReported, reviewReported, postSimplify, review}` (`:302-317`). It returns no coverage.
- `/implement-trd` §5.2 (`implement-trd.md:1462-1467`) calls `checkpoint(state, N, {commit, review})`.
- `checkpoint()` (`packages/core/lib/implement-state.js:384-403`) pushes `{phase, commit, review, timestamp}`.

**After**:
- The gate schema requires `coverage: {unit, integration, reason}`. `unit` and `integration` are each `number` (0–100) or `null`, and `reason` is a `string` or `null`.
- The workflow returns `gate.coverage`. If the gate agent died, that is `{unit: null, integration: null, reason: "gate agent returned nothing"}`.
- §5.2 passes `gate.coverage` to `checkpoint()`, which normalises it and stores `coverage: {unit, integration, reason}` on the checkpoint record.
- An existing `implement.json` is never rewritten. Its old checkpoints simply have no `coverage` key.

The checkable before/after is: `checkpoint(state, 1, {commit, review, coverage: {unit: 87.5, integration: 62, reason: null}})` leaves `state.checkpoints[0].coverage` equal to `{unit: 87.5, integration: 62, reason: null}`. Today the record has no `coverage` key at all.

## Decision

- **Shape:** `coverage: { unit: number|null, integration: number|null, reason: string|null }`.
  - One `reason` string covers both values. A null value always comes with a non-empty reason saying why (for example "no integration suite in this project"). When both values are numbers, a reason the gate gave is kept as given, otherwise it is `null`. An empty-string reason counts as missing.
  - A value is stored **as reported** (a percent from 0 to 100, decimals kept), never rounded and never `0` for unknown. This is the owner's call: it lets Sunstone's `unit: <X%>` gate line (`formats-evals-reqs.md` §2.5) be rendered from the record later.
  - Rejected: a separate reason per value. Sunstone's line has no per-value reason, and one sentence covers both cases.
- **Normalisation lives in `implement-state.js`** as an exported pure function, `normalizeCoverage(raw)`, and `checkpoint()` calls it. Any value that is not a finite number from 0 to 100 becomes `null`. A null value with no reason, or an empty one, gets the default reason "no coverage reported". A missing `coverage` argument, which includes `/task`'s `checkpoint(s, 1, {})` call (a job with no gate), becomes `{unit: null, integration: null, reason: "no coverage reported"}`. So every new checkpoint carries a `coverage` key: always captured, no setting consulted.
- **The workflow fills in a default but does not normalise.** It has no `require` (it runs in the Workflow sandbox). It always returns an object, the same way `verifyStatus` defaults at `:244`: `(verifyResult && verifyResult.coverage) || {unit: null, integration: null, reason: verifyResult ? 'gate did not report coverage' : 'gate agent returned nothing'}`. That way §5.2's `JSON.parse` never sees an empty or `undefined` argument. Range and type rules stay in the library.
- **`coverage` is required in the gate schema, not optional.** The adversarial review agreed. Both values accept `null`, so the agent always has a valid answer, and making the field required forces it to state one. The same required, nullable, range-limited pattern is already at `audit-design.js:170-174`. The schema cannot tell a fraction (0.87) from a percent, so the §4.3 prompt says "percentages from 0 to 100" explicitly.
- **Record only, no gating.** Comparing coverage with the constitution's floors (60% unit / 50% integration) is not part of this change. `gateOk` stays `verifyStatus === 'pass'`. The checkpoint commit message is unchanged too; Sunstone's `unit <X%>, int <Y%>` commit text belongs to a later item of the plan.
- **Old files load unchanged.** `load()` is `JSON.parse` with no schema check [read `implement-state.js:46-59`], and no reader of `checkpoints[]` dereferences `coverage`. No migration is written.

## Non-Goals

- No floor enforcement and no change to `gateOk`, the PHASE banner or the checkpoint commit message.
- No new setting. The `ensemble.sunstoneMetrics` switch is a separate, later item of the plan.
- No Sunstone-form rendering of the gate line. This change only makes the numbers available for it.
- No per-task timing. That is the related feature on `feature/10-per-task-start-and-end-times`, which also edits `implement-state.js` and `implement-phase.js`; whichever lands second rebases.

## Verification Artifacts

None apply — the change is a record shape in a library, a workflow return and one command step. It has no UI, no design frames and no data pipeline; Jest cases on `checkpoint()` and the workflow (driven by the existing workflow test harness) prove it directly.

## Verification Environment
**Environment**: local
**Refresh**: nothing — tests and libraries read the working tree
**Cannot be checked there**: a live verify-app actually returning coverage in a headless `/implement-trd` (the roadmap's optional fixtures check), which needs a model session

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add `normalizeCoverage(raw)` to `implement-state.js`, export it, and make `checkpoint(state, phase, {commit, review, coverage})` store `coverage: normalizeCoverage(coverage)` on the pushed record; update the JSDoc, correcting its stale pointer to the State File Schema (it cites `implement-trd.md:590-646`; the schema is now near `:1559`). Mirror to `.claude/lib/implement-state.js`. Add Jest cases to `implement-state.test.js`. | O1, O2, O3, O4 | None | (a) `checkpoint` with `{unit: 87.5, integration: 62, reason: null}` stores exactly that; (b) with `{unit: null, integration: null, reason: "no coverage tool"}` stores nulls and that reason; (c) with no `coverage` argument stores nulls and the reason `no coverage reported`, and `{unit: null, integration: 40, reason: ""}` stores `unit: null` with that default reason; (d) `unit: 0` is kept as `0`, while `-1`, `101`, `"87%"` and `NaN` become `null` with a non-empty reason; (e) a state object that is the parsed fixture `packages/core/lib/__fixtures__/implement-trd-rework/implement.json` (or an inline pre-change object whose checkpoints have no `coverage`) still loads with `load()` and takes a new checkpoint that carries a `coverage` key, and its old checkpoints are left untouched; (f) `cmp packages/core/lib/implement-state.js .claude/lib/implement-state.js` is silent. Each of (a)–(e) fails against today's `checkpoint()`, which writes no `coverage` key. |
| FIX-002 | In `implement-phase.js` add `coverage` (required) to the gate agent's schema: `{type: 'object', additionalProperties: false, required: ['unit','integration','reason'], properties: {unit: {type: ['number','null'], minimum: 0, maximum: 100}, integration: {same}, reason: {type: ['string','null']}}}`; return `gate.coverage`, which is always an object: `verifyResult.coverage` when the agent returned one; otherwise `{unit: null, integration: null, reason}`, with reason `gate did not report coverage` when the agent returned without coverage and `gate agent returned nothing` when it died (see Decision); update the header comment's return shape. Mirror to `.claude/workflows/implement-phase.js`. Add Jest cases to `implement-phase.test.js`. | O1, O2, O4 | None | (a) a stub verify-app returning `{status: 'pass', coverage: {unit: 80, integration: 55, reason: null}}` yields `result.gate.coverage` equal to that object; (b) a dead verify-app yields `gate.coverage` with both values null and reason `gate agent returned nothing`, and a verify-app returning only `{status: 'pass'}` yields both null with reason `gate did not report coverage`; (c) the schema passed to the `gate:verify-app` agent lists `coverage` in `required` and allows `null` for `unit` and `integration`; (d) the existing `gate.verifyApp` / `status` behaviour is unchanged (existing tests stay green); (e) `cmp` of the two workflow copies is silent. Cases (a)–(c) fail today. |
| FIX-003 | In `implement-trd.md`: (1) §4.3's verify prompt asks verify-app to return `coverage: {unit, integration, reason}` as percentages from 0 to 100 as the test runner reported them, `null` with a `reason` when the project reports none, and never `0` for unknown; (2) §4.4 documents `gate.coverage` in the workflow's return shape; (3) §5.2 passes it: `checkpoint(state, N, {commit, review, coverage: process.argv[5] ? JSON.parse(process.argv[5]) : undefined})`, with `"$COVERAGE_JSON"` set to the JSON of the workflow's `gate.coverage`, and one sentence saying so (an empty argument leaves `checkpoint()` to record nulls with its default reason); (4) the State File Schema's `checkpoints[]` example shows `"coverage": {"unit": 87.5, "integration": 62, "reason": null}` and states that older records may lack it. Mirror to `.claude/commands/implement-trd.md`. | O1, O2, O4 | FIX-001, FIX-002 | `grep -n "COVERAGE_JSON" packages/core/commands/implement-trd.md` finds the §5.2 call passing `coverage`; the §4.3 prompt text names `coverage` with `unit`, `integration` and `reason`; the schema example has a `coverage` key; `cmp` of the two command copies is silent; `npx jest` and `bats test/integration/tests/runtime-integrity.test.sh` are green. |
| AMEND-001 | [test-gap] No test shows that a passing gate with low or null coverage still yields status complete (record only, no gating). The code is correct; add one Jest case to packages/core/workflows/implement-phase.test.js. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/workflows/implement-phase.js:321 const gateOk = verifyStatus === pass; implement-phase.test.js:392-431 asserts gate.coverage only, never result.status) | amendment — no objective recorded | None | [test-gap] No test shows that a passing gate with low or null coverage still yields status complete (record only, no gating). The code is correct; add one Jest case to packages/core/workflows/implement-phase.test.js. no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/implement-state.js`, `.claude/lib/implement-state.js`, `packages/core/lib/implement-state.test.js`
- **Reuse:** the existing `checkpoint()` body and its `describe('checkpoint()')` block at `implement-state.test.js:366` [read]; `packages/full/lib/implement-state.js` is a symlink to the core file, so it needs no edit [ran `ls -l`]
- **Replaces:** the `{phase, commit, review, timestamp}` push at `implement-state.js:394` becomes `{phase, commit, review, coverage, timestamp}` [read]
- **Follow:** pure, exported helpers in `module.exports`; JSDoc on every exported function; keep `.claude/lib/implement-state.js` byte-identical to the core copy (copy the file, don't hand-edit both)
- **Careful:** `/task` calls `checkpoint(s, 1, {})` (`packages/core/commands/task.md:153`). It must keep working and will now record nulls with the default reason. Do not throw on a missing or malformed `coverage`: normalise it instead.

### FIX-002
- **Touches:** `packages/core/workflows/implement-phase.js`, `.claude/workflows/implement-phase.js`, `packages/core/workflows/implement-phase.test.js`
- **Reuse:** `makeAgentStub` / `runWorkflow` from `packages/core/workflows/test-harness.js`, plus the `happyPlan()` and dead-gate patterns in `implement-phase.test.js:28-36,181-198` [read]
- **Replaces:** the `{status, notes}` schema at `implement-phase.js:233-240`; the return's `gate` object at `:305-317` gains `coverage` [read]
- **Follow:** the workflow runs with no `require`, no filesystem and no argless `new Date()` (header comment `:19-23`), so pass values through and normalise nothing here. Explain the new field's purpose in a short comment, in the file's existing comment style.
- **Careful:** the schema has `additionalProperties: false`, so `coverage` must be declared or the agent cannot return it. The test harness does not validate schemas, so stubs that return only `{status}` still run. The default above covers them, so `gate.coverage` is never `undefined`.

### FIX-003
- **Touches:** `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`
- **Reuse:** the existing §5.2 `node -e` block with positional `process.argv` arguments (`implement-trd.md:1462-1467`) [read]
- **Replaces:** the §5.2 call's options object, `{ commit, review }`, becomes `{ commit, review, coverage }` [read]
- **Follow:** the §4.4 return-shape sentence and the State File Schema block (`:1560`) are the documentation of record; update them in place and don't add a new section
- **Careful:** the §1.1 "coverage floor unreadable — not enforced" rule is unrelated and stays as written. Do not add floor enforcement.

### AMEND-001
- **Touches:** `packages/core/workflows/implement-phase.test.js`
- **Careful:** no `file` was recorded for this discovery; `Touches` was filled in by hand from the file the task names, so the file-conflict guard in `task-graph.js` serializes it against FIX-002.

## Could Not Verify

State after `/audit-build` on 2026-12-02. All five verifiers reported. They checked the three tasks (FIX-001 to FIX-003) and objectives O1 to O4 against the delivered code and tests, and that work is no longer listed here. The two findings it raised are in the audit readout, not in this section.

- **Not checked against product requirements.** No PRD was supplied. The objectives trace to roadmap item 2 (2026-12-02), not to a PRD. The audit therefore checked the TRD against the code, but not the TRD against what the product asked for. Whether anything was left out of scope, or recorded wrongly, is unchecked.
- **Not checked: a live verify-app run.** Nobody has confirmed that a real verify-app returns coverage reliably under the new required schema. Proving it needs a headless `/implement-trd` in a fixtures slot, which is the roadmap's optional second check. This audit read code and ran unit tests, so a model session was out of scope.
