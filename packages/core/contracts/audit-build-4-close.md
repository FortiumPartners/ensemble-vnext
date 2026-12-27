**4. Close, or re-audit.**
- `close` true: after the chained run's RETURN line, first check the full-suite record. The
  feature does not close without a current green record, whatever `ensemble.sunstoneMetrics`
  says. The suites, how to run and record them, and the merge-base check on a new failure are those
  of implement-trd §7.1a: read `.claude/contracts/implement-trd-7-review-audit.md` and follow it,
  but fix nothing here. If no suite resolves, say so and continue. For each suite run
  `node .claude/lib/test-baseline.js last --state-dir .trd-state/<feature> --suite <suite>`. First
  drop from `changedSinceRun` and `changedSinceFull` the files implement-trd §9.0 commits after its
  recheck: `docs/req-traceability/<feature>-<date>.md`, `docs/reports/<feature>-completion-<date>.md`
  and `.claude/verification-notes.md`. A list left empty counts as `[]`.
  - No full run on record (`lastFull` is null), or `changedSinceFull` is null: run that suite in full.
  - `lastFull` crashed or was killed (status `fail`, no failing test ids): run that suite in full,
    whatever `changedSinceFull` says.
  - `changedSinceFull` is `[]`: the record is current. Judge `lastFull.failures`. Run nothing when
    it is green. When it is red, rerun only its new failures, record that with `--scope related` and
    judge the rerun (a flaky test or a broken environment leaves the tree as it was). With no
    failing ids to rerun, run the suite in full.
  - `changedSinceFull` lists files: choose the scope by `.claude/contracts/rerun-scope.md`. Run the
    new failures of the full run and of `lastRun` (a later recheck or fix run) plus the tests related
    to those files, and record it with
    `--scope related`. Run the suite in full instead when the scope is `full`, when shared code,
    config, fixtures, a manifest or lockfile changed, when the runner cannot narrow, or when code
    changed and no test is selected. A recheck this run already made by these rules on this same
    tree (`changedSinceRun` is `[]`) is reused. A phase gate's or a fix's record is not such a
    recheck: it covered less, so `changedSinceRun` being `[]` alone proves nothing. Also run the
    suite in full when `lastRun` crashed or was killed (status `fail`, no failing test ids). Record
    every full run with `--scope full`.

  A new failure (`compare`), or a run with status `fail` and no failing test ids, means the record
  is red: the feature does not close. Treat it like the
  gate's refusal below (no close record, no PR). End `COMMAND STUCK` with `Reason:` naming the
  failing tests and `Next:` fix the named tests, commit, `/audit-build <trd>`. Under `--chained`,
  end `[STATUS: /audit-build] RETURN → STUCK: close refused: full suite red: <failing tests>` and
  no banner.

  Then run the waived-defect gate:
  `node .claude/lib/waived-defects.js gate --state-dir .trd-state/<feature> --stack "$(node .claude/lib/owner-rules.js path stack.md)" --closed-by audit`
  (the same step 0 as `/close-feature`'s close step, including filing Linear and Jira rows through
  their skills and `record-filed` before reading `ok`; the owner's 2026-11-12 rule plus the project's opt-in to
  `must-pass only` is the authority, so filing needs no `ship.md` step and no `autonomy.md`
  sentence). STATE lists each filed issue URL with its criterion. When its `ok` is false the
  feature does not close: write no close record (a re-audit removes an existing `closed.json`
  rather than rewriting it), open no PR, skip the chain-to-close steps below, and still write
  the records ref, the report and the round record as for any audit. End `COMMAND STUCK` with
  `Reason:` naming each row in `failed` (its criterion, from `summary`, and its `error`) and a
  `Next:` that names BOTH ways out on every refusal, whatever the tracker (GitHub, Linear or
  Jira) and whatever the error: fix the tracker (or `## Issue Tracker` in `stack.md`), **or**
  file each row's issue by hand (label `defect`) and run `record-filed` for it
  (`node .claude/lib/waived-defects.js record-filed --state-dir .trd-state/<feature> --ref <ref> --url <url>`;
  a row whose `url` is already in `failed` needs only `record-filed` with that URL); then
  `/audit-build docs/TRD/<feature>.md`, which runs the gate again. Never omit the by-hand
  `record-filed` way out because the tracker is GitHub. Never NEXT `/close-feature` here. When `ok` is true, perform `/close-feature`'s "The close step"
  (`.claude/commands/close-feature.md`) with `"closedBy": "audit"`, `"note": null` and
  `"audit": { "verdict": "<the VERDICT line>", "report": ".trd-state/<feature>/audit-build-report.md", "auditedCommit": "<the header's value>", "anchorCommit": <below> }`
  (`anchorCommit` goes inside `audit`, never at the top level: `custody.js` reads only
  `audit.anchorCommit`), except that its step 0 (the gate, which already ran above with `--closed-by audit`) and its step 4 (the records write) are skipped here: the one write below carries it. Then commit the TRD (if needed), publish, write the records and open the PR as
  `.claude/contracts/audit-build-finish.md` says (read it now, before anything else in that step), and print the run's single banner. Add every caveat `decide` returned, and anything
  the fix run did not finish, to the readout. A feature that is already closed (a re-audit)
  gets its `closed.json` rewritten with this run's audit fields.
  `anchorCommit` is the commit a later `/ship-build` starts its custody check from, so work this
  audit's own fix run committed is not re-proved. Set it to the full output of `git rev-parse HEAD`
  only when this round chained a fix run in step 3, its `[STATUS: /implement-trd] RETURN →` line
  is not `RETURN → STUCK`, and `decide` returned `close` true. Take the head only once the fix run
  is completely done: wait for its end-of-run review result (`implement-trd.md` §7.2) and for the
  `fix(<feature>): end-of-run review edits` commit it makes, because under `--chained` that review
  can still be running after the RETURN line. If the review's `[review-pending]` row for this fix
  run is still unresolved when the close is written, write `null`. Waiting may span turns:
  the review's completion re-invokes this session, and that re-entry continues this run (step 0's
  stale-wake check does not apply to it). In every other close (no fix run
  chained, a STUCK return) write `"anchorCommit": null`. `auditedCommit` stays the report header's
  value either way.

  **Under `--chained --defer-close` the close above is not performed, only recorded.** The full-suite
  check, the gate, the close step, the unsynced-boards check and the PR do not run. Once the fix run is completely
  done (the `anchorCommit` wait above), run `trd-hash`, append the deferred-close line
  (`closeDeferred: true`, with a `close` object) through `record`, and carry on to the TRD commit,
  the publish and the one records write (`.claude/contracts/audit-build-finish.md`: read it now, before
  anything else in that step). "Caller-only modes" (`.claude/contracts/audit-build-chained.md` and
  `.claude/contracts/audit-build-defer-close.md`) gives the line and the RETURN.
- `reaudit` true: the feature stays open and NEXT is `/audit-build` (the next round passes
  `previous` and `trdHash`, as "On a re-audit" in `.claude/contracts/audit-build-reaudit.md` says). The report is written to the records ref (`.claude/contracts/audit-build-finish.md`); no close record, no PR.
- `capReached` true: **the feature stays open. It never closes with a caveat while a defect is
  open.** The defects still went to the fix run (step 3), but they are not re-audited. The report goes to
  the records ref (`.claude/contracts/audit-build-finish.md`); no close record, no PR. The readout names each open defect, and NEXT is the owner's
  call, not another audit: `/close-feature docs/TRD/<feature>.md` once satisfied. Never NEXT
  `/audit-build` here.
- Neither (uncovered items, or `do not proceed` with no defects — any test gaps are still
  chained): the feature stays open;
  say so in STATE, and NEXT is the design work the readout names.

