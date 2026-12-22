### The fix loop (default when a plan exists; verification-fix-loop TRD §3.6, D1, D8–D11, D13)

Owns an outer loop of build-then-verify rounds wrapped around the steps above (D1) — it builds
by chaining `/implement-trd`, never by dispatching an implementer itself (see "Why this exists
separately", above). The plan path defaults to `.trd-state/<feature>/verification-plan.md`
when that file exists; `--fix <plan-path>` names a different one explicitly.

0. **Steps 1–3c run exactly as above (`.claude/contracts/verify-build-1-resolve.md`, `.claude/contracts/verify-build-2-preflight-inputs.md`, `.claude/contracts/verify-build-3-derive.md`, `.claude/contracts/verify-build-3-checks-lanes.md`), with three additions when a plan is present.** Write its
   `## Owner rulings` table, verbatim under a `## Owner rulings (verification-plan.md)` heading, to
   `owner-rulings.md` beside the state file and pass it as `rulingsPath` (`""` when the plan has no
   rows), so Exercise and Debug apply them; the Judge never receives them. Union its `## Extra checks` table into step 3b's
   selection (above). Read the stop rule with `readStopRule(planText)`
   (`.claude/lib/functional-verification.js`) rather than the model re-deriving it from prose
   (D6, D7) — a plan whose stop rule is missing or unreadable runs as if there were no plan
   (one round), and ISSUES says so. **Either way
   the run is bounded, and the readout names the rule it applied**: ISSUES carries
   "no readable stop rule in `<plan path>` (`<readStopRule's first error>`) — applied the
   default, `max-rounds: 1` (one round)", and STATE's round count reads against that `1`.
   The owner's fix is a `## Stop rule` section, written at the next bridge. Initialise
   `implement.json`'s `functional_verification.fix = { plan, stopRule, rounds: [], stopped:
   false }` (D9). Then go on to Step 2: read `.claude/contracts/verify-build-2-preflight-inputs.md` now,
   before anything else in that step; item 1 follows Step 3c.

1. **Round 0.** With a plan: record each `## Blockers` row as a discovery
   (`kind: 'gap', foundBy: 'verify-build --fix', blocksFeature: true, ref: 'plan:<id>'`,
   `after` from its `After` column as `plan:<id>` refs, `—` meaning none — §3.2), passing the
   plan's `**Written**` timestamp as `record()`'s `nowIso` so a re-run of `--fix` on the same
   plan never re-promotes a blocker. Without `blocksFeature: true` nothing promotes and the
   chained build has nothing to build. Then chain
   `Skill({ skill: "implement-trd", args: "<trd> --reconcile --chained [--publish]" })` to build them, then
   verify (step 4, below, with its synthesised `resume`). (There is no "no plan" case inside
   this loop any more — a run with no plan, and no `--fix`, never enters it; see the no-plan
   branch under the `--fix [plan-path]` and `--resume` section.)

