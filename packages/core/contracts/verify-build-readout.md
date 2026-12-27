## Readout

**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session. Any
section may be "none". No section for what was dispatched or which stages ran: that is in the
transcript and does not change what the owner does next.

**NEXT follows one rule, stated once here (O4): outcome `satisfied` with no criterion carrying
`settled: 'definition-problem'` → the held-back close (below), except that
a `satisfied` run with any criterion carrying `settled: 'definition-problem'` (D24) →
`/refine-verification`, then `/verify-build`, and ISSUES names each such criterion (in words,
with its reason) with the owner as the one who acts. Outcome
`setup-failure` is the one exception (D11): the environment, not the code, is broken, and
`/refine-verification` writes a build plan with nothing to build, so NEXT is (1) the fix for
each problem, as plain text, (2) `/verify-build`. Any other outcome (`stalled`, `stuck`,
`unbuilt`, `insufficient-coverage`, `must-pass-unproven`) → `/refine-verification`,
then `/verify-build`. The report's Next line says the same; it is written before the close, so it describes both
branches of the close below, and the readout and the report never disagree on what comes next — except at the run limit: when `finish` printed `rulingDue: true`
the report's line is superseded by the ruling request, and `finish` rewrites it to say so.** NEXT lists those commands as numbered steps in the order to
take them, one fenced block per slash command, never a shell command. A step that must come
first and is not a slash command (a merge, a deploy) leads as plain text, not a block.

**Build-identity lines.** Each `result.setup.issues` line (for example `build identity not checkable: <env> (<url>) declares no identity command`) is one ISSUES line, verbatim; passes made stale by a changed build identity (`result.setup.staleExercises`) are named in the report.

**`rulingDue: true` replaces `/refine-verification` (D13).** When `finish` printed `rulingDue: true`
(the feature has now had as many counted runs as the limit allows and this one was not clean,
`setup-failure` included), NEXT is (1) the product PM rules on `.trd-state/<feature>/ruling-request.md`
(with its link), whose three outcomes each name their own steps, and nothing else: no
`/refine-verification`, no further `/verify-build`. For `setup-failure` the request lists the
environment problems and fixes. ISSUES says the run limit was reached, in words.

**The held-back close (D11).** This is the one place, with the fix loop's step 6, that a
`satisfied` run with no `definition-problem` criterion can close the feature; nowhere else does
this command close anything. The audit now runs before verification, so a feature built by
`/implement-trd` already holds a passing audit with its close held back. After the report is
written and before the readout, read `audit.runId` from `.trd-state/<feature>/implement.json` and run

```
node .claude/lib/audit-rounds.js pending-close '{"stateDir":".trd-state/<feature>","runId":"<audit.runId>"}'
```

