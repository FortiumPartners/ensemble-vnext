# Sunstone conformance fixtures

Output files written by Sunstone Partners' own code, kept so tests can check that this
project's writers produce the same shapes.

- Source: https://github.com/Sunstone-Partners/ensemble (Apache-2.0)
- Commit: `c9a147fedb5b1ec25a51e6e3b29930bc99f701ac`
- Captured 2026-12-02 by running Sunstone's code (a read-only clone; it was never modified).
- Provenance: Apache-2.0, Copyright 2026 Sunstone Partners. `LICENSE` is the licence text and
  `NOTICE` is Sunstone's notice; the root `NOTICE` of this repository also attributes them.

This directory is a copy of `docs/plans/sunstone-metrics/samples/`. This copy is the one tests read.

In the recipes, `<sunstone>` is a clone of Sunstone-Partners/ensemble at the commit above,
`<tmp>` is a throwaway directory, and paths without a prefix are relative to this directory.
The files describing each format are in `docs/plans/sunstone-metrics/formats/`.

## Contents and capture recipes

### `conformance-samples/` (usage telemetry, lifecycle events, trace, stats)

`usage.jsonl`, `ensemble-stats-inventory.{json,txt}`, `lifecycle-events.jsonl`,
`trace-run-sample-1.jsonl`, `trace-summary-outputs.txt`.

- Telemetry (`usage.jsonl`): pipe
  `{"hook_event_name":"UserPromptSubmit","session_id":"sess-1","cwd":"<tmp>","prompt":"/ensemble:create-prd build x"}`
  into `ENSEMBLE_TELEMETRY=1 node <sunstone>/packages/telemetry/hooks/record.js`; repeat with
  `PostToolUse` and `tool_name:"Skill", tool_input:{skill:"jest"}`, and with `tool_name:"Agent"`
  (or `"Task"`), `tool_input:{subagent_type:"backend-developer"}`.
- Stats (`ensemble-stats-inventory.*`): `node <sunstone>/packages/telemetry/bin/ensemble-stats.js --dir <tmp> --inventory --repo <sunstone> [--json]`.
- Lifecycle (`lifecycle-events.jsonl`): in a temp project write `.ensemble/hooks.yaml` with a
  `shell` handler (`command: node`, `args: ["./rec.js"]`, `on_error: continue`) selected under
  `ensemble:create-prd` `start`/`end`; trust it with
  `(sleep 2; echo yes) | HOME=<tmphome> script -q /dev/null node <sunstone>/packages/lifecycle-claude/bundle/lifecycle.cjs trust <proj>`;
  then pipe a `UserPromptSubmit` event (`prompt` `/ensemble:create-prd ...`) and a `Stop` event into
  `HOME=<tmphome> CLAUDE_PROJECT_DIR=<proj> node <sunstone>/packages/lifecycle-claude/bundle/lifecycle.cjs`.
- Trace (`trace-run-sample-1.jsonl`, `trace-summary-outputs.txt`):
  `node drivers/trace-driver.js <sunstone>/packages/development/lib/run-trace.js <tmp>`
  (drives `run-trace.js` directly, one tracer per call).

### `capture/out-run/` and `capture/out-cohort/` (PR review run and cohort metrics)

Scripts: `capture/run-capture.js`, `capture/cohort-capture.js`. They need `js-yaml`
(for example through `NODE_PATH`); no npm install of Sunstone is needed.

- `node capture/run-capture.js <copy-of-sunstone>/packages/development/lib <tmp>/out-run`
  fakes the host dependencies, steps a clock, and writes the review run (`repo/.ensemble/pr-review/run/run1/final.json`,
  answers 1 to 3, timing, walltime row). Note `capture/out-run/repo/.ensemble/` is Sunstone's captured output, not this project's.
- `node capture/cohort-capture.js <copy-of-sunstone>/packages/development/lib <sunstone> <tmp>/out-cohort`
  writes the walltime and PR cohort metrics outputs (inputs for the latter are synthetic).

### `capture-evals/out/` (evals)

Driver: `capture-evals/drive.js`, with a stub `claude` (`capture-evals/bin/claude`, executable) that
emits stream-json `system/init`, a `Skill` tool_use and a `result` line, and a stub judge reply
`{"score":0.8}`. It runs Sunstone's `evals/run.js` unmodified except that `sandbox.resolveWorkdir`
is patched (it refuses `/tmp` paths). It loads Sunstone from `../sunstone` relative to
`capture-evals/`, so place (or link) the `<sunstone>` clone there first. Arguments: `--skill ensemble-create-prd --repeats 2 --concurrency 1 --model claude-stub-1 --judge-model claude-judge-stub`.
Outputs: `results/`, `baselines/`, `cache/`. `coverage.json` is `node <sunstone>/evals/coverage.js --json`;
`compare.json` is `node <sunstone>/evals/compare.js --json` against that log and baseline.

### `capture-reqs/` (requirements status)

- `req-status.real.json`: Sunstone's real `packages/development/lib/trd-cli.js req-status` on its
  fixture `packages/development/tests/fixtures/trd-checks/valid.md` plus `valid-prd.md`
  (copied under `capture-reqs/work/docs/{TRD,PRD}/widget.md`); needs `js-yaml`, and `ajv` can be the no-op stub in `capture-reqs/stub/ajv`.
- `req-status.json`: `node capture-reqs/req-status-driver.js <trd.md> [<prd.md>] [<issues.json>]`
  (pure libraries, no dependencies). The script's `L` constant is the absolute path of the
  scratchpad clone it was captured with: set it to `<sunstone>/packages/development/lib` first.
- `verify.json` and `widget-2026-12-02.md`: `trd-cli verify ... --mode checkbox --report-path docs/req-traceability/widget-2026-12-02.md`.

## Not outputs (inputs and helpers)

A test that walks this tree comparing writer output must skip these:

- Scripts and drivers: `capture/run-capture.js`, `capture/cohort-capture.js`, `drivers/`,
  `capture-evals/drive.js`, `capture-evals/bin/claude`, `capture-reqs/req-status-driver.js`
- Stubs and inputs: `capture-reqs/stub/`, `capture-evals/skills/`, `capture-reqs/work/`
  (the TRD and PRD the tool read), `capture/out-cohort/metrics-input-synthetic.json`
- Vendored references: `reference/telemetry/record.js` (Sunstone `packages/telemetry/hooks/record.js`)
  and `reference/telemetry/ensemble-stats.js` (Sunstone `packages/telemetry/bin/ensemble-stats.js`),
  both at Sunstone commit `c9a147fedb5b1ec25a51e6e3b29930bc99f701ac`, unchanged, byte for byte;
  `packages/core/hooks/usage-telemetry.test.js` pins each by SHA-256
- By extension: any `.md`, `.diff`, `.txt` (this README, `LICENSE`, `NOTICE`, the traceability report, diffs, text renderings)
