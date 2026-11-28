# TRD: fix-plan-docs-only-closable

**Source PRD**: None — defect (GitHub issue #198, brief owner-approved 2026-11-28)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | An implementing hand-off from `plan()` is refused, with a STUCK reason naming the missing file, when a record covering the work is not on disk: `docs/TRD/<slug>.md` when there is a core TRD, `docs/plan/<slug>.sweep.md` when there is a sweep list. This holds in the real Step 7 flow, where a missing TRD also makes the never-unattended check report `invalid`. | the reproduction below; the brief's "Change", 2026-11-28 | yes |
| O2 | `plan.md` has no path that implements without a TRD: every weight writes it before Step 7, a documentation-only change included, and `/plan` never does the implementation edits itself. | the reproduction below; the brief's "Change", 2026-11-28 | yes |
| O3 | `/plan --implement` on a README-only change leaves `docs/TRD/<slug>.md` and points `.trd-state/current.json` at it, and `/close-feature` on it writes `closed.json`. | the brief's "How to check", 2026-11-28 | yes |

## Reproduction

### Steps
1. Run `/plan --implement` on a documentation-only change (2026-11-21, feature "Document the graded merge and tell Storybook", commit aa802d8b).
2. Run `/audit-build`, then `/close-feature`.

### Actual
- That run's transcript shows no `plan-weight` or `fix-plan` call. It edited the two docs files itself, committed, wrote no TRD and no `.trd-state/<slug>/`, and ended COMMAND COMPLETE, saying it "wrote this as a light TRD in my head only" and "`--implement` was honoured by doing the edits directly". [read]
- `/audit-build` and `/close-feature` then ended STUCK: nothing named a TRD. [read]
- `plan({weight:"trivial", route:"plan", implement:true, slug:"no-such-trd"})` returns `chain: true, chainSkill: "implement-trd"` with no such file on disk. [ran 2026-11-28]

### Expected
`/plan` always leaves a record that can be closed.

**Root cause**: two parts.
1. [read, 2026-11-21 transcript] The mechanism that was hit: the run never reached Step 7. Nothing in the prose says `/plan` may not do the edits itself, and the weight table's "a light TRD, straight to implement" reads as licence to do so.
2. [ran] A gap behind it: `plan()` does not check that the TRD exists. In the Step 7 flow the only thing that stops a missing TRD today is `check-never-unattended`, which returns `invalid` (`cannot read TRD ...`), so the run ends COMMAND COMPLETE with a false reason ("the never-unattended list could not be read") and names a TRD that does not exist.

## Decision

`/plan` always leaves a light TRD (OWNER-CALL, product PM, 2026-11-28). Rejected: teaching `/close-feature` to close a feature with no TRD — it would make a second close path.

- `plan()` checks the disk itself (relative to `root`, default the current directory) rather than taking a "TRD exists" boolean from the model: a flag the model reports is not a deterministic guard.
- The check applies only when `implement` is true and the route is `plan`, and it comes FIRST there, before the never-unattended and `invalid` branches: with no TRD there are no touched files to match, so neither can be meaningful. Endings without `--implement` and the `prd` route are unchanged.
- `sweepChainNext` keeps taking `coreTrdExists` as a passed-in flag. Its chain starts only after `plan()`'s disk check, so the two differ on purpose; a core TRD created by a fold-back is covered by the checks `plan.md` already runs there, not by this guard.
- The refusal is a STUCK ending (`notifyStatus: 'stuck'`). As a stated exception to Step 7's "do exactly what `plan()` returns", `plan.md` lets the run write the missing TRD, re-run the never-unattended check and call `plan()` once more, so a recoverable miss does not end an unattended run; a second refusal ends STUCK.
- The prose must also close the route actually taken: `--implement` is honoured only through `plan()`'s chain, never by `/plan` editing the project's files.

size: 7 files touched (packages/core/lib/fix-plan.js, packages/core/lib/fix-plan.test.js, packages/core/commands/verify-command-surface.test.js, packages/core/commands/plan.md, .claude/lib/fix-plan.js, .claude/commands/plan.md, one new prose test), plus a CHANGELOG entry (8).

No recent predecessor: the last change to these files merged 2026-11-17.

## Non-Goals

- No change to `close-feature.md`, `audit-build` or `/implement-trd`.
- No new hook that detects a `/plan` run which never reaches Step 7.
- No change to `sweepChainNext`.
- No release, and no comment on or closing of issue #198 (that happens after merge).

## Verification Artifacts

None apply — a command prompt and a library function; no screen, rendered data, design or screen-to-screen journey is in scope.

## Verification Environment
**Environment**: local for the unit and prose tests; fixtures for the headless `/plan --implement` then `/close-feature` run
**Refresh**: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>` for a fixture slot
**Cannot be checked there**: GitHub-runner-only failures; CI on the pull request and on main is checked at ship time

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Make `plan()` refuse an implementing hand-off whose record is missing from disk, with unit tests; update the vendored copy. | O1 | None | With `implement: true` and no `docs/TRD/<slug>.md` under `root`: `chain` false, `chainSkill` null, `writePointer` false, banner `═══ COMMAND STUCK: /plan ═══`, `bannerBody` names `docs/TRD/<slug>.md`, `notifyStatus` `stuck`. The refusal wins over a never-unattended hit and over `neverUnattendedStatus: 'invalid'`. With `sweepList` true the missing sweep file is named, and with `coreTrd` true a missing TRD is named too. With the files present, or with `implement` false, the returns are what they are today. `npx jest packages/core/lib/fix-plan.test.js packages/core/lib/plan-weight.test.js packages/core/commands/verify-command-surface.test.js` passes. `.claude/lib/fix-plan.js` equals the core file. |
| FIX-002 | State in `plan.md` that every weight writes the TRD before Step 7 (docs-only included), that `/plan` never does the edits itself, and how to act on the refusal; reword the weight table's "straight to implement"; make Step 7 call `plan()` even when the never-unattended check says `invalid`; add a prose test; update the vendored copy and CHANGELOG. | O2, O3 | FIX-001 | A new `packages/core/commands/plan-always-trd-prose.test.js` fails against `plan.md` as it is on main and passes after; it also checks `.claude/commands/plan.md` is identical. `npx jest packages/core/commands packages/core/lib/fix-template.test.js` passes. `CHANGELOG.md` `[Unreleased]` names issue #198. |
| AMEND-001 | [test-gap] Nothing proves that /plan --implement on a README-only change leaves docs/TRD/<slug>.md, points .trd-state/current.json at it, and lets /close-feature write closed.json; no headless fixture run has been made. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: plan-always-trd-prose.test.js:20-64 checks only plan.md text and vendored parity; fix-plan.test.js covers plan() return values only; .trd-state/fix-plan-docs-only-closable/implement.json has functional_verification.runs: []; success-definition.md FS-1 to FS-3 name the run that would prove it. Covered by FIX-002 (Serves O2, O3).) | amendment — no objective recorded | None | [test-gap] Nothing proves that /plan --implement on a README-only change leaves docs/TRD/<slug>.md, points .trd-state/current.json at it, and lets /close-feature write closed.json; no headless fixture run has been made. no longer holds |
| AMEND-002 | [test-gap] No test asserts that .claude/lib/fix-plan.js is byte-identical to packages/core/lib/fix-plan.js; the copies match today, but drift would silently remove the missing-TRD refusal in this repository. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: cmp packages/core/lib/fix-plan.js .claude/lib/fix-plan.js exits 0. No *.test.js or *.test.sh under packages/ or test/ compares them: plan-always-trd-prose.test.js checks only .claude/commands/plan.md, and scaffold-delivery.test.sh:85 checks a scaffolded tree. FIX-001's acceptance criteria require the equality.) | amendment — no objective recorded | None | [test-gap] No test asserts that .claude/lib/fix-plan.js is byte-identical to packages/core/lib/fix-plan.js; the copies match today, but drift would silently remove the missing-TRD refusal in this repository. no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/fix-plan.js`, `packages/core/lib/fix-plan.test.js`, `packages/core/commands/verify-command-surface.test.js`, `.claude/lib/fix-plan.js`
- **Reuse:** `finish()`'s return shape for the refusal; the test file's `P()` and `S()` helpers. [read]
- **Replaces:** the unchecked `implement-trd` return at the end of `plan()` and the unchecked sweep chain return in `finishSweep()` — both gain the check; nothing is deleted. [read]
- **Follow:** the file header's rule that the mechanical half lives here with tests. `packages/full/lib/fix-plan.js` is a symlink to the core file; `.claude/lib/fix-plan.js` is a real copy. [ran]
- **Careful:** existing tests call `plan()` with `implement: true` and slugs that have no file on disk; give them a temporary `root` that holds those files rather than weakening the check. `sweepChainNext` says it touches no file and stays that way; only `plan()` reads disk, so correct the header or doc comment where it would now be wrong. With the files present, the existing never-unattended and `invalid` endings are unchanged. `verify-command-surface.test.js` (about line 1388) calls `plan()` with `implement: true`, `sweepList: true` and no files on disk, and needs the same temporary `root`. The same file (about line 1362) pins the sentence "`fix-plan.js` never looks", which is about `sweepChainNext` and stays true: leave it in `plan.md`. [read]

### FIX-002
- **Touches:** `packages/core/commands/plan.md`, `.claude/commands/plan.md`, `packages/core/commands/plan-always-trd-prose.test.js`, `CHANGELOG.md`
- **Reuse:** `plan-sizing-delta-prose.test.js`'s read-and-slice pattern, including its vendored-parity assertion. [read]
- **Replaces:** the Step 7 table's `notify` row, which hardcodes `"complete"` (it must pass `notifyStatus` when `plan()` returns one); the weight table's `trivial` row wording "straight to implement"; and Step 7's "`status: 'invalid'` ... stop here" text, which today stops the run before `plan()` is ever called. `invalid` still never chains, because `plan()` refuses it. [read]
- **Follow:** edit near section 5a "Light TRD" and "Step 7: Implement, or stop". Plain words; the command file is read by a model. [read]
- **Careful:** `verify-command-surface.test.js` (about line 93) pins the Step 7 phrase "stop here; do not chain into `/implement-trd`": keep it and add the missing-TRD case beside it. `fix-template.test.js` extracts the light-TRD markdown fence from `plan.md` and `command-heredocs.test.js` parses its here-documents; do not disturb either. The one case with no core TRD (every criterion swept, covered by the sweep file) stays. The pre-triage exit implements nothing and stays. [read]

### AMEND-001

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-002

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Could Not Verify

Delivery state after `/audit-build` on 2026-11-28 (5 of 5 verifiers reported; 12 requirements and 2 tasks checked).

- **No PRD exists for this defect, so nothing was validated against product requirements.** The audit checked only that the delivered code matches this TRD's objectives and tasks; whether the objectives themselves are complete and right for issue #198 was not checked. Unresolvable here: the source is the owner-approved brief, not a PRD.
- **A prose rule cannot force a model to call `plan()`.** If a run skips Step 7 altogether, as the 2026-11-21 run did, the new disk check never runs. Out of scope for this audit: no unit or prose test can prove a model's behaviour; only the wording and repeated live runs speak to it.
- **A live run proves the docs-only path once, not every time.** Out of scope for this audit: it is a limit on any single headless run, not a gap in the delivered code.
