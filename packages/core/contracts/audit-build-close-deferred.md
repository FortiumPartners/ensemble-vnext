### `--chained --close-deferred`

Performs the close an earlier `--defer-close` recorded. No workflow is dispatched, no verifier
runs and no round is recorded. Read `implement.json`'s `audit.runId`, then:

```
node .claude/lib/audit-rounds.js pending-close '{"stateDir":".trd-state/<feature>","runId":"<audit.runId>"}'
```

1. `pending` is null (no pending round, a later round, a closed feature, another audit's run id
   via `mismatch`, or an `error`): end `RETURN → nothing to close`, writing nothing. Print an
   `error` (and a `mismatch` run id) on the line above the RETURN, so the caller can name it.
2. Run `audit-rounds.js trd-hash`; when it differs from the line's `close.trdHash`, close nothing,
   write nothing and end `RETURN → stale: the TRD changed since the audit`.
3. Otherwise run step 4's `close` true branch (read `.claude/contracts/audit-build-4-close.md` now, before
   anything else in this step) from the round's `verdict` and `auditedCommit` and
   the line's `close.report` and `close.caveats`: first step 4's full-suite check. A red suite writes
   no close record and ends `RETURN → STUCK: close refused: full suite red: <failing tests>`; the
   way out is: fix the named tests, commit, `/audit-build <trd>`. Then the waived-defect gate with `--closed-by audit`
   (a refusal writes no close record, opens no PR, appends nothing to the ledger, consumes nothing and ends
   `RETURN → STUCK: close refused: <each failed row's criterion and error>`), then the close step with
   `closedBy: "audit"` (its step 0 and step 4 skipped, as step 4 already says). With `--verified`
   (verification proved every commit up to the head), `audit.anchorCommit` is the full output of
   `git rev-parse HEAD` at close time; without it, the line's `close.anchorCommit`. Once `closed.json` is written,
   consume the deferred round so the close stays spent even if `closed.json` is later deleted to reopen the feature:
   `node .claude/lib/audit-rounds.js consume-close '{"stateDir":".trd-state/<feature>","runId":"<audit.runId>"}'`
   (it appends a fold line to the ledger, adds no round). Then the unsynced-boards
   check (`.claude/contracts/audit-build-readout.md`) and the PR with `pull-request.js ensure`, as in "Open the pull request" (`.claude/contracts/audit-build-finish.md`).
4. Skip the TRD commit and the publish (the `--defer-close` run made them) and "Write the records,
   once, last": the caller makes the one records write, and it carries `closed.json`. End
   `RETURN → closed; PR <opened|updated|skipped|failed>: <url or reason>`, printing the close
   record, the unsynced-board steps and caveats above it.

