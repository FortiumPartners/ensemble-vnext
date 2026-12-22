# Behavioral Smoke Harness

Answers **"did I just break something?"** with deterministic checks over *observable side
effects*. Not a quality evaluator — `test/evals/` does that, and it's deliberately dormant
(see `test/evals/README.md`; do not touch it as part of this harness).

The value of this harness is that it's fast enough to actually run before a commit.
`npm run smoke` runs it end to end. Guard that property when adding scenarios — a harness
nobody runs is worth nothing.

## Why deterministic checks are the default

Every real defect found in this framework recently was **silent absence**, not bad prompt
output: a hook that shipped broken and threw `Cannot find module` on every invocation for
months; five hooks that never shipped; a shipped `/init-project` still telling users to
verify a deleted hook; a manifest that existed in source but never reached the installed
plugin; a drift-checker that always exited 0.

None of those announce themselves in use. Bad *prompt output* does — you see it immediately
when a PRD reads badly or an implementation is sloppy. So the harness's default set leans
hard toward what actually breaks silently: file presence, executability, wiring, and
artifact contracts between shipped copies. **Prompt/output quality is deliberately deferred
to `test/evals/`** (dormant, but not deleted — see the modernization plan, item 4's
preface) — that's a judged, statistical concern, not a pass/fail smoke check.

## What it checks

