### 3.1b Mirror the TRD to beads (only with `ensemble.beads` on)

**The mode switch is `beads.js`'s, never this command's.** `ensemble.beads` is read by
`node .claude/lib/beads.js` and nowhere else. With `ensemble.beads` off (the shipped default),
`scaffold` prints `{"enabled":false}` and spawns nothing: every beads step in this command (this
step, the claim line in 3.5, the save and `settle` or `phase` calls in 4.4, the `.beads` exclusion
in 5.1, the `phase` call in 5.2, `close-epic` in Step 9, and the beads ISSUES lines in the readout)
is skipped, no `br` call is made, and nothing is written. A run with the mode off reads exactly as
it did before this step existed. Beads mode needs the `br` CLI, version 0.6.0, installed with
`cargo install beads_rust --version 0.6.0 --locked`; a missing or wrong-version `br` is reported
by `scaffold`'s `versionError` line, which names that same command.

Run it once per start, straight after 3.1 parses and before 3.6 dispatches anything, on **every**
start: a fresh run (`implement.json` is only the start file from Step 1.0, every task `pending`, so
the catch-up has nothing to read and only creates the beads), `--resume`, `--continue`, `--reconcile`, `--no-verify`, `--resume
--verify` (it still runs: Step 3.1 is not skipped there, only 3.6 through Step 7 are) and the
nested `--reconcile --chained` run `/audit-build` starts.

```bash
node .claude/lib/beads.js scaffold --trd <trd> --state-dir .trd-state/<feature>
```

It prints one JSON line. Keep its `startedAt` (the time `scaffold` began) for the readout: that is
where the readout's `--since` comes from, not `state.run_started_at`, which only 3.6 sets and
`--no-verify` skips. Then branch:

- `enabled: false`: nothing more in this step, and no beads step anywhere else applies.
- `versionError` present: end the run `COMMAND STUCK` with that line as `Reason:` (it names the
  install command), before Step 3.6 dispatches anything. Under `--chained` (§3.7) emit
  `[STATUS: /implement-trd] RETURN → STUCK: <line>` with no banner; §9.1's records write still runs
  first. This is the one beads condition that stops a run; every later failure is information.
- `noFeature: true`: one ISSUES line, "beads mirror skipped: `.trd-state/current.json` names no
  feature", and no further beads call this run (every later beads step is skipped as if the mode
  were off).
- `failures` above 0 (or `ok: false`): carry the count to the readout; the build goes on.

A beads call that fails is "one ISSUES line and never blocks", like the Sunstone calls in 5.1 and
Step 9.

