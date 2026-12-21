**Before a re-audit, choose its scope.** Read `.claude/contracts/rerun-scope.md` (`rerun-scope`):
the anchor is the `auditedCommit` of the last passing round, so
`node .claude/lib/rerun-scope.js changed --anchor <auditedCommit>` lists what changed since.
Only run records, docs outside the audited TRD and PRD, or framework files changed: scope `none`,
the earlier verdict stands and the workflow is not dispatched. A narrow readable change: `targeted`,
which is what `previous` below already asks of the verifiers. Wide, shared or unreadable: `full`,
so omit `previous` and resample. When unsure, ask once with your default; under `--report-only`
or any chained call, stop with `COMMAND STUCK` carrying the question and the default (under `--chained`, `[STATUS: /audit-build] RETURN → STUCK: <the question>; default: <the default>`). DECISIONS
carries the contract's one-line `Rerun scope:` statement.

**On a re-audit** (the ledger already has a round), pass the workflow `previous`:
`{ reportPath: ".trd-state/<feature>/audit-build-report.md", auditedCommit, index, trdHash }`,
taking `auditedCommit` and `trdHash` from the last ledger round and `index` from
`.trd-state/<feature>/audit-index.json`, along with `trdHash` for the TRD as it is now. When the
hashes match the workflow reuses the index. **A re-audit does not resample.** Every verifier checks
only whether the previous round's defects are fixed and the files changed since that audited commit.

