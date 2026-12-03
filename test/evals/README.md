# Eval harness — DORMANT, not abandoned

**Status: deliberately deferred. Do not delete. Do not treat any result in `results/` as
current.**

This framework answers *"is A better than B?"* — A/B comparison across variants with an Opus judge
and Welch's t-test. It last ran on **2026-01-16**. Everything under `framework/`, `specs/`, and
`rubrics/` is preserved intact and is expected to come back.

## Why it is dormant

The question that blocks day-to-day work is *"did I just break something?"* — deterministic, cheap,
and answered by the behavioral smoke harness (item 4 of
`docs/modernization/2026-08-improvement-plan.md`). Repairing the statistical harness would have
consumed most of the first month of the modernization run to answer a question nothing was waiting
on.

That is a judgment about **timing**, not value.

## Why it was not deleted

The runner rots; the judgment does not. `specs/` and `rubrics/` encode what good output actually
looks like for this framework — 30 spec directories and 6 rubrics of accumulated calibration. That
is the expensive half, and rebuilding it from scratch later would cost far more than the runner did.

Item 8 also needs quality comparison by name: its done-condition is a five-scenario comparison of
the dynamic-workflow path against the prose path. Five hand-scored scenarios beat a statistical
framework nobody trusts *for that one decision*, but the direction of travel is back toward this
harness once the loop it measures has stopped moving.

## The removed analysis archive

`analysis-archive/`, the saved output of the January 2026 runs, was removed on 2026-11-28 to clear
the Dependabot alerts raised against the lockfiles in its workspace snapshots. It is still in git
history.

## Before reviving it

The runner has drifted from the platform in at least these ways — check each before trusting a run:

- `run-session.sh` uses `--remote`, which has since changed (no `--plugin-dir`, no `--session-id`,
  requires a TTY, runs at repo root)
- `judge.js` pins `claude-opus-4-5-20251101`; verify the current model against live docs rather than
  assuming
- The specs reference agents and skills by name — several have changed since January
  (`agent-implementer` added, `permitter`/`learning.sh`/`save-remote-logs.js` retired)
- Nothing here has run against the manifest-driven runtime introduced in 4.1.x

## Not in CI

Deliberately excluded, so a dormant harness cannot fail noisily. The jest config in `package.json`
ignores all of `test/evals/`, which `.github/workflows/ci.yml`'s jest job inherits, and
`packages/core/scripts/check-test-suites.sh` skips the shell suites there.

Revisit deliberately — most likely after item 8's keep-or-revert call, when there is a stable loop
worth measuring.

## Sunstone-form results (`ensemble.sunstoneMetrics`)

With `ensemble.sunstoneMetrics` true in `.claude/settings.json`, `node test/evals/framework/run-eval.js <spec>`
also writes Sunstone's eval files in Sunstone's exact form (the harness stays dormant otherwise; with the setting
off the only change is that every session records `cost_usd`, `num_turns`, `model`, `invoked_skills` and `duration_ms`
in `sessions.json`). Run commands are
written without `--local`: local execution is the default and `--remote` runs write no Sunstone files.

| File | Where | Committed |
|------|-------|-----------|
| suite log `<model>-<stamp>.json` | `evals/results/` | no (gitignored) |
| per-skill baseline `claude/<skill>.json` | `evals/baselines/` | yes |
| spend limits, exemptions | `evals/limits.json`, `evals/exemptions.json` | yes |

**Arm mapping.** Sunstone compares a with-skill arm against a baseline arm. Our variants map as follows:

| Our variant | Sunstone arm |
|-------------|--------------|
| `baseline`, `without_skill`, or `is_baseline: true` | baseline |
| `framework`, `with_skill` | with-skill |
| `full-workflow`, anything else | no Sunstone arm (still run and kept in `sessions.json`) |

A variant can override this with `sunstone_arm: baseline | with-skill | none`. A spec that does not yield exactly one
baseline and one with-skill variant writes no Sunstone files and says so in one line. A spec may also carry a
`sunstone:` block: `sunstone.skill` (the skill name, default the spec `name`) and `sunstone.bar` (passes required
of the repeats). A misspelt key under `sunstone:` is silently ignored.

**Outcomes and judge.** The outcome comes from how the session ended and its binary checks, never from the judge. A
judge score `(overall - 1) / 4` (clamped to 0-1) is recorded as a graded score on the with-skill arm only.

**Exit codes.** 0 pass; 1 a failed eval or a regression against a committed baseline; 2 usage, a bad spec or a file
that could not be written; 3 `claude` not on PATH; 4 incomplete or provider-errored. Precedence 2, then 1, then 4.
Spend is capped by `evals/limits.json` (`maxUsdPerSuite`): the first session that would not fit stops all later starts.

**Command line** (`node test/evals/framework/sunstone-evals.js <verb>`):

- `write-log <run output dir>` rebuilds the suite log from a finished run directory; run it after `judge.js` so
  judge scores are included. It writes a new stamped file and never touches baselines.
- `compare [--results FILE] [--baselines DIR] [--skill NAME] [--json]` checks a log against committed baselines. Exit 0, 1, 2 or 4.
- `coverage [--json] [--strict] [--out FILE]` lists each skill in `packages/skills/framework-skills.txt` as evaluated, exempt or missing; `--strict` exits 1 when any is missing.
- `coverage-tree [--dir DIR]` writes the folders Sunstone's own `computeCoverage` reads, generated from ours (default DIR `evals/sunstone-tree`, which is gitignored): `packages/skills/skills/<skill>/SKILL.md` in the tree, and `evals/skills/<skill>/eval.json` plus `fixture/` for each skill `coverage` calls evaluated. It writes only with `ensemble.sunstoneMetrics` on (off: says so, writes nothing, exit 0), and never overwrites or deletes a file it did not generate (exit 2 instead). The output is a snapshot: re-run the verb before each read. Then read it with Sunstone's code:

  ```
  node -e 'const c=require("./test/fixtures/sunstone/reference/evals/lib/coverage.js");const r=process.cwd();console.log(c.computeCoverage({repoRoot:r+"/evals/sunstone-tree",skillsDir:r+"/evals/skills",exemptionsFile:r+"/evals/exemptions.json"}))'
  ```

  Fixture limit: most specs name their starting files in another repository, so a generated `fixture/` holds only a README.md naming it. The eval is readable for coverage, not runnable by Sunstone.

`--update-baselines` on `run-eval.js` replaces a committed baseline deliberately. Roots can be redirected with
`EVALS_REPO_ROOT`, `EVALS_RESULTS_DIR` and `EVALS_BASELINES_DIR`. Tests: `npm run test:evals` (the default `npx jest` still skips `test/evals/`).