| Scenario | LLM? | Default? | Checks |
|---|---|---|---|
| `hooks-health` | No | Yes | Every hook registered in **this repo's** `.claude/settings.json` (+ `notify-complete.sh`) loads and exits 0 on a minimal valid payload; stdout is empty or valid JSON. |
| `scaffold-integrity` | No | Yes | Scaffolds a throwaway project with `scaffold-project.sh` and asserts the delivered runtime is coherent: every hook registered in the **scaffolded project's** `settings.json` loads and exits 0 run from inside that project; `validate-init.sh` passes; all 13 agents present with parseable frontmatter, explicit `background:`; every shippable manifest hook + `lib/` delivered; `settings.json` valid and hook-set-identical to this repo's; `ensemble.version` stamped; commands vendored with `init-project.md`/`rebase-project.md` excluded; `.trd-state/`/`docs/` created; no retired component in the output. This is the check that would have caught the permitter shipping broken — `hooks-health` alone never would have, because it only ever checked this repo's own (always-working) hooks. |
| `artifact-contracts` | No | Yes | Static, no scaffolding: every TRD's Master Task List has machine-findable task IDs in a recognised shape (checkbox or table) and `implement-trd.md`'s documented format matches at least one shape actually in use; `packages/core/commands/` ↔ `.claude/commands/` byte-identical; `packages/full/agents-lib/` ↔ `.claude/agents/` byte-identical; `packages/full/commands/plugin-only/*` resolve as symlinks into `packages/core/commands/`; `generate-hooks-artifacts.sh --check` and `check-version-sync.sh` both exit 0; no retired component referenced in `packages/`, `.claude/`, `docs/guides/`. |
| `implement-one-task` | Yes | Opt-in (`--with-llm`) | `/implement-trd` against a fixture TRD with exactly one trivial task: banner, `src/greet.js` created, `implement.json` shows the task at `status: success` / `cycle_position: complete`, an implementer + `verify-app` appear in the log, git is on a feature branch; and, from the transcript, that the lead read `/implement-trd`'s step files at their steps and only the ones the default flags need (section 3.8 of `docs/TRD/split-implement-trd-core-and-steps.md`) and `/audit-build`'s (the `SVA-3.8.n` lines, section 3.8 of `docs/TRD/split-verify-build-and-audit-build.md`). Its fixture carries a one-requirement PRD (`AC-1`) and its own `verification.md`, so verification can end `satisfied` and Step 9 calls `/audit-build --chained --close-deferred`; internal timeout 1500s, runner cap 1600s. Run with `SMOKE_KEEP=1` to keep `.session.jsonl`. The broadest single LLM check (implement → phase gate → end-of-run review, state advancement, the git branch). It left the default set 2026-09-30: `/implement-trd`'s phase gate runs the default set, so it was costing a model session on every phase. |
| `implement-by-path` | Yes | Opt-in (`--with-llm`) | `/implement-trd` (default flags, so verification runs) against a two-task TRD with a PRD whose two criteria are locally verifiable, then reads every workflow and subagent first message from the transcripts (section 3.10 of `docs/TRD/pass-briefs-and-contracts-by-path.md`): each implementer names its `.trd-state/<feature>/briefs/<id>.md` and `task-implementer.md`; Exercise, Debug and the deriver name the role files they read and the notes; no first message holds a 120-character run of its role's contract files, the notes, the rules or CLAUDE.md; and `token-usage.js --starts` prints a row per agent type. `BYPATH_MODE=before` (with `BYPATH_PLUGIN_ROOT` at an older checkout) takes only the starts figures; `BYPATH_MODE=probe` answers which copy a bare `Workflow({ name })` runs. `BYPATH_PROJECT_DIR` and `BYPATH_EVIDENCE_DIR` name the fixtures slot and the evidence folder. |
| `prd-run` | Yes | Opt-in (`--with-llm`) | `/create-prd` in a throwaway project: exit 0, last output line is a `COMMAND COMPLETE`/`STUCK` banner, `docs/PRD/*.md` created and non-empty, `product-manager` appears in the session log. From the transcript (lead records only): `create-prd-brief.md` is read before the `Workflow` create-prd call; after that call `create-prd-session-fidelity.md` is read and the `session fidelity` agent is dispatched; `create-prd-fallback.md` and `prd-authoring.md` are not read, and no step file is `cat`ed. `SMOKE_KEEP=1`, or any failed assertion, keeps the project folder and prints its path. |
| `trd-run` | Yes | Opt-in (`--with-llm`) | `/create-trd` in a throwaway project: exit 0, banner, `docs/TRD/*.md` created and non-empty, `technical-architect` appears in the session log, the TRD has a Master Task List, and `parseTrd()` from `packages/core/lib/trd-parser.js` reads at least one task from it (parser warnings are printed, not failed on). From the transcript (lead records only): `create-trd-design.md`, `create-trd-fallback.md` and `trd-authoring.md` are not read, and no step file is `cat`ed. `SMOKE_KEEP=1`, or any failed assertion, keeps the project folder and prints its path. |
| `debug-path` | Yes | Opt-in (`--with-llm`) | Same shape as `implement-one-task`, but the task's test is pre-written to fail — exercises VERIFY → DEBUG. A `STUCK` banner is a **pass** here (the point is entering the debug path, not fixing an intentionally-unfixable bug). Asserts `app-debugger` appears in the log and `retry_count` incremented. |
| `verify-functional` | Yes | Opt-in (`--with-llm`) | `/implement-trd` run TWICE against a one-task TRD + matching one-requirement PRD, in two separate throwaway projects: **with `--no-verify`** no `.trd-state/*/success-definition.md` may appear (AC-6); **by default** (verification on), `success-definition.md` exists and every data row carries a non-empty `Cites` value (`domain-derived` reasoning lives in that same column per the contract), `verification-state.json` carries a numeric `iteration` and a `criteria` array in which every entry has a `status`, and `verification-report.md` names every criterion. Both runs must end with a banner. The most expensive scenario in the set (two live runs, ~40 min cap). |
| `judge-sees-marker` | Yes | Opt-in (`--with-llm`) | Tripwire for the undocumented `UserPromptSubmit` `additionalContext` channel the Stop judge's autonomy case (case B of `discipline-stop`) depends on (`docs/modernization/probes/U7-injected-context-marker.md`). A throwaway fixture (not the ensemble scaffold) injects an `ENSEMBLE_COMMAND` marker on prompt submission and an always-blocking `Stop` prompt hook reports whether it saw that marker. One cheap `claude --print` turn, no subagents. PASS when the judge reports `SEES_MARKER`; FAIL (naming the mechanism and pointing at the probe doc) when it fired but reports `NO_MARKER`, and also when the turn itself did not complete; SKIP only when the turn completed cleanly and the `Stop` hook never fired at all. |
| `plan-light-fix` | Yes | Opt-in (`--with-llm`) | `/plan --implement` on a small, real defect (one root cause, one file, a failing test proves it). Asserts, in order: a banner; it did NOT route to a PRD; a TRD exists; the defect is fixed; the regression test now passes. |
| `plan-decoy-root-cause` | Yes | Opt-in (`--with-llm`) | The reported cause is WRONG: the user blames the discount logic, but the real cause is a money-rounding helper in another file that truncates. The decisive assertion is where the fix landed — `src/money.js` changed (real cause found), not `src/discount.js` (the decoy "fixed"). |
| `plan-medium-weight` | Yes | Opt-in (`--with-llm`) | A `/plan` run (no `--implement`) on 14 route handlers returning bare-string errors, a subject that should size itself `medium`. Asserts on the artifact: exit 0 with a banner; a TRD that parses with more than one phase; `audit-trd` ran; exactly one `COMMAND COMPLETE` line. |
| `plan-refine-chain` | Yes | Opt-in (`--with-llm`) | ONE live `/plan --implement` on the same 14 handlers, with two details left as open questions and one unusual requirement. `check-plan-refine.js` asserts from the session log, the TRD and the investigation record: `refine-trd` is called after `audit-trd` and before `implement-trd`; no question is open at build start; every objective id in the record is still in the TRD, and the unusual requirement is still in its task list; the call carries `--auto --chained --source`; between that call and the build, refine's artifact record (`--command /refine-trd`) appears, and a printed STUCK return is not followed by a build (the `[STATUS: /refine-trd] RETURN` and `OWNER-CALL` lines count when `trd-parser.js --refine-return` printed them or the lead typed them; a missing one is listed under `notes` and does not fail); closed questions have `Decided Questions` rows; the readout's DECISIONS opens with the OWNER-CALL ids; one `COMMAND COMPLETE`. It also reports wall time, refine's share, the audit result and token counts. `PLANREFINE_CONTROL=1` with `PLUGIN_DIR=<other tree>/packages/full` runs the control arm, which must make no refine call. A run whose audit left no question open reports `exercised: false` and does not count. `PLANREFINE_STUCK=1` swaps in two requirements that cannot both hold: the conflict must stay an open question in the TRD, and `/plan` must end `COMMAND STUCK` with a `Reason:` line naming it, no build, no commit and `src/` unchanged. |
| `rebase-old-tree` | Yes | Opt-in (`--with-llm`) | `/rebase-project` on a scaffolded tree deliberately aged first (aging verified before the model turn). Every assertion reads the filesystem, not the Rebase Report: `workflows/`, `lib/`, `contracts/` delivered; hooks executable; retired commands deleted; framework rules updated (`autonomy.md` equals the current template byte for byte); an owner line committed in `commands/plan.md` survives; user-authored skills kept; the run must end on `═══ COMMAND COMPLETE: /rebase-project ═══` (a STUCK ending fails). |
| `verification-artifacts` | Yes | Opt-in (`--with-llm`) | `/verify-build` with the design-comparison check, twice, publishing off: once with the TRD naming `verify-design-comparison`, once with no `## Verification Artifacts` section (the check must be selected from the PRD and recorded under DECISIONS). Asserts files: the check-derived rows in `success-definition.md`, a status per ID in `verification-state.json`, and the check page with one card per frame. Does not assert which status a frame gets — `uncaptured` is valid on a host with no browser capture. |
| `verify-fix` | Yes | Opt-in (`--with-llm`) | `/verify-build` then `/verify-build --fix` in ONE project, with one requirement deliberately unbuilt and a hand-written `verification-plan.md` (`max-rounds: 1`) between them. Asserts the Diagnosis and Next lines, a discovery-ledger row and one TRD AMEND row for the unbuilt criterion, exactly one `/verify-build` banner and none for the chained `/implement-trd`, one entry in `fix.rounds`, a `## Fix run` report section, and `verification.md` unchanged. |
| `verification-md-setup` | Yes | Opt-in (`--with-llm`) | ONE live `/verify-build` run against a hand-filled, pre-1.5.0-shape `.claude/rules/verification.md` (missing §1a resource capacity, the `Loop may WRITE data?` column and the fast-refresh/full-deploy split) plus a hand-appended `## 5a. Coverage floor` reading `Coverage floor: 50%`, and a four-requirement PRD where only one requirement is built — the other three each name a capability the fixture's §5 lists as unverifiable here, so they settle `not_verifiable` rather than `unbuilt`. Asserts: the readout names `/verification-setup`; `check-verification-unfilled` reports the three missing sections; `verification-state.json` shows `outcome: insufficient-coverage` and the report's Reason line names `50%` (the state file carries no reason); the readout states the 50% floor; the transcript carries `coverageFloor":0.5`; and `.claude/rules/verification.md` is byte-unchanged after the run. |
| `verify-triage-kinds` | Yes | Opt-in (`--with-llm`) | ONE live `/verify-build` on a pre-seeded three-criterion success definition: a build defect in a frozen file, an evidence gap (the build writes a trace file but removes it on exit, while the criterion asks for the file left on disk) and a result not checkable here (the fixture's own `verification.md` §5 lists the signing token as unreachable). Asserts each criterion's `kind` in `verification-state.json`, the report's definition-problems section, and `verification.md` unchanged. A Judge that rules differently is reported as a named INCONCLUSIVE. Set `SMOKE_EVIDENCE_DIR` to keep the report, state file and transcript. |
| `verify-inner-loop-causes` | Yes | Opt-in (`--with-llm`) | ONE live `/verify-build` on a pre-seeded six-criterion success definition over two shared causes: a fixable defect in a shared text helper (three criteria) and a defect in a frozen legacy helper (three criteria) that Debug leaves alone. Asserts from `verification-state.json` that `causes` holds two causes, and that the second iteration's `exercised` entry (not the confirmation entry) lists only the fixed cause's representative, plus any evidence re-capture id, each named. A Judge that groups the criteria differently from the seed is reported as a named INCONCLUSIVE. Set `SMOKE_EVIDENCE_DIR` to keep the report, state file and transcript. |
| `verify-regression-pass` | Yes | Opt-in (`--with-llm`) | ONE live `/verify-build` on a pre-seeded four-criterion success definition whose TRD lets `derive-criteria` map every criterion to its files: an invoice total missing its decimals (broken), a receipt line that depends on the same shared formatter (met early), and two met criteria over files nothing edits. Asserts from `verification-state.json` and the report that the closing regression pass re-checked the receipt criterion with reason `covers-changed`, caught it when the formatter fix broke it, left the two untouched criteria unwalked (`regression.notRewalked`), ran at most two regression rounds, and rendered a `## Regression pass` section. A Debug that changes invoice.js or receipt.js but not the shared formatter format.js, leaves format.js unchanged, fixes the total without breaking the receipt (the receipt criterion is re-checked but still met), or reports its changes as unknown is reported as a named INCONCLUSIVE. Set `SMOKE_EVIDENCE_DIR` to keep the report, state file and transcript. |
| `verify-blocking-policy` | Yes | Opt-in (`--with-llm`) | ONE live `/verify-build` on a pre-seeded two-criterion success definition under a fixture `verification.md` that sets `Blocking: must-pass only`: a must-pass criterion with a fixable defect (a greeting that is not capitalised) and a non-must-pass criterion whose defect sits in a vendored file the fixture's `verification-notes.md` marks read-only. Asserts from `verification-state.json`, the report and `discovered.jsonl` that the must-pass criterion is met, the outcome is `satisfied`, `nonBlocking` names the other criterion, the report has the `Not blocking:` line, and one `[non-blocking]` follow-up row exists with `rankClass: "product"`. A Debug that also fixes the vendored defect, or leaves the must-pass defect open, is reported as a named INCONCLUSIVE. Set `SMOKE_EVIDENCE_DIR` to keep the report, state file, follow-ups and transcript. |
| `close-feature` | Yes | Opt-in (`--with-llm`) | Five live runs across two throwaway projects with no `origin` remote. On `feature/x`: `/close-feature <trd> "shipped and tested live"` writes a `closed.json` that parses with `closedBy` `owner`, the note verbatim and `audit` null; `current.json` is kept with its four keys null; `implement.lock` is gone; HEAD gains exactly one commit holding only `closed.json`; `implement.json` is byte-unchanged; the run ends `COMMAND COMPLETE`. Closing again leaves `closed.json` byte-unchanged and adds no commit. `/implement-trd --resume` and `/amend` against the closed feature both STUCK naming the reopen path, changing no tracked file and adding no commit. On `main` (the default-branch fallback): the close writes `closed.json` and does not commit. |

`prd-run`, `trd-run`, `debug-path`, and `verify-functional` each cost roughly five to six
minutes (`verify-functional` roughly double — it runs `/implement-trd` twice) to assert
things a user would notice within seconds of looking at the output ("a PRD file appeared").
That is not worth paying on every run before a commit — it is exactly the kind of check
worth keeping, but as something you reach for deliberately (`--with-llm`, or by scenario
name), not something that runs by default and makes the harness slow enough that nobody
runs it.

## What it deliberately does NOT check

- **Output quality.** No judging what the model wrote, how good the PRD's prose is, or
  whether the implementation is idiomatic. That's `test/evals/`'s job (dormant, but not
  deleted — see the modernization plan, item 4's preface).
- **Coverage percentages, lint cleanliness, or anything requiring a judge.**
- **This repository's own state.** Every scenario runs inside a throwaway `mktemp -d`
  project or scans the repo read-only; nothing here ever mutates `ensemble-vnext` itself.
  `hooks-health` runs every hook with `cwd` pointed at an isolated temp directory (no
  `.claude/`, `.trd-state/`, or `.git/` marker) precisely so hooks that walk up looking for
  project state (`resolve-project-root.js`, `precompact.js`'s session-log append,
  `status.js`'s `.trd-state` walk) take their documented no-op path instead of writing into
  this repo. `scaffold-integrity` deliberately does the OPPOSITE for the same reason it
  exists — it runs hooks with `cwd` pointed AT a real scaffolded project, so the checks
  exercise the real path-resolution instead of the no-op.

## Running it

```bash
npm run smoke                                        # default: deterministic only, no model
./test/smoke/run-smoke.sh                             # same thing, directly
./test/smoke/run-smoke.sh hooks-health                 # one scenario
./test/smoke/run-smoke.sh hooks-health scaffold-integrity   # a subset
npm run smoke:full                                    # default set + all opt-in LLM scenarios
./test/smoke/run-smoke.sh --with-llm                   # same thing, directly
./test/smoke/run-smoke.sh prd-run                       # a single opt-in LLM scenario by name
```

All LLM scenarios skip (not
fail) when the `claude` CLI isn't on `PATH` — this is the expected CI situation. A skip is
never reported as a pass; the summary table marks it `SKIP` distinctly from `PASS`/`FAIL`,
and `run-smoke.sh` exits 0 when everything present passed or was skipped, non-zero when
anything actually failed.

The three deterministic scenarios (`hooks-health`, `scaffold-integrity`,
`artifact-contracts`) together run in well under 15 seconds with no network/LLM cost, and
run FIRST, serially, before any LLM scenario — if the deterministic layer is broken,
there's no point spending minutes finding out an LLM scenario also failed.

## Structure

```
test/smoke/
  run-smoke.sh        # runner: executes scenarios, prints the results table, sets exit code
  lib/
    assert.sh          # shared assertion vocabulary + smoke_finish/smoke_skip + smoke_timeout
    project.sh          # throwaway-project scaffold + claude-CLI invocation helpers (LLM scenarios)
    hookcheck.sh         # shared hook-payload builder + runner (hooks-health, scaffold-integrity)
  scenarios/
    hooks-health.sh          # deterministic — this repo's hooks
    scaffold-integrity.sh     # deterministic — a scaffolded project's hooks + delivered runtime
    artifact-contracts.sh     # deterministic — static cross-artifact contracts
    implement-one-task.sh     # LLM canary, opt-in
    implement-by-path.sh      # LLM, opt-in (--with-llm) — briefs/contracts by path, 3.10 assertions
    prd-run.sh                # LLM, opt-in (--with-llm)
    trd-run.sh                 # LLM, opt-in (--with-llm)
    debug-path.sh               # LLM, opt-in (--with-llm)
    verify-functional.sh         # LLM, opt-in (--with-llm) — two live runs
    judge-sees-marker.sh         # LLM, opt-in (--with-llm) — one cheap turn, no scaffold
    verification-md-setup.sh     # LLM, opt-in (--with-llm)
    verify-triage-kinds.sh       # LLM, opt-in (--with-llm) — unmet results sorted by kind
    verify-inner-loop-causes.sh  # LLM, opt-in (--with-llm) — inner loop targets one representative per cause
    verify-regression-pass.sh    # LLM, opt-in (--with-llm) — closing pass re-checks only what a fix touched
    verify-blocking-policy.sh    # LLM, opt-in (--with-llm) — must-pass-only policy lets a non-must-pass failure through as a follow-up
    plan-light-fix.sh            # LLM, opt-in (--with-llm)
    plan-decoy-root-cause.sh     # LLM, opt-in (--with-llm)
    plan-medium-weight.sh        # LLM, opt-in (--with-llm)
    rebase-old-tree.sh           # LLM, opt-in (--with-llm)
    verification-artifacts.sh    # LLM, opt-in (--with-llm) — two live runs
    verify-fix.sh                # LLM, opt-in (--with-llm) — two live runs, one project
    close-feature.sh             # LLM, opt-in (--with-llm) — five live runs, two projects
  baseline.json        # captured pass/fail + elapsed + assertion counts (see below)
  README.md            # this file
```

## Adding a scenario

1. Create `scenarios/<name>.sh`. Start with:
   ```bash
   #!/usr/bin/env bash
   set -uo pipefail
   SCENARIO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
   SMOKE_DIR="$(cd "${SCENARIO_DIR}/.." && pwd)"
   REPO_ROOT="$(cd "${SMOKE_DIR}/.." && cd .. && pwd)"
   source "${SMOKE_DIR}/lib/assert.sh"
   source "${SMOKE_DIR}/lib/project.sh"   # only if you need a throwaway project / claude CLI
   ```
2. If the scenario needs the `claude` CLI, check for it first and `smoke_skip` if absent —
   never let a missing CLI read as a failure.
3. Make your assertions with the `assert_*` helpers in `lib/assert.sh` (file existence, exit
   codes, JSON fields, git branch, last-line-matches-regex, etc.) — they're about
   **observable side effects**, never about judging output quality.
4. Call `smoke_finish` at the end. It prints `ASSERTIONS: N passed, M failed` (which
   `run-smoke.sh` parses for the results table) and exits 0/1 accordingly.
5. Register the scenario's timeout budget in `run-smoke.sh`'s `SCENARIO_TIMEOUT` map. If it's
   deterministic (no LLM), add it to `ALL_SCENARIOS` AND `DETERMINISTIC_SCENARIOS` — the
   latter makes it run serially, fail-fast, before any LLM scenario. If it needs the `claude`
   CLI, think hard before adding it to `ALL_SCENARIOS` (the default set) — the bar is "worth
   paying LLM cost on every pre-commit run", and no LLM scenario clears it today
   (`implement-one-task` did until 2026-09-30). Otherwise add it to `LLM_OPT_IN_SCENARIOS` instead, runnable by name or
   via `--with-llm`.
6. Make it independently runnable: `./test/smoke/run-smoke.sh <name>` must work on its own.
7. Run `shellcheck --severity=warning --exclude=SC1091,SC2317` over anything you add.
8. Prove it actually catches a regression once, by hand — break the thing it checks on
   purpose, confirm the scenario goes red, then revert. A scenario that has never been
   observed to fail is unverified.

## Baseline

`baseline.json` is a **deliberately captured, committed snapshot** — scenario name,
pass/fail, elapsed seconds, and assertion counts — from a known-good run. It exists so a
later run can be diffed against it to catch duration regressions ("this used to take 40s,
now it takes 4 minutes") as well as pass/fail regressions.

**Recapture it deliberately, not automatically.** `run-smoke.sh` never overwrites
`baseline.json` on its own — nothing in this harness does. When you want a new baseline
(after a real, intentional change to timing or scenario set), run the harness and hand-copy
the results table into `baseline.json`, then commit that as its own change with a reason in
the commit message. Silently overwriting the baseline on every green run would defeat its
purpose — you'd never notice a slow regression that still happens to pass.

## Known environment gaps found while building this

- **`test/integration/scripts/run-headless.sh` shells out to the bare `timeout` command**,
  which is a GNU coreutils binary not present on stock macOS (confirmed: no `timeout` and no
  `gtimeout` on the machine this harness was built on). `lib/assert.sh`'s `smoke_timeout`
  works around this with a `timeout`/`gtimeout`-if-present, perl-fork/alarm-fallback
  otherwise. This harness does not shell out to `run-headless.sh` for that reason (see next
  point) but if you touch `run-headless.sh` itself, be aware CI (presumably Linux, with
  coreutils) has been silently masking this gap.
- **`run-headless.sh` hardcodes `--setting-sources local`**, which conflicts with this
  repo's own `CLAUDE.md` ("Headless Testing with Claude CLI" section), which documents
  `--setting-sources project` as required so a scaffolded project's committed
  `.claude/settings.json` hooks actually load. `lib/project.sh`'s `smoke_claude` uses
  `--setting-sources project` per the documented (and, empirically, correct) guidance
  instead of reusing `run-headless.sh` unmodified. Neither script was patched as part of
  this work — flagging both gaps here rather than silently fixing them, per this task's
  instructions.
- **Neither `verify-telemetry.sh` nor `verify-skill.sh` actually checks agent
  (`subagent_type`) invocation**, despite the modernization plan's description of item 4
  claiming "`verify-telemetry.sh` already does this." Checked: neither script's source
  greps for `subagent_type` or the `Agent`/`Task` tool name. `lib/project.sh` implements
  `smoke_agent_invoked` directly (a small jq query against `stream-json` tool_use entries,
  with a raw-substring fallback) rather than reinventing telemetry parsing wholesale.

---

## Design decisions worth knowing

### Deterministic first, LLM canary alone, LLM opt-in concurrent

`hooks-health`, `scaffold-integrity`, and `artifact-contracts` run first and serially — none
needs an LLM, together they finish in single-digit seconds, and if a registered hook cannot
even load or an artifact contract has drifted, every downstream behavioral assertion is
noise. Fail fast and cheap.

The default set has no LLM scenario. When `--with-llm` pulls in `implement-one-task`,
`prd-run`, `trd-run`, `debug-path` and the rest, the LLM scenarios run **concurrently** — this is not an optimisation, it's
what keeps a full `--with-llm` pass from blowing past ten minutes. Measured serially the LLM
scenarios cost 352s + 297s + 291s + ~380s ≈ over 22 minutes; concurrently the total is the
slowest one, roughly 6 minutes. They are independent by construction — each builds its own
throwaway project in its own temp dir — so the only shared resource is the API.

If you add a deterministic scenario, add it to the serial fail-fast set. If you add an LLM
scenario, decide deliberately whether it belongs in the default set (it should be rare — see
"Why deterministic checks are the default" above) or the opt-in set, and add it to the
concurrent group either way unless it genuinely cannot share the machine.

### No model override — the harness tests what ships

An earlier version of this harness defaulted `CLAUDE_CODE_SUBAGENT_MODEL` to Haiku, because it cut
a scenario from 483s to 315s and made a ten-minute target reachable.

**That was wrong, and the reasoning is worth keeping.** A harness that runs the agents on a model
nobody ships is not testing the product. Every assertion would have been validating a configuration
that never reaches a user, and any regression that manifests only on the shipped models would have
been invisible to precisely the thing whose job is to catch it. The ten-minute figure was a
convenience target; fidelity outranks it.

The agents run on their declared models — Opus for `product-manager`, `spec-planner`,
`technical-architect`, `code-reviewer`, `code-simplifier`, `app-debugger`; Sonnet for the
implementers and `verify-app`. That is what a user gets, so that is what gets tested.

Set `CLAUDE_CODE_SUBAGENT_MODEL` yourself if you want a faster local loop, but **a result produced
that way must never be recorded as a baseline.**

The corollary: per-scenario caps are sized for the real models. `prd-run` takes ~480s on them, and
an earlier 500s cap produced a *false failure* — the command was working, it just ran out of clock.
The fix for slow is a bigger cap, never a smaller model.

Concurrency is the one legitimate speedup, because it does not change what runs.

### Skipped is not passed

Every LLM scenario (`implement-one-task`, `prd-run`, `trd-run`, `debug-path` and the rest,
all under `--with-llm`) needs the `claude` CLI. Where it is absent — CI, a fresh clone — they
**skip**, and a skip is reported distinctly and never counted as a pass. A harness that
silently degrades to "all green, nothing ran" is worse than no harness. The three
deterministic scenarios need no CLI and still run everywhere.

### bash 4+

The runner uses associative arrays. macOS ships bash 3.2 as `/bin/bash`, where `declare -A` is
unsupported and `[hooks-health]=15` parses as an arithmetic subscript — failing with the
thoroughly unhelpful `hooks: unbound variable`. There is an explicit version guard so the failure
is actionable.

## What this deliberately does NOT do

- **Judge output quality.** Whether the PRD is *good* is `test/evals/`'s question, and it is
  dormant on purpose (see `test/evals/README.md`).
- **Run in CI as a gate.** It needs the `claude` CLI and costs real tokens. It is a pre-commit tool.
- **Assert timing.** Elapsed times in `baseline.json` are indicative; machine, network, and model
  all move them. The assertion **counts** are the meaningful comparison — a count dropping means a
  check silently stopped running.

## Recapturing the baseline

`baseline.json` is committed and should be updated **deliberately**, never silently on every run.
Auto-overwriting is how a regression quietly becomes the new normal. Recapture when you have
consciously changed what the harness covers, and say so in the commit message.

## Why `implement-one-task` costs ~740s and the 4.1.3 baseline does not compare

Investigated 2026-08-28 with `analyze-session.js` against a preserved session
(`SMOKE_KEEP=1`). The run decomposes as:

| phase | time | share |
|---|---|---|
| preflight — parse TRD, build graph, branch, state, pointer | 123s | 17% |
| `Workflow(implement-phase)` — implementation + phase gate | 251s | 35% |
| **§7.1 feature-scale hardening + applying findings** | **353s** | **48%** |

**The 341s baseline was captured 2026-08-13 at 4.1.3. §7.1's hardening wave was added
2026-08-16 in `5fe2109` (item 8's rework).** It did not exist when the baseline was measured,
and it is nearly half the run. Comparing today against that baseline conflates "slower" with
"does more".

**The hardening wave is not waste.** On this trivial fixture — one task, one file — its three
`code-reviewer` lenses returned **7 findings (4 applied, 3 open)**, one of them a genuine
release blocker: `.claude/lib/agent-routing.js` missing from scaffolded projects, found
independently the same day by `scaffold-project.test.sh`. It also is not mostly waiting: 128
records and 42 Bash calls follow the dispatch, which is the lead investigating and applying
what came back.

**Two hypotheses were investigated and DISPROVED. Do not re-derive them:**

- *Model routing* — "implementation ran on Opus, not Sonnet". The `an implementer agent
  invoked` assertion could not pass since item 8 (it greps the lead session for `Agent`/`Task`
  calls, but dispatch moved inside `Workflow`). The assertion was blind; routing was fine. Now
  fixed, and it passes naming `backend-implementer`.
- *Hook latency* — "~16.6s per Stop/SubagentStop". That is `score.js`'s `meanMs`, which pays
  `claude -p` process startup per case; it measures the offline corpus harness, not the hook.
  Real in-session cost is **~4.6s mean / 2.2s median**. Removing the `SubagentStop` judge saved
  ~40s of 774s, not the 100–130s the inflated figure predicted.

**The open proportionality question** (not a defect): §7.1 dispatches three Opus lenses
unconditionally, and its own rationale is that "interaction risk between phases only exists
once every phase is assembled". On a SINGLE-phase TRD the cross-phase lens has nothing to
examine by construction. Scaling that wave to feature size is the one change here that costs
no coverage — but the other two lenses demonstrably earn their place, so this is a sizing
decision, not a removal.