2. **Round k ≥ 1 — record.** From the latest `verification-state.json`: for each criterion now
   `met` that carries an earlier ref'd discovery row, record a `met` row for that same `ref`
   (retiring the earlier failure, promoting nothing new). A criterion is **buildable** when the
   criterion's `kind` in the state file reads `kind: 'build-defect'` (D14; this is the entry's `kind`, not
   a discovery field such as `kind: 'gap'`). Where `kind` is absent (a state file from before
   kinds) the cause decides: `judged-failed` or `not-built` is buildable. A non-null
   `kindOf(cause)` outranks a disagreeing stored `kind` (D20); where `kindOf(cause)` is null the
   stored kind stands. Every other kind is re-verified next round and never built. An entry carrying `awaiting` (its cause was
   closed through the cause's representative and it has not been re-checked yet; D21) is
   `kind: 'build-defect'` but is not buildable: it records no failing row, is not in the active
   slice, and is walked again next round like any criterion that is not `met`, because a member
   of a fixed cause is probably fixed and a build task would rebuild a fixed thing. For each
   criterion still open and buildable which no `## Accepted as not verifiable` ruling in the plan
   covers: record a failing row (`kind: 'gap', foundBy: 'verify-build --fix', blocksFeature:
   true, status: 'not_met' | 'unbuilt', ref: '<criterion id>', evidence: '<cause>: <reason>'`
   — §3.2), but only for criteria in the plan's **active slice** — the
   first `## Slices` row, in order, that still has an open buildable criterion (D11). Slicing
   limits what is BUILT this round, never what is VERIFIED: step 4 below still walks every
   open criterion regardless of slice, so a regression outside the active slice is still seen.
   **Never recorded as a failing row, in any round:** every id in the latest state's `nonBlocking`
   (the blocking policy passed it as a follow-up; it is never recorded as a failing row nor counted
   in `buildable` or `buildableOpen`, or a later round's `blocksFeature: true` row would supersede
   the follow-up and get the failure built anyway), a `not_verifiable` criterion (its kind, `not-checkable-here`, or on an older
   state its causes `environment-unreachable` and `capability-absent`, is never promoted — D4), and the run's
   outcome itself, `insufficient-coverage` and `must-pass-unproven` included, and `setup-failure` too. A coverage shortfall is made of criteria
   nobody could check, not of code that failed; no build task can raise it, so it is reported
   in the readout and never turned into one. The same holds for `must-pass-unproven`: the
   unproven must-pass criteria are already open criteria, recorded here by their own cause when
   buildable; the outcome itself is never a row.
   Record any `verification.md` need found this round as an ordinary discovery (D13):
   `kind: 'gap', blocksFeature: false, file: '.claude/rules/verification.md'`, summary naming
   the change — this command never edits that file itself (O6, NG7). **If nothing was recorded
   this round, skip to step 6.**

3. **Round k ≥ 1 — build.** Chain `Skill({ skill: "implement-trd", args: "<trd> --reconcile
   --chained [--publish]" })` **exactly once per round** — ONE fix batch covering every row step 2
   recorded, never one build per criterion. On `RETURN → chained by /verify-build: <n> of <m> tasks built…`,
   continue to step 4. On `RETURN → STUCK: <reason>`, first run `node .claude/lib/verification-runs.js finish
   --state-dir .trd-state/<feature> --outcome <the latest verification-state.json outcome>` (a STUCK run
   still counted; the library's `abandoned` handling covers a lost finish), then end the whole run now with `═══ COMMAND
   STUCK: /verify-build ═══` — under `--chained` the caller owns the run's only terminator, and
   a build that cannot proceed leaves nothing for another round to verify.

4. **Verify.** Step 4's dispatch (`.claude/contracts/verify-build-4-dispatch.md`), unchanged, with `resume` synthesised instead of read
   from disk (D8): `{ iteration: 0, criteria: <the latest state file's entries with status
   'met', plus those whose `kind` is `not-checkable-here`>, gapsClosed: [] }`, dropping any criterion carrying an owner comment first — the same
   filter `/implement-trd` §8.2 (`.claude/contracts/implement-trd-8-verify.md`) already applies on its own `--resume` path. The
   `not-checkable-here` entries are passed unfiltered: the workflow alone applies the digest, so
   one whose recorded `verificationDigest` no longer matches `verification.md` is walked again. `iteration: 0`
   gives this round its own inner cap; passing the real state file as `resume` instead would
   read as an already-exhausted budget and return `stuck` at once. Because those `met` entries
   arrive as settled, **this round re-verifies only criteria still open**: a criterion already
   `met` is carried forward with its original `provenAt` and is not exercised again. Publish the report and each
   selected check's page as the resolver answers (`artifacts.js publish --kind verification-report`, and per skill
   `--kind <skill>`; on `publish: off` make no call) to their stored URLs (read with `artifacts.js get`; the "Artifact link" section,
   below — the same mechanism, run again each round, not a second one), then read comments on
   each published check page (§8.1b step 5, `.claude/contracts/implement-trd-8-verify.md`) so the next round's step 3b selection carries them
   and this step's filter un-settles any criterion they comment on.

5. **Close the round.** Append `{ round, tasksPromoted, criteriaClosed, criteriaOpen, buildable }` to
   `functional_verification.fix.rounds` (D9) and emit `[STATUS: /verify-build] PHASE
   <k>/<maxRounds> COMPLETE → <closed> closed, <open> open`. Then run `node
   .claude/lib/functional-verification.js decide-fix-round --file <payload>` (§3.5) with this
   round's `round`, `maxRounds` and `closedBelow` (from the stop rule read at step 0),
   `closedThisRound` and `buildableOpen` (from this round's own counts); `awaiting` entries are not counted in `buildable` or `buildableOpen`, so
   a round whose only open criteria are awaiting ones reads as nothing left to build. `action: 'continue'`
   returns to step 2 for round k+1. `action: 'stop'` — for any reason, including "nothing left
   to build" — falls through to step 6, and sets `functional_verification.fix.stopped = true`.

6. **Render and close.** Before the readout, run `node .claude/lib/verification-runs.js finish
   --state-dir .trd-state/<feature> --outcome <the final outcome>` (Step 5's "Finish the counted run",
   `.claude/contracts/verify-build-5-report.md`);
   when it prints `rulingDue`, NEXT below names the ruling request in place of `/refine-verification`.
   Build the `## Fix run` section with `node
   .claude/lib/functional-verification.js render-fix-summary` (D10) and append it to
   `verification-report.md`, republish it under the same stored URL when `artifacts.js publish --kind verification-report` answers `publish: on` (the "Artifact link" section, below). Its `criteria` input is
   **every criterion not `met`** in the latest state file, each with a non-empty `stopReason`
   composed from the first of these that applies: `setup failure: <problem>` (this round's
   verify outcome was `setup-failure` and the criterion is still open; `<problem>` is the
   workflow's `setup.problems` entry for its environment, with its fix; D12 — no other branch
   exists for a setup failure, and steps 4 and 5 run as for any outcome); `awaiting re-check: its cause was fixed through <representative>`
   (an entry carrying `awaiting`; the representative id is not on the entry, read it from the state file's
   top-level `causes`, the cause whose `members` include the criterion; D16, D21); `not checkable
   here: <reason>` (kind `not-checkable-here`; D25 checks this before the next form);
   `evidence gap — definition problem: <reason>` (kind `evidence-gap` with `settled:
   'definition-problem'`; checked before any cause-based form); `not verifiable
   here: <the Judge's reason>` (status `not_verifiable`, the fallback for a state without
   `kind`); `accepted as not verifiable: <the plan's ruling>`; `not buildable
   by cause: <cause in words> — re-verified each round, never built` (a cause other than
   `judged-failed`/`not-built`, the fallback for a state without `kind`); `outside the active slice`; `stop rule reached: <decide-fix-round's
   reason>`. The renderer prints `no stop reason recorded` for a blank one so an omission is
   visible, but a blank one is a defect in this step, never an acceptable row. Emit the readout: read
   `.claude/contracts/verify-build-readout.md` now, before anything else in the Readout. STATE
   carries the Diagnosis counts (in the Readout, unchanged); ISSUES names each `verification.md` need
   recorded at step 2, "the owner, at the next bridge" (D13); NEXT follows O4, in the Readout
   (and the Readout's `rulingDue` branch replaces it at the run limit):
   `/refine-verification`, then `/verify-build`, when the outcome is anything but `satisfied`
   (`stalled`, `stuck`, `unbuilt`, `insufficient-coverage` or `must-pass-unproven`) or anything
   buildable or blocked remains or any criterion carries `settled: 'definition-problem'`
   (D24; ISSUES names each), otherwise the held-back close of O4 (`pending-close`, then
   `--chained --close-deferred`, with its explicit-`--no-fix` and `--resume` rules and its
   NEXT by RETURN; never with `--verified` here, because step 4 carries every `met` verdict
   forward from an earlier round, so the run did not walk every criterion afresh); a `setup-failure` outcome is the
   exception and routes to the fix then `/verify-build` (above) — keyed to the outcome, so a
   `must-pass-unproven` run with nothing buildable still routes to `/refine-verification`. Exactly **one** `═══
   COMMAND COMPLETE: /verify-build ═══` banner for the whole run — never one per round —
   `notify-complete.sh`, and a `PushNotification` (`command-completion.md` Path A for
   long-running commands).

---