A missing `audit.runId`, or a `pending` of null, is no pending close; an `error` is also no pending
close, plus one ISSUES line naming the ledger and the error. With a pending close, call
`Skill({ skill: "audit-build", args: "<trd> --chained --close-deferred --verified" })`
(`--verified` only when this run walked every criterion afresh, so it just proved every commit up to the head; a `--resume` or targeted run carried `met` verdicts forward from an earlier loop whose evidence may predate later commits, so it calls without `--verified` and `/ship-build`'s custody check re-proves what it did not see), then NEXT follows its one
`[STATUS: /audit-build] RETURN →` line. Print its one RETURN line as text, as at implement-trd §7.3, then branch on it: (§7.3 is in `.claude/contracts/implement-trd-7-review-audit.md`)

- `closed; PR …`: the feature is closed. NEXT is shipping: `/ship-build`, the PR in words and
  the unsynced-board steps printed above the RETURN line.
- `stale: the TRD changed since the audit`: NEXT is `/audit-build <trd>`, with one STATE line
  saying the TRD changed since the audit passed (a fix round promoted rows into it), so the
  audit no longer covers it, and that `/verify-build` closes directly only when its fix loop
  built nothing.
- `nothing to close`: NEXT is shipping when `closed.json` exists, else `/audit-build <trd>`.
- `STUCK: close refused: <rows>`: end the run `COMMAND STUCK` with the `Reason:` and `Next:`
  wording `/audit-build` step 4 (`.claude/contracts/audit-build-4-close.md`) gives a refused close (both ways out, then
  `/audit-build <trd>`). When the text is `full suite red: <tests>` instead, `Reason:` names those
  tests and `Next:` is: fix the named tests, commit, `/audit-build <trd>`. Any other `STUCK: <why>`: `COMMAND STUCK` naming it, `Next:`
  `/audit-build <trd>`. The one records write (Output discipline) still runs first, before the
  banner, on this path too.

With no pending close (D20), NEXT is shipping when `closed.json` exists, else `/audit-build <trd>`:
no usable audit pass is on record (no audit, one that did not pass, or one that stopped short).

Which runs may close: an explicit `--no-fix` run never closes (it asked for a report only, and
closing opens a PR), so with a pending close its NEXT is plain `/verify-build`. A `--resume` run
implies `--no-fix` but may complete the close, since it only finishes an interrupted check. A run
under `--chained` or `--criteria`, and a sweep file, are unchanged: no close is attempted.

**When the outcome is `stalled`, `stuck`, `unbuilt`, `insufficient-coverage` or `must-pass-unproven` — never `setup-failure`,
whose report carries no Diagnosis line** (D3, D15;
verification-fix-loop TRD §3.1): STATE carries a Diagnosis line, counted over `criteria`'s
non-`met` entries and leads with counts by kind, then the cause counts, matching how
`renderReport` words them for the report: kinds first ("2 build defects, 1 evidence gap, 1 not
checkable here"), then causes descending by count, in words, cause-less entries as
"unrecorded". Read a criterion's kind from a non-null `kindOf(cause)` when the stored `kind`
disagrees with it (D20); where `kindOf(cause)` is null the stored kind stands, and a `not_met`
entry with neither is a build defect. A state with no `kind` anywhere keeps the cause-only
line. Never re-derive the verdict here; this is a count, not a second judgement. NEXT's explaining line is `renderReport`'s own exact wording
per O4, above: "refine the plan with `/refine-verification` (add `--auto` to let an agent
answer), then run `/verify-build`" — followed by `/refine-verification` and `/verify-build`,
each in its own fenced block, in that order; never both commands inline as the only NEXT.

**DECISIONS for a refused waiver.** When 3c's `read-blocking-policy` returned `waiverRefused`: "verification.md declares a must-pass-only blocking policy, but it was not applied: {waiverRefused}. Every failure blocks."

**STATE for non-blocking failures.** STATE carries the "Not blocking" line from step 5 whenever
the result's `nonBlocking` is non-empty.

**STATE and ISSUES for must-pass (D15, D17).** STATE carries the line from step 5 ("Must pass:
none declared in the TRD's Objectives", or "Must pass: {k} of {n} proven" with each unproven one
in plain words), and the Diagnosis line above counts for `must-pass-unproven` too, because
`renderReport` prints one for it. ISSUES names each uncovered objective ("the TRD marks '{text}'
({id}) as must-pass but the definition has no criterion for it — add the source it needs or remove
the mark; you decide"), each `Must pass` cell in the Objectives table that is neither `yes` nor
`no` (read as must-pass; write `yes` or `no`), and each `unknown` mark `must-pass-coverage`
returned. ISSUES also has one line per untestable note: "'{objective text}' ({id}) has no
criterion, untestable: {why}". For a must-pass objective, add "it is must-pass, so it blocks `satisfied`"; that line
replaces its "no criterion" line above.

**A sweep file's NEXT replaces the rule above.** Its explaining line is `renderReport`'s own
exact wording, and its steps are the same, as literal commands with the sweep file's path.
Resolve the core TRD first, from the sweep file's `**Core TRD**:` line:

```
node .claude/lib/spec-scope.js source --file <sweep file>      # → {spec, section, coreTrd}
```

- outcome `satisfied` → "commit the swept fixes, then build the core TRD named on the sweep
  file's `**Core TRD**:` line". Step 1 is the commit, as plain text (`/sweep` never commits,
  and `/implement-trd` needs a clean tree); step 2 is `/implement-trd <coreTrd>` with the path
  `source` returned, in its own fenced block. **When `coreTrd` is `none`, drop the
  `/implement-trd` step**: the commit is the last step.
- `setup-failure` → "fix the environment named above, then `/verify-build <sweep file>`" (D11).
  Step 1 is the fix, as plain text; step 2 is `/verify-build <sweep file>` in its own fenced
  block. Never `/sweep`: the swept fixes were not judged.
- any other outcome → "re-run `/sweep <sweep file>` for the failed criteria, then
  `/verify-build <sweep file>`". Step 1 is `/sweep <sweep file>`, step 2 is
  `/verify-build <sweep file>`, each in its own fenced block, `<sweep file>` being the path
  this run was given (e.g. `/sweep docs/plan/<slug>.sweep.md`).

Never `/refine-verification` or `/audit-build`.

