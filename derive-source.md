## Reproduction

### Steps

In an empty scratch folder with `.claude/settings.json` = `{"ensemble":{"sunstoneMetrics":true}}`, the evidence TRD
(`git show 441ab379:docs/plans/fix-sunstone-conformance-followups/evidence/add-truncate-trd.md`) saved as
`docs/TRD/add-truncate.md`, and `.trd-state/add-truncate/implement.json` giving FIX-001 and FIX-002 status `success`:

```
node packages/core/lib/sunstone-reqs.js req-status docs/TRD/add-truncate.md --state-dir .trd-state/add-truncate --root <scratch>
```

### Actual

`{"SATISFIED":1,"IN_PROGRESS":0,"PENDING":0,"NOT_PLANNED":3}`: O1, O2 and O3 have `tests: []`. [ran]

Root cause [ran]: `requirementStatus` looks only at tasks that serve the requirement. FIX-001 serves O1 to O3 but is
not a `-TEST` task, has no `FIX-001-TEST` sibling and touches no test file. FIX-002 holds the tests and depends on
FIX-001, but serves only O4, so it is never considered.

### Expected

`{"SATISFIED":4,"IN_PROGRESS":0,"PENDING":0,"NOT_PLANNED":0}`; O1, O2 and O3 each list FIX-002, state `closed`.

