# Brief: A docs-only /plan run leaves no TRD, so the feature cannot be closed (GitHub issue #198)

Owner-approved 2026-11-28 ("Lets also fix defects with clear issues").

## Steps

1. Run `/plan` with its implement flag on a change that touches only documentation (on 2026-11-21 the "Document the graded merge and tell Storybook" feature did this: commit aa802d8b changed only CHANGELOG.md and docs/guides/ship-build.md).
2. Then run `/audit-build` and `/close-feature` on it.

## Expected

`/plan` always leaves a record that can be closed, so `/audit-build` (or `/close-feature`) can write `closed.json` and Forge can ship the change.

## Actual

`/plan` committed the docs change, wrote no TRD and no `.trd-state/<slug>/`, and ended COMMAND COMPLETE. `/audit-build` then ended STUCK ("no TRD path given and .trd-state/current.json names none"), and so did `/close-feature` ("no TRD named ... no TRD or feature record to close"). That cost two STUCK runs and two escalations before a TRD was added by hand.

## Where

- `packages/core/commands/plan.md`, section 5a "Light TRD (`trivial`, `small`)" (line 632), and the weight table at line 564 (`trivial`: "a light TRD, straight to implement"). No prose path lets an implementing run skip the TRD (line 392's "write no core TRD" is only the spec-sweep case, and line 144's pre-triage exit implements nothing), so the 2026-11-21 run skipped section 5a against the prose. A prose rule alone did not hold: the guard must be deterministic.
- Step 7's `plan()` hand-off (`packages/core/lib/fix-plan.js`; plan.md around line 1237 passes `coreTrdExists` to it): the place to refuse to chain implementation when `docs/TRD/<slug>.md` does not exist and no sweep file covers the work.
- `.claude/commands/plan.md` is the vendored copy and must match.
- `packages/core/commands/close-feature.md:44-48` (the "No TRD named" STUCK) stays as it is.

## Change

`/plan` writes a light TRD (section 5a's format) for every weight it implements, including a change that touches only documentation, and points `.trd-state/current.json` at it, so `/audit-build` and `/close-feature` find it. Make it deterministic: `plan()` in fix-plan.js refuses an implementing hand-off whose core TRD file is missing (when `coreTrd` is true), returning a STUCK reason that names the missing file, and plan.md says to write the light TRD before Step 7 even for a docs-only change. Unit-test that refusal in fix-plan's tests. Add a prose test beside the existing plan.md tests (`packages/core/commands/*plan*.test.js`, or `test/integration/tests/plan-command.test.sh`) asserting that no path in plan.md implements without a TRD.

Decisions: approach: /plan always leaves a light TRD, rather than teaching /close-feature to close a TRD-less feature, because the issue offers both and this keeps a single close path (PM's routine engineering call as the owner's delegate, OWNER-CALL, 2026-11-28).

## How to check

- The new prose test fails on main today and passes after the fix.
- A live check in a fixture (`verification.md` fixtures environment): `/plan` with its implement flag on a README-only change leaves `docs/TRD/<slug>.md`, and `/close-feature` on it writes `closed.json`.
- ci.yml is green on the PR and on main.

## After merge

Comment on issue #198 naming the PR and close it.

## Open questions

none
