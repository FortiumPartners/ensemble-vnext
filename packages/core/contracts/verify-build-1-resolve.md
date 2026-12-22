## Steps

### 1. Resolve the TRD and feature

Explicit path argument wins; otherwise `.trd-state/current.json`'s `trd`. The feature slug is
the TRD basename. No branch derivation — you are verifying what is on disk now.

**A sweep file is accepted in place of a TRD** — a path ending `.sweep.md` (`docs/plan/<slug>.sweep.md`,
written by `/plan` from a spec). Then the feature is `<slug>-sweep` (so its state directory is
never the core feature's, and a stale `success-definition.md` there cannot be reused), `cap` is
`1`, `prd_path` is the sweep file's path, and the fix loop is skipped (see "A sweep file" in
step 3a in `.claude/contracts/verify-build-3-derive.md` and the Readout in `.claude/contracts/verify-build-readout.md`). `<slug>` is the file's name before `.sweep.md`.

**`--chained` on a sweep file, or on a TRD with `--criteria`, turns the run into one step of
its caller's run** (see "`--chained`", `.claude/contracts/verify-build-chained.md`); those are the only inputs it changes anything for.

**`--criteria <ids>` on a TRD runs a subset** (see "`--criteria`", `.claude/contracts/verify-build-criteria.md`). It is meaningless on a
sweep file (a sweep has no criteria to name, so nothing re-runs): ignore it there.

### 1a. Choose the rerun scope, and continue a restarted run

Read `.claude/contracts/rerun-scope.md` (`rerun-scope`) before the run starts anything. It applies
whenever `.trd-state/<feature>/verification-state.json` or a report from an earlier run exists;
a first run on a feature with neither has nothing to scope and skips this step.

1. **A restarted session continues, it does not start over.** A plain `/verify-build` that finds
   a state file whose `outcome` is `null` is the run that stopped mid-loop: treat it as
   `--resume` (the `--resume` section of `.claude/contracts/verify-build-fix-flags.md`), so the `met` entries carry forward and only the
   open criteria are walked. Say so in DECISIONS. Only a state file with an outcome (or none)
   starts a fresh loop.
2. **Otherwise read the change and choose.** Anchor and "related" are the contract's row for
   `/verify-build`: `node .claude/lib/rerun-scope.js changed --anchor <anchor>`, then choose
   `none`, `targeted` or `full`. `none`: run nothing and say the earlier report stands.
   `targeted`: carry the earlier `met` entries forward as `--resume` does and walk the open
   criteria and those the changed files can reach. `full`: walk every criterion, as before.
3. **Unsure?** Ask once, with your default scope, when interactive; under `--chained` stop
   with `COMMAND STUCK` carrying the question and the default (the contract's "When you are
   unsure").
4. **Record it.** DECISIONS carries the contract's one-line `Rerun scope:` statement.

### 1b. Check the run limit

A feature gets a limited number of counted verification runs (`ensemble.verificationRunLimit`,
default 2; cap-verification-runs-per-feature D4, D7). Ask as soon as the scope is known to be
`targeted` or `full` (a scope question in step 1a can still come first), before step 2 spends an
environment check on a run that would be refused. This step runs even on a first `/verify-build`
of a feature whose `implement.json` already lists runs, so it is its own step, not a part of 1a:

```bash
node .claude/lib/verification-runs.js check --state-dir .trd-state/<feature>
```

It prints `{"count","limit","allowed","continuing","runs"}`. Skipped entirely, because these are
**not counted**:

- rerun scope `none` is not counted (nothing runs; the earlier report stands, so there is nothing to refuse);
- a sweep file (feature `<slug>-sweep`) is not counted;
- `--criteria` is not counted (a custody re-proof, its one retry included, is never a counted run).

A sweep file or a `--criteria` run skips this count and goes straight on to Step 2: read
`.claude/contracts/verify-build-2-preflight-inputs.md` now, before anything else in that step.

**A resume of an interrupted run (`outcome: null`)** (step 1a.1's automatic resume, or `--resume`
on a state file whose `outcome` is `null`) is not a new run: `check` passes it as `"continuing":
true`, `allowed: true`. A `--resume` of a state file that has an outcome starts a fresh run
(the `--resume` section), so it is checked and counted like a plain run. `--chained` on a TRD
alone is ignored (the run is ordinary), so that run is counted too.

`allowed: true`: copy the printed `runs` into `state.functional_verification.runs` and go on to
Step 2: read `.claude/contracts/verify-build-2-preflight-inputs.md` now, before anything else in that step
(when the fix loop runs, `.claude/contracts/verify-build-fix-loop.md` first, for its step 0). Exit code 2 means `ensemble.verificationRunLimit` is invalid: end `COMMAND STUCK:
/verify-build` with the printed `error` as the Reason. `allowed: false` is a refusal (D8): the
feature has already had `limit` runs, and nothing is dispatched. Then, in order:

1. `node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>` (a fresh worktree needs
   the records restored so the request is complete; `failed` is one ISSUES line).
2. `node .claude/lib/verification-runs.js request --state-dir .trd-state/<feature> --command /verify-build`
   writes `.trd-state/<feature>/ruling-request.md`, everything still open and the three outcomes
   (ship, fix, drop) the product PM can rule.
3. Record and publish it as the "Artifact link" section says (kind `ruling-request`), then the one
   records-ref write.
4. End the run, writing no `verification-plan.md` and building nothing:

```
═══ COMMAND STUCK: /verify-build ═══
Reason: verification run limit reached (<n> of <limit> runs)
Next:   rule on .trd-state/<feature>/ruling-request.md (<link, when published>)
```

   Then, on the same turn, `.claude/hooks/notify-complete.sh "verify-build" "stuck" "verification run limit reached"`
   (it closes the command's run record, as on every other STUCK ending).

