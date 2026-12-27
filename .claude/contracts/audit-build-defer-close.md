### `--chained --defer-close`

Every step as today through the report, `trd-guard`, the round record, `audit-index.json`,
`decide`, the fix-run chain, the TRD citation commit, the publish and `artifacts.js record`;
step 0's stale-wake check and the wait for the fix run's review apply exactly as they do
standalone. The readout is not printed; lines a caller must carry (filed issue URLs, caveats) are
printed above the RETURN line. When the audit workflow was unavailable (the subagent fallback) and
the round has no run id, record the round with `runId: "fallback-<the round's ts>"` so the
deferred-close line can name it. A re-audit whose rerun scope is `none` takes the `close` true
path: the earlier passing verdict stands and the close is deferred, not performed. No workflow
runs and there is no workflow run id, so first record this run's round through `record` (`runId:
"none-<the round's ts>"`, never an earlier round's id, the last passing round's
`verdict`, `auditedCommit` and `trdHash`, every count 0): the deferred-close line must have a round of
its run id to fold into, or `pending-close` reads it as a round with no verdict and reports an `error`.

Where step 4's (`.claude/contracts/audit-build-4-close.md`) `close` is true, the run skips the full-suite check, the waived-defect gate, the close step, the
unsynced-boards check and the pull request. Instead, run `audit-rounds.js trd-hash` after the fix
run's RETURN line and the `anchorCommit` wait (the fix run may have promoted rows into the TRD, so
the round's earlier hash would read stale), and append the deferred-close line through `record`:

```
node .claude/lib/audit-rounds.js record '{"stateDir":".trd-state/<feature>","round":{"runId":"<this round's run id>","closeDeferred":true,"close":{"trdHash":"<trd-hash now>","anchorCommit":<step 4's rule: full commit id or null>,"report":".trd-state/<feature>/audit-build-report.md","caveats":[<each caveat decide returned, and anything the fix run did not finish>]},"ts":"<ISO time>"}}'
```

The round line from step 2 already carries `verdict` and `auditedCommit`, so this line does not
repeat them. Then, as `.claude/contracts/audit-build-finish.md` says (read it now, before anything else in that
step), the TRD commit, the publish and `artifacts.js record` as today, then "Write the
records, once, last", then end:

- `close` true: `RETURN → passed, close deferred`.
- `reaudit` true: `RETURN → re-audit needed`.
- `capReached` true: `RETURN → cap reached`.
- Neither (uncovered items, or `do not proceed` with no defects): `RETURN → open: <why>`.
- Any exit that is STUCK standalone: `RETURN → STUCK: <why>`.

