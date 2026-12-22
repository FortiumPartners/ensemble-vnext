## Step 8: Functional Verification (skipped only by `--no-verify`)

```
  FUNCTIONAL VERIFICATION (Step 8, D1): one dispatch, not a loop. After Step 7.3's
  audit, resolve the definition from disk (never wait, never derive inline) and make
  a single Workflow(verify-functional, {...}) call; render its outcome into Step 9's
  banner. Only when `--no-verify` is set is this step skipped entirely.
```

**Runs by default (VCON O6, supersedes D11's opt-in default). Skipped only when `--no-verify`
is set** — skip this step entirely; Step 9's banner reads `not run (--no-verify set)`
(functional-verification TRD §3.7, AC-6, default superseded), so continue to Step 9: read `.claude/contracts/implement-trd-9-completion.md` now, before anything else in that step.

This step is **one dispatch, not a loop** (D1, G2, FR-2). It contains exactly one `Workflow(`
call. Everything that iterates, judges, or decides what to do next belongs to
`verify-functional.js` (FV-B002) — this step never reasons about `decideNext`'s branches in
prose, reads the TRD only at §8.1b, for its `## Verification Artifacts` section; never
mutates it; never calls `Agent(` directly. Its whole job is resolving inputs from disk and
rendering what the workflow returns.

**The loop is not substitutable.** A scripted check, a Playwright script or the project's unit
tests never stand in for this step's `Workflow` call, however well they pass: they are not the
verification loop and write none of its records. Step 8 ends without that call only through its
listed exits — `--no-verify`, the run-limit ruling request, and §8.1's and §8.1a's `not run`
exits, each recorded through `record-not-run` — and Step 9 closes only on what those records
say.

**§8.1 to §8.4 are in `.claude/contracts/implement-trd-8-verify.md`: read it now, before anything else in this step, unless `--no-verify` or `--chained`.** The run-limit check below waits for that Read.

**Then the run-limit check, before §8.1 reads `prd_resolved`** (cap-verification-runs-per-feature
D7). Skipped under `--chained`. Run it here even when §3.6 ran it: §3.6 skipped the derive pass on
a refusal, so §8.1 would find `prd_resolved: true` and no definition and misreport it as
`not run: no definition produced` — and in-context memory of the refusal does not survive to this
step:

```bash
node .claude/lib/verification-runs.js check --state-dir .trd-state/<feature>
```

Copy the printed `runs` into `state.functional_verification.runs`. On `allowed: false` the
outcome is `not run: verification run limit reached`: skip §8.1 to §8.4 entirely (no `Workflow`
call, no `start`), write no `verification-report.md` (an earlier run's report stays as it is),
render the ruling request with `node .claude/lib/verification-runs.js request --state-dir
.trd-state/<feature> --command /implement-trd`, record the outcome as `not-run-run-limit` for
Step 9 and continue to Step 9: read `.claude/contracts/implement-trd-9-completion.md` now, before anything else in that step. `continuing: true` (an interrupted run resumed, which is not a new
run) is `allowed: true`: carry on. Exit code 2 is the same STUCK as in §3.6.

**Running order (§8.1 to §8.4, in `.claude/contracts/implement-trd-8-verify.md`): §8.1 (or §8.2 on the `--resume` path) → §8.1b → §8.1a → §8.3 → §8.4.** The
numbering is not the running order and stays as it is because other documents cite it; lanes
(§8.1a) come last because they need every criterion, check criteria included.

