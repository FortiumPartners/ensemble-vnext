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

### `capture/out-run/trace-run1.jsonl` (a review run's span trace)

Captured 2026-12-02 with the other `capture/out-run/` files by the same `run-capture.js` run (20 lines, no
absolute path in it) but not committed then, because Sunstone writes it under `repo/.ensemble/state/toolchain/`,
whose `.gitignore` of `*` hides it. It is kept here, beside its siblings and not under `repo/.ensemble/state/`.
Its agent `span_end` lines show Sunstone's attribute order (`state`, `last_message_ts`, then the figures, each
`<figure>_reason` after its null figure). SHA-256 `010d5a3ca8cc8b30720b816e470bd4d90743cf80a27769e365a49bc5756e7741`.

### `capture/inputs/` and `capture/out-cohort-rich/` (a richer PR cohort)

Only in this copy; they are not in `docs/plans/sunstone-metrics/samples/`. `capture/out-cohort/`
is a mostly-zero cohort: 11 of 14 single-line changes to Sunstone's module left its three outputs
unchanged. This second capture covers the branches those changes touch.

- `node capture/cohort-capture-rich.js <copy-of-sunstone>/packages/development/lib <sunstone> <this-directory>/capture`
  builds a deterministic cohort (seeded generator, fixed timestamps), runs Sunstone's own
  `computeMetrics` and `compareCohorts` over 34 cases, and writes the inputs to `capture/inputs/`
  (`metrics-input-rich.json`, `cases.json`) and the outputs to `capture/out-cohort-rich/<case>.json`.
  A re-run reproduces every file byte for byte. It also runs the runbook's `jq` recipes
  (section 3.1 and 3.3 of `docs/guides/pr-review-cycle-time-pilot.md`, with `pilot.jq` taken from
  that file) over the cohort: `first-review-latency.jsonl` and `open-to-merge-hours.txt`. Needs
  `jq` on the PATH, only to refresh those two.
- Wall-time cohort references, byte for byte at Sunstone commit `c9a147fedb5b1ec25a51e6e3b29930bc99f701ac`,
  pinned by SHA-256 in `test/helpers/sunstone-walltime-reference.js`:
  `reference/development/pr-review-walltime.js` (`28d55a49...e5b100`) and `reference/development/pr-review-metrics.js`
  (`ca70cfef...9771ac`), beside the vendored `pr-review-scope.js` and `pr-review-timing.js` they require;
  `capture/inputs/review-walltime-baseline-2026-11-07.json` (Sunstone `docs/guides/review-walltime-baseline-2026-11-07.json`,
  `a509223d...3be80`) and `capture/inputs/cohort-new-chosen.json`
  (Sunstone `docs/guides/review-speedup-v26-2026-11-11/cohort-new-chosen.json`, `93e8b553...892e1b`), the two inputs
  `capture/cohort-capture.js` read.
- `capture/inputs/review-baseline-2026-10-27.json` is Sunstone's committed baseline
  (`docs/guides/review-baseline-2026-10-27.json`), copied byte for byte: the baseline the two
  `out-cohort/metrics-compare-*` captures were computed against.
- `capture/out-cohort/metrics-input-synthetic.json` omits `revertCommitsOnDefaultBranch: 2`, which
  the capture passed alongside it (`cohort-capture.js:29-32`); a test adds it.
- Outputs are pretty-printed; the CLI of `packages/core/scripts/pr-metrics.js` prints compact JSON,
  and `JSON.stringify(JSON.parse(file))` reproduces those bytes, which `pr-metrics.test.js` compares.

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

### `beads/` (the scaffold plan)

