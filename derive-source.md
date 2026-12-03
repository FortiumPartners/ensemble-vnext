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

