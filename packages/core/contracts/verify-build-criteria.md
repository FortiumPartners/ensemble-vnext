## `--criteria <ids>`

**For callers (`/ship-build`'s re-verification), written `--criteria <ids> --no-fix --chained`.**
Re-verifies only the named criteria of an already-built TRD (D13). The feature's own records
belong to its full run, so a subset must never overwrite them. Under it:

- **Strip the flag and its value** before the path is read (Step 1).
- **Its own paths**: `statePath`, `reportPath`, `evidenceDir` and `pagesDir` are all under
  `.trd-state/<feature>/reverify/` (`verification-state.json`, `verification-report.md`,
  `evidence`, `verification-artifacts`). The feature's own `verification-state.json` and
  `verification-report.md` are not touched.
- **`cap: 1`**: one iteration, so the loop never reaches its in-place Debug stage; a Debug pass
  would edit code outside the recorded path. `--no-fix` is implied: skip the fix loop. The one
  retry below is not a second iteration of the loop.
- **Rulings stand**: if `.trd-state/<feature>/verification-plan.md` exists, write its
  `## Owner rulings` and `## Accepted as not verifiable` tables, verbatim under a
  `## Owner rulings (verification-plan.md)` heading, to `owner-rulings.md` in `.trd-state/<feature>/reverify/` and pass that path as `rulingsPath` (`""` when the plan has no rows), whatever the plan's `**Written**`
  timestamp: a ruling stands until superseded. Only the rulings are read; the plan's fixes and
  stop rule are ignored and the run still builds nothing.
- **Only the named criteria**: read the feature's `success-definition.md` (present, as for any
  run), then filter `criteria` to the named ids. Restrict `mustPassIds`, `evidenceOnlyIds` and `coreMustPassIds` to them, call `off-host-proofs` with `--ids <the named ids>`,
  `mustPassUncovered: []`, `preclassified: []` (D25: a subset is not the whole definition; D12
  throws on an id outside `criteria`), `coverageFloor: null` (no coverage floor).
- **One retry, no Debug**: a re-proof can fail on a flaky first look, so it gets at most once
  more chance, for only the criteria that were not met. After the first dispatch, run
  `node .claude/lib/functional-verification.js reproof-retry-set .trd-state/<feature>/reverify/verification-state.json`.
  An empty `retry` list means no retry: report as today. Otherwise remove
  `.trd-state/<feature>/reverify/retry/` left by any earlier re-proof, then dispatch the
  `verify-functional` workflow once more, with the same 35 fields except: `criteria` is the
  retry set, `mustPassIds`, `evidenceOnlyIds` and `coreMustPassIds` are restricted to it, `offHostProofs` is recomputed with `--ids <retry set>`, `resume: null`, `preclassified: []`, `statePath`, `reportPath`,
  `evidenceDir` and `pagesDir` all sit under `.trd-state/<feature>/reverify/retry/`, and
  `since` recomputed as the later of the HEAD commit time and the retry's own start. `cap` stays
  `1` and `--no-fix` holds: no Debug pass, no code edit and no build. Then run
  `node .claude/lib/functional-verification.js merge-reproof-retry --first .trd-state/<feature>/reverify/verification-state.json --second .trd-state/<feature>/reverify/retry/verification-state.json`.
  It writes the merged state back to the first path: each retried criterion takes its second
  result and is marked `retried: true`, and the outcome is `satisfied` only when every criterion
  is met, else the retry's. The `RETURN` line uses the merged `outcome`, `met` and `total` it
  prints, over the whole named subset. `reverify/verification-report.md` stays the first run's
  report and `reverify/retry/verification-report.md` is the retry's; the merged state file is
  the record. No second retry.
- **No check-skill rows** (skip step 3b), **no full deploy** (`fullRunCommand: ""`), **no
  publish** and **no `artifacts.js record`**: skip the Artifact link section entirely.
- **An unknown id fails loudly**: if any named id is not a criterion of the definition, run
  nothing and end on `[STATUS: /verify-build] RETURN → not run: unknown criterion <id>`.
- **`--chained --criteria` ends on the existing `RETURN` line** from "`--chained`", with no
  banner and no `notify-complete.sh`.