`cli-plan_scaffold_plan.json`: Sunstone's own capture of `trd-cli scaffold-plan` on a 6-story,
PR-format TRD, copied byte for byte from a read-only clone at the commit above:
`<sunstone>/packages/development/tests/fixtures/implement-trd/cli-plan_scaffold_plan.json`
(976,156 bytes, sha256 `44812d77511918b421f7258d23a21c9785da3b4ef25479fb23add53d9085bc4a`).
It is the wrapper `{"exitCode":0,"json":{"ok","slug","plan"}}`, pretty-printed (2 spaces) with a
trailing newline; the plan inside is `{label, epic, stories, tasks, synthesizedTests, deps, warnings}`.
To regenerate it: `node <sunstone>/packages/development/lib/trd-cli.js scaffold-plan <trd.md>` on
the TRD that capture used, wrapped as `{exitCode, json}`; the copy here is the one tests read.
`packages/core/lib/beads-plan.test.js` compares `buildPlan()` output with it through
`test/helpers/sunstone-form.js`, with `plan.stories[].shippableState` nullable (this project's
stories are phase-format, so it is `null`; the fixture's PR-format stories carry strings).

## Not outputs (inputs and helpers)

A test that walks this tree comparing writer output must skip these:

- Scripts and drivers: `capture/run-capture.js`, `capture/cohort-capture.js`, `capture/cohort-capture-rich.js`, `drivers/`,
  `capture-evals/drive.js`, `capture-evals/bin/claude`, `capture-reqs/req-status-driver.js`
- Stubs and inputs: `capture-reqs/stub/`, `capture-evals/skills/`, `capture-reqs/work/`
  (the TRD and PRD the tool read), `capture/out-cohort/metrics-input-synthetic.json`,
  everything under `capture/inputs/` (the rich cohort, its cases and Sunstone's committed baseline)
- Vendored references: `reference/telemetry/record.js` (Sunstone `packages/telemetry/hooks/record.js`)
  and `reference/telemetry/ensemble-stats.js` (Sunstone `packages/telemetry/bin/ensemble-stats.js`),
  both at Sunstone commit `c9a147fedb5b1ec25a51e6e3b29930bc99f701ac`, unchanged, byte for byte;
  `packages/core/hooks/usage-telemetry.test.js` pins each by SHA-256;
  `reference/development/run-trace.js`, `reference/development/toolchain/run-id.js` and
  `reference/development/toolchain/state-dir.js` (Sunstone `packages/development/lib/run-trace.js`,
  `.../toolchain/run-id.js`, `.../toolchain/state-dir.js`), same commit, unchanged, byte for byte
  (the `toolchain/` subfolder is kept so `run-trace.js`'s requires resolve);
  `test/helpers/sunstone-run-trace-reference.js` pins each by SHA-256 and loads `run-trace.js` only
  when all three match, so the differential tests (`packages/core/scripts/run-trace-summary.test.js`,
  `packages/core/lib/run-trace-writer.test.js`) refuse to compare against an altered copy;
  `reference/development/pr-review-timing.js` and `reference/development/pr-review-load.js` (Sunstone
  `packages/development/lib/pr-review-timing.js` and `.../pr-review-load.js`), same commit, unchanged, byte for byte;
  `test/helpers/sunstone-review-timing-reference.js` pins both (and the three run-trace files they require) by SHA-256
  and loads `pr-review-timing.js` only when all five match, so `packages/core/scripts/review-timing.test.js` and
  `packages/core/lib/review-run-writer.test.js` refuse to compare against an altered copy;
  `reference/development/pr-review-run-support.js` (holds `parseAgentStats`) and the seven files it requires,
  `pr-review-depth.js`, `pr-review-ledger.js`, `pr-review-state.js`, `pr-review-scope.js`,
  `pr-review-verify-assign.js`, `pr-review-votes.js` and `pr-review-briefs.js` (all Sunstone
  `packages/development/lib/`, same commit, unchanged, byte for byte); `test/helpers/sunstone-agent-stats-reference.js`
  pins each by SHA-256 and loads `parseAgentStats` only when all eight match, so
  `packages/core/lib/agent-stats.test.js` and `packages/core/lib/run-trace-writer.test.js` refuse to compare against an altered copy;
  and `reference/lifecycle/lifecycle.cjs` (Sunstone `packages/lifecycle-claude/bundle/lifecycle.cjs`, same commit,
  unchanged, byte for byte) with `reference/lifecycle/js-yaml.LICENSE` beside it: the bundle bundles js-yaml,
  whose MIT licence text is that file. `packages/core/hooks/lifecycle.seam.test.js` pins the bundle by SHA-256.
  The `reference/` directory exists only in this copy, not in `docs/plans/sunstone-metrics/samples/`
- Vendored references: everything under `reference/evals/` (17 `.js` files: Sunstone `evals/compare.js`,
  `evals/coverage.js` and the `evals/lib` files they load), at the same commit, unchanged, byte for byte;
  `test/evals/framework/sunstone-reference.test.js` pins each by SHA-256 and they referee the eval writer
- By extension: any `.md`, `.diff`, `.txt` (this README, `LICENSE`, `NOTICE`, the traceability report, diffs, text renderings)
