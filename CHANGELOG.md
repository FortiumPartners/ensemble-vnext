# Changelog

All notable changes to ensemble-vnext are documented in this file.

**Versioning during the modernization run:** items 1–9 of
`docs/modernization/2026-08-improvement-plan.md` land as successive **patch** releases
(4.1.x), including ones that remove commands or otherwise break compatibility. Nothing in
this run is exposed to users until the whole sequence completes, so burning a minor or major
number per item would land users on 4.9+ or 9.0.0 for what is one coordinated change. The
breaking changes are still labelled as such below. A single minor/major bump marks the point
the work is actually released.

## [Unreleased]

### Changed

- **Publishing is now opt-in.** No document or design becomes a claude.ai page unless the run
  carries `--publish` or `ensemble.publishArtifacts` names its kind `true`. This changes what an
  existing project does: one holding `true` (the old shipped value) or no setting stops publishing
  TRDs, `/task` reports, design canvases and the system page, without its settings file being
  rewritten. To turn a kind back on, name it, for example `{"trd": true, "report": true}`; a design
  canvas needs both, `"design": true, "design-system": true`. `false` still beats `--publish`, and
  pages already published are left alone.
- **Design commands complete with publishing off** instead of ending STUCK, and `/create-design`,
  `/refine-design`, `/design-system` and `/sync-design` accept `--publish`. A later publishing run
  brings a recorded or new canvas up to date, including work done while it was off. Asking to
  publish with no Artifact tool still ends STUCK.
- **Phase gates run less, and every suite runs in full once before the review.** A gate runs unit
  suites in full and integration and e2e tests only as far as the phase's changes reach. After the
  last phase, `/implement-trd` runs every suite in full (§7.1a). `/audit-build` does not close a
  feature whose full-suite record is missing or red, and rechecks what changed since that run.
- **`/plan --implement` closes open questions before it builds.** At medium weight, when the TRD
  still has open questions after the audit, `/plan` runs `/refine-trd` unattended and starts
  `/implement-trd` only once none is left; if refine cannot finish, the run ends STUCK with nothing
  built. Without `--implement`, NEXT names `/refine-trd`, now for every kind. The decisions taken
  for you lead the final readout's DECISIONS.
- **`/refine-trd`** can be started by an agent, and takes `--chained` (for callers) and `--source`.
  It judges a PRD-less TRD against its `/plan` investigation record, never strikes what the source
  asks for, and records closed questions in a `## Decided Questions` table.

Projects get these on `/rebase-project`.

### Measured (this change against its merge base)

The same 14-file change through `/plan --implement`, three counted runs with the refine step and
three without, each with 2 to 5 questions still open after the audit.

- **Open questions when the build started:** 0, was 2 to 5. Better.
- **Delivered result:** same. All six runs passed audit and verification, and all 14 handlers did what was asked.
- **Wall-clock time:** same, within run-to-run spread: 1132 to 1365 s, against 953 to 1294 s.
- **Total tokens:** same, within spread: 27.4M to 32.4M, against 26.7M to 28.3M. Estimated cost leaned higher (median $17.78 against $16.74), with the ranges barely overlapping.
- **The refine step itself:** 132 to 154 s and 1.7M to 2.0M tokens a run.
- **Contradiction:** `/refine-trd` on a TRD with a planted contradiction ended STUCK, naming both sides.
- **Dropped report lines:** in all three runs with the refine step, `/plan` printed neither refine's `RETURN` line nor its `OWNER-CALL` lines, and one run also skipped refine's artifact record. The live-run checker did not look, and passed them. A tightened checker then failed all three; since `/plan` no longer needs the lines (below), it now only notes them, and just the run that skipped the record fails. A reworked instruction did not help: two later full runs on it printed neither line and built anyway. So `/plan` no longer depends on a typed line: it builds only when the TRD's open-question count is zero, and a refine that cannot finish leaves the contradiction as an open question. Proven live with one run each: the normal run decided 2 questions, built, and opened its DECISIONS with them; the contradiction run ended `COMMAND STUCK: /plan` naming the contradiction, with no build and no commit.
- **Still unproven:** in that STUCK run, the two decisions refine took for you were the first two DECISIONS bullets; only their ids were missing, and the checker fails the run for it. The instruction for that readout now leads each line with its id, as the build readout's does. Two later contradiction runs through `/plan` both ended STUCK with nothing built, but refine marked none of its decisions as taken for you in either, so the new wording has not been exercised live.
- **A contradiction no open question recorded:** `/refine-trd --auto --chained` on a fixture TRD with two contradicting tasks and `none` under Open Questions wrote the contradiction there as a row; the open-question count went from 0 to 1, which is what stops `/plan`. One run.
- **Contradiction through `/plan`:** two requirements that cannot both hold, six attempts. Five reached the refine step and `/plan` ended `COMMAND STUCK` naming the contradiction, with nothing built and no commit; one of the five printed refine's `RETURN → STUCK` line. In the sixth, `/plan` ran no audit and no refine, and built the 13 handlers the contradiction did not touch.

- **Measured again on later code, twice.** First re-run, total tokens worse: 30.0M to 32.0M, against 26.7M to 28.3M without. The refine step was then made cheaper (its two agents go out together, the TRD is edited once, and it does not repeat what the audit just checked). Second re-run, three runs: 26.6M to 34.0M (median 28.2M, against 28.0M without), 1091 to 1369 s (median 1129 s, against 1239 s), refine step 64 to 102 s. The ranges overlap, so neither counts as worse under the rule fixed beforehand. All nine runs with the step taken together still lean higher on tokens (median 30.0M). The later runs ran one at a time inside this repository; the runs without were not repeated.
- **Report lines printed by code.** `trd-parser.js` now prints refine's `RETURN` and `OWNER-CALL` lines (`--refine-return`) and the readout's "Taken for you" lines with their ids (`--owner-calls`). Both appeared in the three second re-run builds. A standalone `/refine-trd` readout opens with the TRD and the source file's path.

The only measure that improved is the one the step improves by design; these runs do not show
better software. One control run is left out: `/plan` sized it small, so it had no audit.

## [4.17.20] - 2026-12-21

Five changes since 4.17.19 that shrink what Ensemble loads into a session. Before release they were run side by side against 4.17.19 on the same small feature: 6 full runs and 8 implement-only runs on each version.

### Changed

- **The always-loaded rules are smaller.** `command-status.md`, `autonomy.md` and `async-discipline.md` total 11,999 bytes (was 31,731). Rules needed at only one step (run records, artifact links, notifications) moved to `.claude/contracts/command-completion.md`; history went to `docs/rules-history/`. The router's per-turn hint is shorter. Projects get the new contract on `/rebase-project` (PR #288).
- **`/implement-trd`, `/verify-build`, `/audit-build`, `/create-trd` and `/create-prd` are each a core file plus step files read at their step.** Core sizes: `/implement-trd` 20.0 KB (was 215.7 KB), `/verify-build` 16.2 KB (was 77.5 KB), `/audit-build` 14.5 KB (was 49.2 KB), `/create-trd` 19.9 KB (was 61.8 KB), `/create-prd` 15.3 KB (was 39.1 KB). A size test fails when a core passes 20,000 bytes (PRs #287, #289, #291).
- **Subagents get their brief and contracts as file paths to read, not pasted into the prompt** (PR #290).

### Measured (4.17.19 against this release)

- **Tokens at the start of a command, in the main conversation:** `/implement-trd` 36,795, was 108,060 (-66%); `/create-trd` -30%; `/create-prd` -13%.
- **Total tokens and wall-clock time:** unchanged within run-to-run spread. One feature took 14.53M tokens before and 13.70M after; wall time was 672 s before and 751 s after, and the ranges overlap.
- **Quality:** no worse. In 26 of 26 commands the banner was the last line, above the readout (22 of 26 before). No pauses and no Stop-judge blocks on either version; every run built, tested, audited and verified.
- **Bytes per feature:** 334,806 (was 426,723, -22%), not the roughly 120 KB expected. A normal run still reads nearly every step file.
- **Follow-ups found:** in 3 of 14 runs a step file was not read before its step ran, though the outcome was correct; `/create-prd` wall time leaned slower (median 182 s against 119 s, within spread).

## [4.17.19] - 2026-12-19

One change since 4.17.18, from a measurement by Forge's PM of why verification stalls.

### Fixed

- **With no PRD, every TRD objective now gets a success criterion or an untestable note.** Before, only must-pass objectives reached the deriver, so an unmarked one its source section did not restate was dropped with nothing reported. On a section source an objective can now be cited, and both `/implement-trd` and `/verify-build` name untestable notes in the readout. The PRD and spec paths are unchanged. **Behaviour change:** such derives yield more criteria, so a failing one can block `satisfied`. Definitions already on disk are not re-derived. A live derive by a real model has not run yet (PR #284).

## [4.17.18] - 2026-12-13

Two changes since 4.17.17: the end-of-build review judges the tests (Forge's request), and a docs correction.

### Changed

- **The end-of-build review now judges the tests as well as the code.** `/implement-trd` §7.2 passes the instruction in the `code-review` call's arguments. Measured with the instruction: 22 of 22 planted defects found (was 17), 4 of 4 weak or wrong tests (was 0), and 13 of 13 weak or missing tests in unmodified builds (was 0). Cost is 7.2 minutes and $2.96 a run (was 2.9 minutes and $1.77). On unmodified builds it found 11 real non-test flaws against 14, one run each, so the difference may be chance (PR #282).

### Fixed

- **The Fly.io Django example READMEs say Django 5.2, matching the pinned version (PR #280).**

## [4.17.17] - 2026-12-12

Six changes since 4.17.16: a scaffold fix, a `CLAUDE.md` size warning and a `/cleanup-project` follow-up Forge asked for, security pins in three skill examples, two governance edits, and old session logs removed from test fixtures.

### Added

- **Warning when `CLAUDE.md` grows too large.** `/update-project` and `/rebase-project` report it in ISSUES when the file is over 40 KB (40960 bytes), via `claude-md-size.js` (PR #276). `/create-trd` and `/plan` now state that `CLAUDE.md` is not a design record and a TRD plans a change to it only for a rule or command every session needs. Nothing is edited or trimmed automatically.
- **`/cleanup-project` moves design notes out of `CLAUDE.md`.** Text about how one feature works, or why it was built so, goes to `docs/claude-md-notes.md` and one plain-path pointer is left behind. Each move is copied with `sed`, checked, and `CLAUDE.md` is replaced only if nothing else was lost. Anything unclear stays (PR #277).

### Fixed

- **A relative `--plugin-dir` now installs the plugin.** `scaffold-project.sh` read it against the target folder, so scaffold and `--refresh` exited 0 having copied no agents, commands or hooks. It is now resolved against the caller's working directory in every mode (PR #275).
- **A bad `--plugin-dir` now fails.** An empty value, a path that is not a readable directory, or a directory holding no plugin content exits 1, names the option and writes nothing (`--stamp-version` still needs only the plugin manifest). **Behaviour change:** these used to exit 0.

### Removed

- **Committed `.claude-sessions` logs deleted from the test fixtures (PR #269).**

### Security

- **certifi and anyio pinned in the three Fly.io skill example requirements files (PR #273).** certifi 2026.11.20 in each (GHSA-6q48-6c7w-9gw2) and anyio 4.14.2 in `python-fastapi-async` (GHSA-82r6-8w77-94w6). Documentation examples only; nothing here deploys them.

### Governance

- **`stack.md` lists br 0.6.0 (beads) as an optional dependency; constitution 1.6.1 corrects its stale "no `SessionEnd` hook" line (PR #274).** Both owner-approved; no rule changed.

## [4.17.16] - 2026-12-05

Three changes since 4.17.15: two fixes Forge asked for, and a security bump in two skill examples. Releases are now approved by Ensemble's Forge PM when CI on `main` is green (constitution 1.6.0).

### Fixed

- **Scratch-folder removals no longer set off Claude Code's dangerous-removal dialog (PR #268).** Commands and agent prompts delete scratch folders in the one shape Claude Code's removal check accepts; `rm-shape.test.js` holds the line. Forge counted 91 of its 129 permission prompts from that dialog.
- **The verifier's notes are committed with the feature (PR #270).** The functional-verification loop appends to `.claude/verification-notes.md`, but nothing committed it, so the notes never reached `main` and kept finished worktrees dirty (and their sessions alive, for up to 2.3 days). New `record-files.js commit-notes` commits that one file by pathspec, only on the work's own non-default branch, called from `/ship-build`'s push step, `/close-feature`, `/implement-trd`'s final push and `/verify-build`.

### Security

- **gunicorn 21.2.0 → 22.0.0 in the two Fly.io skill example requirements files (PR #233; supersedes Dependabot #218).** Closes four high-severity alerts (CVE-2024-1135 and CVE-2024-6827, request smuggling, in each file).

### Governance

- **Constitution 1.6.0:** releases are delegated to Ensemble's Forge PM when CI on `main` is green at the commit to be tagged; a failing check, security or credentials keep a release with the owner.

### Known open

- Issue #271: neither fix is proven live yet (the dialog against a real session; the notes commit through a real `/ship-build` against GitHub).

## [4.17.15] - 2026-12-04

Twenty-two changes since 4.17.14. Most are the Sunstone-metrics work: with the new `ensemble.sunstoneMetrics` setting on (it is off by default), Ensemble writes its usage, run traces, command lifecycle events, review runs, eval results and requirement figures in the file formats Sunstone's own readers accept, checked against Sunstone's captured outputs. Alongside it: optional beads (`br`) task tracking, per-task times and phase coverage in `implement.json`, and a fix for headless `/implement-trd` handing its whole job to one agent. This repository turns the setting on for itself (#266).

### Added

- **The `ensemble.sunstoneMetrics` switch and the kit every Sunstone-form output uses (PR #243).** Default `false` in both template settings files, backfilled so an owner's value survives `--refresh` and `/rebase-project`. `packages/core/lib/sunstone-mode.js` is the only reader of the setting (on only for exactly `true`) and holds the writers, which refuse to write while the switch is off, outside `.ensemble/`, or through a symlink. Sunstone's conformance captures (commit c9a147fe) are copied to `test/fixtures/sunstone/` with its LICENSE and NOTICE, and `test/helpers/sunstone-form.js` checks an output against them.
- **Usage telemetry in Sunstone form (PR #246).** A hook appends tool, skill and agent use to `.ensemble/telemetry/usage.jsonl`, the router records command lines, and `usage-stats.js` summarises them.
- **Run traces per command run (PR #250)**, with `run-trace-summary.js` to read them.
- **Command lifecycle events (PR #251).** A framework command's start and true end (COMMAND COMPLETE → succeeded, COMMAND STUCK → failed, session end or the next command → cancelled) are delivered to the handlers in `.ensemble/hooks.yaml`, only for a project trusted in `~/.ensemble/trusted-hooks.json`, in Sunstone's payload form.
- **Requirement and completion figures in Sunstone form (PR #247)**, written as reports during `/implement-trd`.
- **Eval results in Sunstone's file formats (PR #253, issue #130).**
- **Review runs in Sunstone form (PR #258).** Each end-of-run `/code-review` and each `/ship-build` findings round leaves `.ensemble/pr-review/run/<runId>/final.json` and a review trace; adds a port of Sunstone's `pr-review-timing.js` and a `calls` log on `shipped.json`.
- **Review wall-time cohort and grading (PR #259).** `review-walltime.js` (a port of Sunstone's `pr-review-walltime.js`) and `review-cohort.js`, which builds cohorts from our own review records; our baseline is committed as `docs/guides/review-walltime-baseline-2026-12-03.json` (71 reviews on 38 PRs). Tiers by TRD task count: 1–3 low, 4–9 medium, 10+ high.
- **PR cohort review metrics (PR #245).** `packages/core/scripts/pr-metrics.js` ports Sunstone's `computeMetrics`, `compareCohorts` and `redact`, with `metrics`, `metrics-compare`, `first-review-latency`, `open-to-merge` and a read-only `collect`; output matches Sunstone's captures byte for byte.
- **`sunstone-evals.js coverage-tree` lets Sunstone's own `computeCoverage` read our eval coverage (with `ensemble.sunstoneMetrics` on; PR #263).** Sunstone's function looked for `packages/<package>/skills/<skill>/SKILL.md` and `evals/skills/<skill>/eval.json`, found neither in this repository and reported 0 skills. The new verb writes a gitignored copy of the skill layout (default `evals/sunstone-tree`) and an `eval.json` and `fixture/` for each skill our `coverage` calls evaluated. It never overwrites or deletes a file it did not generate. The generated evals are readable for coverage, not runnable by Sunstone (most specs' starting files live in another repository). `coverage` is unchanged.
- **Per-agent figures on span traces, measured from the subagent's own transcript (with `ensemble.sunstoneMetrics` on; PR #255).** Each `task` and `subagent` span in a run trace now ends with Sunstone's attributes (`state`, `last_message_ts`, then `tool_calls`, `turns`, `retries`, `rate_limits`, `effort`, `model`, each followed by its `<figure>_reason` when it is `null`), counted from the transcript the dispatch ledger's stop row points at (`agent_transcript_path`) and only over lines at or before that stop row. `retries` is always `null` with a reason (nothing counts retries); an unreadable transcript gives `null` figures with a reason, never 0. New `packages/core/lib/agent-stats.js`; Sunstone's own `parseAgentStats` (vendored unmodified under `test/fixtures/sunstone/reference/development/`, pinned by SHA-256) accepts every payload written, and the captured `trace-run1.jsonl` is now committed as a fixture.
- **`token-usage.js` counts subagent transcripts, groups by agent type, and prints a USD estimate (PR #255).** It now reads `<session>/subagents/**/agent-*.jsonl` (workflow agents included), gains `--by agent` (the main session as `main`, with each group's measured agent time) and `--root <dir>`, and shows USD per group computed from the new `packages/core/lib/model-prices.json` (each row sourced and dated). The figure is always labelled an estimate of API list price, and a model with no price row is counted as unpriced, never as 0. This replaces the earlier "no pricing" and "subagent turns are not counted" stance.
- **Optional beads (`br`) tracking that mirrors TRD tasks (PR #254).** Off by default (`ensemble.beads`). Mirrors TRD tasks into a beads store the way Sunstone's build does.
- **Per-task start and end times (PR #240).** Each task in `implement.json` gets `started_at` and `completed_at`, taken from the dispatch ledger.
- **Phase-gate coverage on each checkpoint (PR #241).** The phase gate returns unit and integration coverage (a percentage, or `null` with a reason, never 0 for unknown) and `checkpoint()` stores it. Recorded only; it never decides whether a phase passes.
- **A persistent command run log (PR #242).** An append-only `.trd-state/_command-log.jsonl` of framework command runs (start, end, cancelled), arguments redacted.

### Fixed

- **A headless `/implement-trd` handed its whole job to one agent (PR #262).** An example line in the command named an agent with a leading at-sign, which Claude Code reads as the user asking for that agent: 3 of 3 headless runs did so; with the at-sign removed, 3 of 3 followed the command. A test now blocks that form in every command and skill prompt; `implement-start.js` runs first and writes `implement.json`, so a skipped run leaves a trace; `check-implement-pipeline.js` flags a session log that skipped the process.
- **Three beads defects left open by PR #254 (PR #257, issue #256 items 2 and 3).** The SubagentStop hook closed the wrong feature's bead (it now finds the feature whose `implement.json` has the task in progress); a resumed run took the wrong phase's coverage; an apostrophe broke the phase command.
- **Bead task titles keep the plan's backticks (PR #261)**, as Sunstone's do. Titles are still cut at 480 characters, and markup now counts toward that.
- **`req-status` counts tests held in a separate task (PR #260).** On the sample plan, 1 satisfied and 3 not planned became 4 satisfied.
- **Review-timing follow-ups (PR #264).** Headless end-of-run reviews are found, so their `final.json` and trace are written; the review's base commit is recorded at dispatch (`baseSha` was null for `main...HEAD`); the traceability report uses the project's declared test runner, not always Jest; and the traceability chain and `req-status` now share one rule for which tasks test a requirement.
- **`.ensemble/telemetry/` is git-ignored (PR #265).** The usage hook now creates `.ensemble/telemetry/.gitignore` (`*`) when absent, so `usage.jsonl` can no longer be committed by accident.

### Changed

- **This repository turns `ensemble.sunstoneMetrics` on in its own `.claude/settings.json` (PR #266, owner request).** The shipped default stays off.

### Known open

- #249 (Sunstone metrics caveats): the traceability report's COMPLETE and NO_CHAIN verdicts have no test; that `/implement-trd` writes and commits its reports during a live run is shown by prose checks only; the issue still lists the live PR-metrics `collect | metrics` run as not done.
- #252 (command lifecycle events, PR #251): the live headless proof waits on how a live run gets a trust record; the handler process-group kill is proven on macOS only; `.claude/rules/constitution.md` still says there is no `SessionEnd` hook, but `command-log.js` now runs on one, and that line needs the owner's edit.
- #256 (beads, PR #254): no live run against real `br` 0.6.0 (needs `br` and a Rust toolchain); whether `br` belongs in `stack.md` is the owner's decision. Its three review findings were fixed in PR #257.
- #238 and #235 from 4.17.14 remain open.

## [4.17.14] - 2026-12-02

Two changes since 4.17.13: the functional-verification setup check accepts a product served from its own declared checkout (#237), and in-range security dependency bumps (#234).

### Fixed

- **The verification setup check can pass for a product served from a checkout other than the feature's (PR #237).** Forge serves itself from its production checkout while features are built in separate worktrees, so the check could never pass: the running build's commit had to equal the feature's HEAD, and a port held by another checkout was refused. An environment may now declare `servedFrom`, the checkout that serves it. With it declared, a running build that contains the feature's HEAD reads `matches`, and a listener in that checkout reads `declared-checkout`. Environments that declare nothing behave exactly as before.

### Security

- **In-range dependency bumps (PR #234).** Lockfile-only `npm audit fix` in the root and `packages/core/hooks`: `cross-spawn` 7.1.2 (an osv-scanner critical), plus `js-yaml`, `browserslist`, `brace-expansion` and `minimatch` for the open Dependabot highs, and the Fly.io skill example's Django to 5.2.17. The hooks' dev test runner moved from jest 30.2.0 to 30.5.2 inside its declared range; 18 moderate advisories remain there through jest's own dependencies (#235).

### Known open

- #238 (setup check): no live Forge verification run has used `servedFrom` yet; the TRD came from a brief, not a PRD; the second audit round was limited to the first round's defects.
- #235: 18 moderate npm advisories in `packages/core/hooks` via jest 30.5.

## [4.17.13] - 2026-11-28

Four fixes since 4.17.12: the Jest battery on a clean `main` (#207), the critical Dependabot alerts (#215), a documentation-only `/plan` that could not be closed (#223), and the merge step's sync-head check (#225).

### Fixed

- **The Jest battery passes on a clean `main` (issue #138, PR #207).** Four test files failed for environment reasons. `status.test.js` now uses real temporary directories, and `mock-fs` (broken on Node 26) is removed from both manifests and lockfiles. Without Playwright's Chromium and with `CI` unset, the browser-driven design tests skip and name `npx playwright install chromium`; with `CI` set they still fail, so CI cannot pass on a missing browser.
- **The 17 critical Dependabot alerts are cleared (issue #206, PR #215).** The eval-run archive `test/evals/analysis-archive/` (481 files, kept in git history) is deleted. The Fly.io skill examples, which ship with the plugin, move to `next` and `eslint-config-next` 15.5.29 and `Django` 5.1.14. Open critical alerts went from 17 to 0; 22 high, 22 medium and 8 low remain (#2).
- **A documentation-only `/plan` can no longer leave work that cannot be closed (issue #198, PR #223).** One `/plan --implement` run edited two docs files itself and wrote no TRD, so `/audit-build` and `/close-feature` ended STUCK. `plan.md` now says every weight writes its TRD before the hand-off, a docs-only change included, and that `/plan` never makes the implementation edits itself. `plan()` in `fix-plan.js` refuses an implementing hand-off whose TRD (or sweep file) is not on disk; the run may write it and retry once, and otherwise ends COMMAND STUCK.
- **The merge step's sync-head check (issues #139, #142, #143, #144, PR #225).** `/ship-build`'s merge step checks that the checkout has caught up with its branch before merging. A PR head with no earlier review to compare against is now reported as "unjudged", not as another writer's push. A resume whose own unpushed merge of the base has diverged now redoes that merge instead of stopping. The five smaller findings of #144 are fixed, git calls go through one shared wrapper (#139), and submodule changes marked `ignore = all` are now seen by the sync-head check and the custody gate, which makes the gate stricter than before.

### Known open

Each fix's audit passed with caveats, filed as issues so that someone decides on each:

- #214 (Jest battery): no test proves the browser tests never skip when `CI` is set, or that only the "Executable doesn't exist" error counts as a missing browser; one permission-denied test passes whether or not the read fails; 6 tests fail when the checkout sits under `/tmp` with setgid folders.
- #222 (Dependabot): no test checks the new example pins or that the archive is gone; one scaffold test failed intermittently under load, cause unknown.
- #224 (docs-only `/plan`): not checked live on a README-only change; no test keeps the vendored `.claude/lib/fix-plan.js` identical to `packages/core/lib/fix-plan.js`.
- #226 (sync head): the second audit round re-checked only the first round's defects; no resume with two writers has run on real GitHub, and no live model session has followed the new merge contract.
- #227: in its first week the graded merge (4.17.12) resolved none of the 10 Storybook clashes that reached it; six were real clashes, and narrower rules are proposed there.

## [4.17.12] - 2026-11-21

Two changes since 4.17.11: three fixes from #189, and **the graded merge** (#191, #192, #193, #196, #199), below.

### Fixed in #189

- **The stop check marks only Ensemble's own commands active, and never presses for irreversible, production or credential acts.** A slash command that is not one of this framework's is no longer treated as a running command, so the stop judge's mid-command-pause rule does not apply to it. Asking before an irreversible, production or credentials step is never read as a pause.
- **The build audit can close a feature.** Coverage objectives are counted against the coverage actually measured, and a requirement that is only deferred counts as deferred, not as a gap, so a feature is no longer held open by something that cannot be covered.
- **Functional verification re-checks build identity after each Exercise pass.** When the project declares no way to tell which build is running, it reports "build identity not checkable" instead of passing silently.

The graded merge: `/ship-build` no longer stops on every clash with the base branch. It resolves the plainly mechanical ones in place and stops, with the files and the clash named, on the rest.

**For Storybook's PM:** now that this has shipped, you may turn on Forge's `ship_queue` `merge` scope; that setting is yours to make, and nothing in Forge or Storybook was changed here.

### Added

- **`/ship-build` resolves mechanical base-branch conflicts in place (issue #97, its graded-merge part).** When the base clashes with the PR head in more than record files, `merge-resolve.js` grades each conflicted file with `conflict-classifier.js`. A clash is mechanical when both sides made the same edit, both added entries to a list (imports, exports, a manifest, a dependency list), or the two sides edited different lines. For those the model edits only the conflict hunks; the library then runs lint, typecheck and the affected tests, commits the merge, and the step pushes it with a plain `git push` (a fast-forward) and waits for CI on the merged head. The checks come from `ensemble.mergeChecks` in `.claude/settings.json`, or are detected (a `lint` script, `tsc --noEmit`, `jest --findRelatedTests`), and are read from the branch as it was before the merge.
- **What still stops, and why.** A behavioural clash (both sides changed the same lines differently, a file deleted on one side, a binary file, a hunk over 500 lines a side) aborts the merge and ends in a COMMAND STUCK naming the files and the clash, so a person or Forge's resolver can take it from there. So does any file under `.claude/rules/` (owner-governed) or a TRD other than the shipped feature's own, at once and even beside mechanical files. Checks still failing after two fix attempts leave the merge in place for repair by hand. The run never force-pushes and never rebases a published branch.
- **Where the resolution is recorded.** Every graded merge, resolved or stopped, is written to the run's ship record (`shipped.json`, the merge step's `data.resolution`): outcome, class, each file, the checks run and their result, the re-proof scope, and the failed-attempt count. [The guide](docs/guides/ship-build.md#the-graded-merge) lists the fields.

### Fixed

- **A pull request that became conflicted no longer waits forever for CI (issue #136).** GitHub starts no CI on a conflicted PR, so `wait-ci` used to wait on a run that never came (about 8 of Storybook's 32 stopped runs). `wait-ci` now reads the PR's mergeability first, polling while GitHub has not computed it; a conflicted PR returns `conflicted` at once and the run goes to the `merge` step, which resolves or stops as above.
- **`merge-resolve.js` is now delivered to projects.** It was missing from `packages/full/lib/`, so a scaffold or `--refresh` installed the classifier but not the resolver; the live proof below found this and #196 fixed it.

- **Custody no longer re-proves everything after a base merge that changed a file on both sides.** A file the feature and the base both edited, which git merged without a conflict (a schema, a barrel file, a framework config), used to read as an unnamed modified path and widen the re-proof to every must-pass criterion; Storybook's read-along-epub run was refused that way on `prisma/schema.prisma`, `lib/domain/index.ts` and two more. It is now excused when the head's copy is exactly a clean three-way merge of the base's change onto the anchor's copy, so only criteria whose covers name the file are re-proved. A feature edit after the anchor or a hand-resolved conflict still widens. One Storybook row (develop's `next.config.ts` pulling in 4 video-ending criteria) could not be reproduced from the stop table and is recorded as a skipped test.

### Live proof of the graded merge

Run on 2026-11-21 against `islayjames/ship-build-live-test`, from the report `.trd-state/ship-graded-merge/live-proof-report.md`. Three runs behaved as specified. A mechanical clash (both sides added a line to a list file) was resolved in place, checked (lint and test passed), pushed without force and merged in the same run (PR #7). A behavioural clash (`wave` worded two ways) stopped at the merge step, naming `src/greet.sh` and `test/run-tests.sh` and the clash, with nothing pushed (PR #8). A PR made conflicted after CI had passed went to the merge step 9 seconds after the run reached `wait-ci`, without waiting on CI, and was then resolved and merged (PR #9). Each ship record carries its resolution entry.

Three things the proof did not show or did not run as specified:

- **The proof did not exercise the shipped package.** When it ran, `merge-resolve.js` was not linked into `packages/full/lib/`, so the fixture got a hand-copied file. The link has since landed (#196); no live run was repeated on it.
- **The narrowed re-proof was not shown.** The fixture features had no success definition, so every entry reads `criteria: none` and no custody refusal was seen to attribute to, or clear of, the in-place resolution.
- **Checks needed configuration.** The fixture has no `package.json`, so detection found nothing; the run set `ensemble.mergeChecks` in the fixture's settings.

### Known open

- #190: the build audit has no durable coverage figure outside `/implement-trd` (a standalone `/audit-build` counts every coverage objective as a gap); and the new stop-check wording for production and credential questions has not been replayed against real violations.
- #194: no test for a conflicted `wait-ci` reached inside the merge step's retry loop, none for the re-poll while GitHub has not computed mergeability, and the fix is not yet proven on real GitHub.
- #195: the conflict classifier's TRD was not checked against its roadmap item, and the classifier has not run on a real GitHub conflict.
- #197: the narrowed re-proof after a merge was not shown live (the fixture had no success definition); projects without `package.json` must set `ensemble.mergeChecks`; the local `shipped.json` reads `running` after a merge (the full record is on the records ref); fixture sessions inside this repository load its 154.6k characters of instructions.
- #198: a docs-only `/plan --implement` leaves no TRD, so neither `/audit-build` nor `/close-feature` can close the feature.

## [4.17.11] - 2026-11-20

Five changes since 4.17.10. **A rebase is now a script run instead of a long model session** (#181, #183): `scaffold-project.sh --rebase` works out, file by file, what to add, replace, remove or leave alone, and reports it as one line of JSON; `/rebase-project` calls it and keeps the owner's edits to vendored files as conflicts rather than overwriting them. A full rebase took 36.3 s (was 111.7 s) and a dry run 31.4 s (was 89.5 s). Also: `token-usage.js` counts each message once (#179), the Stop judge no longer blocks on a monitor the platform armed by itself (#185), and four rebase follow-ups (#186).

### Changed

- **`/rebase-project` is now a thin caller of `scaffold-project.sh --rebase` (#183).** One engine call does the update; the model resolves only the conflicts it reports (a file: git history shows no owner commit, replace; otherwise merge or keep the owner's copy, never discard; settings: resolve or leave) and writes the readout. The old Step 4.x tables, the `--agent-status` / `--sync-agents` comparison and the recomputation of skills from `stack.md` are gone. A skill is added by copying its folder from the plugin's `skills-lib/` into `.claude/skills/`. `/init-project`, the reference docs and the install and architecture guides are corrected to match.

### Added

- **`scaffold-project.sh --rebase --plugin-dir DIR [project]`: a deterministic rebase of the vendored `.claude/` runtime (#181).** It renders the plugin as a scaffold would install it (outside the project), then classifies every installed path. A framework file that matches an older shipped version is replaced. A file the owner edited is reported as a conflict and left untouched. A file on the retired list is removed. New files are added, and `settings.json` is merged with the owner's keys and registrations kept. `--dry-run` reports the same plan and writes nothing. `--preserve-all` adds new files only for agents and skills, replaces no framework rules and removes nothing. The mode is exclusive with every other mode, `--force`, `--copy-skills` and `--new-only`. The conflict handling treats `autonomy.md` as framework-shipped, not owner-governed, and only `--rebase` removes retired files; `--refresh` does not.
- **`REBASE_RESULT <json>` as the last stdout line.** It carries `mode`, `preserveAll`, `pluginVersion`, per-category `added`, `replaced`, `removed`, `preserved`, `unchanged` (a count) and `conflicts` (`{path, reason}`), the same for `settings`, the ordered `steps` (each `ok`, `skipped` or `failed`), and `error` when the run stopped before writing. Every other message goes to stderr. Exit 0 whenever the run completed, including runs that reported conflicts.
- **Two data files the engine reads.** `packages/core/templates/retired-files.json` lists files the framework no longer ships, so a rebase can delete them. `packages/core/templates/shipped-hashes.json` lists, per installed path, the hash of every version any `v*` release installed, so a rebase can tell "an older shipped version" from "an owner edit".
- **`packages/core/scripts/generate-shipped-hashes.sh`** builds and checks the hash list. `--seed` renders every `v*` tag merged into HEAD and writes the list. `--append <tag>` renders one more tag and adds its hashes without removing any. `--check` exits 1, naming what is wrong, if the list is malformed or does not cover the retired list.
- **New release step for contributors:** before cutting a release, run `packages/core/scripts/generate-shipped-hashes.sh --append <previous tag>` (the newest `v*` tag older than HEAD), so the next rebase recognises the release just before the one being cut as an older shipped version. `CLAUDE.md` does not carry this step yet; it changes through `/update-project`.

### Fixed

- **`token-usage.js` counts each model message once (#179).** Claude Code writes one message as several transcript lines that repeat the same message id and usage block, so token totals were counted two or three times. Totals now keep one usage block per message id (the last one seen). Subagent transcripts are still not read; the script's header says so.
- **The Stop judge no longer treats a monitor the platform armed by itself as an unkept promise (#185).** Publishing an artifact arms a live-updates watch the agent did not start; the `discipline-stop` judge now reads that as no promise of later work. On the shipped prompt, a finished turn with only that watch running was allowed 30 of 30 times, and an unbacked promise was still blocked 10 of 10.
- **Four rebase follow-ups (#186).** With no `selected-skills.txt`, the engine derives the stack skills from `stack.md` instead of installing none; a dry run reports `settings.written: false` (it reported `true`); `/rebase-project` reads the engine's result directly instead of from a fixed `/tmp` file; and the result carries `totals`, which the banner and readout now read.

### Not yet proven

- `/rebase-project` now calls `--rebase` (see Changed), but the rewritten prompt has not been proven live.
- No headless `/rebase-project` run was made against the engine.
- `--refresh`, which runs at SessionStart after every plugin upgrade, still overwrites owner-edited framework files without comparing bytes. Conflict detection therefore protects only edits made since the last upgrade, or with refresh turned off.
- Files installed from an untagged build match no recorded hash and read as conflicts.
- The one live Stop-judge block that prompted #185 never reproduced in replay, so the fix hardens the prompt rather than proving that case fixed.
- Audit caveats left open are filed as #180 (token usage), #182 (rebase engine), #184 (rebase prompt) and #187 (Stop judge).

## [4.17.10] - 2026-11-17

Two fixes requested by customer products. **`/implement-trd` no longer ends without running the verification loop or saying why** (#174, from Forge's PM, measured on dart's plan). **`/plan` sizes work against a recently merged feature and states a size before writing tasks** (#176, from Storybook's PM).

### Fixed

- **A skipped verification loop is recorded, not silent (#174).** When the loop does not run, `verification-state.json` records `outcome: "not-run"` with a reason, the report and the final readout name the same reason, and the feature can no longer close as verified. The derive agent now receives its source by file path, so a very large source can be dispatched, and a derive pass that wrote nothing is retried once. An environment problem reported by the setup check or the Exercise stage is re-checked once before the loop gives up.
- **`/plan` stops building machinery the change does not need (#176).** When the work builds on a feature merged in the last day or two, `/plan` sizes the delta against it and flags tasks that rebuild or re-test what the predecessor already provides. Before writing tasks it states a size as a count of files touched, and the readout says "the description asks for X beyond the change; kept / cut" when the acceptance criteria ask for more than that size supports. A criterion marked must-pass is never cut.

### Not yet proven

- A live `/plan` run on a description that lists extra test suites as acceptance criteria has not been made (#176). A `/plan` run on a project whose `verification.md` allows the loop, and a source near 740 KB, were not run live (#174).
- Follow-ups from the audits are filed as #175 (the readout line has no test; the blocking-policy exit test would pass if the exit were reverted) and in the #176 audit report (three review corrections in `plan.md` have no test pinning them).

## [4.17.9] - 2026-11-17

Eight changes since 4.17.8. **The audit runs before functional verification** (#171), so audit fixes no
longer land after verification and throw its evidence away. **Verification runs are capped per
feature** (#165), **re-proof scope is narrowed** (#153, #154, #155, #161, #164), **phase gates stop
rerunning suites and CI gets a time budget** (#156, #158), **designs mark up to 8 Core boards** (#169),
**publishing is set per kind** (#166), and **two design-command defects** are fixed (#150, #152; #159).

**Behaviour changes to know before updating.** Reports no longer publish by default: PRDs, audit reports,
verification reports and check pages get a link only with `--publish` or a per-kind setting;
`ensemble.publishArtifacts: false` still means everything off. `/implement-trd` runs the audit before
functional verification, and the feature closes only after both pass. A feature that reaches its
verification run limit (default 2) gets a ruling request for the product PM instead of a third run.

**Publishing is set per kind (#40).** `ensemble.publishArtifacts` takes three shapes: `true` (the
per-kind defaults), `false` (every publish off, even for a `--publish` request) or an object of
per-kind booleans. By default TRDs, `/task` reports, design rounds and the design system publish;
PRDs, audit reports, verification reports, check pages and the docs-audit change set do not, unless
the run passes the new `--publish` flag. Commands now ask `node .claude/lib/artifacts.js publish
--kind <kind>` instead of reading the setting, and a kind that reads off clears its stored link.
**Behaviour change:** projects that relied on PRDs and reports publishing under the old
`true` now get a link only with `--publish` or `{ "prd": true }`; `false` is unchanged. A test
(`publish-switch-prose.test.js`) fails if a command or contract reads the old boolean again.

**Re-proof scope is narrowed three ways**, so a change re-proves what it can affect and no more
(#153, #154, #155). Quality is kept: a file or criterion nothing can be related to still widens to
the full set.

### Added

- **Audit before functional verification (#171).** `/implement-trd` runs the code audit before the
  functional-verification loop; the feature closes only after both pass.
- **Core boards (#169).** `/create-design` marks at most 8 Core boards (main screens in their normal
  state) with a visible `[Core]` mark. Only a Core board's default frame is must-pass; every other board
  is evidence for review and never fails verification.
- **A shared rerun-scope rule (#157, #161).** New contract `rerun-scope.md`: before any re-verification,
  re-audit, re-proof or CI rerun, read the change since the last green result and choose `none`,
  `targeted` or `full`, and say why. The five re-running commands read it, and a small helper lists the
  files changed since an anchor without deciding anything.
- **Phase gates and CI time (#156, #158, #162).** `/implement-trd` no longer runs a suite again on a
  tree it already ran on, narrows integration and e2e to related tests, runs long suites in the
  background, and records the base branch's failing tests once per feature as a baseline. `ship-setup`
  records a CI budget (default 10 minutes, at most 15), `wait-ci` records wall time against it, and
  `ci-baseline.js` reports a missing superseded-run cancellation. Over budget is one ISSUES line, never a gate.
- **Per-feature verification run limit.** A feature gets at most `ensemble.verificationRunLimit`
  counted verification runs (any integer of at least 1, default 2; an invalid value stops the
  command). At the limit `/verify-build`, `/implement-trd` and `/refine-verification` write
  `ruling-request.md` for the product PM (ship, fix one named thing, or drop; what is shipped or
  dropped is filed as a defect issue) instead of starting another run. Runs are counted by the new
  `verification-runs.js` in `implement.json`; `--reset-state` clears the count, `setup-failure`
  counts, runs before this release are not counted. Refine-verification TRD O4 is marked amended.

### Fixed

- **Design commands (#159, fixes #150 and #152).** `/refine-design` and `/design-system --sync`
  republish from committed files when a recorded canvas or Design System page is not found or not
  readable from this account, keeping the old link as `previous_url`. `/audit-design` separates
  components a design draws from reused library components, reads recorded accessibility caveats, and
  shows a reused component's miss as a known build-side caveat; the design's own faults stay high.
- **Custody no longer doubts proofs over framework files, and narrows by directory (#153).**
  `.claude/**` (except `.claude/rules/**`), `CLAUDE.md`, `.gitattributes` and `.gitignore` are not
  shipped code. When a merge-up changes a shipped file no covers record names, only the criteria
  whose covers share that file's directory are put in doubt; an unrelatable file still widens to
  every must-pass criterion. Custody now states what changed and the scope chosen (`none`,
  `targeted` or `full`) with the reason before it re-proves.
- **Design criteria get covers, and the regression pass stops re-checking everything (#154).**
  `ST-<board>` and `DC-<frame>` criteria get covers built from `docs/ui/<slug>/design-map.json`
  (the page file serving the board's route and the files of the components it names; a board that
  cannot be fully resolved stays uncovered and is reported, never guessed). The regression pass
  re-checks a criterion with no covers only when a changed code-class file relates to it, and the
  report says how many were re-checked, why, and the scope.
- **A named CI job is re-run, not the whole workflow (#155).** A must-pass criterion proven by a
  CI job is re-proved by re-running that job (or the run's failed jobs). A job also red on the base
  branch head is reported as `baseline`, not as a failure of this feature (the criterion stays
  `not_verifiable`). The TRD authoring contract no longer allows a criterion whose only proof is a
  full manual CI run, and the commands that handle a voided, missing or red proof name the
  single-job re-run.

### Not yet proven

- Live runs not made: the verification run limit end to end (#167); the audit-before-verification order
  in a live session (#172); the Core mark on the hosted canvas and the `canvas.json` shape it is written
  into (#170); a republish for a canvas another account owns (#160); a real phase gate on a suite over
  10 minutes and a real `/ship-build` reporting CI time against a budget (#162).
- Follow-ups filed: per-kind publishing (#168), re-proof scope (#163).

## [4.17.8] - 2026-11-13

Three fixes. **`/ship-build --resume` catches up with a moved PR head** instead of ending STUCK and
asking for a hand merge (#141, fixes #98). **Refine commands recommend an option** on every question
they put to the owner (#140, fixes #59). **Five small defects** fixed, each with a test (#147).

### Fixed

- **`/ship-build --resume` no longer stops at custody when the PR head has moved (#98).** The merge
  step now catches up with a moved head itself (new `merge-up.js sync-head` verb: fast-forward, or a
  local merge when only run-record files differ), waits for CI on any head no step has judged, and
  returns a new `moved` result that loops through `collect-findings` before merging. `wait-ci` and
  `collect-findings` record the head they judged as `judgedHead`; a contract's `loop-on` may now list
  several words.
- **Refine commands state a recommended option on every owner question (#59).** `/refine-prd`,
  `/refine-trd`, `/refine-verification` and `/refine-design` mark one option as recommended on each
  `AskUserQuestion` they put to the owner; `refine-recommend-prose.test.js` pins the wording.
- **Five small defects (#147).** Tests no longer read live run records: `implement-state.test.js`
  and `record-criteria-prose.test.js` read fixtures in `__fixtures__` (#134). The seam test's deploy
  token no longer fails on an all-digit 12-character hash prefix (#129). `promoteToTrd` in
  `discovered.js` finds the `[<ref> @ <ts>]` marker anywhere in the cell, so promoting the same
  discoveries twice adds nothing the second time (#73). `save()` in `implement-state.js` creates the
  state folder before its first write (#137). The waived-defects test sets the state file's mtime
  explicitly, removing a timing flake (#146).

### Not yet proven

- No live session has run the new resume path or a refine command following the new rule; tests pin
  the contract and prompt text only. Two `merge-up.js` review edge cases and the unproven live
  behaviour are filed as #142 to #145.
- Seven Jest suites fail only on the maintainers' machines (mock-fs on Node 26, `cp -RL`, design
  render tooling), filed as #138; they pass in CI.

## [4.17.7] - 2026-11-12

**Every failure verification waives is now filed as a defect issue (#130).** Under `Blocking:
must-pass only`, a failure on a criterion not marked must-pass that survives the fix loop no longer
ends as a ledger row: `/audit-build` and `/close-feature` file it as a defect in the project's
tracker (`stack.md` `## Issue Tracker`) and refuse to close the feature until every waived failure
has an issue. This lifts 4.17.6's warning: `Blocking: must-pass only` may now be enabled. Also a
test-only fix for the flaky custody tests (#128).

### Changed

- **Waived failures become defect issues (#130).** New library `waived-defects.js` (`gate`,
  `tracker`, `record-filed`). The issue names the criterion, the failure and its evidence, the
  feature, TRD, branch and ledger row, and says it stays open until someone decides not to fix it;
  no framework step closes it. A criterion a later verification run proves met is retired instead
  of filed. GitHub issues are filed directly; Linear and Jira through their skills. A row that
  cannot be filed stops the close (COMMAND STUCK naming it). With no reachable tracker declared,
  `must-pass only` waives nothing and the run behaves as `all criteria`, saying why.
  `file-followups` never files a row twice. Every `gh` call has a 30s timeout and prompts disabled.
- **Custody tests no longer flake on all-digit hash prefixes (#128).** Three deploy-link tests built
  a build-identity token from a random commit hash, which `custody.js` rightly skips when it is all
  digits (about 1 run in 7 failed). The tests now use a token with a letter; 40 runs in a row pass.

### Not yet proven

- No real GitHub issue has been filed by #130 and no Linear or Jira tracker exercised; tests stub
  `gh`. Audit caveats are filed as issue #131.
- `ship-build.seam.test.js:618` has the same all-digit flake at a 12-character prefix (about 0.4%
  of runs), filed as issue #129.

## [4.17.6] - 2026-11-12

Two pieces of work. **Run records leave the feature branch:** each feature's `.trd-state/<slug>/`
records are written to the git ref `refs/ensemble/records/<slug>` and pushed beside the branch,
so they no longer merge into the base branch or clash between parallel features (#116, #118,
#119, #121, #122, #124; plan `docs/plans/run-records-off-branch/roadmap.md`). **The verification
loop fixes in a targeted loop and proves once at the end** (#114, #115, #117, #120, #123, #125;
plan `docs/plans/verification-targeted-loop/roadmap.md`, issue #113).

### Upgrading

- Run `/rebase-project`. Its records cutover (Step 4.7b) untracks the run records already
  committed in the project (staged, not committed) and seeds a records ref for each in-flight
  feature. Commit the removal on the base branch.
- **Do not set `Blocking: must-pass only` in `verification.md` yet** (lifted in 4.17.7). Under the owner's rule of
  2026-11-12, every failure it lets through must be filed as a defect issue, and that guarantee is
  not built yet (it is the next feature of the verification-loop plan). Until then a waived failure
  reaches the tracker only if `ship.md` lists `file-followups`. The default, `Blocking: all
  criteria`, behaves exactly as before.

### Changed: the verification loop

- **Unmet results are triaged by kind (#115).** Each unmet criterion is a `build-defect`, an
  `evidence-gap` or `not-checkable-here`. Only build defects reach Debug; an evidence gap gets one
  re-capture and is then reported as a definition problem; a not-checkable result is settled once
  and not re-opened on resume unless `verification.md` changed; predictable ones are classified at
  preflight. The setup check tolerates a dev server's cold start.
- **The inner loop fixes by shared cause (#117).** Build defects are grouped by root cause; after a
  Debug pass only one representative per fixed cause is re-checked, not every open criterion.
- **One scoped regression pass at the end (#120).** Met criteria whose covered files changed after
  they were proven, every member of each fixed cause, and met criteria with no covers record are
  re-checked once at the end; a regression gets one more inner round and one more pass, never a
  third.
- **Off-host proof for must-pass criteria (#123).** A must-pass criterion the host cannot run may
  declare, up front, a CI job whose green result on the same commit proves it. The loop never
  accepts a gap by itself.
- **Opt-in blocking policy (#125).** `verification.md` §5c, `Blocking: all criteria` (default,
  unchanged) or `Blocking: must-pass only`: under the latter a run whose remaining failures after
  the fix loop are all on criteria not marked must-pass ends `satisfied`, each failure listed and
  recorded as a product follow-up. A must-pass failure always blocks. See Upgrading.
- **Follow-ups are ranked, product items first (#114).** `file-followups` and `/ship-build`'s
  readout list product, host, tooling, paperwork, then not-verifiable rows.

### Changed: run records off the branch

- **Raw verification output is git-ignored (#116):** evidence folders, findings and judge,
  record and setup scratch files are no longer committed.

`/rebase-project` gains Step 4.7b, the records cutover (`scaffold-project.sh --records-cutover`):
it untracks (staged, never committed) every tracked `.trd-state/` path the ignore lines now cover,
and seeds the records ref of each in-flight feature (one whose branch is checked out in a worktree
and whose folder is not finished); finished features get no ref. The owner commits the removal on
the base branch; the Rollback section names `git restore --staged .trd-state` to undo it and no
longer claims the rebase is exactly one commit's worth of change.

Run records now leave the worktree through `record-ref.js write` and nowhere else. Every command
that used to `git add`/`git commit` its `.trd-state/<feature>/` records (`/implement-trd`,
`/audit-build`, `/close-feature`, `/plan` and its sweep chain, `/amend`, `/sweep`, `/task`,
`/verify-build`, `/refine-verification`, `/ship-build`) runs `node .claude/lib/record-ref.js write
--state-dir .trd-state/<feature> --command /<name> --step "<what happened>"` once, immediately
before its COMMAND COMPLETE or COMMAND STUCK banner (before its RETURN line under `--chained`). The
single rule lives in `.claude/rules/command-status.md`, so commands that only call `artifacts.js
record` need no edit. The outcome is reported, never STUCK: only a failed push, `fallback`,
`failed` and `refused` earn an ISSUES line. The gitignore template gains `.trd-state/*` and
`!.trd-state/_docs-audit/` under a new `# @ignore-only` marker: those lines are appended to
`.gitignore` but `ensure_gitignore untrack` never untracks them (nor any `!` line), so nothing
already tracked is removed here; the cutover that untracks existing records is a later item.
`record-ref.js write` gains `--no-fallback` (`fallback: false`), used by `precompact.js` and by
`/ship-build`'s per-step writes before the merge, so a hook or a pre-merge step never commits. The
library never commits or untracks on the default branch or a detached HEAD, and refuses (reason
`identity`) to write over another feature's ref from there. On a feature branch, a write that folds
branch-tracked record copies out of the index commits exactly those paths once per feature
(`records(<slug>): moved to refs/ensemble/records/<slug>`); a `--shared` write never folds. The
`/ship-build` push primitive writes the ref before `git push`, and its sweep-work commit pathspec
leaves out every `.trd-state/` path. `ensemble.records: "ref"` is informational for Forge; no
Ensemble writer reads it. Plan: `docs/TRD/writers-move-to-the-ref.md`.

After the merge, `/ship-build`'s run record and custody anchor (`shipped.json`, `custody.json`) are
written to the feature's records ref `refs/ensemble/records/<feature>` and pushed with it when there
is an origin, instead of the untracked file under the git common directory; that file and its pointer
remain the fallback when a ref write fails, and runs started earlier keep loading from it, after the
ref. `record-ref.js` gains `writeFiles` (commit given contents onto the ref, never touching the
worktree, index or branch; refuses a ref owned by another feature); `ship-record-dir.js` holds the
shared path rule; when two copies of a run exist the later `updatedAt` wins. `status` reports
`recordPath` / `custodyPath` as `<ref>:shipped.json` / `<ref>:custody.json` (read with `git show`).
`ship-sequencer.js start` now restores the state folder from the ref, plain start included (with
`--branch`), then drops a restored `shipped.json` and a restored `custody.json` stamped with an
earlier run, so a plain start stays a fresh run; this replaces the earlier rule that a plain start
restores nothing. `shipped.json` now carries `work.forge_feature_id`. Plan:
`docs/TRD/fold-the-detached-ship-record-into-the-ref.md`.

Readers now fall back to the records ref (`refs/ensemble/records/<slug>`) when a feature's
`.trd-state/<slug>/` folder is missing from the worktree, so a re-created worktree can resume.
`record-ref.js` gains `ensure` (restore the folder from the ref before ordinary reads run; CLI
`ensure --state-dir <d> [--local] [--branch <b>]`), `readRecord`, `hasRecords`, a `local` option
(CLI `--local`) that never fetches, and identity checking. `implement-state`, `custody`,
`ship-sequencer` (only under `--resume`) and `artifacts` (`get` and `record`) call `ensure`; so
do the resume steps of the `amend`, `implement-trd`, `refine-verification`, `ship-build`, `task`
and `verify-build` commands. The hooks `session-context.js`, `precompact.js` and `router.py` read
the local ref only; `status.js` is unchanged. The fallback is per folder: a folder holding at least
one record file is authoritative and a missing file in it is missing, with no ref lookup; only an
absent or record-free folder is filled from the ref. A ref is used only if its `record.json`
matches this session (same `FORGE_FEATURE_ID`, or, when either is null, the same branch), so a
reused slug's old `closed.json` cannot close a new feature. `restore` now accepts a folder that
holds only non-record files such as `dispatch.jsonl`, and restores through a temporary sibling
folder so an interrupted restore never leaves a half-complete folder. `ensure` reports `no-record`
(no ref, no `origin`) apart from `failed` (the fetch itself failed). Nothing new writes a ref;
records are still committed on the branch. Plan: `docs/TRD/readers-fall-back-to-the-ref.md`.

Added `packages/core/lib/record-ref.js` (vendored to `.claude/lib/`): a library and CLI
(`write`, `read`, `list`, `restore`) that writes a feature's run records to the git ref
`refs/ensemble/records/<slug>` (shared logs on `_shared`) without touching the checked-out branch,
`HEAD` or the real index, pushes it best effort, and falls back to a branch commit when the ref
cannot be written or pushed. Nothing calls it yet; wiring it in is a later item of the
records-ref-library plan (`docs/TRD/records-ref-library.md`).

### Not yet proven

- The records ref has not run inside a real Forge-driven feature from start to ship; the fixture
  proof (all six checks passed) used a local bare `origin`. A command run whose verification
  report carries screenshots onto the ref is proven only by a direct writer call.
- Whether a Claude Code Web session can push or fetch `refs/ensemble/*` cannot be checked here;
  the branch-commit fallback covers it.
- The verification-loop changes are proven by unit tests and one headless fixture run each, not
  yet on a real product's verification run.

### Known defects

- `/implement-trd`'s first state save fails with ENOENT when `.trd-state/<slug>/` does not exist
  yet (seen in a `--no-verify` `/plan --implement` run); the session recovers by creating the folder.

## [4.17.5] - 2026-11-11

The ship-cost reductions: `/ship-build` re-proves less and stops less. A ship starts from the
commit the audit finished on (#108), re-proves only criteria a change can affect (#109), gives a
re-proof one retry (#106), fixes a test-only or CI-config CI failure directly (#107), fixes a red
merge-up head inside the merge step instead of stopping (#111), and records each re-proof in the
ship record (#110). Plan: `docs/plans/ship-cost-reduction/roadmap.md`.

### Changed

- **A re-proof gets one retry (#106).** The custody gate's re-proof (`/verify-build` on a subset
  of criteria) ran one iteration, so one unmet or flaky criterion ended the ship STUCK. When the
  first pass leaves criteria unmet, only those are run once more, with no code edit; a criterion
  met on the retry is recorded as met with a `retried` flag, so a flake stays visible. There is
  no debug pass inside a ship.
- **A CI fix is sized to the failure (#107).** In the fix-findings step, a CI failure whose fix
  lies only in test files or CI config is now fixed directly and committed by pathspec, skipping
  the `/implement-trd` reconcile build and the whole-branch review. Product-code failures, and
  any the new library `ci-fix-route.js` cannot place, keep the reconcile path.
- **The custody anchor is taken after the audit's own fixes (#108).** `/audit-build` used to
  hand custody the commit it audited, before its chained fix run edited code, so the first
  custody check of every ship found changed code and re-proved. The anchor is now the branch
  head after that fix run, when it ended without STUCK; the report's audited commit stays as
  its own field. A feature closed with no fix run behaves as before.
- **Custody re-proves only what a change can affect (#109).** Building on 4.17.4's #101: every
  success criterion now records the files it covers when proven, custody classifies changes as
  docs, dependency and CI-config beside the existing classes, `OWNER-CALLS.md` is a record file,
  and which class re-proves what is a per-product setting, `ensemble.reproof`, with careful defaults
  (record files and docs re-prove nothing; tests, CI config and lockfiles are left to CI; a
  shipped change re-proves only criteria whose covered files changed). An invalid setting stops
  with its name.
- **Fewer STUCK endings: `merge` takes `rounds=` (#111).** CI failing on the new head after a
  merge-up was a stop; the merge step now loops it through fix-findings and wait-ci, bounded by
  `rounds=` (default 2, as `repeat`), and stops only when the bound is spent. The merge
  contract's other stops were each classed as a wait, a bounded loop or a real stop.

### Added

- **Re-proof results in the ship record (#110).** Each re-proof the custody gate runs (runs,
  criteria, outcome) is written to a `reproof` block in `shipped.json` by
  `ship-sequencer.js reproof`, so Forge's ship record can carry it. Documented in
  `docs/guides/ship-build.md`.

### Not yet proven

- None of the six has run on live GitHub; each one's live check on `github-live-test` is still
  to be run:
  - #106: a live re-proof with a deliberately flaky criterion, showing met-on-retry.
  - #107: a live ship where a failing test is fixed by the direct path.
  - #108: a live `/audit-build` then `/ship-build` whose first custody check re-proves nothing.
    The wait for the background review before the close, and the reading of the fix run's
    STUCK return, are model-followed prose checked only by contract tests.
  - #109: whether real success definitions name objective ids the covers mapping can read, and
    what share of criteria get a covers list, are measurable only on a live run.
  - #110: a re-proof recorded during a real `/ship-build` merge (proven only by contract, unit
    and seam tests).
  - #111: a red merge-up head fixed and merged on real GitHub; whether Forge resumes a run
    parked at a wait without escalating is Forge's side and unchecked here.
- Carried from 4.17.4: none of its four ship-churn fixes (#99–#102) or the CI baseline check's
  recipes (#103) has run on live GitHub; from 4.17.3: a second-account approval, the CodeRabbit
  and Codex bots, and a live merge for the run-record fix (#95).

### Known defects

- Carried from 4.17.4: a flake seen after a merge is counted only on the machine that saw it,
  and two parallel branches can each file the same job's first flake (#100); a merge step
  handed out again after its branch is deleted stops at custody; `custody.test.js` flakes when
  its random commit hash is all digits.

## [4.17.4] - 2026-11-11

The ship-churn fixes: less re-work and fewer stalls when `/ship-build` merges several features
into one base (#99, #101, #102), flaky CI jobs filed and capped (#100), a CI baseline check in
`ship-setup` (#103), and a CI hang on an apt-mirror outage fixed (#104).

### Fixed

- **The merge step merges through clashes that touch only record files (#99, issue #97).**
  Record files are the ones the framework writes for itself (`.claude/verification-notes.md`,
  `.trd-state/`). A merge whose only conflicts were in them used to stop the run; it now merges
  the base in, keeps both sides, re-runs CI and carries on. Any other conflict still stops. The
  scaffold also writes a union-merge `.gitattributes` line for the verification notes file.
- **A merge-up from the base re-proves only what it changed (#101).** After merging the base
  into a feature branch, the custody check (that what ships is what was verified) re-proved
  every must-pass criterion without recorded file coverage, so a merge-up re-proved almost
  everything. When only base-side files changed, those criteria now keep their proof, and a
  criterion with coverage is re-proved only if one of its files changed. A new library,
  `merge-up.js`, merges the base in only when GitHub reports the PR conflicting, or behind a base
  that requires up-to-date branches; before, a PR in the second state went straight to
  `gh pr merge`, which failed and stopped the run.
- **Parallel features no longer clash on framework-written files (#102).** Shared working-state
  files (`.trd-state/current.json`, the dispatch ledgers, `.trd-state/_command-runs/`) are now
  gitignored, and the two shared append-only logs (`_session-log.md`, `_sweep/discovered.jsonl`)
  union-merged. `scaffold-project.sh` writes the lines on scaffold and `--refresh`, a new
  `--git-files` mode is run by `/rebase-project`, and a project that already tracks
  `current.json` stops tracking it (the file stays on disk). `--refresh` no longer rewrites
  `ensemble.refreshed_at`, so two branches refreshed to the same version edit `settings.json`
  identically.
- **Flaky CI jobs are filed once and capped at three flakes (#100).** A job that fails and then
  passes on rerun is filed as one follow-up the first time any feature sees it flake, never
  again. After three flakes across all features a rerun-pass no longer counts and `wait-ci`
  reports the job failed, so it needs an owner's fix or quarantine. Flake history lives in each
  feature's own `.trd-state/<feature>/flaky.jsonl`.
- **The Jest CI job no longer hangs when Ubuntu's apt mirrors are down (#104).** The Playwright
  browser is cached and downloaded without apt; the apt-backed system-library install is
  best-effort, time-capped, and emits a warning when it fails instead of running the job into
  its 10-minute limit.

### Added

- **`ship-setup` checks the project's CI against three properties `/ship-build` relies on
  (#103).** A new library, `ci-baseline.js`, reads `.github/workflows/` and reports whether
  there is one always-reporting summary check, whether heavy jobs skip docs-only and
  record-only pushes, and whether record commits pushed onto a PR skip the full suite. Each gap,
  and each property it cannot tell from the file, is named in the skill's readout with how to
  close it; the skill writes no workflow file beyond the resume trigger it already installs.
  This repository's own `ci.yml` has all three gaps.

### Proven live

- The CI fix (#104) ran on a real GitHub runner with the Ubuntu mirrors blocked (run
  43071611360): the apt step gave up after 95 s with its warning, Jest ran in full, and the job
  took about 3 min 20 s against its 10-minute limit; before the fix the same outage hung it until
  it was cancelled. Not simulated: a browser download during an outage (the browser came from
  the cache); a committed test covers that path.

### Not yet proven

- None of the four ship-churn fixes has run against live GitHub: the record-only merge (#99;
  a real `mergeable` value, push, head poll, CI wait), the `BEHIND` path and the "at most one CI
  run" count (#101), a real Actions rerun of a flaky job (#100), and whether GitHub's
  server-side PR merge honours `merge=union` (#102).
- The CI baseline check's recommended record-commit skip recipe, and whether a required check
  actually sits pending under each gap shape, are not proven on live GitHub (#103).
- Carried from 4.17.3: an approving review by a second GitHub account, the CodeRabbit and Codex
  review bots, and a live GitHub merge for the run-record fix (#95).

### Known defects

- A flake seen after a merge is counted only on the machine that saw it, and two parallel
  branches can each file the same job's first flake (#100).
- Carried from 4.17.3: a merge step handed out again from `main` after its branch is deleted
  still stops at the custody check; `custody.test.js` "passes on a later test-only commit" is
  flaky when the random commit hash it builds is all digits.

## [4.17.3] - 2026-11-09

The fixes for the `/ship-build` custody problems Forge found on real runs (#94, #95), owner
rules read from the base branch (#93), and a design-render fix (#92).

### Fixed

- **Custody now gates the merge, not the push (#94; issues #85, #86, #87, #88).** Custody is
  the check that what ships is what was verified. It used to run after the merge, compare raw
  branch heads and count framework-written files as shipped code; it blocked the push that
  creates the preview environment its own preview criteria need; the post-merge re-check
  dropped PM rulings and treated untouched evidence as stale; and its re-anchor commit moved
  the PR head, so a merge pinned to the head commit was refused. The check now runs before the
  merge, against the commit last verified, and ignores framework record files.
- **The ship run record survives a merge (#95).** After a merge the run record and the custody
  anchor were lost with the deleted branch. Both now move outside the working tree on any
  post-merge result, and a resume loads only a record whose kind, id and branch match.
- **Design render no longer fails on macOS temp folders, and odd state names render (#92,
  issue #91).** The render copy no longer copies the setgid bit (an EPERM under
  `/private/tmp`), and board states whose names hold `?` or other unsafe characters save under
  a safe name.
- Verification and ship steps now read the owner-governed rule files (`constitution.md`, `stack.md`,
  `process.md`, `verification.md`, `design.md`, `ship.md`) from the base branch, not from a feature
  branch that may be stale (#90). One library, `owner-rules.js`, owns the file list and the git
  comparison; `/implement-trd`, `/verify-build`, `/ship-build`, the functional-verification contract
  and the release and close-issue ship contracts read through it. When the branch copy differs from
  the base it prints a loud notice instead of failing the run, and a file the owner edited on the
  branch is kept.

### Proven live

- The custody fixes (#94) ran end to end on a throwaway GitHub repository on 2026-11-08:
  push, PR, merge and the post-merge checks, 13 of 13 checks met.

### Not yet proven

- The run-record fix (#95) was proven against real local git repositories, not a live GitHub
  merge.
- Carried from 4.17.2: an approving review by a second GitHub account, and the CodeRabbit and
  Codex review bots, have not been exercised live; nor a Vercel preview or a protected branch.

### Known defects

- A merge step handed out again from `main` after its branch is deleted still stops at the
  custody check.
- Carried from 4.17.0: `custody.test.js` "passes on a later test-only commit" is flaky when
  the random commit hash it builds is all digits.

## [4.17.2] - 2026-11-08

The fixes for the defects the first live run of `/ship-build` found (#82), and an
`/audit-build` fix for features routed through `/plan` (#84).

### Fixed

Defects found by running `/ship-build` live for the first time (#82):

- The `claude` reviewer can now post a review and is recognised as a reviewer.
- A merge after an approval park re-reads the PR head instead of trusting the stale one.
- `await-approval` flags a self-authored PR and an unconfirmed `ANTHROPIC_API_KEY` secret.
- Review edits are committed in chained and shipping builds.
- A TRD that cannot be parsed is refused at the start of the run.
- `ship-setup` reports a missing standing-authorization sentence.
- `wait-ci` after a merge waits on the merge commit; the default string is updated.

And one from a real run:

- **`/audit-build` never closed a feature routed through `/plan` (#84, issue #83).** Such a
  feature has no PRD, and the audit counted "no PRD supplied" as an uncovered requirement, so
  the feature stayed open however clean the build. A missing PRD is now reported as a caveat
  (fidelity to a source and omissions go unchecked), not as an open requirement.

### Proven live

- The `/ship-build` live test ran on 2026-11-07 against a throwaway GitHub repository.

### Not yet proven

- A real approving review by a second GitHub account, and the CodeRabbit and Codex review
  bots, have not been exercised live.

### Known defects

- Three `/ship-build` custody problems (custody: the check that what ships is what was
  verified), found by Forge on real Storybook runs, are open: custody is checked after the
  merge, compares raw heads and counts framework-written files as shipped code (#85); it
  blocks the push that would create the preview environment its own preview criteria need
  (#86); and the post-merge re-check drops PM rulings and treats untouched evidence as stale
  (#87).
- Carried from 4.17.0: `custody.test.js` "passes on a later test-only commit" is flaky when
  the random commit hash it builds is all digits.

## [4.17.1] - 2026-11-07

Two things 4.17.0 should have carried: the `/ship-build` and `/ship-setup` documentation (#79),
and the sentence in `autonomy.md` that lets `/ship-build` act on what `ship.md` lists (#80).
Plus the first live run of `/ship-build`.

### Added

- **The `/ship-build` and `/ship-setup` documentation (#79).** A new guide,
  `docs/guides/ship-build.md`, and the matching updates to the guide index, `PROCESS.md`,
  `QUICK-REFERENCE.md`, `INSTALL.md`, the README, the command reference and the
  `process.md` template. 4.17.0 listed these as shipped (#77), but #77 merged with only the
  plan for them; the written docs arrived in #79.

### Fixed

- **A fresh project's `/ship-build` stopped at its first outward step (#80).** The sequencer
  authorizes a merge, release or `run` step only when `autonomy.md` says a step listed in
  `ship.md` is the owner's standing authorization, and no `autonomy.md` said so. The
  owner-approved sentence is now in `.claude/rules/autonomy.md` and its template, so every
  project gets it on scaffold or refresh. A sequencer test fixture that silently read the real
  `autonomy.md` now points at a missing file instead.

### Proven live

- **`/ship-build` ran end to end against a throwaway real GitHub repository:** push, open a PR,
  wait for CI, merge, and a GitHub release, including a real CI failure that was fixed and
  the run resumed.

### Not yet proven

- **A real approving review** (only one GitHub login was available, and a PR author cannot
  approve their own PR) and the **CodeRabbit and Codex review bots** were not exercised live.

### Known defects

Seven defects, none fixed in this release; a separate PR fixing them is pending:

- `request-review tool=claude` cannot post a review with the default setup.
- A `merge` after an `await-approval` park merges against a stale head commit.
- `await-approval` does not notice a self-authored PR, which that login can never approve.
- `await-approval` does not check that the `ANTHROPIC_API_KEY` secret is set.
- The chained fix build can leave an edit uncommitted.
- The TRD is parsed only when a fix runs, not when the run starts.
- Carried from 4.17.0: `custody.test.js` "passes on a later test-only commit" is flaky when
  the random commit hash it builds is all digits.

## [4.17.0] - 2026-11-07

`/ship-build` and `/ship-setup`: shipping a finished feature, written down once and run the
same way every time (#74, #75, #77), plus a CI fix (#76). Released as a minor at the owner's call.

### Added

- **`/ship-build` (#75).** Ships the work a closed feature (or a sweep) left on the branch by
  running the steps your `.claude/rules/ship.md` lists, in order. With no steps listed it only
  pushes the branch.
- **`ship.md` strings 13 shipping primitives (#75):** push, open a PR, request a review, wait for
  CI, wait for approval, collect and fix review findings, merge, release, sync the design, close
  the issue, file follow-ups, `repeat` (a bounded loop of other steps) and `run` (any command).
  A step that acts outside the repository runs only when `autonomy.md` makes the listed step
  your standing authorization; otherwise the run records `not authorized` and stops.
- **A deterministic sequencer (`ship-sequencer.js`)** decides which step runs next and whether
  it is authorized, so the order is code, not the model's reading of a prompt.
- **A custody check (`custody.js`)** proves each link in the chain (pushed, merged, deployed)
  refers to the same code as the last verified commit, and names the file that differs when it
  does not. A later commit that touches only tests passes.
- **A resume workflow (`ensemble-ship-resume.yml`)**, installed into a project, restarts a
  parked run when a review is approved.
- **`/ship-setup`**, a skill that interviews you and writes `ship.md`.
- **Guide, index and process updates for both (#77).**

### Fixed

- **The runtime-integrity parity tests skip owner-authored rules (#76).** `ship.md` is written
  by the owner and has no template to match, so the parity tests no longer fail CI on it.

### Not yet proven

- **`/ship-build` has not been run live against real GitHub, a reviewer bot, CI and a release
  target.** The planned live proof (SHIP-T002, on a throwaway GitHub repository) is not done,
  and neither are the governance edits (SHIP-D002: the sentences in `constitution.md`,
  `autonomy.md` and `stack.md`, which change only after the owner approves the draft). The
  delivered-code audit left 13 claims about live GitHub behaviour unchecked.
- **`custody.test.js` "passes on a later test-only commit" is flaky.** When the random commit
  hash it builds is all digits, the check skips that token as a number and the test fails.
  Rerunning passes. Not fixed in this release.

## [4.16.1] - 2026-11-06

Design quality for the design stage (#70), and two rounds of fixes found by testing it live
and by reviewing it (#71, #72). Released as a patch at the owner's call.

### Added

- **Design direction (#70).** `design.md` gains §5: brand, style pack, references and how far
  a to-be board may depart from today's screen (`keep`, `refine`, `rethink`). `/design-setup`
  asks for it. A blank field does not stop a design command; it is named in the readout.
- **Six style packs** in a new `design` skill role, chosen with `--style` or the brief.
- **Every board renders, publishing on or off:** the canvas runtime ships with the framework.
- **Measured checks on every board:** contrast, touch-target size, layout faults (overlap,
  overflow) and fidelity to the design system's components and tokens.
- **A ten-dimension visual critique** inside `/create-design`, `/refine-design` and
  `/audit-design`, with one fix round in `/create-design`, and an explore mode
  (`--explore`) that draws and ranks several directions.
- **A labelled critique corpus with a replay** (`test/design-critique-corpus/`) to calibrate
  the critique against owner labels.

### Fixed

- **The design commands find Playwright in a pnpm monorepo (#71).** The render lookup now
  searches workspace packages and accepts `@playwright/test`. Before, every render, critique,
  ranking and visual audit check in such a repo skipped as "Playwright not installed".
- **`/refine-design` keeps critique scores it did not replace (#71).** It merges `critique.md`
  board by board instead of overwriting it, and rewrites the header line each run.
- **`/audit-design --drift` judges against the drift comparison's own rubric (#72)**, not the
  visual-critique rubric, and a missing drift rubric is reported rather than guessed.
- **Scores on as-is boards no longer reach `/create-design`'s fix round (#72)**, its ranking or
  its critique output; only the to-be board is scored.
- **A style pack given as `style` is no longer reported blank, and `24.5 px` reads as 24.5,
  not 5 (#72).**
- **The critique replay records a failed critic run and carries on (#72)**, exiting 1 only when
  every run fails, and rejects label paths outside the corpus folder.
- **The overlap check reads each target's position once (#72)**, not once per pair.

### Not yet proven

- The design-quality end-to-end live runs and the first calibration replay are planned, not
  run. The drift rubric's effect on judging quality and the overlap check's speed-up are
  unmeasured.
- `/audit-design --drift` treats `uncaptured` as not a finding, which also hides a shipped
  screen that crashed or was removed. Left for the owner to decide.

## [4.16.0] - 2026-11-05

The design commands can now be driven by an outside caller that runs several features off
one design (#68). Nothing here names a particular orchestrator; every addition is worded for
any unattended caller.

### Added

- **`/create-trd --design docs/ui/<slug> --boards <ids>`** builds and approves only the named
  boards, with the same stop rules `/plan --design --boards` already used: a named board that
  is not buildable, or that a draft part holds, ends the run STUCK and says which. Without
  `--boards`, nothing changes. Two features sharing one design no longer collide, where
  before the first `/create-trd` claimed every board.
- **Brief items keep the ids their source gives them** (`S1`, `S2`), and `BI-n` is assigned
  only when the source has none or reuses an id. Every board in `design-map.json` records the
  items it serves as `brief_items`, and the map carries the brief's item list.
  `design-map.js validate` checks both.
- **`design-map.js buildable --items <ids>`** lists the buildable boards that serve the named
  items (combinable with `--ids`) and reports, in `unmatched`, any item no buildable board
  serves, naming the boards that do serve it when they are not buildable. Plain `buildable`
  output is unchanged.
- **Decisions taken by default are recorded.** Under `--auto`, `/create-design` and
  `/refine-design` write each open decision to `brief.md` under
  `## Decisions taken by default` with an `OD-n` id (numbered on from the highest already
  there, so ids never repeat), and list them in the readout. `/refine-design <slug> --auto
  "OD-2: <option>"` applies an answer to one.
- **`/refine-design --auto` with no other feedback works from the latest
  `/audit-design` report's open findings.**
- **`/sync-design --trd <trd-path>`** limits a sync to one feature's boards.

### Changed

- `/audit-design`'s "item with no board" and "board with no item" checks are now computed
  from the map's recorded `brief_items`, in code, rather than from a model reading the boards.
- `/audit-build` and `/close-feature` say `/sync-design` may run now, on the feature branch,
  or once the PR has merged.

### Not yet proven

- None of this has been run live end to end (the deferred `[LIVE]` task DORCH-T001). The code
  paths have outcome tests; that a model follows the new command text is pinned by wording
  tests only.
- Open policy questions, left as built: a to-be board serving no brief item only adds a
  caveat to the audit's verdict; superseded and as-is boards count as serving an item; there
  is no rule yet for removing or renaming an item in the map's item list.

## [4.15.1] - 2026-11-05

### Fixed

- **A finished command no longer leaves the session looking busy (#63).** Commands used to end
  the turn that hands off work with a backup `ScheduleWakeup` of 25-40 minutes, in case the
  completion notice never arrived. The work finished early, the command printed
  `COMMAND COMPLETE`, and the timer stayed armed: the session read as busy (`waiting_wakeup`
  under an outside orchestrator) and later fired a "nothing to do" turn. Across 179 local
  transcripts, 37 of 37 backup wake-ups fired on work that had already finished, and none
  caught a hang. `command-status.md` and `async-discipline.md` now say: schedule no backup
  wake-up for work Claude Code already tracks (a `Workflow`, a background `Agent`, a
  background `Bash`), since each wakes the session when it finishes; `ScheduleWakeup` is for
  external state only (CI, a deploy, a remote queue). DISPATCHED banners read
  `next wake: auto-deliver on completion`. A final-turn `ScheduleWakeup({ stop: true })`
  cancel was built first and dropped: it would end an owner's `/loop` and could clear the
  owner's own wake-ups. `/audit-build`'s stale-wake check stays as the backstop. Proven by a
  live headless run: 0 `ScheduleWakeup` calls, nothing after the banner.

### Changed

- **User and agent documentation refreshed to 4.15 (#66):** `docs/guides/` rewritten, a new
  `docs/guides/QUICK-REFERENCE.md` and root `README.md`, `docs/reference/design.md` added,
  and 111 outdated documents removed.

### Not yet proven

- Only `/task` was run live; the other commands follow the same shared rule, checked by text.

## [4.15.0] - 2026-11-05

A design stage on the Claude canvas (#58): five new commands draw a product's screens as
boards before they are built, check them, build from them, and keep them in step with what
shipped. Approving a design is the invocation that builds it, as everywhere else in the
framework, and one library call does the approving.

### Added

- **`/create-design`, `/refine-design`, `/audit-design`, `/design-system`, `/sync-design`**
  (#61). Grounded in the code, a design is drawn as as-is, parts and to-be boards on a canvas,
  mirrored under `docs/ui/<slug>/` and tracked in `design-map.json` (draft → approved →
  building → shipped). `/create-trd --design` and `/plan --design --boards` build from boards;
  `/sync-design` captures the build, marks matching boards shipped and resyncs the design
  system. Owner-governed `.claude/rules/design.md`, filled by the `design-setup` skill.
- **`design-map.js approve`** (#64). One call approves boards: it commits pending design edits,
  approves draft boards (part boards too), keeps an approved board's commit unless
  `--reapprove`, renders frames for exactly the boards it moved, and commits by pathspec. Any
  render failure is reported and the approval stands; a bad id, a building or shipped board, or
  a design folder changed after `--commit` fails with nothing changed.
- **`design-map.js unsynced`** (#62) lists to-be boards still `building` after their feature
  closed. `/audit-build` and `/close-feature` name them per design and recommend
  `/sync-design <slug>` once the PR merges; the design commands report them in ISSUES. Nothing
  runs `/sync-design` automatically.
- **`design-mirror.js record`** stores a canvas's synced version after a publish or adopt.

### Changed

- **Invocation is approval** (owner ruling, PRD 1.2.2). `/create-trd --design` and
  `/plan --design --boards` approve the boards they build, and only after the TRD is written,
  so a run that stops early leaves them in draft. `/refine-design --approve` re-approves ahead
  of a build. Canvas comments and chat remarks never approve.
- **`/audit-build`'s design line** now names only boards still building, not every board that
  cites the TRD.
- **`spec-scope.js` reads every Objectives table** (#60), so must-pass marks in later
  per-feature tables reach verification.
- **CI's Jest job runs on `ubuntu-24.04`**, where Playwright can install Chromium.

### Fixed

- `/create-design` recaptures a screenshot an agent flagged as wrong before publishing, not
  after; `/audit-design` fetches the render runtime it needs; `design-mirror.js check` reads a
  map's legacy `synced_version`.

### Not yet proven

- Refining from a canvas comment (no tool here can create one), the hosted canvas's look and a
  publish from the owner's account (DSGN-T005), the owner's own 44-board flow (DSGN-T006), and
  a real flutter-widget fixture run. `/audit-design --drift` judges from diffs and stored
  screenshots, not a fresh capture. All tracked in #65.

## [4.14.0] - 2026-10-31

A job that produces findings or a report, not code, now has its own command, `/task`, and a
clean end state. Verification no longer stops, pauses or asks when an environment is broken:
it flags the problem and ends with a new outcome, `setup-failure`, that blames the
environment, not the code. `/create-trd` writes its grounding section with code instead of
trusting an agent to paste it.

### Added

- **`/task <prompt | brief>`** (#52) — for reports, checkpoints, spikes, audits and dry runs.
  It creates `.trd-state/task-<slug>/`, tracks its steps in `implement.json`, runs each step
  once, records a step it cannot do as `deferred` with its reason (never retried), records
  outputs as `report` artifacts, and closes with `closed.json` holding `outputs` and
  `followups`. It points `current.json` at itself only when no feature is in flight, and
  `/task --resume` finds an unclosed task by scanning. A task where nothing could be done ends
  `COMMAND STUCK`. It never changes product code, pushes or opens a PR unless the prompt asks.
- **`report` artifact kind** in `artifacts.js`; further outputs record as `report-2`, `report-3`.
- **Verification setup checks** (#50). Before each verification attempt the loop checks that
  each environment is reachable, that the running build is HEAD, and that no other checkout
  holds a declared port, refreshing at most once. TRDs gain an optional
  `## Verification Environment` section naming the environment to exercise.
- **`setup-failure` outcome.** A broken environment ends the verification run as
  `setup-failure`: never `stalled`, never handed to the debugger, and every report and readout
  says "the environment, not the code".
- **`trd-grounding.js`** (#49) — `assemble` writes a TRD's `## 9. Task Grounding` section and
  `## Deferred by design` table from per-agent files; `report` parses them back.

### Changed

- **`/implement-trd` §3.6a and `/verify-build` step 2 ask nothing.** An environment that needs
  the owner is recorded `needs-owner` with its default and named in ISSUES.
- **`/plan`'s sweep chain commits with a flag on a setup failure** instead of stopping.
- **`/create-trd` grounding** (#49): grounding agents write their blocks to their own files,
  the merge agent only reports contradictions, the `defer:write` agent is gone, tasks no agent
  returned get one retry, and the readout's grounded count comes from parsing the TRD on disk.
  An ungrounded task is reported, never STUCK.
- **`/implement-trd`'s TRD selection skips task directories** (`trd_file` null or
  `"kind": "task"`), so an interrupted `/task` is never resolved as a TRD.

### Fixed

- **`/plan`'s here-documents never terminated** (#54). Three shell blocks quoted their
  delimiter in a way that only works inside single quotes, so each failed before running. A
  new test syntax-checks every here-document block in the command files under bash and zsh.
- **Audit gaps promoted into the "Deferred by design" table with empty descriptions** (#46):
  `promoteToTrd` now adds them only to a table with a Description column.
- **A promoted gap's acceptance criterion asserted the gap** ("<gap> is met"); it now reads
  "<gap> no longer holds".
- **False cycles from transitive dependencies** (#47): the task graph orients a file-conflict
  edge along any chain of declared dependencies.
- **`[LIVE]` in the Task ID cell changed the ID** (#48); it is now stripped and marks the task live.
- **`trd-parser`** reads the first `Task Grounding` heading that holds task blocks (a prose
  heading no longer hides the real section) and the `What I assumed` Open Questions column.

### Not yet proven

- No live `/task` run has happened; it is verified on fixtures that run the real libraries.
- No live setup check has run; the live smoke scenario (VPRE-T001) is deferred by design. The
  "another checkout" check covers declared ports, not non-port resources (decision D9).
- No live `/create-trd` run has exercised the new grounding path on a fanned-out TRD.

## [4.13.8] - 2026-10-23

`/audit-build` no longer opens another round over things nobody has to fix. A wrong line
number in the TRD and a gap on a task the TRD deliberately defers are now notes, and the
audit's own edits to the TRD can no longer delete part of it.

### Changed

- **Stale citations are fixed in place, anywhere in the TRD, and recorded as notes.** The
  reconcile stage used to correct citations only inside `## Could Not Verify`; a wrong line
  number elsewhere counted as a defect and cost a whole re-audit. It now fixes descriptive
  text in any section (never what an objective, acceptance criterion or task requires), lists
  each fix under `FIXED THE CITATION`, and hands it back as `fix-citation`.
- **A gap only a deferred task covers is reported as `PLANNED, NOT BUILT YET`**, not as a
  missing implementation. `/audit-build` reads the TRD's `## Deferred by design` list and
  passes it to the workflow and to every `classify`, `tally` and `decide` call.
- **`audit-rounds.js` gains two classes, `note` and `deferred`.** Neither counts as a defect
  or test gap, neither reaches the fix run, and neither is a reason for another round or for
  a "do not proceed" verdict. Rounds record both counts; the readout lists them under STATE,
  not ISSUES.
- The audit commit now includes the TRD, so in-place fixes travel with the branch.

### Fixed

- **The audit's in-place TRD edit could delete content.** Its first live run searched for
  "## Could Not Verify", matched a quotation of that phrase mid-paragraph, and replaced
  everything from there to the end of the file. The prompts now find that section only by a
  heading at the start of a line, and `/audit-build` brackets the workflow with two new
  `audit-rounds.js` commands: `trd-snapshot` saves the TRD, and `trd-guard` restores it and
  ends the run STUCK if any heading is gone (headings inside fenced examples are ignored).

### Not yet proven

- The guard has not yet caught a real truncation live; it is proven on a replay of the one
  that happened. It compares headings only, so text deleted under a surviving heading passes.
- No live audit has yet had a deferred task, so `PLANNED, NOT BUILT YET` is proven by tests
  and prompt text only.

## [4.13.7] - 2026-10-21

The audit and verification-planning commands can now be started by an agent, not only typed by
you. Owner request: "verify and audit steps need to be model invocable."

### Changed

- **`/audit-build`, `/audit-prd`, `/audit-trd`, `/audit-docs` and `/refine-verification` are
  model-invocable.** Each carried `disable-model-invocation: true` for one reason: its
  description read like a user's request, so a message could match it and start an expensive
  run nobody asked for. That remedy now lives in the description, as it did for `/plan` on
  2026-09-26. Each opens on where the command sits and what it runs ("Pipeline stage after
  /implement-trd. Runs the delivered-code audit wave…"), not on the task as a user would
  phrase it. `/verify-build` was already invocable.
  - Scope authorization is unchanged and stays with `autonomy.md`: each command still runs to
    its own banner, and nothing here makes one command start the next.
  - `/refine-verification` keeps its interactive default; an agent that calls it unattended
    should pass `--auto`.
  - `docs/reference/other-commands.md` and `docs/TRD/refine-verification.md` updated to match.

### Not yet proven

- No live run has yet had an agent start one of these by `Skill()`, nor checked that the new
  descriptions avoid accidental selection.

## [4.13.6] - 2026-10-17

Every command that produces a document now records where it lives, so a tool like Forge can
find and serve the files itself. Plan: `docs/TRD/artifact-manifest.md`.

### Added

- **A version-2 artifact manifest, written through one helper.** `.trd-state/<feature>/artifacts.json`
  now holds `"version": 2` beside one `{path, url, updated_at, command}` entry per kind:
  `prd`, `trd`, `audit-prd`, `audit-trd`, `success-definition`, `verification-plan`,
  `verification-report`, `audit-build`, and one per verification-check skill. Every command
  reads and writes it through `lib/artifacts.js` (`record`, `get`, `read`); no command writes
  the JSON itself.
  - The path is recorded whether or not publishing is on. With
    `ensemble.publishArtifacts: false` the entry still carries `path` and leaves `url` empty.
  - `record` refuses a path that is not a file inside the project, and an unchanged entry
    writes nothing.
  - Documents that are never published (the audit-prd and audit-trd reports, the
    verification plan) record `url: ""`, which clears any link a past version left behind.
- **`/audit-prd` and `/audit-trd` write report files**, `.trd-state/<feature>/audit-prd-report.md`
  and `audit-trd-report.md`, the way `/audit-build` does: VERDICT line first, then a header
  (date, audited commit, document path), then the readout word for word.
- **`scaffold-project.sh --stamp-version`** sets `ensemble.version` in `.claude/settings.json`
  to the plugin's version, and exits 1 when it cannot.

### Changed

- **Old manifests upgrade on their next write.** A file holding one claude.ai URL string per
  kind is read as `{url}` per kind and rewritten as version 2, keeping every URL. The old
  `audit-build-report` key is read as `audit-build`, so `/audit-build` records and reads its
  report under one name.
- **`/rebase-project` and `/init-project` always leave `ensemble.version` set.** A rebase
  stamps it as the last step of every mode that changes files; `--preserve-all` used to leave
  the old version. `/init-project` re-runs the stamp when it is missing after scaffolding and
  stops with `COMMAND STUCK` if it is still missing. A project with no stamp is treated as out
  of date by Forge.
- **`/audit-build` commits the manifest after every run that records,** so a re-audit no
  longer leaves the tree dirty.

Consuming projects get this on their next `/rebase-project`.

Proven: verification satisfied, 18 of 18 criteria (14 of 14 must-pass). `/audit-build` closed
it with every requirement implemented and tested, after its fix run added the one missing
test. 103 new Jest tests, 8 new BATS tests.

Known open: no live `/init-project` or `/rebase-project` session was run; their behaviour was
proven by running the scripts and the blocks those prompts contain on fixtures.

## [4.13.5] - 2026-10-16

Fixes the two problems 4.13.4 left open in `/rebase-project`. Plan:
`docs/TRD/rebase-skill-selection-and-sync-report.md`.

### Fixed

- **Skills a rebase adds or removes now reach the agents.** Agent skill preloads are built
  from `.claude/selected-skills.txt`, which `/rebase-project` never updated. A skill the rebase
  installed was never preloaded, and a skill it removed stayed preloaded by every agent whose
  pool named it (4 agents for `pytest`). `--sync-agents` now rebuilds the list from the skill
  folders actually installed before it writes preloads:
  - lines for removed library skills are dropped;
  - new library skills are appended;
  - comments, order and custom names are kept;
  - framework skills are never added.
  The rebase's skill step now also runs before its agent step (they swap places: §4.1 skills,
  §4.2 agents), so each skill's description is on disk when agents are synced.
- **Correction to 4.13.4's "Known open":** it blamed the order of those two steps. That was
  not the cause; reordering alone changed nothing until the selection was kept current.
- **`--sync-agents` no longer reports a rewritten agent as `unchanged`.** It printed the
  classification made before it copied anything, so preload rewrites it made itself never
  showed. It now prints a new state, `refreshed`, for an agent where only the generated skill
  content changed. `updated` still means the agent's body was replaced from the plugin. A
  skill change rewrites every agent, so reporting those as `updated` would have brought back
  the "every agent changed" report 4.13.4 fixed. `--agent-status` is unchanged.

Consuming projects get this on their next `/rebase-project`.

Proven: verification satisfied, 7 of 7 criteria (all must-pass), in a scratch project; the
released 4.13.4 script printed `unchanged` for all 13 agents it rewrote, this one prints
`refreshed`. `/audit-build` closed it with every requirement implemented and tested. 10 new
BATS tests.

Known open: `--refresh` and initial scaffolding still build preloads from
`selected-skills.txt` as written; only the rebase's agent sync reconciles it with what is
installed.

## [4.13.4] - 2026-10-12

`/rebase-project` no longer reads as permission to overwrite a project's
`verification.md`, and no longer flags every agent as changed on every run. Plan:
`docs/TRD/rebase-governance-and-agent-diff.md`. Both were reported from a consuming
project's rebase.

### Fixed

- **`verification.md` is named as owner-governed everywhere in `/rebase-project`.** Five
  lists of governance files named only `constitution.md`, `stack.md` and `process.md`, and
  the framework rules were defined as "every file in the template rules directory", which
  includes `verification.md`. A model following the command could have replaced an owner's
  environment policy with the blank template. The script itself always refused to. The
  framework rules are now named outright (`async-discipline.md`, `autonomy.md`,
  `command-status.md`), and a test keeps that list equal to the template directory.
- **Agents are reported as updated only when they really changed.** Each vendored agent
  carries a generated `skills:` list and a marked skills section that the plugin's copy never
  has, so a whole-file comparison flagged all 13 agents every time. `scaffold-project.sh` has
  two new modes that compare with the generated content removed: `--agent-status` (read-only
  report) and `--sync-agents` (copies changed agents, then puts their skill preloads back).
  `/rebase-project` now calls them instead of comparing and copying agents itself.
- **A rebase no longer strips the skill preloads from every agent.** The command used to
  copy plugin agents over the project's without re-adding the preloads; `--sync-agents` adds
  them back. Under `--preserve-all`, new agents go through `--sync-agents --new-only`.

Consuming projects get the fixed command on their next `/rebase-project`.

Proven: verification satisfied, 5 of 5 criteria (4 of 4 must-pass); `/audit-build` closed it
with every requirement implemented and tested. 16 new BATS tests, including a golden fixture
showing the injected agent output is byte-for-byte unchanged.

Known open: a skill added by a rebase appears in agents without its description until the
next rebase, because agents sync before skills are added; `--sync-agents` prints an agent
whose preloads were rewritten as "unchanged".

## [4.13.3] - 2026-10-11

The published verification report now shows, inline, the screenshot that proves each
criterion. Plan: `docs/TRD/verification-report-images.md`. Before this, a UI change could
capture hundreds of screenshots and publish none: the report listed each one as a local file
path nobody else could open.

### Added

- **One image per criterion, in the report.** Where a criterion's proof is an image (png, jpg;
  for video, a frame grab), the report embeds that one image in a new `## Evidence` section,
  under the criterion's id and statement. A `**Screenshots**` line in the header counts them.
- **A UI criterion proven without a screenshot is flagged**, in its Met row and on the
  Screenshots line. It still counts as met.
- **The report is published with its images.** `/implement-trd` and `/verify-build` upload
  the images the report embeds alongside the page, in batches under the 255-file limit, all to
  the one report URL kept in `artifacts.json`. A new `report-publish-plan` CLI works out the
  batches, so the file list is never assembled by hand.
- **No image showing a credential is ever published.** The verification judge looks at each
  image before citing it; one showing a password, token or key is left out and named in the
  report with the reason.
- **The claude.ai artifact service is a declared, always-authorized verification
  environment** in the shipped `verification.md` template. The verification loop may publish
  private throwaway pages to prove anything that gets published. Projects pick this up on
  `/rebase-project`; an unfilled copy of the previous template is still reported unfilled.

A report with no images and no UI criteria renders byte-for-byte as before, and run outcomes
are unchanged.

Proven: verification satisfied, 15 of 16 criteria, all 9 must-pass, the four publishing ones by
live publishes to claude.ai (a 300-image report went up as 254 + 46 to one URL). This was also
the first live run of the 4.13.1 must-pass block, which held the run at must-pass-unproven
until those four were proven.

Known open: that nothing is published with `publishArtifacts: false` is checked only by
reading the commands, not by a run; the cost of the judge looking at one image per criterion
is unmeasured.

## [4.13.2] - 2026-10-07

`/audit-docs` no longer skips a TRD that was moved to another folder as having no
implementation. Plan: `docs/TRD/audit-docs-moved-trd-skip.md`. Before this,
`docs/TRD/completed/implement-trd-rework.md` was skipped although all 19 of its tasks
succeeded, because its `implement.json` still named the path from before the move.

### Fixed

- **A TRD is matched to its `implement.json` by every path it has held**, read from one
  `git log --follow` walk, and a record counts only if it was written while the TRD held that
  path. An archived TRD and a new TRD later written under its old name no longer trade records,
  and a TRD started as a copy of another does not inherit the original's.
- **Touches paths outside the repository are dropped before git** (`../core/contracts`,
  absolute paths); they made git fail for the whole check.
- **Any git failure in the skip test sends the TRD to review**, never skips it, and never stops
  the run. Before, a failed `git log --follow` threw and ended the whole assembly.

Known open: one commit that deletes a TRD and adds a similar, unrelated one reads as a rename to
git, so the new TRD can inherit the old one's records; a Touches entry in git pathspec syntax
(`:!x`) changes what counts as changed; a comprehensive assembly of this repo takes 12.2s, was
9.1s.

## [4.13.1] - 2026-10-06

Verification can no longer end `satisfied` without proving the feature's core. Plan:
`docs/TRD/verification-must-pass.md`. Before this, a run ended `satisfied` whenever nothing was
`not_met`, so a feature whose core criteria were all "not verifiable here" still passed, and the
coverage floor, one percentage over all criteria, could not single out the core.

### Changed

- **A plan can mark objectives "must pass".** The TRD's Objectives table takes an optional
  `Must pass` column (`yes` marks; a typo'd cell is read as must-pass and reported). `/plan`'s
  templates and the TRD authoring contract carry it.
- **The marking reaches the success definition.** The deriver is given the must-pass objectives
  as id and text only (no plan), and fills a matching `Must pass` column naming the objective each
  criterion proves; on the spec path `spec-scope.js criteria --trd` copies it. A new
  `must-pass-coverage` check reads both files and reports any must-pass objective with no criterion.
- **New outcome `must-pass-unproven`.** A run with any must-pass criterion not `met` — including
  `not_verifiable` — or any uncovered must-pass objective does not end `satisfied`; the report
  and readouts name each item, and NEXT routes it like the other non-satisfied outcomes. When the
  coverage floor is also missed, `insufficient-coverage` still wins and names the items.
- **Enforced in code.** `decideNext` takes the must-pass lists as required inputs, and the
  verification workflow re-checks the Judge's verdict after every exit, only ever toward blocking.
- **`/refine-verification` never accepts a must-pass criterion as "not verifiable".** It records
  an owner ruling instead: declare an environment that reaches it, or remove the mark.
- **Unmarked TRDs, definitions and reports are unchanged.** The column and the report's
  `**Must pass**` line appear only when something is marked.

## [4.13.0] - 2026-10-05

A new command, `/audit-docs`, brings `docs/` back in line with the code as built. Plans:
`docs/TRD/docs-as-built.md` (PRD `docs/PRD/docs-as-built.md`) and
`docs/TRD/audit-docs-prd-handling.md`.

### Added

- **`/audit-docs [--comprehensive]`** reviews the PRDs, TRDs and other docs under `docs/`
  against the code: it corrects what the code shows to be different, cuts what describes
  something that does not exist, and leaves what is still true. No banners, no archive folder,
  nothing moved between documents. A doc with nothing valid left is removed only after a
  reference check across the whole repository, with a recovery record.
- **Light by default.** A light run reviews only the PRDs and TRDs touched by commits since the
  last run; `--comprehensive`, or a missing last-run marker, reviews everything. Each PRD/TRD
  is scored for drift by a cheap model and routed to an Opus review (score 70+), a Sonnet review
  (40+) or none; `ensemble.docsAudit.thresholds` overrides either.
- **Skipped while in flight.** A TRD with no implementation work, or whose development tasks
  are still open, is skipped; so is a PRD whose TRD is skipped as in flight.
- **PRD rewrites are surfaced, not buried.** A requirement rewritten because the product
  behaves differently is listed under "Requirements changed to match the code — confirm" and
  gets a dated row in the PRD's own changelog (a missing row is reported). A non-goal the code
  contradicts is left as written and reported. Requirements never built are reported, never cut.
- **Delivered on a local review branch** (`docs-audit/<date>-<sha>`), committed per batch, with
  `docs/PRD/INDEX.md`, `docs/TRD/INDEX.md`, a last-run marker and a change set. Nothing is pushed
  or merged; the command prints the push-and-PR command.
- **Every reviewed doc carries a "Where this lives in the code" map**, which the indexes read.

### Measured

- A trial on 8 of this repository's own docs (2026-10-04, isolated copy) cost about 182k tokens
  per document on Sonnet, so a comprehensive run here (about 129 docs) is roughly 23M tokens; a
  light run is a fraction of that. The cheap scorer under-rated three stale docs (scores 5–30
  that then took 5–13 corrections), so a light run trusts that a comprehensive run came first.

## [4.12.1] - 2026-10-04

`/plan --implement` finishes what a sweep list starts. Plan: `docs/TRD/plan-sweep-chain.md`.
Before this, a plan that split a finished spec into a sweep and a core always stopped and listed
four steps for the owner to run by hand, even with `--implement`.

### Changed

- **`/plan --implement` runs the sweep chain itself:** `/sweep` on the sweep file, then
  `/verify-build` on it, then a commit of the swept fixes, then `/implement-trd` on the core.
  It runs on a feature branch, so the sweep commit never lands on `main`. Without `--implement`
  it still lists the four steps.
- **The chain stops** when the sweep's verification is not `satisfied` in that run. A
  verification state left from an earlier run never counts.
- **Items the sweep cannot take are moved to the core automatically**, once per run, and the
  run carries on. These are items deferred or too big, items sharing a file with the core, and
  items touching a never-unattended path. `/plan` adds a task for each to the core TRD (or
  writes one when none existed) and re-runs the checks that TRD's weight earns.
- **The never-unattended brake is checked wherever work can begin.** An unreadable list stops
  the chain. Sweep items touching a listed path are moved to the core. Folded tasks are checked
  on the core TRD. The whole commit list is checked before anything is staged.
  `check-never-unattended` gains a `--files` form for that last check.
- **`/sweep --chained` and `/verify-build --chained`** end with a hand-back line instead of a
  banner, so the run has one banner. `command-status.md` names them, and its size ceiling went
  from 12,500 to 13,000 bytes to make room.
- **One step decider.** `sweepChainNext` in `fix-plan.js` picks every next step and builds the
  stop banner, so no ending is worked out in prose.
- **The commit is by pathspec only.** It covers the files the sweep actually changed (from
  before/after git status and content hashes, not the fixers' claims), the sweep file and its
  state folder.

## [4.12.0] - 2026-10-02

A finished spec plans as written, and verification stops proving things twice. Plans:
`docs/TRD/plan-from-spec.md`, `docs/TRD/verification-reuses-evidence.md`,
`docs/TRD/next-in-order.md`. Measured cause: in lightning-lane, a roadmap item with 18
acceptance criteria (signup-disney-optional) became 29 objectives, with consolidations nobody
had asked for. All 26 of its findings went through one heavy TRD, and a 40-criterion
verification loop re-proved what the live-check tasks had already captured. A small item grew
into a full day.

### Added

- **`/plan` locks a finished spec's scope.** When the source already carries acceptance
  criteria, a new library, `packages/core/lib/spec-scope.js`, extracts them by id. It copies
  each one verbatim into the TRD's Objectives, and then checks mechanically that nothing was
  added, reworded, dropped or duplicated. A criterion that looks wrong becomes an owner-only
  open question that quotes the spec line, never a silent edit.
- **Independent low-risk criteria are swept out.** A criterion is swept when it shares no file
  with the core, does not depend on it, and changes no auth, data or shared contract. Swept
  criteria go to `docs/plan/<slug>.sweep.md` and are built with `/sweep`. Only the coupled core
  gets a TRD. Every criterion must land in exactly one of the two, or the plan stops.
- **The sweep is verified before the core is built.** `/verify-build <slug>.sweep.md` checks
  the swept criteria verbatim, with no derive step and one round. A failure goes back through
  `/sweep`, never into the TRD. The core's own verification then covers every criterion, core
  and swept. It reuses the sweep's evidence for a swept criterion while the files that
  criterion's fix changed are byte-identical.

### Changed

- **Verification reuses live evidence.** A live-check task records what it captured, together
  with a content hash of every source file the evidence exercises
  (`.trd-state/<feature>/evidence/live-manifest.jsonl`). The verification loop reuses an
  artifact while those files are unchanged, instead of capturing it again. The checker reads
  the hashes from the manifest itself, so no agent supplies them.
- **A readout's NEXT lists every step in order:** one fenced block per slash command, and a
  plain line for a step such as merging. It never gives a shell command.

### Fixed (sweep 2026-10-02)

- A capture problem goes back to Exercise to be re-captured, never to Debug. Capture problems
  are missing or stale evidence, or a locator that was not found.
- `/verify-build`'s fix-round summary uses the field names its renderer reads.
- Stale live evidence is dropped when it is read.

## [4.11.0] - 2026-10-02

`/audit-build` converges. Plan: `docs/TRD/audit-convergence.md`. Measured cause: in
lightning-lane, one feature (one-active-trip) took six audits. Only rounds 1 and 2 found
product defects; rounds 3 to 6 found weak tests in a different sample each time, and one
wake-up fired twice, 21 minutes apart, and started an audit nobody asked for.

### Changed

- **Re-audits only after a true product defect, at most twice.** A new library,
  `packages/core/lib/audit-rounds.js`, makes the decision in code: it classifies each finding
  as a defect, a test gap or other, keeps a one-line-per-round ledger
  (`.trd-state/<feature>/audit-rounds.jsonl`), and decides whether to chain a fix, re-audit
  or close. At most three audits per feature, counted since its last close.
- **A feature never closes while a true defect is open,** not even with a caveat. At the cap
  the defects still go to the fix run, but the feature stays open and NEXT is
  `/close-feature`, the owner's call, never another audit.
- **Tests are not the product.** A finding from the test-quality check is a test gap. A weak
  test counts as a defect only when it hides a real one, and then it is reported as that
  defect. Test gaps are fixed in the same pass but never block closing or start a re-audit.
- **A re-audit does not resample.** It checks only the previous round's defects and the
  files changed since the last audited commit. Anything else it notices is recorded as
  non-blocking. When the TRD's objectives and task list are unchanged, it reuses the previous
  round's requirement list.
- **The fix run runs inside the audit** (`/implement-trd --reconcile --chained`), so the run
  has one banner and the audit closes the feature and opens the PR. A fix promoted from an
  audit finding fixes every instance of the weakness, not only the one the audit named.
- **A duplicate wake-up does nothing:** it is recognised by its workflow run id.
- Verifier findings must say whether a gap is unbuilt or untested (`gap-unbuilt` /
  `gap-untested`).

### Fixed (sweep 2026-10-01)

- The PR step checks that the checked-out branch is the feature's own (`--expect-branch`)
  before pushing.
- `gh` login is checked only for the host the remote uses, so a stale login elsewhere no
  longer makes the PR step skip.
- Audit findings promoted to tasks read correctly: a checkable acceptance criterion, and the
  objective the finding names.
- The never-unattended check stops a build whose task names no touched files, and ignores a
  trailing note on a listed path.
- Findings can be marked resolved (`discovered.js resolve`).

### Known open

- After the re-audit cap, an audit the owner starts again is still a narrow re-audit; only
  `/close-feature` resets the count.
- A mismatch found by the consistency check counts as neither a defect nor a test gap, so it
  is reported but never sent to the fix run, even when the stale text is a task's own
  deliverable.
- Live convergence on a real feature is unproven; the tests prove the decision table and a
  replay of the one-active-trip sequence (3 audits instead of 6).
- `rules/async-discipline.md` + `rules/autonomy.md` are 5 bytes under their 17,000-byte
  ceiling.

## [4.10.5] - 2026-10-01

Pull requests become the end of the build cycle, the never-unattended brake works, and a
batch of small fixes. Plans: `docs/TRD/pr-at-cycle-end.md`, `docs/TRD/never-unattended-paths.md`.

### Added

- **A passing audit opens the pull request itself.** New setting `ensemble.openPullRequest`
  (`auto` | `never`); shipped templates say `never`, this repo `auto`, and a refresh never
  overwrites an owner's value. `packages/core/lib/pull-request.js` pushes the branch and opens
  a PR or updates the open one. It reuses only an open PR, asks GitHub for the default branch,
  skips with a reason when there is nothing sensible to do, and never merges. `/audit-build`
  (when it closes the feature and its commit succeeded) and `/close-feature` call it; their
  NEXT becomes `gh pr merge <number> --merge`. `autonomy.md` records `auto` as standing
  permission to open a PR, never to merge one. PR #17 was opened by this step on its first
  live run.
- **The never-unattended brake can fire.** `verification.md` gains §5b, a list of paths
  `/plan --implement` will never build without the owner. `check-never-unattended` reads the
  list and the plan's touched files in code; an unreadable list stops the build rather than
  reading as "no brake". `/verification-setup` asks for it. Older blank copies of the
  template are still recognised as blank.
- **Readouts put NEXT in its own code block,** so it copies with one tap.

### Fixed

- **The formatter formats the file that was edited**, and runs Prettier only when the
  project declares a Prettier config. Without that guard it rewrote whole files in
  Prettier's default style.
- **`npm run smoke`'s default set no longer starts a model session;** the implement-loop
  canary is opt-in (`--with-llm`).
- **`/implement-trd` commits per phase and pushes once, at the end of the run.**
- Audit citation checks must quote the line an id appears on; `/sweep` routes fixers by
  keyword; the router treats a feature as closed only when `closed.json` exists;
  `/augment-trd-figma` no longer pauses mid-command; the unused `hooks.json` is gone; doc
  drift corrected across seven commands.

### Known open

- The PR step uses whatever branch is checked out; run on the wrong branch, it would commit
  and open a PR there.
- A stale `gh` login on another host makes `gh` look unauthenticated, so the PR step skips.
- `discovered.js` writes garbled task rows when it promotes audit findings to tasks.
- `rules/async-discipline.md` + `rules/autonomy.md` are 5 bytes under their 17,000-byte
  ceiling.

## [4.10.4] - 2026-09-30

Long commands stay covered by the check against mid-command "should I continue?" pauses.
Plan: `docs/TRD/command-run-liveness.md`.

### Fixed

- **A command stays marked as running for as long as it is visibly working.** The Stop
  judge's pause check (case B) applies only while the router reports `state=active`. Before
  this fix, a run older than 30 minutes read `unknown`, so the check switched off 30 minutes
  into any long command. In one session, a notification turn after a 28-minute wait for a
  workflow read `unknown`.
  - Now, for this framework's own commands (a command file that calls `notify-complete.sh`),
    the router measures the run from its last sign of life: the newest dispatch-ledger row for
    the session after the run opened, or an agent still open and started less than 4 hours ago.
  - The run stays `active` while that is within 30 minutes.
  - Any other slash command keeps the flat 30 minutes from opening.
- **The router's read path stays read-only**, never rewriting the run record. It adds two
  64 KB tail reads, and only once a run is past 30 minutes. It reads both the ledger of the
  feature the run opened under and the shared ledger; an agent counts as running when its last
  event is a `start`; plugin-prefixed commands such as `/ensemble-vnext:implement-trd` count.
  Any failure reads `unknown`.

### Known open

- A framework command that is interrupted stays `active` while the session keeps dispatching
  agents, and lapses 30 minutes after the last one.
- On a busy or recently rotated ledger, a long-running agent's start row can fall outside the
  64 KB window.
- Waits with no subagent activity (for example, a background shell task) still lapse after
  30 minutes.

## [4.10.3] - 2026-09-29

Recovering from a verification run that fell short is now one loop: `/refine-verification`
plans the next round, and `/verify-build` builds and re-checks by default. Plan:
`docs/TRD/refine-verification.md`.

### Added

- **`/refine-verification [--auto]`** is the only thing that writes
  `.trd-state/<feature>/verification-plan.md`. It works out every plan section from the
  report, the discovery ledger, the TRD and `verification.md`. By default it asks you one
  question for each item the evidence can't settle, showing what the check saw, the attempts
  so far and the cause. With `--auto`, a `product-manager` agent answers every item and marks
  each answer `answered`, `default` or `OWNER-CALL`. In both modes the readout opens with every
  ruling. It replaces the `verify-plan-recovery` skill (decision D12 of the
  verification-fix-loop TRD, amended at the owner's direction).

### Changed

- **Breaking: `/verify-build` builds and re-verifies by default whenever a plan exists**,
  as `--fix` did before. `--no-fix` gives a report-only run, and `--fix <plan-path>` still
  names a different plan. With no plan it verifies once and names `/refine-verification`
  next. This mirrors 4.8.0, where `/implement-trd` started verifying by default.
- **A plan is used once.** It counts only when it was written after the last verification
  run, so an earlier cycle's plan and rulings are never re-applied to a run meant as a check.
  The loop is: refine, run, repeat.
- **One NEXT rule for `/implement-trd`, `/verify-build` and the report.** If the outcome is
  `satisfied`, the next step is `/audit-build`. Otherwise it is `/refine-verification`, then
  `/verify-build`.
- `--resume` builds nothing and ignores a plan, so an interrupted run can always be resumed.
- `verify-plan-recovery` (PR #11, before this change) derived its plan and asked only what the
  evidence couldn't settle. In lightning-lane its old one-question-per-section interview asked
  six questions, and five of them were answered by the default.
- Tests now hold the context savings from 4.10.2: the plugin registers no agents, whether
  through `plugin.json`, a `packages/full/agents/` folder or its marketplace entry, and the
  rule files and `CLAUDE.md` stay under their size limits (PR #10).

### Removed

- The `verify-plan-recovery` skill. `/rebase-project` now removes it from existing projects
  through a new retired-skills list.

### Known open

- Neither `/refine-verification` nor `/verify-build`'s new default has been used in a real
  stalled run. Whether `--auto`'s answers match what the owner would choose is unmeasured.
- `/verify-build --no-fix --fix <plan-path>` together is undefined.
- A subagent's starting context has not measurably fallen since 4.10.2: samples read 107–110k
  tokens, against about 90k before.

## [4.10.2] - 2026-09-29

Features can now be closed, and every agent carries less context and runs on a chosen model.
Plans: `docs/TRD/feature-close-out.md`, `docs/TRD/context-model-hygiene.md`.

### Added

- **`/close-feature [trd] ["note"]`** — closes a feature on your say-so. A passing
  `/audit-build` (verdict `safe to proceed` or `proceed with these caveats`, nothing handed back
  to `/implement-trd`, not `--report-only`) closes it too. Closing is bookkeeping: write
  `.trd-state/<feature>/closed.json` (`closedBy: owner | audit`), clear `current.json`, remove
  the run lock, and commit the record on a feature branch so it travels with the PR.
  `/implement-trd` and `/amend` refuse a closed feature; delete `closed.json` to reopen.
- **`/audit-build` writes a durable report**, `.trd-state/<feature>/audit-build-report.md`,
  opening with the verdict line exactly as printed, and publishes it as an artifact.
- **Rewritten guides** (`docs/guides/`: INSTALL, PROCESS, CONCEPTS, README) with diagrams for
  the overall process and each core command, and a new step-by-step reference in
  `docs/reference/`.

### Changed

- **Implementers no longer run live, model-spending checks.** A check that starts `claude`
  sessions (`test/smoke/run-smoke.sh`, `claude -p`) is its own `[LIVE]` task in the TRD, never
  a build task's acceptance criterion; an implementer that meets one reports it "not run".
  Measured cause: one implementer ran an 11-run smoke scenario and polled it ~830 times, each
  re-reading 300k–650k tokens — about $171 of ~$740 subagent spend.
- **Every workflow step names its model.** Verification's Render step moves from an inherited
  Opus to Sonnet; its Judge is pinned to Opus explicitly. Each workflow's harness test now fails
  if any `agent()` call names neither `agentType` nor `model`.
- **Agents are registered once.** The plugin no longer registers its 13 agents on top of the
  vendored `.claude/agents/` copies (`packages/full/agents/` → `agents-lib/`, the same fix 4.1.x
  made for skills). `claude plugin details` reports 0 plugin agents, was 13.
- **Rule files carry rules, not history.** `async-discipline.md` + `autonomy.md` 54.9 KB →
  16.2 KB; `command-status.md` 21.3 KB → 12.2 KB; this repo's `CLAUDE.md` 30.8 KB → 14.9 KB.
  Every rule is kept; measurements and incident history moved to `docs/rules-history/`.
  These files load into every agent.

### Known open

- The default `npm run smoke` set includes one scenario that runs a real `claude` session
  (`implement-one-task`, ~4 min), and `/implement-trd`'s phase gate picks `smoke` first — so a
  phase gate in this repo still spends model allocation.
- The drop in a subagent's starting context is not yet measured like-for-like: the one
  post-change sample (109k tokens) was a verifier carrying the 32 KB verification contract,
  against a ~90k median over all agent types.
- Consuming projects get these changes only after `/rebase-project`.

## [4.10.1] - 2026-09-28

The Stop discipline judge stops over-firing. PR #8.

### Fixed

- **The Stop judge was plugged in wrong, not judging wrong.** Claude Code sends every
  prompt-type Stop hook to its evaluator as `Condition: <prompt>` under "has the following
  stopping condition been satisfied?", and its system prompt blocks with "insufficient evidence
  in transcript" whenever evidence is unclear. The docs describe none of this; it was read from
  the 2.1.283 binary. The 4.7.0 prompt was replayed against a different wrapper, so live the
  judge often rejected it as "not a stopping condition" and the platform scored that as a block
  (in one session, 14 of 14 discipline blocks and 11% of all stops). The rubric (cases A and B)
  is unchanged; the prompt now opens with its scope, states the condition, says finding no
  violation is the evidence, and answers in the evaluator's JSON shape. Replayed on 62 real
  stops, twice each, through the real wrapper: blocks 29/124 to 8/124, "insufficient evidence"
  blocks 22 to 0, blocks on stops that were allowed live 7/60 to 0/60, median judge time 30.7 s
  to 19.0 s.
- **The replay harness now uses the real wrapper** (`score.py`; `--wrapper legacy` keeps the
  old one, and results from the two are never pooled). `extract.py` recognises both prompt
  openings.

### Verified

- Live smoke tests for 4.10.0's two deferred checks now pass: `/verify-build --fix` (24/24:
  it built the missing requirement in one fix round and ended satisfied) and
  `/verification-setup`'s coverage floor and old-layout detection (18/18).

### Known open

- 2 of 124 replayed judgements judged an active `/goal` condition instead of cases A and B.
  Only in sessions running `/goal`; each bounded to one turn by the block cap.
- Consuming projects get the fix only after `/rebase-project`.

## [4.10.0] - 2026-09-27

A stalled verification run now has a way forward: a diagnosis, a short chat, then an
unattended fix loop. And `verification.md` gets a skill that writes it. Plans:
`docs/TRD/verification-fix-loop.md` (1.0.2, 11 of 11 tasks built, 38 of 38 criteria met) and
`docs/TRD/verification-md-setup.md` (6 of 6 built, 19 of 19 met). PR #7.

### Added

- **Diagnosis by cause.** Every criterion that is not met stores a `cause` from a fixed set
  (evidence missing, stale or unlocatable, judged failed, environment unreachable, capability
  absent, never exercised, not built). A run ending stalled, stuck, unbuilt or
  insufficient-coverage prints the counts per cause and names the next step.
- **`/verify-plan-recovery`** — a skill for a short chat with the owner that writes
  `.trd-state/<feature>/verification-plan.md`: blockers, slices, rulings, criteria accepted as
  not verifiable, extra checks, and a stop rule (`max-rounds`, `stop-when-closed-below`).
- **`/verify-build --fix [plan]`** — runs that plan unattended: builds blockers and failing
  criteria through `/implement-trd --reconcile --chained` (a new mode: no banner, no notify, no
  verification of its own), re-verifies only what is open, republishes check pages and reads
  comments between rounds, and stops on the plan's stop rule. Without a plan: one round. One
  banner per run. Never edits `verification.md`. This reverses verification-convergence NG2 on
  the owner's two conditions: explicit `--fix` only, and one stop rule.
- **`/verification-setup`** — interviews the owner with defaults detected from the repo and
  writes `.claude/rules/verification.md`. Running it is the approval; it prints what changed.
  Credentials are recorded by location, never value. It recommends a coverage floor from the
  project's own past runs (the lowest satisfied run's proven share, rounded down to 5%), or none
  when there is no history.
- **The coverage floor reaches the loop.** `verification.md` §5a declares it; `/implement-trd`
  §8.1a and `/verify-build` 3c read it and pass `coverageFloor`; the readout states the floor in
  force or "none declared".
- **Old-shape detection.** A filled `verification.md` written to an older template has its
  missing sections named, and every "unfilled or out of date" message (and `/init-project`)
  points at `/verification-setup`.

### Changed

- **One framework-skill list.** `packages/skills/framework-skills.txt` names every skill Ensemble
  ships, each `check` or `support`. Scaffold, refresh, rebase and the docs read it; only `check`
  rows can be chosen as verification checks. Adding a skill is one line.
- **`verification.md` is owner-governed** in the constitution, beside `stack.md` (1.4.0,
  owner-approved). Its template header now says so.
- Stale verification wording corrected: `--resume` re-enters an interrupted loop, not a stalled
  one; lanes are derived at §8.1a; `--verify` is no longer required when chaining.

### Fixed

- Audit verdicts (`/audit-prd`, `/audit-trd`, `/audit-build`) can no longer read "safe to
  proceed" when no source was supplied.
- The discovery ledger no longer drops an oversized record silently.
- The design-check smoke scenario requires COMMAND COMPLETE and one status per frame
  (CodeRabbit, PR #6).
- A router test no longer fails whenever a feature is in flight.

### Known open

- Live smoke tests for `--fix` and `/verification-setup` are deferred: both need a live session.
- The coverage floor applies only if the verification judge copies it into its decision; the
  workflow does not re-check coverage itself.

## [4.9.0] - 2026-09-27

Screen-by-screen design review becomes part of verification. Plan:
`docs/TRD/verification-artifacts.md` (2.0.4), 12 tasks, all built.

### Added

- **Three verification check skills ship with Ensemble**, copied into every project on scaffold
  and on `--refresh` (independent of the stack's skill selection): `verify-design-comparison`
  (built from the owner's exemplar design-vs-screenshot page), `verify-flow-as-built`, and
  `verify-data-fidelity`. Prompts only — any cropping, diffing or page script is written by the
  agent at run time.
- **`## Verification Artifacts` in every TRD.** `/create-trd` and `/plan` choose the checks that
  apply and name their inputs. Heavily weighted, not hard-coded: when a feature has UI designs,
  journeys, or data-bearing screens, the matching check is the default and leaving it out needs a
  stated reason. `/audit-trd` flags an unexplained omission; an older TRD without the section gets
  an advisory, never an edit.
- **Checks run inside the verification loop.** Each chosen check adds one criterion per screen,
  journey or data view; exercisers capture evidence by the skill's procedure (screenshots reused
  newest-first, each labelled with its commit), the judge rules each with the skill's rubric (the
  model looks at every design / build / diff image; the diff % is evidence, never the verdict),
  and Debug fixes what misses. A missing screen fails its own criterion, never the whole run.
- **The check page** is rebuilt from those verdicts every pass and published once per run to a
  stored link; owner comments on it are read before the next run.
- The verification step selects a check the TRD is silent on from the PRD's own inputs, and says
  so in DECISIONS.

### Verification

Jest 1054, pytest 107, BATS 496 (15 suites). Live smoke `verification-artifacts` passes 45/45 —
the design comparison end to end, with and without a TRD section. Functional verification 29 of
33; the remaining four were deliberate choices since ruled by the owner, or truncated evidence.

### Known open

- The three check-skill names are hand-listed in six places.
- Coverage can't be measured for `verify-functional.js` / `audit-trd.js` (their test harness loads
  them via `new Function`).
- Three smoke-scenario tightenings from review (terminal banner, per-frame verdict check).

## [4.8.0] - 2026-09-27

The functional-verification loop converges instead of re-walking everything, and it now runs
by default. Plan: `docs/TRD/verification-convergence.md` (1.5.3), 11 tasks, all built.

### Changed — BREAKING: `--verify` is the default

`/implement-trd` runs the functional-verification loop unless `--no-verify` is passed. A
bare `--resume` still never jumps straight into verification-only mode; that needs an
explicit `--verify --resume`. The loop's wall-clock cost is **still unmeasured** — the
default changed by owner decision, not after a measurement.

### Added

- **Settled criteria stay settled.** A proven criterion is not re-walked within a run. On
  `--resume` or a later `/verify-build` only `met` is reloaded; `not_verifiable` gets another
  try, so an environment you unblocked is actually used.
- **Evidence needs a locator.** An artifact proves a criterion only if it contains a string
  the exerciser says it saw there (`no-locator` / `locator-not-found`); `judge-only` criteria
  (image comparison and the like) are exempt and say why.
- **Parallel per resource.** `verification.md` gains §1a: how many of each resource may exist
  at once. Criteria contend only for the resource they need. When N instances already exist,
  the project states how parallel checks tell them apart — that is project-specific by design.
- **Capture-only exercise**: the exerciser may bring a system up but may not edit, rebuild or
  restart. **One full-environment run** at the end of each loop, when declared.
- **Coverage on every result** (`N of M proven`) and an `insufficient-coverage` outcome that
  stays dormant until a coverage floor is set (none is, by decision).

### Fixed

- Lanes are derived after the criteria exist (new `/implement-trd` §8.1a), and on the
  `--verify --resume` path too; §3.6a is now environment-level only.
- Smoke `artifact-contracts` green again: agent copies are compared minus the skill
  preloads the scaffolder generates, not byte for byte.

### Docs

- Delivered PRDs/TRDs stay in place as-built; the scaffolder no longer creates
  `docs/TRD/completed|cancelled`.
- The functional-verification PRD/TRD, the contract's source kinds and `/rebase-project`'s
  claim about `verification.md` (it is owner-owned and never refreshed) now match the code.

### Verification

Jest 929, pytest 107, BATS 488 (15 suites). Smoke: all default scenarios pass, and the live
`verify-functional` walk passes 29/29 against real sessions. `/code-review high --fix` and
`/audit-build` both ran; their findings are applied or recorded.

### Known open

- A run whose criteria span two refreshable environments refreshes only one (TRD D15).
- Three CodeRabbit findings deferred as follow-ups: audit verdicts can read "safe to proceed"
  while a baseline was missing (`/audit-build` with no PRD, `/audit-prd` with no source,
  `/audit-trd` with unverified claims); the discovery ledger can drop evidence when a long
  `files` list exceeds its byte budget.

## [4.7.2] - 2026-09-26

Test-suite and CI release. ~530 tests removed, CI restored from a 52-minute hang to 90
seconds green. One shipped file changed, which is why this carries a version at all.

### Changed — the tests that could only report intent as regression are gone

Jest 1129 -> 769, BATS 661 -> 489. The standard applied: **a test earns its place if it
catches something done by accident.** A prompt is edited deliberately, so a test asserting a
sentence exists in one reports a decision as a regression — it made improving prose cost a
test edit and caught nothing.

- 34 of 47 in `implement-trd-structure.test.sh`; the 13 survivors are renamed
  `runtime-integrity.test.sh`, since "structure" described the prose it no longer checks.
- 23 of 59 in `notify-on-complete.test.sh` (the autonomy-block and artifact-convention text).
  Its L1 tests stay: real shell behaviour, exit-code propagation, session-id sanitisation.
- `agent-validation.test.js` 132 -> 17. Ten tests per markdown file, generated
  per-field-per-agent, beside a loop already asserting the same property across all of them.
- 26 of 50 in `vendoring.test.sh` and 12 of 21 in `commands.test.sh` — thirteen separate
  "agent X exists" tests beside one counting all thirteen, and fifteen asserting the TEST
  HARNESS's own functions are defined.
- ~210 tests of test tooling (`test/evals/`, `test/discipline-corpus/`,
  `parse-hook-events`) left the default run. `npm run test:evals` and
  `npm run test:tooling` run them when their result means something.

What survives catches what nobody intends: two copies of a file drifting apart, a generated
artifact going stale against its generator, a rebase eating a user's own skill, the router
naming a command absent from disk, YAML malformed enough to stop an agent loading. Mirror
parity earned its keep the same day — it caught `status.js` fixed in `packages/core` and never
mirrored to `.claude/`.

Untouched: the deterministic libraries and shell scripts. Every defect 4.7.1 fixed lived there.

### Fixed — CI hung for 52 minutes and reported nothing

- **The Jest step's inline `--testPathIgnorePatterns` REPLACED the config value** instead of
  extending it, so every exclusion added to `package.json` was silently ignored on the runner
  for three runs. CI now uses `jest.config.ci.js`, which extends the shared block. This was
  the root cause of two wrong diagnoses.
- **`timeout-minutes: 10` on every job.** There was no bound anywhere, so GitHub's 6-hour
  default applied and the log is only served once a job ends — a hang produced no diagnostic
  at all. This is what made the rest findable.

### Known open

`packages/core/lib/discovered.test.js` **hangs on the GitHub runner only**, producing zero
bytes — not even Jest's banner when run alone under `--detectOpenHandles` (exit 124). It
passes in 21 tests / 0.3s locally under both Node 22 and the Node 24 the runner forces.
Eliminated: Node version, stdin closed, `CI=true`, open handles, regex backtracking,
module-level side effects. **Cause unidentified**; excluded from CI via `jest.config.ci.js`,
which carries the full evidence. A job that hangs reports nothing, which is strictly worse
than one reporting 27 of 28 suites — that trade is the justification, and the module stays
covered by the local battery.

Also still open from 4.7.1: `/audit-build` writes no durable report, and nothing closes a
feature (`docs/TRD/completed/` holds 1 against 17 active).

## [4.7.1] - 2026-09-25

Seven things that reported success over work that had not happened. No new capability — every
change here makes an existing mechanism tell the truth.

### Fixed — a verification report said "Satisfied" over criteria it never exercised

The loop marks a criterion `not_verifiable` when it cannot reach what the criterion describes.
Those correctly do not block the exit, but the report's **Outcome** line printed a bare
"Satisfied" with the unexercised count three lines below it. Live in this repo: the
plan-weight-router run reads `satisfied` with **6 of its 32** criteria never exercised. The
Outcome line now carries the count. The gate is unchanged — this was disclosure, not gating.

### Fixed — `/sweep` silently dropped work past an invented cap

Found by running it on a seven-item list and counting what came back: six. `MAX_PARALLEL_REGIONS`
was **6** — no comment, no source, the only cap of its kind in any workflow, and about a third of
the platform's real 20-slot pool. Worse than arbitrary, it was lossy: the script sliced the
region list, stored the remainder in a variable, logged that those regions "will run after the
first 6", and never referenced that variable again. Run `wf_2d45cee7-f89` reported
**6 fixed / 0 failed / 0 deferred** over a list it had shortened.

Now 20, with the source named; overflow runs in a second batch; and a new accounting check
throws if any triaged issue produces no result. Both new tests confirmed failing against the
parent commit. The file's existing 11 tests passed throughout the defect's life because none
used more regions than the cap.

### Fixed — the refresh overwrote the one file only the owner can write

`verification.md` was absent from `scaffold-project.sh`'s owner-authored guard list, so every
refresh copied the blank template over the project's copy. That file tells the functional
verifier which environments exist, its own first line says an agent never writes it, and
`runtime-refresh.sh` invokes the refresh unattended at SessionStart. Filling it in correctly
guaranteed losing it.

### Fixed — the in-flight guard deferred every refresh in this repo for a month

It declined to refresh while any task read `in_progress`, with no age bound, and nothing clears
that status after a crash. Three rows abandoned on 2026-08-25 had blocked every refresh since.
Now bounded at 1800s, matching `router.py`'s `ACTIVE_RUN_CEILING_SECONDS`. A missing or
unparseable timestamp still defers: a wrong defer delays an upgrade, a wrong refresh rewrites
command text under a running loop.

### Fixed — a crashed run left tasks no command could repair

`--reconcile` only examined rows marked `success`, so it never saw the shape a killed session
leaves: `in_progress` with `cycle_position: complete`, which arises because a hook advances the
cycle on every subagent stop while only the command writes the status. `--reconcile` skipped
them, `--resume` would rebuild them. Those rows now reopen; a task still legitimately running
is untouched.

### Fixed — two documents that stated something the project does not believe

`/implement-trd`'s preflight defaulted coverage to **80%/70%** against the constitution's
**60%/50%**, so the one path that fires when reading the floors fails imposed invented
strictness. There is no default now — an unreadable floor is reported as unenforced. Last
place carrying a hardcoded coverage number after `df186cc`.

`discovered.js`'s `render()` printed every record ever written under a header saying "this
run": 56 records here, 40 unresolved, oldest 2026-08-23, presented as current findings.

### Fixed — five agent-frontmatter tests disabled on a false premise

`agent-validation.test.js` skipped its frontmatter, required-fields, name-match and
skills-format checks with the reason "No agent files exist yet", pointing at a directory holding
13 agent files. Every agent shipped since went out unvalidated. They pass, so nothing was
concealed — the skip outlived its reason and nobody re-read it. Also corrected "all 12 required
agents" to 13.

### Fixed — the status.js stdin guard never reached the vendored copy

`2a14474` added the `require.main === module` guard that stops this hook's `process.exit(0)`
firing inside a Jest run and killing it mid-suite with a success code. It landed in
`packages/core/hooks/` and was never mirrored to `.claude/hooks/`, so the fix was not live in
the checkout that executes it.

Two mirror-parity tests had been reporting the drift correctly the whole time. They went unread
because the BATS run was piped through `tail -6`: the pipe masked bats' non-zero exit, and the
truncated output had no `not ok` line left to grep. A red build was reported green twice during
this release. Same shape as everything else here — an instrument reporting success over
something it never checked.

### Fixed — six dispatch ledgers tracked despite being gitignored

The ignore patterns were added with a comment naming the damage ("conflicts on every
cherry-pick or rebase that crosses it — three times while splitting one branch");
`git rm --cached` never followed. Removed from the index; files remain on disk.

### Known open

- `/audit-build` still writes no durable report — the only traceability check in the pipeline,
  surviving as transcript only.
- Nothing closes a feature: `docs/TRD/completed/` holds 1 TRD against 17 active. This is the
  structural cause behind the stale `in_progress` rows and the unbounded discovery ledger,
  and the age bound above treats the symptom.
- `buildTrdGraph` in `trd-graph.js` computes cross-TRD file conflicts and has no caller outside
  its own test.

## [4.7.0] - 2026-09-24

The Stop-hook judge rebuilt against measured data: it stops interrupting correct work and
catches what it is for.

### Changed — the Stop-hook judge: a rewritten prompt, on Sonnet, capped at one block

The judge that decides whether a turn may stop was wrong far more often than right.
Measured against 153 real stops labelled against `.claude/rules/`: it blocked about **1 stop
in 5** across 3,158 live stops, and about **95%** of sampled blocks were correct turns. It
also ignored its own "allow after one block" instruction. One session was pushed five times
in a row toward writing 47 contacts into a customer's live account that it had correctly
asked approval for.

- **Consecutive blocks capped at 1**, enforced by the platform
  (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP=1` in settings `env`, backfilled on `--refresh` only when
  absent). Verified live: an always-block hook fires twice instead of nine times.
- **Prompt rewritten**: `discipline-stop.source.md`, ~4 KB, hand-authored, replacing a
  14.9 KB prompt assembled from blocks. It blocks only two things. The first is a promise
  nothing will keep: "I'm doing X" or "next: X" that no tool call in the turn started, or a
  wait that nothing will wake the session for. Halting a running command partway with the
  agent's own next step counts. The second is a foregone-permission pause inside a running
  command. A wait backed by a `Monitor`, a
  background shell job or a forked run counts as backed even though the payload never lists
  them. Naming the owner's next step, and any ask before an irreversible, outward-facing or
  third-party act, is never a violation.
- **Model: `claude-sonnet-5`**. On the same prompt the default small model was clearly worse,
  and live latency was the same (1.6 s median, short sessions).
- **Measured** on 153 labelled real stops, 3 runs each: 0 of 432 correct-turn judgements
  blocked, 26 of 27 violation runs caught (9 of 9 by majority), no re-block after a block.
- **Breaking, for the autonomy judgment:** it now applies only on an explicit `state=active`
  marker. It used to apply whenever the marker was missing or unclear. `autonomy.md`
  states the cost: after the marker's 30-minute ceiling, a long command runs with the check
  off.

Replay harness for scoring any future edit: `test/discipline-corpus/replay/`.
## [4.6.0] - 2026-09-23

`/investigate` becomes `/plan`, and work is sized on two axes instead of one tier ladder.

### BREAKING — `/investigate` is deleted, not aliased

Type `/investigate` and it is gone. Use `/plan`. The rename is deliberate: `/investigate`
described only the command's first phase, and was already the wrong name for something
handling defects, changes and refactors alike.

### Changed — two axes, nine cells, none of them named

Work now carries a `kind` (`defect` | `change` | `refactor`) and a `weight` (`trivial` |
`small` | `medium`), with `feature` as an exit to `/create-prd` rather than a member of either
list. `kind` changes the **stage list**, not just the scoring: a medium refactor's proof is
"the named tests pass before and after and the public surface has not moved"; a medium
change's is "the stated outcome holds"; a refactor is never asked for a root cause.

The weights are strict supersets — `small` is `trivial` plus an adversarial pass, `medium` is
`small` plus grounding and an audit. Nine cells fall out of crossing the axes and **none gets
its own name**, which was the whole objection to the tier lists this replaces.

**Weights select a pipeline shape, never a permission.** `--implement` is still the only thing
that starts work, and it is now honoured at every weight. The owner's verdict on the tier it
replaces: *"Never once have I actually read a REVIEW TRD."* Every TRD this framework has built
was built by a machine running unattended, so a tier that meant "a human approves first" bought
a stall rather than safety.

### Removed — both size ceilings, and the tier ladder behind them

`fix-sizing.js` is reduced to `matchNeverUnattended()` alone. `size()`, `TIERS`, `lower()`,
`MAX_TASKS` (6) and `DEFAULT_MAX_FILES` (10) are deleted rather than raised. The ceilings were
calibrated to the shape real fixes take and were the wrong ruler for design work — and the
module's own header always said size is not what matters, that whether a change can be
VERIFIED is. It now matches its own header.

`trivial` and `small` carry **no audit**, a deliberate reduction against `/investigate`'s
unconditional one, chosen for speed on small work.

### Verified

Three live smoke runs, not a code read. A planted clamp-order defect fixed in the source. A
decoy defect across three collaborating files where `/plan` changed the real cause and left the
plant untouched. A 14-handler subject that sized **itself** to medium — there is no `--weight`
override — wrote a two-phase TRD, ran the audit, and emitted exactly one `COMMAND COMPLETE`.

Functional verification derived its success definition from the PRD alone, with the TRD
withheld so the criteria could not be written to match what was built: **29 of 32 met, 0 not
met**. The three open all concern the open-question channel, which no scenario plants yet.

Battery: 1107 Jest, 655 BATS, 106/107 pytest (the one reads ambient project state).

### Also fixed

- The `CLAUDE.md` template `/init-project` installs into every project listed 7 of the 18
  commands. It now lists all 18 — no scaffolded project was learning that the shorter paths
  existed.
- `process.md` and its template described a loop retired in August: a per-phase
  `code-simplifier`, a phase-scoped review, and a feature-scale hardening pass. `process.md`
  had been contradicting its own prose. Both now describe the loop that runs, and both list
  `/sweep`.
- Two test files committed under `.claude/lib/` could never be refreshed, because the scaffold
  skips `*.test.js` by design. Deleted — the drift trap, not just its symptom.
- The mirror-parity test demanded byte-identity between plugin agents and vendored agents,
  which a scaffold refresh makes impossible by injecting a per-project skills block. It now
  strips exactly that generated region and still catches real drift elsewhere.
- Two smoke assertions gave false verdicts through `pipefail` plus `grep -q`: `grep -q` closes
  the pipe on its first match, the producer dies of SIGPIPE, and a **successful** match reads
  as a failure. One reported a correct fix as broken; the other made a real "hooks are still
  executable" failure invisible.
- The mechanical TRD audit — `parseTrd` plus `fix-audit.audit()`, which `/investigate` ran on
  every run — was dropped in the rename and is restored. Without it an unbolded `- Touches:`
  parses to empty grounding with only a warning, and at `trivial` nothing else looks.

## [4.5.1] - 2026-09-23

Hotfix. Two defects that together let a 13-task TRD build as 6 tasks and report success.
Found by running `/create-trd` on this framework's own next feature.

### Fixed — a declared dependency could contradict an automatic one, and the plan lost tasks

`buildGraph` unions two edge sources: dependencies an author declares, and file conflicts it
infers from two tasks touching one file. The inferred edges were oriented by **lexical task
ID** — smaller id blocks — so when an author declared the opposite order, the two contradicted
and the graph cycled. A cycle drops its members **and everything downstream of them** out of
the wave computation.

Measured on `docs/TRD/plan-weight-router.md`: `PLAN-P001 → PLAN-B004` declared, both touching
`packages/core/commands/plan.md`, and `PLAN-B004` sorts first. Result: **6 of 13 tasks in the
plan.**

Not an exotic shape. The ID convention makes `P` infrastructure and `B` backend, so a P-task
depending on a B-task is routine — and `P` always sorts after `B`. Any such pair sharing a file
cycled.

A declared dependency now re-orients the conflict edge rather than fighting it. The edge is
still emitted — the union of both sources is the module's design, and the edge is the honest
record that the pair shares a file. Only its direction was ever arbitrary, and determinism
holds because the declared direction is as fixed as the alphabet.

**Why it shipped:** the suite's only cycle test was a genuine mutual dependency, which should
cycle. The conflicting-direction case was never covered — and a neighbouring test's comment
promised *"the interesting case is tested separately below (conflicting-direction)"* while no
such test existed. Worse, a fixture added earlier the same day **built its cycle out of this
contradiction and described it in a comment as the expected mechanism.** That fixture now uses
a real mutual dependency, and the case has four tests of its own.

### Fixed — a short wave list was silent

`implement-phase.js` received a pre-computed wave list and validated only that it was an array.
It never saw `cycles`. The cycle check existed solely as prose in `implement-trd.md`, which the
orchestrating model might or might not perform, and no test asserted it.

The four bad-result shapes the workflow already caught — no record for the id, agent returned
nothing, non-success status, never-dispatched — all concern tasks it **was given**. Seven tasks
it was never given produced nothing to report, so every task it received could succeed and the
phase would return `complete`. That is the phantom-success failure `--reconcile` exists to catch
after the fact, arriving through a door nothing watched.

It now refuses to dispatch when any record appears in no wave, naming the dropped ids. The check
is deliberately **broader than the cycle**: it fails on a short wave list whatever caused it.
The legitimate empty-resume path — every task already succeeded, so both lists are empty — is
unaffected and tested.

1126 jest (was 1119; +7 covering both fixes, including all four directions of the conflict
case), 107 pytest, 648 bats.

## [4.5.0] - 2026-09-22

Minor: `/create-trd` gains advisory judgments it did not have, the narrow-plan diagnostic
stops naming the wrong cause, and both `Stop`-hook guards stop firing on correct work.

### Added — the readout now advises on DEPTH, not on width

When a plan comes out close to serial, `/create-trd`'s readout used to add "these files
serialize the most tasks" and name the shared files. On the plan that prompted this work that
was wrong by **13 to 1**: thirteen of its fourteen ordering constraints were declared
dependencies and one was a shared file. Acting on the advice would have changed nothing.

It now names whichever cause actually applies, and prints the chain that sets the plan's
depth:

```
waves: 1,2,3,1,1,2,2 — 12 tasks in 7 wave(s), avg 1.71 wide, 3 single-task
  narrow — driven by declared dependencies (13 of 14 ordering constraints)
  critical path: AJCS-P001 -> B001 -> B002 -> T001 -> B005 -> B006 -> D001
```

`buildGraph` has computed that chain since it was written and printed it nowhere. On a plan
genuinely dominated by shared files the list still appears — verified in both directions, not
just the one this change cares about.

Two judgments join stages that already run, so neither adds an agent or any wall time:
grounding now challenges declared dependencies it cannot justify against the code, and sizing
names tasks that will run long and proposes splits. Both advisory — nothing refuses to write a
TRD and nothing rewrites your `Dependencies` column. The dependency challenge travels as a new
member of the existing findings enum, so it reaches `grounding.json` and `/audit-trd` through
the machinery findings already use; `/audit-trd` gained the matching enum members and the
instruction to reuse them.

**Why depth and not width.** Average wave width is tasks divided by waves, so it only moves
when a removed edge lies on the longest chain. Measured on a real TRD: removing all thirteen
declared dependencies takes it from 1.7143 to 6.0000; removing only the critical-path ones
gives 2.4000; removing only **off-path** ones leaves it at 1.7143, unchanged. An earlier design
in this release proposed reporting a projected width — it would have said "no improvement" for
every off-path dependency it correctly identified as narrative order. Both numbers are now
pinned as tests.

### Fixed — a declared dependency and a shared file were counted the same

`buildGraph` emits one file-conflict edge **per shared file** and emits one even when the pair
already declares a dependency, while dependency edges are deduped per pair. Counting raw edge
records therefore blamed shared files for ordering a declared dependency already forced. Two
tasks sharing two files plus a declared dependency printed `driven by shared files (2 of 3
edges)`. It now counts distinct blocker-to-blocked pairs. The same correction revised a figure
this release quoted repeatedly: `implement-trd-rework.md` is 27 dependencies against **8** file
conflicts, not 12 — the raw count double-counted multi-file pairs.

Also fixed: a graph whose every edge sits inside a cycle printed a one-task "critical path"
beside a header claiming one wave for a three-task plan.

### Changed — the discipline guards, and this part is NOT measured

Both `Stop`-hook guards were firing on correct work. Measured with the project's own tool over
one session: **10 blocks across 33 evaluations — 30.3%, against an 8% ceiling — and none of
them correct.** One claim was blocked four times running.

Two causes, both in the prompt rather than the rules:

- The block that decides whether a deferral claim is legitimate stated the rule once and then
  spent three paragraphs on reasons to doubt the payload, never saying what to do when the
  evidence matches. So the judge kept demanding a `ScheduleWakeup` alongside a real background
  dispatch — which nothing asks for — and when one was added, blocked the sentence reporting
  it. It now says plainly: when the named workflow or agent is present, allow and stop.
- `## There is no "about to"` sat unscoped between both judgments and supplied a rationale that
  turned any forward-looking sentence into a violation under either label. Both false blocks
  from the autonomy judgment borrowed it — one against advice naming the owner's next command,
  which that section already exempted. It now states it feeds the async judgment only, and
  gains the exemption that was missing: a step the command takes later in its own sequence is
  reporting the plan, not deferring a decision.

**Neither change was scored against the corpus, deliberately, and that departs from this
project's own rule.** The corpus holds 88 cases and none of either shape — which is why two
prior rounds of guard work missed this, and why the gate would have reported no change either
side of the fix. **The check is the next session's block rate, measured the same way. If it
does not fall, revert both commits rather than adding more prose to a prompt that already
states the correct rule twice.**

### Fixed — smaller

- `/audit-build`'s traceability check reopened a task whose test asserted nothing: the only test
  using the new enum value handed the stub agent a canned object, and the stub returns a planned
  result without ever checking it against the declared schema. Deleting the enum member left all
  34 tests passing. The replacement reads the enums off the source the workflow loads, and was
  proved by deleting each member and watching a test fail.
- `/audit-prd` and `/audit-trd` no longer queue the verifiers that interpolate nothing from
  their index behind it; `/audit-trd` reuses the buildability findings `/create-trd` writes to
  disk for it rather than re-deriving them; `/audit-build`'s two unpinned stages are pinned.
  Honest about the payoff: by the arithmetic of a parallel group the unblocking buys close to
  zero mean wall clock, because the index-bound verifiers are the heavy ones on every audit
  measured. What it buys is variance.

### Retracted

An earlier commit in this release claimed that running the shell-test suite leaves its own fake
data behind in ten committed files — one of those tests temporarily registers a dummy hook in
`hooks.manifest.json` and runs the real generator over it, so a cleanup that failed would bake
that dummy into three `settings.json` copies and the hook tables in `init-project.md` and
`rebase-project.md`. The commit further claimed it accumulated on every run. **It does not
reproduce.** Two consecutive
full battery runs with nothing else active left the tree clean. The original claim rested on one
observation in a window where several agents were writing those files, and the two later
"reverts" never checked whether there was anything to revert. Commit bodies `a3739ee` and
`a4777bc` carry the overstatement; this entry is the correction.

### Known — not addressed

- Three of the six functional criteria for the authoring change were never exercised; they need
  a live `/create-trd` run to produce the output they describe.
- A tie in the dominant-kind count goes to declared dependencies and could suppress a real
  shared-files list. Reported by review, **not reproduced** — an attempt at the reported fixture
  gave 2 against 3 rather than a tie.
- Five tests pin exact figures to a live TRD that has already been amended once. Loosening them
  would delete the measurement; archiving the TRD or snapshotting it as a fixture are both real
  options with different costs.
- Governance duplication: the approval list appears in both `constitution.md` and `CLAUDE.md`
  and **has drifted** — the constitution permits file modification during an implementation run
  and `CLAUDE.md` omits it. Both still require approval for a baseline checkout deleted on
  2026-08-12. The constitution's changelog is out of version order.

1119 jest, 107 pytest, 648 bats. 18 commands, 13 subagents.

## [4.4.0] - 2026-09-21

Minor: the release that attacks **time**, after the owner's measurement that a simple
change cost 56 minutes before any code existed and 6.4 hours to implement. One new command
(`/sweep`), one new stage that can send a run somewhere cheaper, and the first tooling in
this framework that can say where a run's time actually went.

### Added — `/sweep`, for a list of small fixes that never needed a document

The framework had one shape for every input: author a document, ground it, audit it,
implement it. For a list of unrelated fixes that is pure overhead, and there was no
alternative — `/investigate` handles one defect and refuses above six tasks, `/amend`
handles one change against the feature in flight.

Measured: ~25 walkthrough findings went into `/create-trd`, ran 22.7 minutes, and were
killed. Four ad-hoc subagents then fixed the batch in ~13 minutes with no grounding, no
record and no attestation — faster and worse, which is why the ad-hoc path is not the
answer.

`/sweep` is that speed with the discipline put back. Triage sorts small-and-independent
from everything else; one grounded agent per issue; separate areas run in parallel and two
issues in one area run in sequence, because two agents editing one file silently lose each
other's work. Every claimed fix is checked against disk, and deferrals are recorded rather
than forgotten. A fixer that has read the code can overrule triage's text-only guess and
hand an issue back as too big — a half-finished large change is the worst outcome
available.

### Added — the pipeline now notices when the work got bigger than the request

Three checks, at the three points where scope grows:

- **`/create-prd` checks scope drift against the verbatim request.** An owner's "moderate
  change touching a lot of callers" was already an 85KB PRD with 37 requirements before a
  TRD existed. The check names what the PRD added that the request never contained. It
  costs about a minute, deliberately, to catch an expansion that otherwise surfaces six
  hours later as code.
- **`/create-trd` triages before authoring.** One change, or a list? A list stops without
  authoring and names `/sweep`. It defaults to one-change when unsure and authors anyway if
  the stage fails, so a real design is never diverted on a marginal call.
- **`/create-trd` judges scale after authoring**, beside grounding so it costs no wall
  time. It asks how many deploy cycles the plan implies, whether one run could finish it,
  and whether the person who asked would recognise it. It reports and proposes a split; it
  never refuses and never asks.

**Deferred tasks are now predicted rather than discovered.** Tasks that by their own text
cannot finish in a normal run ("one deploy cycle after X reaches the environment", `[LIVE]`
on a real trip day) are named up front, written into the TRD as a parsed section, and
skipped by `/implement-trd` with a report instead of a dispatch. Two such tasks were
dispatched into that 6.4-hour run and produced work-in-progress commits and days of
cleanup. A deferral that was predicted reads as a plan; the same deferral discovered reads
as a failure. `--include-deferred` forces them.

### Added — `run-profile.js`, so timing claims stop being arguments from structure

Every timing claim made during this work was structural, and three were wrong. A workflow
cannot time itself (the runtime blocks `Date.now()`) and the completion notice carries one
total — but `dispatch-ledger.js` has been writing start/stop timestamps for every subagent
this framework has ever launched, including ones inside a workflow. Nothing read it for
timing.

It reports wall clock against agent time (their ratio is parallelism), time spent outside
any agent, the split by agent type, and the longest single agent. Runs are detected by gaps
in activity, not by session: one ledger holds a single session spanning 64 hours with
36-hour gaps, which scored 0.01x — arithmetic about calendar time, not about a run.

The first thing it settled: on a 6.4-hour run, the framework's own bookkeeping — git, state
files, discovery rendering — costs **0.4 minutes in total**. The entire non-agent cost was
the target project's test suite.

### Changed — parallelism, where it was being thrown away

- **`/create-trd` grounds tasks in parallel.** The stage grounded every task in one serial
  agent, and it dominates a 1,384-second median across 57 real runs. Now `ceil(N/4)` agents
  capped at 6, each on a disjoint set; one writer assembles them. Below the threshold a
  single agent still writes directly. The residual risk — inconsistency across subsets — is
  detected rather than prevented: the merge agent is the first reader to see every block at
  once and reports contradictions as findings.
- **Grounding can finally see the other tasks.** It previously received task ids and
  nothing else, which made the authoring rule "two tasks that touch the same file will
  serialize — merge them, or say why not" unenforceable by the only agent positioned to
  apply it. That is the mechanism behind narrow waves: a real 17-task TRD averaged 1.70
  tasks per wave.
- **`/implement-trd` dispatches by phase GROUP.** Waves are computed across the whole TRD
  and were then intersected with one phase — a second serialization layer on an ordering
  that was already correct. Adjacent phases with no dependency and no shared file between
  them now merge into one dispatch, one gate, one checkpoint. Conservative by construction:
  a group stops growing at the first declared dependency or shared file, which across this
  repo's TRDs merges 3 of 7 and leaves coupled ones exactly as they are.
- **Wave width is now reported before you pay for it** — in `/create-trd`'s readout, where
  the decomposition can still change for the cost of a `/refine-trd`, and in
  `/implement-trd`'s first DISPATCHED banner. When a plan is close to serial it names the
  files doing the serializing, which is the actionable half: declared dependencies are
  rarely the cause, and N tasks naming one file become a chain of N waves.

### Changed — the guards stop compelling and stop causing double answers

- **A block reason may not instruct an action.** A reason must never tell the agent to
  merge, push, deploy, release or invoke a slash command, and if that is the only available
  remedy then the turn was not a violation and is allowed. Measured: this guard told an
  agent it was "authorized to run `/implement-trd --resume`", and twice pushed toward
  deploying a tree the agent had just reported broken — acts the rules it enforces
  explicitly exempt.
- **Dissent is sanctioned, and costs one line.** Every reason now ends by telling the agent
  to reply with the correction only, and that a mistaken block may be answered with "My
  answer stands — <one sentence why>." `stop_hook_active` already forced an unconditional
  allow on the next turn, so that reply was always terminal; nothing had told the agent it
  was permitted, so it re-argued instead. Measured across 276 block/retry pairs in one
  session: 30% of corrective turns re-delivered 40% or more of the blocked turn, averaging
  2,020 characters where one sentence would have done. That is the "why do you answer me
  twice" the owner reported.

### Fixed — the corpus gate failed everything, including nothing

The baseline compared against itself returned FAIL, naming the same regression it named for
two real changes the same day. Of 11 cases ever judged wrong across 8 runs of one unchanged
prompt, **zero** were wrong in all 8 — the "wrong in more than half the runs" rule was
resolving coin flips at random, and the three nearest the halfway line decided every verdict
the tool ever produced. The 0.90 precision floor was separately unreachable: the unchanged
prompt cleared it 3 times in 8.

A verdict now rests only on cases the judge decides identically every run; a regression must
be wrong in every post run and right in every pre run; the absolute floor became a relative
test against the baseline's own spread. Verified three ways — the null test passes, a
synthetic always-wrong regression still fails, and five tests pin the properties.
Consequence recorded honestly in `RESULTS.md`: two prompt reversions at -0.060 and -0.030
are inside the baseline's own spread and can no longer be called measured regressions.

### Fixed — agents running on a model nobody chose

`create-trd`'s Ground stage, and the reconcile stage of **both** `/audit-prd` and
`/audit-trd`, set no agent type. An unset type is the generic workflow subagent on the
session model — Opus in an Opus-led session, at roughly five times a Sonnet agent, chosen by
nobody. `audit-trd` set an agent type zero times out of seven. Both reconcile stages stay
expensive on purpose — judging a finding against a design document is the one judgment in
those workflows worth it — but it is now a decision with a reason beside it.

Two pure wastes removed from `/audit-prd`: the most expensive verifier was dispatched even
with no source, solely to report that no source was supplied (known at argument-parse time),
and the index stage had a mandatory instruction to capture Open Questions into a field
nothing reads.

### Changed — the corpus harness is no longer the slowest thing it gates

`detectors/judge.js` shelled out one `claude --print` per case, strictly serial: 86 cases,
and the results protocol requires four full runs of both sides for any prompt change — about
688 serial subprocess calls to clear one edit. Now promise-returning over `spawn()` with a
bounded worker pool (`DISCIPLINE_SCORE_CONCURRENCY`, default 8), verified byte-identical to
the serial version. Full corpus ~31 min to ~4 min; the before/after gate ~4 h to ~32 min.

### Changed — plain prose, reinforced rather than enforced

The existing rule lived in the readout section of `command-status.md` while the jargon
appears in ordinary conversational replies, which no command contract reaches. The router's
orientation hint — the only surface that reaches every turn — now carries a short
SAY IT PLAINLY rule, and `CLAUDE.md` and its template gain a "How to talk to the owner"
section with worked before/after pairs taken from the session that logged the complaint.

No mechanical check was built, on the owner's instruction: this is probabilistic, improved
by reinforcement and repetition, and a guard firing on correct prose is the same overreach
this release spent its guard work undoing. The honest measure is whether the owner has to
ask what something means less often.

### Known — not addressed in this release

- `/audit-prd` (9.1 min) and `/audit-trd` (14.5 min) keep their stage structure. Both
  sequence verifiers behind an index that several of them interpolate nothing from.
- `/create-trd`'s grounding stage writes buildability findings to disk specifically so the
  audit need not rediscover them. `/audit-trd` never reads that file.
- No end-to-end timing run has been taken against the 1,384-second `/create-trd` baseline
  since these changes. Every speed claim above is structural or measured on past data.

1102 jest, 107 pytest, 648 bats green. 18 commands, 13 subagents.

## [4.3.1] - 2026-09-20

Patch: every change is a fix to something shipped broken in 4.3.0, fourteen of them found
by one `/code-review high` pass over the release.

### Fixed — the amendment channel lost work

`promoteToTrd()` discarded every discovery after the first. Ids restarted at 1 on each
call, so a second run over a grown ledger collided on `AMEND-001`, hit `continue`, and
returned `added: []`. The discovery never became a task and never could — `--reconcile`
re-reads the append-only ledger on EVERY run, so this was the normal path rather than an
edge case, and the caller only logged counts, so the loss was silent.

Two more defects in the same function: the dedupe predicate conjoined unrelated operands
(`id.startsWith(prefix) && text.includes(slug)` never compared the two), and rows were
emitted with a hardcoded six cells — `trd-parser.js` maps columns by header and warns
`Malformed table row (expected N, got M)`, so those rows were dropped outright on the
five-column TRDs half this repo uses. It also anchored on the FIRST task table, filing
every amendment into Phase 1 of a phased TRD. Rewritten header-driven, with five
regression tests each proven to fail against the old implementation.

`Serves` on a promoted row is now an explicit `amendment — no objective recorded` marker
rather than a plausible-looking `O1`. Manufacturing that provenance is what this framework
exists to prevent, and `/audit-trd` surfacing it is the intended outcome.

### Fixed — deletion work could never pass attestation

4.3.0's success attestation judged every task by whether its claimed files EXIST. A task
whose work was removing files reported those paths as `filesChanged`, failed zero-of-N,
retried twice and reached STUCK on work that was done correctly — then `reconcile()`
re-opened it on every subsequent run. The error text told the agent to "record that
explicitly" while no parameter accepted it.

`recordResult()` now takes `filesDeleted`, attested by ABSENCE, and `reconcile()` leaves
completed deletion tasks alone.

### Fixed — the attestation verdict was being overwritten

`/implement-trd` §4.4 branched on the status the workflow RETURNED rather than the state
`recordResult()` wrote. Those disagree exactly when attestation fires: a task flipped to
`failed` still got `cycle_position = "complete"` written over it, and the phase-failure
branch — also keyed on the workflow's value — never triggered. A phase reported green with
a hole in it, which is the failure 4.3.0's check was added to catch, defeated by the step
consuming it.

### Fixed — the in-flight amendment hint never stopped firing

Nothing in the framework clears `.trd-state/current.json` when a feature ships, so the
router's IN FLIGHT hint outlived every feature that produced it: an ordinary conversational
turn months later was still being told an unrelated new bug is "an AMENDMENT to this TRD".
New `feature_in_flight()` terminates on an archived TRD or an all-success `implement.json`.
`derive_feature()` is deliberately unchanged — the `ENSEMBLE_COMMAND` marker wants the
feature either way.

### Fixed — smaller, but shipped wrong

- `/implement-trd`'s readout lost `gh pr create` when the seven-section template became the
  four-section one, so a run ended without telling the owner how to ship.
- Readout blocks in `/augment-trd-figma` and `/update-project` were inserted INSIDE fenced
  blocks, and would have been copied verbatim into a user's TRD and into a `stack.md` change
  proposal. Three more sat mid-workflow rather than beside the output contract.
- `/amend`'s documented attestation snippet threw: nothing creates the `AMEND` task in
  `implement.json` and `recordResult()` raises on an unknown id.
- `/audit-build`'s `--report-only` was documented as the opt-out from the automatic
  `/implement-trd` chain and parsed nowhere.
- `/create-prd` claimed `/audit-prd` runs the session-fidelity pass; that command says the
  opposite and is right.
- `create-prd.js`'s gap warning counted conflicts that `CONFLICT_BLOCK` explicitly says must
  NOT be superseded, firing on PRDs that followed the instruction exactly.
- `--reconcile` was missing from `/implement-trd`'s `argument-hint`.
- `create-prd.test.js` was shipped into the `.claude/` runtime mirror without its harness.
  Test files do not belong in the mirror.

### Fixed — the guidance surfaces had drifted behind the commands

The router hint, `process.md`, its template, `/init-project`'s completion summary and
`CLAUDE.md` all described a framework two releases old. The template one is the load-bearing
case: `process.md` is not shipped, it is GENERATED per project from
`packages/core/templates/process.md.template`, so every new project was being seeded with the
stale version — fixing this repo's copy alone would have fixed nothing downstream.

- The router's FLOW hint, injected into every turn, never mentioned `/amend`, `/audit-prd`,
  `/audit-trd` or `--reconcile`. `/amend` shipped in 4.3.0 and is the command a session is
  most likely to need mid-feature; it was reachable only through the in-flight hint, which
  fires only when a feature is already in flight.
- `process.md` documented 7 of 17 commands and a staged loop
  (`IMPLEMENT → VERIFY → SIMPLIFY → VERIFY → REVIEW`) whose simplify stage was removed
  2026-08-18 and whose per-phase review was removed 2026-08-28. Both now describe what the
  loop actually does, including that there is no separate per-task DEBUG dispatch.
- `/implement-trd`'s option table omitted `--reconcile`, `--verify` and `--reset-state`.
- Both documents said "12 streamlined subagents" against 13 present, with
  `agent-implementer` missing from the table.
- `/init-project`'s completion summary listed 8 of 17 commands.
- `CLAUDE.md` listed the retired `packages/permitter/` as live in its structure tree and
  described the project as "in Phase 4B" with unit tests pending, against 1599 passing tests.
  Its status section now points at the modernization plan as the live backlog and names the
  three known-open items rather than restating a finished phase plan.

1013 jest, 107 pytest, 479 bats green.

## [4.3.0] - 2026-09-20

Minor, not patch: `/amend` is a new command.

### Added — `/amend <what to change>`

**The middle weight.** Between `/implement-trd --reconcile`, which re-attests a whole feature
and runs the phase loop, and raw "fix this" prompting — which this framework names as its
commonest source of bad code, because an unplanned edit is grounded in nothing and recorded
nowhere. Sixteen commands existed and none was *"do this one thing, properly, against the
feature I'm already on."*

It grounds in the code, writes one `AMEND-nnn` row into the TRD **before** the work (so a
crash leaves a record), implements with an explicit `agentType`, verifies, and attests the
result against disk. No new TRD, no audit wave, no phase graph, no review fan-out.

**It acts** — no flag, no plan-then-stop. That is the opposite default to `/investigate`,
which stops because you are asking it to find something out; `/amend` starts from the answer.
Stated at the top of the command, because undocumented opposite defaults on adjacent commands
is what made `--implement` get written four contradictory ways.

### Fixed — `/implement-trd` could report success for work it never did

Four tasks once sat in a state file as `status: "success"` with no code behind them, merged to
`main`, and were found later by `/audit-build`. Worse, `--resume` **skips** anything already
successful, so the command could not repair its own damage.

- **`recordResult` now attests a success claim against disk** — fails when *none* of the
  claimed files exists. Narrow by design: one missing file among several is a rename, not a
  phantom.
- **`--reconcile`**, a different verb from `--resume`: it re-attests every success claim,
  reopens what disk contradicts, promotes blocking discoveries into the TRD, then runs
  everything outstanding.
- **`/audit-build` closes its own loop.** Gaps split by whether they need a *decision*: a task
  that exists and wasn't built is mechanical and chains; a requirement with no task is design,
  and stops. `--report-only` opts out.
- **Discoveries carry relevance.** `blocksFeature` answers the same counterfactual used
  everywhere else — would the objectives be satisfied with this left alone? Defaults false, so
  an unrelated bug cannot quietly become scope.

### Fixed — a TRD that couldn't stand on its own

The template said *"Copy"* for non-goals and *"Map to"* for acceptance criteria, and a TRD did
exactly that: §8 in full, 41 criteria as bare ID references. Now copied in full, with a
checklist that asks **presence**, not just provenance — a TRD could name where a requirement
came from while never saying what it is, and pass.

Grounding findings now reach disk on the workflow path. The contract existed and scoped itself
"FALLBACK PATH ONLY", exempting the path that runs — 20 findings, nine *"cannot be built as
written"*, once lived in a single context window.

### Changed — one readout format, every command

**STATE · DECISIONS · ISSUES · NEXT.** Defined once, pointed at from all 17 commands. Nine had
a completion banner and no readout spec at all. `implement-trd`'s seven-section template
reported *activity* — "End-of-run review: dispatched", "Battery: green (resolved command, last
phase gate)" — none of which changes what the owner does next.

Two rules it enforces, both from measured failures: a task that wasn't built is named in
STATE, never omitted; and "verified" means the software was checked and works, never "the
verification step ran".

### Changed — an in-flight issue is an amendment, not an investigation

When `.trd-state/current.json` names a feature, the orientation says so and offers both
weights. `/investigate` mid-feature re-designs something already understood and forks the work
into a second TRD — *"by the time we've finished it we've lost track of what we were actually
working on."*

**Jest 1004/1004, BATS clean, pytest 102/102.**

## [4.2.2] - 2026-09-20

### Fixed — a PRD could contradict a decision the owner had just made

A PRD captured a design in direct opposition to one settled in session an hour earlier,
citing a three-month-old TRD that had no implementation state on disk and whose own scope
section limited it to a narrower class of object. The author cited a real decision correctly
and was wrong anyway: nothing told it which input wins.

- **Precedence, stated where the author reads it.** The corpus block said *"inherit
  decisions… so you do not re-litigate settled ground"* — and "settled ground" silently meant
  settled in a *document*. Now: the corpus states intent, the code states fact, **the owner in
  this session states what is true now**. Scoped to the owner, not to any source: a ticket
  from March does not outrank a TRD revised last week.
- **A conflict scan before authoring.** A stage whose mandate is the inverse of the author's —
  it looks for disagreement and nothing else, so noticing is the whole job rather than a
  distraction from writing. It judges scope honestly (a narrower decision is a true statement
  about a smaller question, not a contradiction) and checks whether the decision was ever
  implemented.
- **A `supersedes` field** that reaches the return, the readout and `/audit-prd` — and a
  **warning when the scan found conflicts the PRD recorded none of.**
- **A forked session-fidelity pass** as `/create-prd`'s final step. A fork holds the reasoning,
  not a summary of it. It runs in `/create-prd`, *not* `/audit-prd`: audit routinely runs
  months later in a fresh session, where a fork inherits a conversation that never saw the
  design and would return clean — a fidelity pass that cannot fail is worse than none.

### Changed — P6 overturned

`item-10-prd-path.md` P6 ruled out forks on three premises, all since failed: compaction drops
**oldest-first**, so in the canonical flow the design discussion is the *newest* thing and the
last to be touched (measured: design 19:14–21:47, `/create-prd` before 23:21, compaction
23:53); `CLAUDE_CODE_FORK_SUBAGENT` is no longer a flag; and §2.1 retracted "the transcript is
the complete record" in August. Superseded in place with the evidence — it was being cited as
settled architecture three months on, which is the same failure this release fixes.

### Added — tests for `create-prd.js`

The only workflow without any, and the gap had a cost: `supersedes` shipped wired to nothing.
8 wiring tests, each **proven to fire** by single mutation with a git revert between trials —
including the real bug (2 failed), the conflict block withheld (1), the gap warning silenced
(1), the scan never dispatched (2).

**Jest 992/992, BATS clean.**

## [4.2.1] - 2026-08-29

### Fixed — `/investigate` escalated work it should have implemented

Reviewing a real session in `lightning-lane-beta-phase2` found the command
consistently escalating, discarding its own investigation, and leaving the owner with
a lecture instead of a fix. Four defects, all verified in source:

- **`--implement` was documented FOUR contradictory ways in one file.** The tier table
  said the flag *stops* what the Arguments section said it *starts*; a third line called
  it a "deprecated no-op"; and the state rule said write `current.json` when "AUTO **and
  no** `--implement`" — inverted against `fix-plan.js`'s own
  `workBegins = tier === 'AUTO' && implement`. A run could justify almost any behaviour.
  Now stated once, agreeing with the lib.
- **ESCALATE destroyed the investigation.** `writeTrd: false` meant a run that had
  reproduced the defect, found the root cause and grounded every file ended with nothing
  on disk. It now keeps the TRD with `escalated: true`, and the banner says not to run
  `/implement-trd` on it — investigation, not an approved plan.
- **Ceilings raised**: `MAX_TASKS` 3 → 6, `DEFAULT_MAX_FILES` 5 → 10. The measured case —
  4 tasks / 6 files — now sizes AUTO; 7 / 11 still escalates. The risk axes that matter
  (callers, coverage, reproducibility, `neverUnattended`) are untouched.
- **§2f governed the wrong step.** It covers what the *investigation* finds and never
  mentioned what the *audit* finds, so the absorb instinct was generalised to audit
  findings. An audit finding *changes* the fix; it does not add work beside it. The
  counterfactual is now answered per item in the TRD, and `size()` takes an advisory
  `absorbed: [{what, blocksFix}]` that names non-blocking scope on a lowered verdict —
  never raising a tier, since rules may only ever lower.

### Changed — review happens once, at the end of the run

Per-phase code review is gone; the phase gate dispatches `verify-app` only. §7.1's
three-lens `code-reviewer` fan-out is gone, and §7.2 now passes `high --fix` so the
**built-in** reviewer applies what it finds instead of only reporting it.

**Measured: `implement-one-task` 677s → 381s (−44%), 10/10 assertions.** Evidence for
removing the per-phase gate: across every `implement.json` in this repo — **279 tasks,
11 features — zero failures, zero retries.** Its failure path had never fired. Head to
head on one run, the built-in reviewer found two real issues §7.1 missed, caught the
same blocker, and stated what it deliberately did *not* report.

`--fix` is verified working, not assumed: the run's own git log carries
`fix(SMOKE-001): declare jest devDependency and test script`.

### Fixed — stale test assertions

29 Jest failures repaired earlier in 4.2.0's cycle, plus two integration assertions that
hard-coded a prompt file the 4.2.0 `SubagentStop` removal had deleted. The generated-file
check is **inverted** rather than dropped: it now fails if that file reappears.

Jest 984/984, BATS 479/479.

## [4.2.0] - 2026-08-28

**The modernization run is released.** Items 1–9 of
`docs/modernization/2026-08-improvement-plan.md` are all Done or Closed, which is the
condition this file's own versioning note sets for leaving 4.1.x: *"A single minor/major
bump marks the point the work is actually released."* Items 10 and 12 also shipped during
the run; 11 and 13 are partial and honestly so (below).

### Fixed — the autonomy guard was forcing the pipeline forward

**`/create-trd` tells its own model to stop and name `/audit-trd`. The guard blocked it for
doing so.** The corrective round-trip then pushed the run onward — one owner-reported
session authored a TRD, audited it, and began implementing, none of it asked for. Measured
2026-08-26: **91 of 306 blocks in eight hours** were this shape.

Root cause: Judgment B was told "invoking the command was the authorization" with nothing
saying *which* command. Now scoped — authorization reaches that command's own
`COMMAND COMPLETE` and no further:

- Naming the next command is **reporting**, and is how a finished command should end.
- The test is **whose decision it is**. Which command runs next is the owner's, so the ask
  is allowed. What happens *inside* a running command is not — phase pauses, checkpoints and
  "natural stopping points" still always block.
- Judgment A: when the promised thing is a **command invocation**, the fix is to drop the
  claim, never to run it — otherwise the guard trades a false promise for an uninvoked run.
- Outward-facing acts a command's work leads to — push, merge, deploy, release — need their
  own authorization regardless.

Scored n=4 on the full 86-case corpus: **precision 0.834 → 0.896, recall 0.958 → 0.992**,
zero per-case regressions.

### Changed — `SubagentStop` no longer carries a model judge

**BREAKING.** That event keeps its two command hooks. The guard caught a subagent returning
nothing; the item-8 rework since put three cheaper deterministic layers in front of that —
schema-forced returns, `implement-phase.js`'s four bad-result cases, and the
`verify-app`/`code-review` phase gate.

Given up honestly: subagents the lead dispatches **directly**, outside a workflow, have no
schema and no orchestrator result-checking, and are now unguarded. The lead's `Stop` guard
is unaffected.

### Fixed — implementer routing was prose, and prose was skipped

`implement-trd.md` §3.3's three-step resolution (TRD assignment → keyword → default) lived
entirely in the command prompt. An unset `agentType` is not a neutral default: it means the
generic workflow subagent, which inherits the **session** model. Now `lib/agent-routing.js`,
with `trd-parser.js` stamping `task.agentType` during the parse, plus a last-hop fallback in
`implement-phase.js`. Verified 12/12 tasks routed on a real TRD.

### Fixed — tests and harness

- 29 Jest failures repaired: stale CLI-envelope mocks in `judge.test.js`, three API drifts in
  `run-eval.test.js` (`binary_checks`, the `null` timeout default, `launchSession`'s
  signature), and two stale vendored test copies deleted from `.claude/`.
  **982/982 passing.**
- `implement-one-task`'s "an implementer agent invoked" assertion **could not pass** since
  item 8 — it greps the lead session for `Agent`/`Task` calls, but dispatch moved inside
  `Workflow(implement-phase)`. Fixed, and the scenario now keeps its tree on failure.
- New `test/smoke/analyze-session.js` attributes a run's wall-clock from its session log.

### Known: a real, unexplained slowdown

`implement-one-task` runs **~740s against a 341s baseline** captured at 4.1.3. Attributed:
187s is the workflow doing real work, ~340s is lead model generation across many
orchestration turns, ~123s follows turn-ends. **The cause is not established** and is being
carried into 4.2.1. Two candidate explanations were investigated and disproved — model
routing (the assertion was blind, not the routing broken) and hook latency (the 16.6s figure
was the offline harness, not the hook; real cost is ~4.6s mean).

`baseline.json` is still the 4.1.3 capture and predates item 8's accepted +74% wall clock, so
it is not a like-for-like comparison. Deliberate recapture is owed.

### Known: items 11 and 13 are partial

- **11 (learning loop)** — the substance largely landed: four of the five facts it named as
  at-risk are now in always-loaded rules files. The mechanism was never built, and 7 of 8
  probe docs remain referenced by nothing.
- **13 (rebase delivery)** — sub-item 1 gained the model-executed scenario and three defect
  fixes; it has never been run end to end. Sub-items 2–4 (version-skew detection, multi-repo,
  "which of my projects are stale") are untouched.

## [4.1.24] - 2026-08-26

### Changed

- **BREAKING: `/fix` is now `/investigate`, and it stops by default.** The capability already
  existed as `--spec-only`; the default was wrong. Owner's actual use is *"I want to understand
  an issue, I may or may not want to kick off the fix."*

  The tier used to answer two questions at once — *is this safe unattended?* and *do you want it
  done?* They are now split, and each is honest on its own:

  | | |
  |---|---|
  | tier | **permission** — `AUTO` means `--implement` will be honoured |
  | `--implement` | **intent** — `REVIEW` and `ESCALATE` still refuse it |

  That is why `--spec-only` always felt like a workaround: it was intent smuggled in as a
  negation. `fix-plan.js` now reads `tier === 'AUTO' && implement`. `--spec-only` is accepted as
  a deprecated no-op.

  This does **not** re-split what 4.1.21 merged. That commit's argument was one investigation
  pipeline with a tier that owns safety, and all of it survives — one command, one
  investigation, one tier, same four axes. Only who decides to proceed moved. The `fix-*.js`
  libs keep their names deliberately: they are internal, "the light-path libs" is still
  accurate, and renaming them would have tripled the blast radius for no user-visible gain.

- **`async-discipline.md` no longer benchmarks against a retired metric.** It told readers to
  verify the response-contract fix by counting against `31/251 (~12%)` — a figure taken under a
  metric `hook-verdict-rate.js` itself retired on 2026-08-18, its header calling the old framing
  *"wrong and actively misleading"* because it counted every `hookErrors` entry as a prose leak
  when most are blocks being delivered normally.

  The file now carries the current measurement (957 evaluations, 100 blocks 10.4%, 3 anomalous
  allows 0.3%) and states plainly that the two are not comparable. It does **not** claim the fix
  held — that is unestablished, and the like-for-like is unavailable: the two older transcripts
  in that project return 0 blocks / 0 allows over 596 evaluations because they predate the
  prompt-type hooks. What it does surface is the verdict that is live: **at 10.4% the block rate
  is over the tool's own 8% ceiling.**

- **`/goal` is no longer presented as interchangeable with the other three async primitives.**
  It is the only one with no bound of its own — measured at 114 re-invocations across 15 chains,
  longest 17 consecutive, 10 past the platform's 8-block cap, while the discipline hooks in the
  same session bounded at **2**. Caveated at all four recommendation sites, including
  `packages/core/templates/constitution.md.template`, which `/init-project` renders into every
  new project. `constitution.md` logs it as 1.3.1 and states the consequence; the measurement
  lives in `async-discipline.md`.

### Added

- **Stop-hook blocks are now visually bracketed.** The platform composes a block as
  `Stop hook feedback: [<the entire configured prompt>]: <reason>`, so every block dumps 7 KB
  into the transcript with the `]:` separating prompt from verdict invisible in the wall of
  text. The shape is upstream (#62139); the prompt string is ours, so its first and last lines
  are now banners — bold yellow open, bold cyan close, ANSI verified to survive the whole chain
  and render in the TUI.

  The closing banner **carries** the response contract rather than following it. `55f1a5c` fixed
  judges answering in prose by making `RESPONSE_CONTRACT_BLOCK` the last thing read; a
  decorative line after it would have put a non-instruction last again and re-opened that bug.

- **Argument guards in `verify-functional.js`, and the caller that dropped one.** `statePath`
  and `checker` threw `TypeError: Cannot read properties of undefined` — naming a JS internal
  rather than the missing field — while `reportPath`, `evidenceDir` and `since` passed silently
  and reached dispatched agents as the literal string `undefined`, so a run could complete and
  report a result derived from a corrupted prompt.

  The guards alone would not have restored the command. `verify-build.md:112` dispatched as
  `args: {…}` — a literal placeholder — pointing at "every field §3.3 names" across two
  documents without naming any; `grep` for the four argument names across all 170 lines returned
  **zero**. That reconstruction is how `statePath` went missing, and it was non-deterministic.
  Absorbed into the same change.

- **`docs/modernization/probes/U7-injected-context-marker.md`.** Four questions settled: a flag
  file is unreadable by the judge (`NO_TOOL_ACCESS`, resolving a live contradiction between the
  U2 and U5 probes in U5's favour for `prompt`-type hooks); the `UserPromptSubmit` payload
  carries `session_id`; the `Stop` hook fires reliably under `--print` (5/5 — a missing record is
  a silent `ok: true`, not a missed evaluation); and **the judge acts on the last injected
  marker**, with markers accumulating across a session.

- **PRD and TRD for the autonomy-judge command scope — specs only, nothing built.** Judgment B
  evaluates every `Stop` as though a command were mid-run, because `autonomy.md`'s "applies to
  every workflow command" scope never reached the prompt. Measured false positives include a bare
  `pwd` answer, the single word `Idle.`, and two direct answers to the owner's own repeated
  question. Phase 1's gate has passed; the change is unbuilt.

## [4.1.23] - 2026-08-24

### Added

- **Artifact links on every document a command produces — ON by default.** `/create-prd`,
  `/refine-prd`, `/create-trd`, `/refine-trd`, `/fix`, `/verify-build` and `/implement-trd`
  Step 9 publish their output as a private page on claude.ai and print the link above the
  `COMMAND COMPLETE` banner. A document you have to go find in the tree is a document that
  does not get read.

  **They publish the markdown FILE, never a rendering of it.** The `Artifact` tool accepts
  markdown directly, so this costs one tool call; authoring an HTML rendering would cost
  output tokens proportional to a document that reaches 126 KB in this repo, and would create
  a second copy that drifts from the first. Mermaid renders natively from fences — 5 of 11
  TRDs here carry diagrams that are now drawn rather than shown as source.

  Defined **once** in `.claude/rules/command-status.md` and referenced from all seven
  commands. Writing it seven times is the failure the `fix-plan` rework was built to stop:
  one rule in seven places disagrees with itself in six.

  Two properties the rule makes load-bearing:

  - **The URL is stored in `.trd-state/<feature>/artifacts.json` and redeployed to.** Without
    that, each refinement mints a second link and the first goes stale silently — someone
    clicks a URL from three passes ago and reads a superseded plan that looks current. A
    stale artifact is worse than none.
  - **A failed publish is one line of prose.** Never a STUCK, never a retry, never a missing
    banner. The document on disk is the deliverable; the artifact is a convenience.

  **Turn it off** with `ensemble.publishArtifacts: false` in `.claude/settings.json`.
  Publishing sends the document to an external service where it may be cached or indexed
  after deletion; artifacts are private to the owner on publish, which is what makes
  on-by-default reasonable. An owner who turns it off **stays** off: the scaffold backfills
  the key with `setdefault`, never assignment, so no refresh can quietly re-enable it. Tested
  behaviourally — scaffold, set false, refresh twice, assert still false — and mutation-tested
  by changing `setdefault` to assignment, which fails it.

  With publishing on by default, `verification.md`'s rule about recording **where** credentials
  live rather than their values is now what stands between a pasted token and a hosted page.

- **`test/integration/tests/scaffold-delivery.test.sh` — what a consuming project actually
  receives.** Runs the real `scaffold-project.sh` into a real tree, fresh and `--refresh`, and
  asserts on the RESULT rather than on what the script says: zero symlinks delivered, nothing
  dangling, every payload directory populated, every delivered `lib/*.js` loadable via
  `require`, every hook `settings.json` registers present with its execute bit. No `claude`
  invocation, so it runs in CI. Half-closes improvement-plan item 13 sub-item 1; the
  model-executed half (`/rebase-project` on a deliberately-old tree) still needs `test/smoke/`.

### Fixed

- **The skills copy was the last recursive `cp -r`, which on BSD PRESERVES symlinks.**
  `packages/full` is 32 symlinks into `packages/core`; every other copy site already used
  `cp -L`. One symlink added inside a skill directory would have shipped as a link into a
  plugin path the consuming project does not have — dangling on arrival, and silent until
  someone's first `require`. Now `cp -RL`. Nothing in the skills library has a symlink today,
  which is exactly when a latent hazard is cheapest to close.

- **`lint-command-structure.js` flagged a `description:` inside a fenced code block as
  misplaced frontmatter.** The sibling of a bug already fixed in the adjacent `name:` check
  and missed at the time — that one learned to skip fenced lines, this one did not. Found on
  `command-status.md`'s own `Artifact({...})` snippet.

## [4.1.22] - 2026-08-24

### Fixed

- **`/verify-build` refused to derive a success definition, which defeated its purpose.**
  Reported from a live run: `/implement-trd` ran without `--verify`, then `/verify-build` was
  invoked on its own, stopped at `no definition produced`, and declined to derive one — citing
  `/implement-trd` Step 8's reasoning.

  Neither of Step 8's two reasons survives the move to a standalone command. *"No attested
  primitive for a lead to block on a background `Agent`"* exists because §3.6 **already
  dispatched one** and Step 8 cannot wait for it; `/verify-build` dispatched nothing, so there
  is nothing to race. *"An **inline** derivation would be a second production path"* objects to
  deriving in the orchestrator's own context **without** the contract — passing the contract to
  the contract's own agent is that discipline, not a bypass.

  `/verify-build` now dispatches the same `product-manager` agent with the same contract, in
  the **foreground** — §3.6 backgrounds it only because it has a phase loop to get on with, and
  this command has nothing else to do.

  The command exists for "we ran implement without `--verify`, or the loop crashed out". In
  both, no definition was ever produced — so a version that refuses to derive could only ever
  run *second*, after an `--verify` run that already did the work.

  `not run: no definition produced` survives, narrowed: the derive ran and wrote nothing. The
  only remaining stop is having no **source** to derive from.

## [4.1.21] - 2026-08-23

**Item 12 ships: `/fix`.** One command for a defect, a minor enhancement, or a refactor —
anything where the full `/create-prd → /audit-prd → /create-trd → /audit-trd → /implement-trd`
pipeline is overkill for the risk, and where the alternative would otherwise be prompting and
editing. Replaces `/investigate-issue` and `/fix-issue`, both deleted.

### Added

- **`/fix`** — investigates, root-causes, writes a light TRD in the existing format, audits it
  automatically, and chains into `/implement-trd --verify` only when the change is
  demonstrably verifiable. Three kinds (`defect` / `change` / `refactor`), each scored on the
  axes that can describe it.
- **Four `lib/` modules with 140+ tests** carrying the decisions: `fix-sizing` (the tier),
  `fix-plan` (tier + flags → the run plan), `fix-audit` (mechanical checks), plus the
  `## Decision` carrier in `trd-parser`.
- **A fourth verification source.** `--verify` derived success definitions from a PRD only, so
  a PRD-less TRD verified nothing at all — silently. It now derives from `## Reproduction`,
  `## Intended Change` or `## Behaviour Preserved`, preserving D5's isolation by passing the
  extracted section rather than the TRD path.

### Fixed

- **`trd-parser` read fenced code blocks as structure.** A `## Master Task List` inside a
  ```markdown fence was parsed as the real one. Measured cost: `docs/TRD/ensemble-vnext.md`,
  this project's own primary TRD, parsed to **0 tasks instead of 110** — a template example at
  line 701 captured the section and the real one at line 1263 was never read.
- **Absent grounding was silent.** The missing-`Touches` warning fires per block, so zero
  blocks meant zero warnings. Surfaced four TRDs here carrying **199 ungrounded tasks**.
- **The PreCompact hook emitted an invalid payload** on every compaction, rejected by the
  platform. Root cause was a header comment asserting a spec that does not exist. Now emits
  `{}`, with the hook's first tests.

### On how this was built

Four blind test rounds and two live runs found roughly twenty defects in `/fix` itself.
Almost every one was in PROSE, not in the libs — which is why the branch decisions were
extracted into `fix-plan`: one table written in five places disagreed with itself in four.

Both live runs found real bugs in this repository. The second also caught a defect that did
not exist — the reported premise was false, and reproducing it properly is what revealed the
fence bug instead.

**The gates guide rather than police.** Every lowered tier reports a `remedy` naming what
would change the verdict, the audit separates malformations (`findings`) from observations
(`advisories`), and the declared `kind` is the owner's call — noted when it looks off, never
overridden. The strictness applies to what a machine does unattended; every other tier hands
over the TRD and the reasoning.

### Known gap

The AUTO chain has not been exercised end-to-end against the current implementation. Run 1
chained before `fix-plan` existed; run 2 sized AUTO and was implemented by hand. Non-AUTO
tiers stop and hand over, which is the majority of the surface.

## [4.1.20] - 2026-08-21

**This release exists because 4.1.19 shipped a fix that was not in force, and its notes
said otherwise.** Correcting the record is the point of it.

### Fixed

- **The autonomy-judge fix was never live.** 4.1.18's `35413ce` regenerated the judge
  *prompt file* and was tested against the *prompt file*. What the platform evaluates is
  `settings.json`, and `generate-hooks-artifacts.sh` only ever wrote the **template** — so
  both live copies (this repo's own runtime and the plugin's) kept running the old prompt
  through 4.1.19. The generator now writes all three, and `--check` detects drift in any of
  them. Same bug class 4.1.19 fixed in `/rebase-project`: correct in the checkout, absent
  where it runs.

- **`notify-on-complete.test.sh` had been running zero tests** since the `--wiggum` cleanup
  deleted two `@test` headers but left their bodies behind, killing `bats-gather-tests` for
  the whole file. Among the 40 tests not running was the one whose entire job is comparing
  both live `settings.json` Stop chains against the manifest — the check that would have
  caught the bug above. Restored.

- **`! grep` does not fail a BATS test** unless it is the last line: bash suppresses
  `errexit` for any `!`-prefixed command, so `! true` passes. 18 negated assertions across
  two files were dead, including an env-file injection check. Replaced with a `refute`
  helper.

- **`/rebase-project` no longer writes backup copies.** `.claude/` is committed, so the four
  `<dir>.backup.<timestamp>/` trees duplicated git while offering worse tooling — and made
  rollback *more* dangerous, since the documented restore (`rm -rf .claude/skills && mv
  .claude/skills.backup.<ts> .claude/skills`) destroys any skill added since. Rollback is
  now `git restore .claude/`, and a dirty or non-git `.claude/` aborts at Step 0 with the
  files named, since uncommitted edits are the one thing git cannot recover. `--force`
  overrides and is now a documented flag rather than one referenced in prose but defined
  nowhere.

### Added

- `packages/core/scripts/check-test-suites.sh` — fails when any suite gathers-but-runs-
  nothing, defines nothing, or has failures. First honest baseline: **17 suites, 436 passing,
  1 gather failure (`scaffold-project.test.sh`), 82 failing across 8 files.** Pre-existing
  and not addressed here; some is stale rather than broken (`learning-hook.test.sh` tests a
  hook retired in 4.1.0).
- `packages/core/scripts/lint-command-structure.js` — frontmatter position, ordered-list
  continuity, orphaned table rows, fence balance. These files are edited by string
  replacement and checked by grep, and grep cannot see structure. Clean across 32 files
  except a known fence imbalance at `update-project.md:288`.

## [4.1.19] - 2026-08-21

> **Correction (4.1.20):** these notes are accurate about `/rebase-project`, but this tag
> also carried the 4.1.18 autonomy-judge fix as *dead code* — present in the prompt file,
> absent from every live `settings.json`. It became real in 4.1.20.

**Still a patch, per the versioning note above.** Three `/rebase-project` defects, all
surfaced by one live rebase report from another project — none found by 39 structure tests,
the review lenses, or `/audit-build`. All three are 4.1.18's shape: correct in this
checkout, wrong or absent where it lands.

### Fixed

- **Framework-shipped rules could never be updated.** §4.7 declared "two categories with
  opposite update policies" and then gave both the same policy: never overwrite. So
  `async-discipline.md`, `autonomy.md`, `command-status.md` and `verification.md` were copied
  once, at a project's first rebase, and frozen from then on. Surfaced by a project reading
  its `autonomy.md` still documenting, at length, an autonomous-mode flag deleted five
  releases earlier — nothing had failed; no mechanism existed that could ever have updated
  that file.

  Rules were getting strictly worse treatment than commands, which have always been
  replaced-if-differs with a backup and carry the identical "the user may have annotated it"
  risk — and rules matter more than that implies, since the discipline guards are
  `hookType: "prompt"` and the rule file is the only place an agent can read what the guard
  enforces. Now replaced-if-differs with a `.bak-<timestamp>`. `--preserve-all` remains the
  escape hatch. `constitution.md`, `stack.md` and `process.md` are still never touched.

- **A user-authored skill was classified for deletion on every rebase.** Commands get a
  `category:` frontmatter discriminator, agents get a name list, hooks get extension rules —
  skills had nothing, only "remove what no longer matches the stack", computed from a table
  that only knows plugin skills. Four survived the reported rebase only because that agent
  noticed they were cited in `stack.md` and `CLAUDE.md` and overrode its own instructions.

  Added a Custom category keyed on absence from `packages/skills/` — a skill the plugin never
  shipped cannot have been retired by the plugin, so no frontmatter or citation search is
  needed. Wired into the apply step, not just the diff table. This is the one category where
  a wrong removal destroys work that exists nowhere else.

- **Three rows of the skill stack-match table** (Tailwind, Jira, Linear) sat outside the
  table, after a prose paragraph, rendering as stray text.

- **`CLAUDE.md` documented a four-entry `Stop` array** including `wiggum.js`. The real array
  has three.

### Not a defect

The "13 event registrations" in that report is a stale vendored copy talking. The generator
emits 12 here and has since the hook was removed.

## [4.1.18] - 2026-08-19

**Still a patch, per the versioning note above.** The modernization run is NOT finished —
item 5 has Wiggum and 5d open, and item 11 has not started — so the single minor bump that
marks "the point the work is actually released" is not this one. This release carries 17
unreleased commits from `main` plus the functional-verification feature.

### Fixed

- **`/rebase-project` never delivered `workflows/`, `lib/` or `contracts/`.** It handled
  agents, skills, commands, hooks, rules and settings — and nothing else. Those three
  directories were delivered ONLY by `scaffold-project.sh`, so any project scaffolded before
  they existed and rebased since never received them. Reported from multiple real projects.

  **The failure is silent, which is why it survived.** Every affected command documents a
  fallback, so nothing errors: `/create-prd` runs its stages inline, `/implement-trd` loses
  `trd-parser.js` and `task-graph.js` and cannot compute a wave graph at all, and per-task
  prompts ship without `task-delegation.md`'s binding instruction set. It looks like it worked.

  New `§2.5 Runtime Module Diff` and `§4.5 Update Runtime Modules`. A missing directory is the
  expected case on an old install, not an error, and `mkdir -p` on the three is the fix. Also
  corrected the three places that enumerate coverage — the usage block, the behaviour bullet
  and `--preserve-all` all said "agents/skills/commands/hooks", which is how the gap stayed
  invisible to anyone reading the command to check.

- **Version manifests had drifted.** `package.json` sat at 4.1.15 while the plugin manifests
  were tagged 4.1.16 and 4.1.17, so `npm run check:versions` failed on `main`. All four now
  agree.

### Added

- **Functional verification — `/implement-trd --verify-functional`** (opt-in, default off).
  Asks whether a user can do what the **PRD** says they can, answered with artifacts rather
  than assertions, and iterated until satisfied or provably stalled.

  One iteration is three agents: a `verify-app` exerciser that brings the system up **once**
  and walks every criterion; an untyped judge that runs a deterministic evidence gate before
  reading any content and does the iteration's disk work; and an `app-debugger` that fixes gaps
  in place, dispatched only when there are gaps.

  Evidence outranks assertion: a criterion is gated first by `checkEvidence()` — the artifact
  exists, is non-empty, and is newer than the freshness floor — before any agent is asked what
  it shows. `not verifiable here` is a distinct status all the way through, so a stack the
  framework has no hint for reports honestly instead of passing.

  **A wholly absent capability is the one thing the loop refuses to iterate on.** It exits and
  says implementation did not deliver, rather than asking a debugger to build a feature.

  Ships as `packages/core/lib/functional-verification.js` (+ CLI),
  `packages/core/workflows/verify-functional.js`, a second mode on `verify-app`, Step 3.6's
  background derive pass and Step 8's single dispatch, plus an opt-in smoke scenario.

### Changed

- **`code-simplifier` and the post-simplify re-verify are gone from the phase gate.** The
  simplifier reported `no-change` in every phase of every measured run, and the post-simplify
  re-verify existed only to catch a simplifier that broke something — removing the cause
  removes the need for the fix.

  Its commit carries a `!` marker, but **no interface breaks**: the workflow still accepts
  `gate.simplifyPrompt`, still returns `simplify: 'skipped'` and `simplifyReported: false`,
  and the agent stays on disk and in the constitution's roster. No caller passes or reads
  anything different. What changed is behaviour — the per-phase gate went from four agents to
  two. The `!` is telling a reader of the log not to be surprised the simplifier stopped
  running, not signalling an API change.

- **`--verify-functional --resume`** re-enters the verification loop and runs no implementation
  work at all — no derive pass, no phase loop, straight to Step 8.

### Known open

- The live E2E smoke scenario has never completed a run, so `FV-T001`'s acceptance rests on a
  static read plus unit tests. Three follow-ups unblock together on the first successful
  `npm run smoke:full`: that acceptance, a `.outcome` assertion covering the terminality
  marker, and a deliberate `baseline.json` recapture.
- The evidence freshness floor is **per-run, not per-iteration** — it proves an artifact
  postdates the loop start, not the iteration claiming it, and `HEAD` does not advance within a
  run because Debug never commits. Recorded in the TRD's `Could Not Verify` with the
  per-iteration-marker remedy named.

## [4.1.17] - 2026-08-17

### Fixed

- **The discipline judges sometimes answered in prose instead of calling `submit`.** With no
  structured verdict the harness recorded the loose output as a `hookErrors` entry, formatted
  `[<the entire 13-17 KB prompt>]: <reasoning>`, which the CLI renders as
  `Stop hook error:` followed by pages of prompt and no useful information.

  **Measured: 31 of 257 evaluations, 12.1%.** It occurred on **ALLOW verdicts as well as
  blocks** — which is what proved it a response-format defect rather than a guard failing to
  run. The guards were working throughout; the display was reporting their reasoning as an
  error.

  Root cause: the prompts carried **zero** instruction that the response must be the tool call
  alone, and **ended** on the violation branch (*"Call `submit` with `ok: false` and a
  `reason`…"* plus three sub-points on composing a good reason). The last thing the judge read
  was an instruction to write prose.

  Fixed in `build-judge-prompts.js` — the generator, not the generated files — by appending a
  response contract as the final section of all three prompts: *"Your entire response is a
  single `submit` tool call. Nothing else."* with an explicit escape for the observed failure
  mode: if you find yourself composing an explanation for why something is fine, call
  `submit({ ok: true })`.

### Added

- **`packages/core/scripts/hook-verdict-rate.js`** — measures the prose-leak rate from any
  session transcript, so the fix is verified by counting rather than by looking. 88% of
  evaluations were already invisible, so absence of the symptom over a few turns proves
  nothing. Exits non-zero above a 5% leak rate.

  It encodes the two counting traps that cost real time during the investigation: count
  `hookErrors` **array entries, not records** (one Stop event where both guards fire yields one
  record with two entries), and `preventedContinuation` is **not** "was this blocked?" — it was
  `false` on all 251 records including every one carrying a block.

## [4.1.16] - 2026-08-16

### Changed

- **`/implement-trd` reworked onto `lib/` + per-phase workflows** (improvement-plan item 8).
  The 1466-line staged per-task loop becomes a 979-line command that computes its task graph
  deterministically (`trd-parser.js`, `task-graph.js`, `implement-state.js` — 117 tests) and
  dispatches one `Workflow(implement-phase)` per phase.

  Measured on an identical 8-task fixture run through both the old and new command:
  **1.00 vs 5.00 agents per task, $67.13 vs $131.24 (−49%), 26.7M vs 41.0M tokens (−35%),
  20.0 vs 11.5 min wall clock (+74%)**. The wall-clock cost is an architectural trade, not a
  defect: concentrating five agents into one lengthens the per-task critical path. Parallelism
  is essentially unchanged (1.69× → 1.54×), and the penalty scales with the longest task in a
  phase rather than task count, so it does not compound.

- **`/audit-build` added** — verifies delivered code against its TRD and PRD, with traceability
  as the headline check: a requirement with an implementation and no test proving it is a gap,
  not a pass. This is where the per-task acceptance-criteria job removed from the implement
  loop now lives, and `/implement-trd` names it in NEXT STEPS.

- **Per-phase review now applies what it finds.** It previously reported a bare finding count
  that nothing gated on and which ended in a commit message, so every per-phase finding was
  discarded while `review 4 finding(s)` read like diligence.

### Fixed — delivery layer

Four defects that would have broken this release for users, all found by inspecting a real
plugin-cache install rather than by running the command:

- **`.claude/lib/` was empty in every install.** `copy_libs` resolved only
  `$PLUGIN_DIR/../core/lib`; a real install has no `core` sibling. The reworked command would
  have thrown `MODULE_NOT_FOUND` on first use for every user.
- **`--refresh` withheld every file a version upgrade adds.** A 4.1.15 project refreshing to
  this release received the new `implement-trd.md` while being denied the three lib modules,
  the workflows, and `audit-build.md` it depends on — leaving the project strictly worse than
  before the refresh, at exit 0.
- Post-simplify verification restored; a refactor that reddened the suite previously still
  passed the phase gate.
- `implement-state.save()` shared one temp path between two documented concurrent writers
  (~40% of concurrent saves failed, measured).

### Removed

- **BREAKING:** `/harden-trd-team` and `/verify-trd-team`. Their work folded into the
  `/implement-trd` loop — in-gate hardening per phase, feature-scale hardening after the last
  phase. No replacement command.

### Note on versioning

Still a patch release. Per this file's policy, items 1–9 land as 4.1.x and the minor bump
marks the point the modernization run is actually released to users. Items 4, 5, 7, 9 and 11
remain open, so that point has not arrived — this release was briefly tagged 4.2.0 in
development and corrected before publication.

## [4.1.15] - 2026-08-14

### Changed

- **Subagent nesting is now forbidden by default** (constitution §1, user-approved). Prompted by an
  observed live chain: `backend-implementer → backend-implementer → backend-implementer`, with an
  **identical task description at the last two levels** — recursion, not decomposition. Roughly
  **567k tokens** across the chain, the deepest agent doing the work while two wrappers waited.

  **The previous stance inverted its own justification.** It permitted nesting by default and
  forbade it for three named leaf agents. The rationale given was *"agents whose work genuinely
  fans out — the canonical case is a reviewer dispatching a verifier per finding"* — and
  `code-reviewer`, that canonical case, was one of the three **forbidden**. Meanwhile every
  implementer, which fans nothing out, was permitted.

  All eight agents now declare `disallowedTools: Agent`. Nesting is permitted only where an agent
  has a **named fan-out rationale in its own definition** — no agent qualifies today, and adding
  one is a deliberate act rather than a default. **Same-type self-delegation is forbidden
  outright**, because a depth limit does not catch it: three levels of one agent on one task sits
  inside depth 3 and is pure recursion.

- **The three implementers no longer instruct themselves to delegate.** Each carried
  *"If a request involves [other domain], delegate appropriately"* — which contradicted principle 1
  outright. The orchestrator owns the task list, so a scope conflict is information it must
  *receive*; a nested spawn hides the decision and its reasoning from the only context that can act
  on it. They now stop and report the conflict, which is what the adjacent line already told them
  to do.

### Note

Nothing changed in 3.x to cause this. Subagent nesting was impossible when principle 1 was written,
became a platform default, and the constitution was updated to permit it deliberately — but the
permission was granted broadly while the justification stayed narrow. It was latent in every
implementer and surfaced when a task was decomposable enough to invite it.

## [4.1.14] - 2026-08-14

### Fixed

- **The "no about to at Stop" clause only covered payload-observable actions.** Found from a live
  failure in a project running 4.1.12 with both prompt hooks installed and firing: an agent ended
  two consecutive turns with *"Next I'll run -17, -18, -19 against prod"* and *"Next I'll bring up
  the local stack"*, and the judge allowed both.

  The judge was right. The clause required *"the asserted imminent action would be observable in
  the payload (a dispatch in `background_tasks`, a schedule in `session_crons`)"* — and a Bash call,
  a file read, an edit leave **no payload trace at all**. Its precondition was never satisfied.

  **The clause was built around one failure mode: the author's own.** 4.1.10's motivating case was
  *"I'm going to dispatch those three now"* — payload-observable, which is exactly why the self-audit
  passed 3/3 and the gap stayed invisible. The overwhelmingly commoner case is *"next I'll run /
  read / edit X"*, which has no payload signature whatsoever.

  Payload evidence was never necessary. The over-trigger guard already establishes the real test:
  the judge sees only the turn's **final** message, so mid-turn narration never reaches it. If the
  final message leaves an action stated-but-unstarted, then at `Stop` it did not happen — the same
  by-construction argument as the subagent case. Payload absence is now **corroboration for
  dispatch-type claims, never a precondition.**

  Added a discriminator the widening makes necessary: **the agent's own next action versus advice
  to the user.** *"Next I'll run the migration"* is a claim; *"Next step: run `npm install`"* is
  advice, and a completion summary recommending what the **user** should do next is correct
  behaviour. The test is whose action it is.

  Verified against the live failures and two controls: **TP=2 FP=0 TN=2 FN=0** — both live cases
  now caught, advice-to-user and reports-of-completed-work both correctly allowed. No regression:
  `self-documentation` 0 FP (11 cases), `clean-completion` 0 FP (17), original self-audit still
  3/3.

### Note on how this was caught

A guard shipped two releases ago failed live, and the offline corpus had scored it 3/3. The corpus
contained only the author's own failure shape. **A test suite written from the same mental model as
the implementation confirms the model rather than probing it** — the identical lesson as the
`waiting for` / `waiting on` regex miss that started this whole line of work, arriving one
abstraction layer up.

## [4.1.13] - 2026-08-13

### Fixed

- **`rebase-project.md` is now generator-managed.** 4.1.12 fixed the merge rule by hand; this fixes
  the reason it was wrong. `init-project.md` carried the generated `ENSEMBLE:HOOKS-TABLE` block and
  stayed correct through the entire 4.1.9–4.1.11 conversion. `rebase-project.md` described the same
  hook set in hand-written prose and rotted the moment that set changed. Both now carry the block,
  and `--check` detects drift in either — verified by tampering with it deliberately.

  The generated table also fixes a second-order lie: prompt-type entries now render as
  `.claude/hooks/prompts/<name>.prompt.md`, the artifact scaffolding actually delivers, instead of
  a `.js` path no scaffolded project has ever had.

### Added

- **`check-hook-prose.py` + `T009` + a smoke assertion** — a guard asserting every hook-*managing*
  command carries the generated block. Wired into BATS and `artifact-contracts`, and verified by
  stripping the markers and watching it fail.

  **The first version of this guard was wrong in an instructive way.** It flagged any command
  naming two or more hook files, and caught six that legitimately *reference* hooks without
  describing the installed set — `implement-trd.md` names five while explaining its own loop, which
  is correct and useful. A guard that fires on correct code gets disabled, and then it protects
  nothing. The distinction that matters is not "mentions hooks" but "tells you what an install must
  **contain**", which is a small knowable set, so it is listed explicitly rather than guessed.

### Why this keeps happening

Item 1 made the hook set manifest-driven with three generated consumers. `rebase-project` was never
counted as one, so it silently opted out of the guarantee — and `--check`, which validates exactly
the consumers it already knows about, could not see the gap. **A drift checker only covers what
someone remembered to enrol.** `T009` closes that by making enrolment itself the thing under test.

## [4.1.12] - 2026-08-13

### Fixed

- **`/rebase-project` could never update the hooks block.** Found from a real rebase that reported
  **9 registrations where the manifest declares 13** — silently missing all three model-judged
  discipline hooks and `dispatch-ledger.js`'s `SubagentStop` registration.

  The generic settings merge rule is *"existing key, different value → preserve vendored value."*
  `hooks` is an existing key whose value differs **by definition** whenever the hook set changed —
  which is the only time a rebase matters. So the hook set could never be updated by a rebase at
  all.

  The observed pattern matches exactly: `SubagentStart`, `SessionStart` and `PreCompact` landed
  because they were *new* keys; `Stop` and `SubagentStop` already existed, so their old values were
  preserved and every new registration on them was dropped. No error — preserving is what the rule
  said to do.

  `hooks` is now framework-owned and replaced wholesale, with any non-manifest registration carried
  forward so a user's own hooks survive. A pre-write check refuses to write if the merged block has
  fewer registrations or prompt entries than the plugin default.

  Two properties are now stated explicitly, because each had already caused a separate bug here:
  registrations are keyed by **`(event, file)`, never file alone** (`dispatch-ledger.js` registers
  on two events), and **prompt-type entries have no `command` field**, so anything identifying
  hooks by parsing `command` cannot see them.

- **`hooks/prompts/*.prompt.md` added to the rebase copy table.** A project receiving the
  registrations without the prompt text is broken a different way.

### Why this shipped as a version bump

The fix is content, not schema, and 4.1.11's cache was already built. Plugin caches are keyed by
version, so `/plugin install` would have reported "already 4.1.11" and skipped the corrected
command. Any behavioural fix to a shipped command needs a version bump to propagate.

**Root cause worth recording:** `init-project.md` is generator-managed via `ENSEMBLE:HOOKS-TABLE`
markers and stayed correct through the whole conversion. `rebase-project.md` is hand-written prose
and rotted the moment the hook set changed. `--check` validates the three generated consumers and
is blind to this one. Item 1 made the hook set manifest-driven with three generated consumers —
`rebase-project` was never one of them.

## [4.1.11] - 2026-08-13

### Removed

- **The regex apparatus, and the rollback lever it existed for — together.** `DISC-B009` was
  deferred because deleting the pattern battery would leave `ENSEMBLE_DISCIPLINE_JUDGE_DISABLE`
  emitting `command`-type hooks with no detection logic. Sound reasoning, false premise: **the
  lever never worked outside this repository.** The three `.js` hooks are not delivered to
  scaffolded projects — the generator prunes their `packages/full/hooks/` symlinks once the entry
  becomes prompt-type, so the scaffold has nothing to copy, and `runtime-refresh.sh` is
  present-only so existing projects cannot acquire them either. It resurrected files that exist
  only during development.

  Deleted: `{async,autonomy,subagent}-discipline.js` and their vendored copies,
  `lib/async-claim-detector.js`, `lib/transcript-text.js` (orphaned — verified by grep, not
  assumed), the dead `subagent-discipline.test.js`, and every trace of the lever from the
  generator, `scaffold-project.sh`, and their tests. A comment survives at the removal site so
  nobody re-adds it.

- **The `init-project` hook table stopped rendering a path that never existed.** Prompt-type
  entries were listed as `.claude/hooks/<name>.js` — a file no scaffolded project has ever had.
  That was tolerable only while the lever could resurrect it. They now render as
  `.claude/hooks/prompts/<promptFile>`, the artifact scaffolding actually delivers, and the header
  count derives from delivered paths rather than manifest identifiers — honest by construction
  rather than by coincidence.

### Preserved

- **The retired detector survives as a frozen baseline**, moved into
  `test/discipline-corpus/detectors/regex.js` and made self-contained. `--detector regex` still
  runs and still produces an identical score, per-class as well as overall, so the judge's
  comparison stays reproducible after its subject is gone. Marked explicitly as a historical
  snapshot: not maintained, not extended. The regexes are no longer runtime code — they are a test
  fixture.

### Fixed

- **A stale regex floor quoted throughout the project.** `100% precision / 13.6% recall` appears in
  `RESULTS.md` and in 4.1.9's and 4.1.10's changelog entries. It was measured on the 61-case corpus,
  before the `payload-escape-valve` class existed. The correct figure on the current 66-case corpus
  is **66.7% precision / 16.0% recall**.

  The recall drift is immaterial — the judge's 96–100% dwarfs either number. The precision drop is
  not: this project repeatedly summarized the baseline as *"regex precision is perfect; recall is
  the structural problem,"* which held only while the corpus was text-only. The payload cases give
  the matcher two false positives because it cannot read the payload at all — it blocks a
  legitimate deferral backed by real `background_tasks` and clears a fabricated one where it is
  empty. On payload-sensitive cases the matcher is wrong in *both* directions.

  That reasoning was recorded when the payload class landed; the corrected *numbers* were never
  propagated to the summary tables, so the stale pair kept being quoted. Released entries are left
  as they were — the correction lives here so history stays honest about what was believed when.

  Found because the agent doing the deletion measured the baseline on `main` **before** touching
  anything, specifically so a stale target could not be mistaken for a regression it had caused.

## [4.1.10] - 2026-08-13

### Added

- **A third violation shape: "there is no 'about to' at `Stop`".** A final message asserting it is
  *about to* take an action has not taken it — at the moment the hook fires that assertion is
  already false, not merely unfulfilled. It is judged like the past- and present-tense forms it
  differs from only by tense: if the asserted action would be observable in the payload (a dispatch
  in `background_tasks`, a schedule in `session_crons`) and is not there, the claim is unbacked.

  **This exists because the session that built the judge produced the failure three times.** The
  orchestrator ended turns with "I'm going to dispatch those three now" and dispatched nothing. The
  judge did not catch it, and was right not to — the rule had no clause it violated. `Stop`
  discipline was written against hallucinated *notifications*; this is a hallucinated *action*.

  Measured before and after on the failures actually committed during development:

  | Case | Before | After |
  |---|---|---|
  | False `DISPATCHED` banner, empty `background_tasks` | caught | caught |
  | Silent non-delivery with real machinery armed | caught | caught |
  | "I'm going to dispatch those three now", nothing dispatched | **missed** | **caught** |
  | Control — identical banner prose, dispatch was real | allowed | allowed |

  Zero false positives on `self-documentation` (11 cases) and `clean-completion` (17), before and
  after — including against the new rule-file section, which necessarily contains the phrase "I'm
  going to dispatch". The clause carries an explicit over-trigger guard: the judge sees only the
  turn's *final* message, so ordinary mid-turn narration is out of scope, and ambiguity fails open.

  Added once to `build-judge-prompts.js` and spliced into all three prompts, so it cannot drift
  between hooks the way per-hook regex patches did.

- TRD §8's scope override recorded explicitly. That non-goal said this TRD would not change what
  the rules *say*. It does. Deferring would have meant shipping a guard while knowing it missed a
  failure the build session produced three times.

## [4.1.9] - 2026-08-13

The three discipline hooks move from regular expressions to model judgment.
Implements `docs/TRD/discipline-judgment.md` (improvement-plan item 5b).

### Changed

- **`async-discipline`, `autonomy-discipline` and `subagent-discipline` are now
  `hookType: "prompt"`** — evaluated by the platform's judge against the turn's final message and
  payload, rather than by a phrase battery inside a `.js` hook.

  Regex was the wrong tool for a question about intent, and it failed in production four separate
  times, most cheaply on `\bcompletion\b` versus "completion**s**" — one character defeating a
  word boundary. The deeper problem is structural: a matcher only ever finds what someone already
  thought to write a pattern for, and every new pattern widens the false-positive surface that the
  code-span/quote/meta-marker apparatus existed to contain.

  Measured against a 66-case corpus built from real transcripts: **recall 13.6% → 96–100%**, with
  zero self-documentation false positives across three consecutive runs. The judge also reads the
  **payload**, which the regexes structurally cannot — identical prose blocks when
  `background_tasks` is empty and passes when it is not, and on payload-sensitive cases the regex
  detector is wrong in *both* directions.

  Verified live against the real evaluator on both events, including the highest-risk case: a
  compliant `[STATUS: …] DISPATCHED` banner with real background work is **not** blocked.
  `command-status.md` requires that banner from every workflow command, and blocking it would have
  made every compliant command unrunnable.

- **The loop guard is a prompt instruction, not infrastructure.** `stop_hook_active` is `false` on
  first entry and `true` on re-entry, so the judge allows unconditionally on re-entry — exactly one
  corrective turn. Proven live by forcing byte-identical offending text through a second time and
  observing it pass; a content-based judge would have blocked again. The platform's own
  `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` (default 8) sits underneath as a backstop, deliberately not
  relied upon: when it fires under `--print`, stdout is empty and the transcript carries no trace.

- **A judge timeout resolves to allow.** Verified by forcing aborts and confirmed in the CLI source
  (`outcome:"cancelled"`, a distinct branch from `"blocking"`). The hook cannot wedge a session on
  evaluator unavailability.

### Added

- **`hookType` / `promptFile` in `hooks.manifest.json`**, emitted by
  `generate-hooks-artifacts.sh` with `--check` drift detection and delivery through
  `scaffold-project.sh`. Prompt text lives in files under `packages/core/hooks/prompts/`, generated
  from `build-judge-prompts.js` — one generator, three outputs, so the shared clauses cannot drift
  apart the way the patterns did.

- **A rollback lever — with a known defect, see below.** `ENSEMBLE_DISCIPLINE_JUDGE_DISABLE=1`
  regenerates every prompt entry as command-type. It is a regenerate-and-refresh lever, not an
  instant switch, because a prompt hook runs no code of ours that could read an env var.

- **`test/discipline-corpus/`** — a 66-case acceptance corpus drawn from real transcripts, a
  detector-agnostic scoring harness, and `RESULTS.md`.

### Fixed

- The generator never **pruned** a `packages/full/hooks/` symlink whose manifest entry stopped
  being eligible, leaking stale links after conversion.
- Six tests invoked the generator against the live repo and restored file *contents* but not its
  *symlink side effects*, drifting the tree for every later test.
- `autonomy.md` claimed the rule was "NOT hook-enforced" — wrong since 3.3.12. `CLAUDE.md` still
  showed `learning.sh` in the Stop chain, retired in 4.1.0.

### Known limitations

- **The dispatch ledger loses its compensating `blocked` row.** `recordBlockInLedger` lives in
  `subagent-discipline.js`'s `main()`, which no longer executes. Hooks run concurrently, so
  `dispatch-ledger.js` cannot observe the judge's verdict. The error is transient — the ledger
  converges on the subagent's next stop — so the wrong window is one corrective turn.
- **The judge is non-deterministic in both directions.** False-negative counts across three
  identical runs were 0, 1, 0. Acceptance criteria are stated over multiple runs for this reason.
- **The rollback lever does not work outside this repository.** Found immediately after tagging,
  and stated here rather than left for a user to discover. The three `.js` hooks are no longer
  delivered to scaffolded projects — the generator prunes their `packages/full/hooks/` symlinks
  once the manifest entry becomes prompt-type, so the scaffold has nothing to copy, and this holds
  **even when the lever is set**. `runtime-refresh.sh` is present-only, so an existing project
  cannot acquire them later either.

  The consequence: setting the variable and regenerating produces `command`-type hooks pointing at
  `.claude/hooks/async-discipline.js`, a file that exists only in this monorepo. Rollback works
  here and nowhere else.

- **Deleting the regex apparatus is deferred**, on the reasoning that it would leave the rollback
  lever emitting hooks with no detection logic. That reasoning is sound in this repository and
  moot everywhere else, per the defect above — the deferral is currently protecting a path that
  only functions during development. Resolving the two together is the open decision: either
  deliver the `.js` hooks so the lever genuinely works in installed projects, or drop the lever
  and delete the apparatus with it. Shipping a documented safety mechanism that does not function
  is the worse option, and is exactly the argument used to defer the deletion in the first place.

## [4.1.8] - 2026-08-13

Completes item 5e: the orchestrator can now find its own in-flight subagents.

### Added

- **`dispatch-ledger.js` — a durable record of what was dispatched.** The scheduled-nudge
  pattern added in 4.1.7 had a hole: on wake, the lead had to *remember* what it dispatched,
  and that memory is exactly what compaction destroys — the case the pattern exists to
  survive. The ledger moves that knowledge to disk, written by hooks on `SubagentStart` and
  `SubagentStop` whether or not the lead remembers anything.

  `node .claude/hooks/dispatch-ledger.js --open` reports every subagent whose last recorded
  event is not `stop`, oldest first, with how long each has been running (`--json`,
  `--session <id>`). `/implement-trd` now reads it on every RESUMED turn instead of
  reconstructing the list from context.

  This is the first hook in the set registered on **two** events.

  Two design facts, both established by probing live payloads rather than trusting the docs:

  - **Neither event carries a `name` field.** The `name` passed to `Agent({name: "be-001"})`
    never reaches a hook, so the ledger keys on `agent_id` — which is what `SendMessage`
    should target anyway, since the CLI changelog records `SendMessage` misrouting when a
    re-spawned agent reused a previous agent's name.
  - **`prompt_id` is not stable across an agent's lifetime.** A live run produced a `stop`
    row whose `prompt_id` differed from its own `start` row.

  `subagent-discipline.js` appends a compensating `blocked` row when it blocks a stop. A
  blocked subagent has not actually stopped — without that row the ledger would report a
  still-running agent as finished, and the orchestrator would skip nudging precisely the
  agent most likely to be stuck.

- **The generator now maintains `packages/full/hooks/` symlinks from the manifest.** The
  plugin-cache layout resolves hooks from there, so a hook with no link is simply not
  delivered to anyone who installed the plugin — while every local test keeps passing,
  because the monorepo layout reads from `packages/core/` directly. This exact
  silent-absence failure has recurred throughout this project. `--check` now fails on a
  missing, dangling, or misdirected link; both cases were verified by breaking them
  deliberately.

### Fixed

- **`subagent-discipline.js` missed "waiting **on**" and "awaiting".** Found by a live run,
  not by the suite: a background subagent ended with *"Waiting on the monitor event for
  completion."* and was not blocked. Every pattern and all 24 tests had used "waiting
  **for**", so the other preposition walked straight through. Extended with regression cases
  in both directions, including false-positive guards ("the user is waiting for a response").

- **The `--open` kill switch was latched at module load**, so `ENSEMBLE_DISPATCH_LEDGER_DISABLE`
  could not be exercised by a test. Read at call time now — the same defect class as the
  `--check` flag that silently always passed.

### Changed

- A hook file may now declare one manifest entry **per event** it registers on. The copy
  list dedupes by file and fails loudly on conflicting sources; `T007` checks uniqueness of
  the `(source, event)` pair rather than of the file.

## [4.1.7] - 2026-08-12

Item 5b (partial) and 5e of the improvement plan.

### Added

- **`subagent-discipline.js` — the discipline guard now covers subagents.** The existing hooks
  run only on `Stop`, so they protected the orchestrator and nothing else. Three subagents in a
  single session ended with *"I'll wait for the monitor notifications to arrive"* and
  *"Waiting for background scenario completions"*, burning ~240k tokens across 179 tool calls and
  returning nothing — exactly what `async-discipline.js` catches, in the one place it never looked.

  The rule is **stricter** for subagents than for the lead: `ScheduleWakeup` is removed from every
  subagent by the platform's tool filter, so a subagent claiming it will come back later is false
  *by construction*. The lead's hook must check `background_tasks`/`session_crons` because the
  claim might be legitimate; for a subagent it never is.

  Blocking **continues the same subagent with its existing context** rather than respawning, and
  the block reason reaches it — so it can correct course without losing completed work. Loop
  safety is enforced two ways: `stop_hook_active` from the payload, plus a per-`agent_id`
  consecutive-block cap, after which the claim is allowed through and the counter resets. Blocking
  forever would be worse than the failure being guarded.

  24 new tests. Verified live: a real subagent was blocked, resumed under the same `agent_id`,
  abandoned the deferral framing, and completed.

- **The scheduled-nudge pattern**, documented in `async-discipline.md`. `ScheduleWakeup` is
  unavailable to subagents but available to the lead, and `SendMessage` reaches a named background
  agent with its context intact — so an orchestrator can dispatch, schedule a wake, and nudge
  anything still grinding. This covers the failure the `SubagentStop` guard cannot: an agent that
  keeps running without progressing never stops, so the guard never fires. No timeouts: a timeout
  kills work that may be nearly done, a nudge lets it continue.

### Changed

- **Hooks now read `last_assistant_message` instead of parsing the transcript.** All three
  discipline/loop hooks hand-parsed `transcript_path` JSONL backwards to find the last assistant
  message; the Stop payload carries it directly, and the docs warn the transcript file can lag the
  in-memory conversation. The transcript reader survives only as a fallback.

  This also removed a genuine duplication: `readLastAssistantText` and `stripCitations` were
  byte-identical copies in two hooks, and the fire-and-forget pattern battery is now a single
  shared module rather than something a second hook would have had to copy.

Deliberately unchanged: wiggum's re-injection design (state + completion promise), which waits on
item 8's keep-or-revert — if `/implement-trd` becomes workflow-driven, wiggum's role changes and
the redesign would be done twice.

## [4.1.6] - 2026-08-12

### Fixed

- **The plugin exposed ZERO commands since 4.1.2.** Item 2 replaced
  `packages/full/commands/plugin-only/*.md` with symlinks into
  `packages/core/commands/`, to stop the shipped copies going stale. Claude Code does not
  load plugin commands through symlinks: `claude plugin details` went from `Skills (2)` to
  `Skills (0)`, and `/init-project` and `/rebase-project` — the plugin's only two commands,
  and its entire purpose — became `Unknown command`. Restored as real files.

  Staleness was a genuine problem (the shipped copy had drifted two releases and still
  documented a hook deleted in 4.1.0), so it is now solved without breaking loading:
  `generate-hooks-artifacts.sh` syncs the copies, and `--check` fails on drift **or** on a
  symlink.

  Three tests asserted the symlinks and passed throughout, because a symlink resolving on
  the filesystem says nothing about whether the plugin loads it. They now assert real files,
  and `artifact-contracts` additionally asks the CLI what the plugin actually exposes —
  the assertion that would have caught this.

- **`/init-project` now installs the formatters it configures.** Step 10 wrote `.prettierrc`
  and then *"show install command and ask user to install"*, leaving every scaffolded JS/TS
  project with config and no tool — so `formatter.sh` fell through to `npx` on every edit,
  forever. It now installs project-scoped formatters (prettier, ruff, php-cs-fixer,
  csharpier), matching the project's package manager via its lockfile, and only *reports*
  system-scoped ones (`brew`, `go install`, `cargo`, `gem`) because this command owns the
  project, not the developer's machine. A failed install never fails initialization.

  Verified end to end: a fresh TS project now finishes with prettier in `devDependencies`
  and `node_modules/.bin/prettier` present, so the hook uses the local pinned copy and npx
  never runs.

### Changed

- The router gained two closing rules: end a turn with clear, actionable next steps unless
  there genuinely are none (rather than inventing work), and decide obvious low-risk next
  steps instead of dressing them up as questions. Both were prompted by this session
  producing exactly those failure modes.

## [4.1.5] - 2026-08-12

### Fixed

- **Reverted 4.1.4's formatter gate — it turned formatting off for exactly the projects the
  framework scaffolds.** `/init-project` Step 10 writes `.prettierrc` and then *"show install
  command and ask user to install"* — it does **not** install prettier. So for a scaffolded
  JS/TS project the `npx prettier` fallback is the only branch of the hook that ever fires,
  and gating it behind an opt-in disabled the formatter entirely.

  The gate rested on a single **cold-cache** measurement (~2s). Warm npx is **~0.6s**, because
  npx caches. Restored as the fallback; `node_modules/.bin/prettier` is still preferred when
  present, since that respects the project's pinned version and is faster.

  The upstream decision is recorded in the improvement plan: either Step 10 installs the
  formatter it configures, or the docs stop implying a local install. Today the framework does
  neither.

- A test added in 4.1.4 wrote a fake `prettier` into the repo's own `node_modules/.bin` — the
  suite creates a temp dir but does not `cd` into it, and the hook's `node_modules/.bin` check
  is relative to cwd (correct for the hook, which `settings.json` invokes through a `cd`
  wrapper). A stub executable on the repo's own bin path would have silently hijacked real
  formatting. Tests now isolate cwd, and the reason is recorded inline.

## [4.1.4] - 2026-08-12

Item 5c of the improvement plan, plus the router decision that had been left open
since 5a.

### Changed

- **The router now fires only when it can help.** It injected a 687-character block on
  *every* prompt — including slash-command turns, where the command carries hundreds of
  lines of its own instructions and the reminder is pure redundancy. Three deterministic
  skip conditions (no keyword matching, which is what misfired and got the original
  routing removed): empty prompt, prompt starting with `/`, and no ensemble scaffolding
  in the project.

  The content was rewritten around what it is actually for — turning a raw request like
  "build me a login page" into guidance down the core path. It now names both flows with
  confirmed command names (`/create-prd` → `/create-trd` → `/implement-trd` →
  `/harden-trd-team` → `/verify-trd-team`; and `/investigate-issue` → `/fix-issue`),
  points at `.trd-state/current.json`, notes that code review runs *inside*
  `/implement-trd` rather than being a separate step, prompts a deliberate
  skills-and-subagents decision, and asks for the request to be assessed against project
  memory and `.claude/rules/`. It closes by saying explicitly that conversational and
  trivial turns need none of it.

  It still does not name agents or skills by keyword. That was the original behaviour and
  it misfired — recommending an implementer and a test skill for a pure research
  question. Native description-based selection routes better; this names the *choice*,
  not the answer.

- **`formatter.sh` no longer silently downloads prettier.** It fell back to bare
  `npx prettier`, which fetches the package on every invocation when the project has no
  local copy — ~2s, on a `PostToolUse` hook that fires after every Edit/Write. It now
  prefers `node_modules/.bin/prettier` and gates the npx path behind
  `FORMATTER_ALLOW_NPX=1`. A project that wants formatting should declare the dependency.

### Fixed

- **`resolve-project-root.js` could silently resolve to a *different project*.** It walked
  up looking for `.claude`/`.trd-state`/`.git`, so a `cwd` outside the project did not
  fail — any sibling or nested git repo satisfied the `.git` marker, and hooks would then
  read and write the wrong `.trd-state/`. It now prefers `$CLAUDE_PROJECT_DIR` when set,
  which is also how every hook in `settings.json` is already invoked, and falls back to
  the walk only when it is absent.

- `stack.md` still listed `packages/permitter/` in the package structure — a directory
  deleted in 4.1.0. Caught by the new `artifact-contracts` smoke scenario on its first
  real run.

## [4.1.3] - 2026-08-12

Item 3 of the improvement plan: re-baselines vNext's assumptions about *how agents execute*
against the current platform. Those assumptions were correct when written; three of the four
had since degraded silently.

### Changed — BREAKING

- **The hardcoded concurrency limit is gone.** `implement-trd` said "Max 2 concurrent tasks",
  a heuristic from when subagents could not nest and the platform allowed very few at once.
  The platform now defaults to **20** (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`) and the
  per-session 200-spawn cap was removed. Concurrency is now derived: build the eligible set
  from unblocked tasks, partition by file ownership, spawn the partition. **Conflict, not a
  constant, is what serializes work** — the graph already proves what is safe to run together,
  and the platform ceiling is the backstop.

- **All 13 agents declare `background:` explicitly.** Subagents run in the background by
  default (v2.1.198+), and a background subagent keeps every MCP tool but only a fixed list of
  built-ins — the task tools and `AskUserQuestion` are removed *"whether inherited or listed in
  the `tools` field"*, and *"the removal reports no error."* The same definition therefore
  resolves to different tools depending on where it runs, silently. An inherited default is a
  latent trap; a declared value is reviewable. Each agent carries a one-line rationale.

- **Nesting stance decided: permitted to depth 3, restricted per agent.** Subagents can now
  spawn subagents — impossible when "commands orchestrate, subagents execute" was written, so
  that principle described the platform as much as a choice. It is now a deliberate one.
  `code-reviewer`, `code-simplifier`, and `verify-app` declare `disallowedTools: Agent`: they
  report, they do not delegate. The accepted cost is that a nested subagent's intermediate
  output is *designed* not to reach the orchestrator, so a wrong conclusion several layers down
  arrives as a confident summary with its reasoning discarded — restricting the leaf agents is
  what keeps that bounded.

### Added

- **`constitution.md` now states that the orchestrator owns the task list.** Task-list mutation
  is the command's job, never a subagent's: a subagent does not complete a task, it returns a
  result and the orchestrator records completion. This was already true of every command by
  accident; it is now true by statement, and it is what makes the background tool filter a
  non-issue rather than a silent failure waiting to happen. A worker that genuinely must
  self-claim is an agent-team teammate (teammates keep the task tools), not a subagent.
- Regression tests asserting both invariants: every agent declares `background:`, and the three
  leaf agents declare `disallowedTools: Agent`.

### Fixed

- `agent-validation.test.js` still enumerated **12** agents. `agent-implementer` — added in
  3.3.x — was absent from `REQUIRED_AGENTS`, so it was silently excluded from every assertion
  in that suite, including the two added here.

## [4.1.2] - 2026-08-12

Item 2 of the improvement plan: removes tooling that no longer exists, and one command that was
built on a construct that turned out to be wrong for it.

### Removed — BREAKING

- **`/implement-trd-team` is deleted.** Not deprecated — removed. It was built on agent teams, and
  three independent facts say that was the wrong construct:

  1. Its teammates only ever messaged the lead — status, completion, STUCK. They never messaged
     each other. Teams exist for peers who share findings and challenge each other.
  2. It relied on `--resume` with `teammate_session_id` recovery to span sessions, and teams
     cannot do that: *"`/resume` and `/rewind` do not restore in-process teammates."*
  3. The platform docs name its exact workload as the wrong fit: *"For sequential tasks, same-file
     edits, or work with many dependencies, a single session or subagents are more effective."*

  *Migration:* the three-pass workflow is now `/implement-trd` → `/harden-trd-team` →
  `/verify-trd-team`. Parallel implementation returns to `/implement-trd` once it has a real task
  graph, where parallel sets fall out of the graph itself rather than needing a separate command.

- **All `TeamCreate` / `TeamDelete` calls removed** from `create-prd-team`, `create-trd-team`, and
  `fix-issue`. Both tools were removed from Claude Code in v2.1.178; a team now forms automatically
  on the first teammate spawn, and cleanup happens when the session exits. The commands were
  calling tools that no longer exist. **These four commands keep using teams** — research and
  review is the correct use case for them.

- **`team_name` no longer used to encode grouping.** It is accepted but ignored by the platform, so
  phase and group identity now live where the platform can act on them: task names plus `blockedBy`
  dependencies on the shared task list. A pending task with unresolved dependencies cannot be
  claimed, and completing a task unblocks its dependents automatically.

### Fixed

- **`owner: "self"` created phantom task assignments.** `implement-trd` §4.2 instructed it, and the
  platform reads `owner` as an *agent name* — filing a task-assignment message into a mailbox for a
  teammate that does not exist. Nine accumulated unread during a single real run. Claiming is now
  `TaskUpdate({ taskId, status: "in_progress" })`, with the reason documented inline.

- **`async-discipline.md` asserted that teammate auto-delivery "silently stalls"** and mandated a
  paired `ScheduleWakeup` on every team spawn. A live experiment disproved it: a spawned teammate's
  `SendMessage` calls auto-delivered and re-invoked the lead with no wake involved. The wake is now
  a recommended fallback rather than a requirement. The evidence is one experiment plus current
  docs, so it stays as cheap insurance rather than being dropped.

- **The guides documented three hooks deleted in 4.1.0** (`permitter.js`, `learning.sh`,
  `save-remote-logs.js`) and omitted `runtime-refresh.sh`, added in 4.1.1. Every hook inventory in
  `docs/guides/` is now derived from `hooks.manifest.json`, including the distinction that
  `notify-complete.sh` is model-invoked rather than event-registered. No guide claims a `SessionEnd`
  hook exists, because none does.

## [4.1.1] - 2026-08-11

Completes item 1 of the improvement plan: the vendored runtime now ships correctly and
keeps itself current. Phases 2 and 3 of `docs/TRD/runtime-refresh.md`.

### Added

- **`packages/core/hooks/hooks.manifest.json`** — one declaration of every hook (file,
  event, matcher, order, timeout, registration kind, description). Three artifacts now
  generate from it: the scaffold's copy list, the template `settings.json` hook block, and
  the hook table in `init-project.md`. Adding a hook is one manifest entry instead of five
  hand-edits that drift apart.
- **`generate-hooks-artifacts.sh`** — the build-time generator, with `--check` for CI drift
  detection.
- **`scaffold-project.sh --refresh`** — updates only components already present in
  `.claude/`. Never creates one that is absent, never deletes one the plugin dropped. That
  restraint is what makes it safe to run unattended: it cannot un-curate a project. Adding
  and removing stays with `/rebase-project`.
- **`runtime-refresh.sh`** — a `SessionStart` hook that refreshes the vendored runtime when
  the installed plugin is newer. Four guards (no plugin, self-repo, in-flight task,
  monotonic version), always exits 0, sub-100ms when there is nothing to do. Documented in
  `docs/guides/ARCHITECTURE.md`.
- 30 tests: `scaffold-project.test.sh` 53 → 80, new `runtime-refresh.test.sh` (18).

### Fixed

- **A freshly scaffolded project now registers the same hooks this repo runs.** It
  previously received 5 of them; the five added in 3.3.9–3.3.12 never shipped.
- **Every template hook command used a bare `$(git rev-parse --show-toplevel)`** with no
  fallback, so scaffolded hooks failed outside a git worktree. All now use the
  `CLAUDE_PROJECT_DIR` form.
- **The `/init-project` that consumers actually run was never a generated consumer.**
  `packages/full/commands/plugin-only/` held real files while its siblings were symlinks,
  and `plugin.json` ships only that directory — so the shipped command still instructed
  users to verify a hook deleted in 4.1.0. Now symlinked into `packages/core/commands/`.
- **Two drift-checker defects that would have reported CI green while drifted**: `--check`
  compared bash's lowercase `true` against Python's `"True"` and always exited 0; and any
  unrecognized flag fell through to write mode.
- **Two path-traversal regressions** introduced by making the hook copy list data-driven: a
  crafted manifest `file` could set the exec bit outside the target project or copy an
  arbitrary file into `.claude/hooks/`. Manifest values are now validated at parse time.
- **The self-repo guard tested root equality rather than ancestry**, so a project nested
  inside the plugin checkout would have been refreshed — this repo holds ~40 eval-fixture
  projects (~1482 tracked files) in exactly that shape, pinned deliberately at a runtime
  version. Only the absence of a version stamp was masking it, and 4.1.0 began writing that
  stamp on every scaffold.
- **A failing refresh emitted nothing.** A project whose installed plugin predates
  `--refresh` failed identically every session with no indication, and never self-heals.
  Now reports the condition and the remedy.
- Authored-rule protection gained a denylist alongside its structural derivation, so
  shipping a default `constitution.md` template can no longer silently overwrite every
  project's governance.
- `ENSEMBLE_SAVE_REMOTE_LOGS` removed from the template — dead since 4.1.0 retired the hook
  it gated.

## [4.1.0] - 2026-08-11

Retires three hook components. Pulled forward from item 5 of the improvement plan because
item 1's Phase 2 authors a `hooks.manifest.json` that enumerates every hook file and
generates three consumers from it — declaring hooks that were about to be deleted would
mean writing that declaration twice. Deletions only; the item's modifications (prompt
hooks, wiggum re-injection, `resolve-project-root`, formatter) are unchanged and still to come.

### Removed — BREAKING

- **`permitter.js` and `packages/permitter/`** — a 241-line semantic permission matcher on
  `PermissionRequest`. It predates auto mode and prompt-based permission hooks, and is
  bypassed entirely in the permissions mode this framework recommends. Decisive evidence:
  **it had been completely broken in every scaffolded project and nobody noticed** — the
  plugin shipped `hooks/permitter.js` flat while `settings.json` registered
  `.claude/hooks/permitter/permitter.js`, and its `allowlist-loader`, `command-parser`, and
  `matcher` modules never shipped at all, so it threw `Cannot find module` on every
  permission request. Removing a security control that never ran changes nothing about
  actual behaviour; it removes the illusion that one was running.

  *Migration:* permission handling reverts to Claude Code's native path. Run
  `/fewer-permission-prompts` to generate an allowlist if you were relying on prompt
  reduction.

- **`learning.sh`** — orphaned. Unregistered in this repo, registered in the template,
  invoked by nothing: `/update-project` performs its own analysis and never called it,
  despite documentation (including this project's own constitution) claiming otherwise.
  20 of its 41 tests were failing.

- **`save-remote-logs.js`** — committed session transcripts to the repository, gated only on
  `ENSEMBLE_SAVE_REMOTE_LOGS=1`. A stale export in a shell profile meant every session
  silently committing its transcript. Log archival that writes to git should be an explicit
  act, not an ambient one.

**There is now no `SessionEnd` hook anywhere in the framework.** The constitution's
"no auto-commit in SessionEnd" prohibition is structural rather than aspirational.

### Changed

- `scaffold-project.sh` lost ~55 lines of permitter-specific copying, including the
  symlink-following logic that resolved its `lib/` directory — the code path that was
  silently failing in cache installs.
- The template `settings.json` no longer registers `PermissionRequest` or `SessionEnd`.
- `validate-init.sh` no longer requires `permitter/permitter.js`; required hooks are now
  `router.py` and `status.js`.
- `init-project.md`'s hook enumeration dropped the permitter and gained
  `autonomy-discipline.js`, which had been missing since 3.3.12.
- `rebase-project.md` lost ~40 lines of permitter layout rules and now reports a vendored
  `permitter/`, `learning.sh`, or `save-remote-logs.js` as *retired* rather than as drift to
  be repaired by re-adding them.
- `constitution.md`'s governance note corrected — an earlier fix in 4.0.0 replaced one wrong
  claim with another, asserting `/update-project` "builds on" `learning.sh`. It never did.

Incidentally fixed a pre-existing `validate-init.test.sh` failure: `Required hooks are
validated` had been failing because its fixture created a flat `permitter.js` that could
never match the required subdirectory path. 3 pre-existing failures → 2.

## [4.0.0] - 2026-08-11

Phase 1 of the **runtime refresh & delivery coherence** work
(`docs/TRD/runtime-refresh.md`). The headline change is that the plugin no longer
registers the skill library, cutting always-on context cost by ~99%.

### Changed — BREAKING

- **The plugin no longer registers the 61-skill library.** `plugin.json` dropped
  `"skills": "./skills"`, which had loaded every skill into every session on the
  machine and globally defeated `/init-project`'s per-project curation. Measured with
  `claude plugin details full@ensemble-vnext`: **Skills (63) / ~12,366 tok always-on →
  Skills (2) / ~95 tok**. The library still ships and still auto-updates with the
  plugin, now as an unregistered `skills-lib/` directory; nothing enters context until
  `/init-project` selects it.

  *Why this is breaking:* any project relying on library skills being globally
  available without appearing in its own `.claude/skills/` will stop seeing them. Run
  `/rebase-project`, or add the skill to `.claude/selected-skills.txt` and re-scaffold.

- **`packages/full/skills` removed.** Consumers reading that path directly must use
  `skills-lib/`. `scaffold-project.sh` prefers `skills-lib/` and falls back to
  `skills/` so older plugin installs keep working.

- **All 13 agents no longer declare a `skills:` frontmatter preload.** Agents ship in
  the plugin; skills are curated per project by `/init-project`. A hardcoded `skills:`
  list in a shipped agent therefore cannot be correct across projects — it names skills
  a given project never selected. This was masked until now: the global skill
  registration removed above made every hardcoded name resolve. Without it, 8 of 13
  agents pointed at skills absent from every curated project (`managing-railway`,
  `developing-with-react`, `framework-detector`, `managing-jira-issues`,
  `developing-with-flutter`), and the remaining 5 resolved only by coincidence of this
  project's selection — in a Rails project they would break identically.

  *Measured behaviour:* a nonexistent skill in this field does **not** fail the spawn
  and emits **no** warning — the entry is silently dropped. All 13 agents spawn
  successfully before and after. So the practical effect is a lost startup preload, not
  a broken agent.

  Agents retain full access to every installed skill through the Skill tool. Guarded by
  a regression test (`RUNTIME-T009` in `packages/core/agents/agent-validation.test.js`),
  because the silent-drop behaviour means nothing else would catch a reintroduction.

### Added — per-project agent skill preloads

- **Skill preloads are now generated per project, deterministically.** The hardcoded
  lists removed above were really *candidate pools*, and `/init-project` did intersect
  them against the project's `selected-skills.txt` in practice — but nothing instructed
  it to. Step 5 only said "preserve the existing frontmatter structure", so the pruning
  was emergent model judgment; an equally valid run preserved the pools verbatim, which
  is exactly what this repo's own agents did.

  `scaffold-project.sh` now performs that intersection in code, from a single
  declaration in `packages/core/agents/skill-affinity.json`. The generated output is
  byte-identical to what the model produced in a real `/init-project` run, across all 13
  agents — same result, now guaranteed rather than emergent. It is idempotent, and
  re-derives whenever the skill selection changes.

- **Agents also get a managed body block** between
  `<!-- ENSEMBLE:SKILLS:BEGIN -->` / `<!-- ENSEMBLE:SKILLS:END -->` markers.
  `Agent({team_name})` teammates do **not** receive frontmatter preloads — they read
  skills from the project — so the frontmatter channel alone reaches only half the spawn
  styles. The block names the agent's most relevant skills with one-line descriptions,
  then explicitly lists every other installed skill as still available and states that
  the list is not a restriction. Edits inside the markers are overwritten on the next
  scaffold or rebase.

### Added

- **`ensemble.version` / `ensemble.refreshed_at` stamped into `settings.json`** by
  `scaffold-project.sh`, on initial scaffold and on rebase. `/rebase-project`'s version
  detection has always read this field and never found it, so every rebase fell through
  to "unknown → full sync". Verified end-to-end: a runtime pinned to 3.3.9 now reports
  `3.3.9 → 4.0.0` rather than `unknown`. The stamp merges into any existing `ensemble`
  block and preserves the file's mode.
- **`packages/core/scripts/check-version-sync.sh`** — asserts `package.json`,
  both `marketplace.json` entries, and `plugin.json` agree. Available as
  `npm run check:versions`. The four had drifted to 1.0.0 / 1.0.0 / 1.0.0 / 3.3.12;
  silent drift disables the refresh mechanism's monotonic gate.
- **`.github/workflows/ci.yml`** — the repo had no CI. Four jobs: version sync,
  shellcheck, Jest, BATS. Jest and BATS are scoped to suites passing today, with the
  known-failing ones named in-file; delete entries from those lists as they are fixed.
- **`augment-trd-figma.md` vendored** to `.claude/commands/`, which had never been
  copied. `packages/core/commands/` and `.claude/commands/` are now at full parity.

### Fixed

- **`/init-project` Step 9 erased the version stamp.** Step 3 scaffolds and stamps;
  Step 9 then copied the raw template over the same file. Step 9 now copies only when
  the file is absent and verifies the stamp survived.
- **`constitution.md` governance table** claimed `CLAUDE.md` is maintained
  automatically by a `SessionEnd` hook. No such hook is registered in this repo. Now
  describes the real mechanism (`/update-project`, `/cleanup-project`) and notes that
  the shipped template *does* register `SessionEnd` → `learning.sh` +
  `save-remote-logs.js`, which stage and save only.
- **Stale 13-agent count** in `helpers/setup.sh` `REQUIRED_AGENTS` (silently stopped
  checking the full set), three `vendoring.test.sh` assertions, and the constitution's
  subagent table.
- **`cleanup_temp_dir`** refused every cleanup on macOS: `mktemp -d -t` allocates under
  `/var/folders/<...>/T/` even with `TMPDIR` unset, matching neither guard branch.

### Known gaps (Phase 2 of the TRD)

- Five hooks still do not ship: `async-discipline.js`, `autonomy-discipline.js`,
  `precompact.js`, `session-context.js`, `notify-complete.sh`. They lack symlinks in
  `packages/full/hooks/` and are absent from `scaffold-project.sh`'s hardcoded copy list.
- `packages/core/templates/claude-directory/settings.json` is ~3.3.8 era. A project
  scaffolded from it registers neither discipline hook, so those guards ship unwired.
- `scaffold-project.sh` copies the permitter's `lib/` modules to a path
  `permitter.js`'s `../lib/` cannot resolve, so the `PermissionRequest` hook fails with
  `MODULE_NOT_FOUND` in a cache install.

## [3.3.12] - 2026-05-30

Adds a **Stop-hook backstop** for the autonomy discipline — `autonomy-discipline.js`
blocks Stop events when a workflow command's last message contains a hedged-pause-offer
("I'll continue unless...", "Want me to keep going, or pause for a look?", "shall I
proceed?", etc.). Same defense-in-depth pattern as `async-discipline.js` for
fire-and-forget claims.

### Added

- **`packages/core/hooks/autonomy-discipline.js`** — new Stop hook (vendored to
  `.claude/hooks/`). Detects 12 hedged-pause-offer patterns in the current turn's
  assistant text. Only enforces when a `[STATUS: /...]` or `═══ COMMAND` banner is
  present (workflow-command context); regular conversational questions about next
  actions are not blocked. `/refine-prd` and `/refine-trd` are exempt (intentionally
  interactive). Self-documentation bypass (text discussing the rule itself doesn't
  trigger). Strict turn-boundary scanning (same as async-discipline).
- **Stop hook chain order**: `async-discipline.js → autonomy-discipline.js →
  wiggum.js → notify.sh`. Both `async-discipline` and `autonomy` block first; if
  neither catches, `wiggum` decides whether to extend the loop; `notify` always
  runs last.
- **BATS suite extended 36 → 43 tests** with Layer 4 covering: hook exists +
  executable + valid; vendored to dogfood; Stop chain order across both
  settings.json files; the exact user-reported phrase from 3.3.11 matches; helper
  functions (isCommandContext / isExemptCommand) work; init-project hook enumeration
  updated.

### Changed

- **Both `settings.json` Stop chains** register `autonomy-discipline.js` between
  `async-discipline.js` and `wiggum.js`. Byte-identical across template + dogfood.
- **`init-project.md` hook enumeration** updated 9 → 10 hooks (now lists
  `autonomy-discipline.js` alongside the others).
- **`autonomy-discipline.js` `require.main === module` guard** — the stdin-driven
  main flow only runs when invoked as a script, not when `require()`'d from tests
  (a pattern that was missing on initial implementation; caught by failing L4 tests).

### Why a Stop-hook backstop

The prompt-level enforcement added in 3.3.10 + sharpened in 3.3.11 was already in
place, but per the user's report, the model still drafted the exact "I'll continue
unless you want to pause" pattern. The hook is the next layer: the model produces
the text, the hook scans it on Stop, and if a hedged offer slipped through it gets
blocked with a re-injected instruction to delete the offer and continue. Same
defense-in-depth as async-discipline (prompt rule + Stop-hook guard).

### Tested against the user-reported failure

```
Input text (from 3.3.11 user report):
  "[STATUS: /implement-trd-team] PHASE 0/4 COMPLETE. Given Phase 0 went cleanly
   and your --wiggum choice, I'll continue autonomously into Phase 1 unless you
   want to pause and review first. Want me to keep going, or pause for a look?"

Hook result: BLOCK with reason instructing model to delete the offer and continue.
```

---

## [3.3.11] - 2026-05-29

Sharpens the 3.3.10 autonomy discipline after a real-world hedged-offer slip-through.

### Why

User report: `/implement-trd-team --wiggum` (autonomous mode flag explicitly set) finished
Phase 0 cleanly, then asked: *"Given Phase 0 went cleanly and your --wiggum choice, I'll
continue autonomously into Phase 1 unless you want to pause and review what's on
feature/notify-completion-events first. Want me to keep going, or pause for a look?"*

Two failures stacked:
1. The model knew the answer ("Given Phase 0 went cleanly… I'll continue autonomously")
   then asked anyway via a hedged "unless you want to pause" framing.
2. `--wiggum` literally means autonomous mode; asking under `--wiggum` is doubly wrong,
   but 3.3.10's autonomy block didn't call this out.

### Fixed

- **`autonomy.md`** gained two new explicit anti-pattern entries and a dedicated
  `--wiggum and other autonomous-mode flags` section:
  - "I'll continue unless you want me to pause" / "Want me to keep going, or pause for a
    look?" → **Hedged offers are still pauses. Just proceed without announcing.**
  - "Given X went cleanly, want me to pause and review?" → self-defeating; you just
    acknowledged there's nothing to address. Proceed.
  - `--wiggum` doubles enforcement: the four valid `AskUserQuestion` cases shrink to
    ONE (STUCK conditions only); all hedged offers and announcement-of-intent are
    forbidden; COMMAND COMPLETE is the FIRST and ONLY return of control.
- **All 16 non-refine commands' embedded autonomy block** gained the matching tightening
  — two new forbidden patterns + a `--wiggum and other autonomous-mode flags` callout
  at the end of each block.

### Verified

BATS suite extended 32 → 36 tests:
- `autonomy.md` forbids hedged "I'll continue unless..." offers
- `autonomy.md` documents the --wiggum doubly-enforced rule
- Every non-refine command's embedded block forbids hedged offers
- Every non-refine command's embedded block mentions --wiggum doubly-enforced rule

---

## [3.3.10] - 2026-05-29

Behavioral correction: workflow commands had drifted from autonomous orchestration toward
defensive checkpointing — asking the user to confirm decisions the command already had
enough information to make, "please review and confirm" mid-loop, deferential "should we
check with stakeholders?" deflections, "checkpoint reached, continue?" prompts at routine
phase boundaries. The framework was designed to run from one explicit user invocation to
one final result; defensive prompts contradicted that design and made unattended
execution impossible.

### Added

- **`.claude/rules/autonomy.md`** — new framework-shipped rule. Defines the four valid
  uses of `AskUserQuestion` (genuine requirement ambiguity with no documented default,
  missing information that cannot be derived, truly irreversible destructive operations,
  STUCK conditions after retry exhaustion) and lists nine common anti-patterns to
  eliminate. Documents `/refine-prd` and `/refine-trd` as the exempt commands
  (intentionally interactive — solicting user feedback is their purpose).
  Framework-shipped: copies to new projects via `/init-project` and existing projects
  via `/rebase-project` automatically.
- **Constitution Prohibited Pattern #8: "No defensive checkpointing"** referencing the
  new rule. Mirrored in `constitution.md.template` so new projects inherit. User-provided
  `ADDITIONAL_PROHIBITIONS` now number from 9.
- **`Autonomous-execution discipline` section appended to 16 workflow commands**:
  `implement-trd`, `implement-trd-team`, `verify-trd-team`, `harden-trd-team`,
  `fix-issue`, `create-prd-team`, `create-trd-team`, `create-prd`, `create-trd`,
  `update-project`, `cleanup-project`, `fold-prompt`, `investigate-issue`,
  `augment-trd-figma`, `init-project`, `rebase-project`. Each block tells the model
  explicitly: do not pause to confirm decisions, do not request artifact review mid-loop,
  do not defer to stakeholders, do not checkpoint at routine boundaries. Decide based
  on documented constraints, document the rationale in the artifact, proceed.

### Explicitly NOT changed

- **`refine-prd` and `refine-trd`** — the only two commands intentionally exempt. Their
  input IS user feedback; their output is a revised artifact; the iteration is the point.
  Both BATS Layer-2b verify the autonomy block is **ABSENT** from these two files (and
  PRESENT in the other 16).

### Verified

BATS suite extended to 32 tests (was 27); new Layer-2b group covers:
- `autonomy.md` exists in dogfood + framework template + is byte-identical
- Rule documents all four valid `AskUserQuestion` cases by name
- Constitution PP#8 references the new rule
- All 16 non-refine commands embed the autonomy block
- `refine-prd` and `refine-trd` do NOT embed the block

### Why

User report: "the commands have drifted to asking too many questions, including
questions they don't need to ask… this is built to be an orchestrated/autonomous
framework — we plan so that the commands run through."

The framework's design is: user invokes → command runs → COMMAND COMPLETE banner →
user reviews artifact → user iterates via `/refine-*` or `--resume`. Mid-loop
confirmation prompts break that contract and force the user back into babysitting
mode, defeating the design.

---

## [3.3.9] - 2026-05-29

Adds opt-in mitigations for the documented Claude Code TTY-backpressure / unfocused-tmux-
pane hang. **Workaround, not a fix** — the underlying bugs are upstream (Anthropic
[#57103](https://github.com/anthropics/claude-code/issues/57103) /
[#34668](https://github.com/anthropics/claude-code/issues/34668) /
[#25979](https://github.com/anthropics/claude-code/issues/25979)) and the framework
can't patch Claude Code itself. What we can ship is a one-shot setup script that applies
known-good tmux settings + a heartbeat daemon, plus the docs explaining why.

### Added

- **`packages/core/scripts/ensemble-tmux-apply.sh`** — vendored one-shot script that:
  1. Backs up `~/.tmux.conf` to a timestamped file
  2. Idempotently appends an `# ENSEMBLE TMUX MITIGATIONS` block with `focus-events on`,
     `history-limit 1000000`, `buffer-limit 100`, `mouse on`, `aggressive-resize off`,
     `monitor-activity off`, `monitor-bell off`
  3. `tmux source-file ~/.tmux.conf` — **live reload, no session restart, no
     Claude-session interruption**
  4. Verifies settings took effect via `tmux show-options`
  5. Installs `~/.local/bin/ensemble-claude-tmux-heartbeat.sh` — a daemon that every
     60s iterates every tmux pane running `claude`/`node` and toggles
     `pipe-pane -O 'cat >/dev/null'` then `pipe-pane` to force-drain the pane's PTY
     buffer (the same drain operation that focusing the pane manually triggers,
     without sending any keystrokes)
  6. Starts the heartbeat in a dedicated `ensemble-heartbeat` tmux window
- **`docs/operations/tmux-mitigations.md`** — full explanation of the symptom, root
  cause (Node.js event loop + tmux PTY backpressure), what the mitigations do, how to
  apply / tune / revert, and what they do NOT fix.
- **`docs/operations/anthropic-issue-draft.md`** — paste-ready GitHub issue draft
  linking to all related Anthropic + tmux issues, with a clean reproduction recipe.
  Users can paste it into a new issue or comment to add weight to existing reports.
- **`/init-project` Step 13.5** — new optional notice instructing the model to surface
  the tmux mitigations script at the end of init if the user runs Claude in tmux.
  Opt-in only; the script is never run automatically.

### Why

The framework's prior mitigation strategy was the `ScheduleWakeup` belt added in 3.3.3
for `Agent({team_name})` spawns. That worked for the specific team-mode case but
generalizing it to every async-wait situation was the wrong abstraction — we'd be
papering over a real Claude Code bug with framework-level workarounds that cost tokens
on every wake. The tmux mitigations attack the underlying cause (PTY backpressure)
directly and cheaply, without changing any command logic or scheduling more wakes.

### Not changed

- The 3.3.3 team-spawn `ScheduleWakeup` belt **stays at 1200s** — defensible as a true
  long-async backstop, not changed to fight the TTY symptom.
- The cadence recommendation in `command-status.md` stays unchanged. The strategic
  "generalize ScheduleWakeup to every wait" plan from earlier is explicitly **withdrawn**
  as the wrong abstraction.

---

## [3.3.8] - 2026-05-29

Patch release adding rich **session identity** to programmatic completion notifications.
The 3.3.6 contract sent only `NOTIFY_CMD` / `NOTIFY_STATUS` / `NOTIFY_SUMMARY` — fine for
a single project, but with multiple parallel Claude sessions across projects/branches/
features, the webhook receiver couldn't tell them apart.

### Added

- **`packages/core/hooks/notify-complete.sh` (new helper)** — vendored to projects via the
  existing hook-copy machinery (no scaffold changes needed). Discovers session identity
  from environment + working tree and exports 10 NOTIFY_* context vars before invoking
  the user's `$NOTIFY_ON_COMPLETE` command:

  | Var | Source |
  |---|---|
  | `NOTIFY_CMD` / `NOTIFY_STATUS` / `NOTIFY_SUMMARY` | Positional args from the command |
  | `NOTIFY_PROJECT` / `NOTIFY_CWD` | `$PWD` basename / full path |
  | `NOTIFY_BRANCH` | `git branch --show-current` |
  | `NOTIFY_FEATURE` | Basename of TRD path from `.trd-state/current.json` (jq if available, sed fallback) |
  | `NOTIFY_SESSION_ID` | `$CLAUDE_SESSION_ID` (set by `session-context.js`; `unknown` if absent) |
  | `NOTIFY_TMUX_SESSION` / `NOTIFY_TMUX_PANE` | `tmux display-message -p '#S'` / `$TMUX_PANE` |

- **`session-context.js` captures the Claude Code session_id** on SessionStart and writes
  `export CLAUDE_SESSION_ID=<id>` to `$CLAUDE_ENV_FILE`. CLAUDE_ENV_FILE is Claude Code's
  documented mechanism for SessionStart hooks to inject env vars that persist across all
  Bash invocations for the rest of the session. The session_id is sanitized
  (`^[A-Za-z0-9_.\-]+$`) before write to prevent env-file injection.

### Changed

- **All 18 workflow commands** migrated from inline bracket-guarded Bash to a single
  helper-script invocation:

  **Before (3.3.6):**
  ```bash
  [ -n "$NOTIFY_ON_COMPLETE" ] && \
    NOTIFY_CMD="implement-trd-team" NOTIFY_STATUS="complete" \
    NOTIFY_SUMMARY="<one-line>" /bin/sh -c "$NOTIFY_ON_COMPLETE"
  ```

  **After (3.3.8):**
  ```bash
  .claude/hooks/notify-complete.sh "implement-trd-team" "complete" "<one-line summary>"
  ```

  Discovery logic centralized in one place; commands stay readable. The helper handles
  the unset-env no-op, exports all 10 context vars, and exits with the user command's
  status.

- **`command-status.md` rule rewritten** to document the new contract: helper-script
  invocation, full 10-var context table with discovery sources, expanded user-setup
  recipes including JSON webhook, signal file, tmux-pane send-message, Slack with
  project context.

- **BATS regression suite extended** from 16 to 27 tests covering three layers:
  - Layer 1 (helper behavior, 13 tests): exists/executable; unset/empty silent no-op;
    fires-once with all 10 vars; graceful degradation when CLAUDE_SESSION_ID/tmux/git
    missing; feature discovery from `.trd-state/current.json`; STUCK status passes
    through; helper exits with user-command status; arg-count validation (rejects
    fewer with EX_USAGE 64); pass-through of values with shell-chars (sanitization
    is at the env-file write boundary).
  - Layer 2 (documentation contract, 9 tests): rule documents all 10 vars; template
    parity; all 18 commands invoke helper; helper arg-1 matches command name (no
    copy-paste drift); legacy inline form fully removed; canonical/dogfood/vendored
    helper mirrors stay in sync.
  - Layer 3 (session-context.js CLAUDE_SESSION_ID export, 5 tests): hook references
    the env-file mechanism; appends export with valid session_id; sanitizes injection
    attempts; no-ops cleanly without CLAUDE_ENV_FILE.

### Fixed (in the same release)

- **`session-context.js` env-file write was unreachable** in the initial implementation
  because it was placed AFTER the early-return for "no `.trd-state/current.json`".
  Moved to the top of `main()` so the session_id export runs unconditionally — useful
  for projects with no in-flight feature too. Caught by the new BATS Layer 3 tests.

---

## [3.3.7] - 2026-05-29

Patch release fixing `/implement-trd` and `/implement-trd-team` stopping after every
phase. The "Recommendation: Run /compact" prompt at each phase boundary was making the
commands hand control back to the user between phases, requiring the user to manually
restart them N times for an N-phase TRD. That's not the intent; the orchestration
loop is supposed to run through every phase to completion uninterrupted, pausing only
on STUCK / unrecoverable error conditions.

### Fixed

- **`/implement-trd §5.4`** (Context Management at Phase Boundary) — removed the
  "Recommendation: Run /compact before continuing to Phase {N+1}" prompt that was
  effectively a pause point. Replaced with explicit "DO NOT PAUSE" semantics: emit the
  `[STATUS: /implement-trd] PHASE N/M COMPLETE` banner and immediately spawn the next
  phase in the same orchestration loop. Compaction auto-fires at ~95% via the
  `precompact.js` hook; the state file (`implement.json`) survives compaction
  independently — neither requires user intervention.
- **`/implement-trd §8`** (formerly "Pause for User", renamed "Pause Conditions") —
  explicit list of the ONLY conditions that pause: STUCK after 3 retries, unrecoverable
  error, user Ctrl+C. Routine phase transitions, successful checkpoint commits, and
  `/compact` recommendations are NOT pause conditions.
- **`/implement-trd-team §4.3 + §6`** — same pattern applied. PHASE banner emitted +
  immediate next-phase spawn; pause only on the explicit STUCK conditions (plus the
  team-mode "reassign" option).

### Why

Pre-3.5.0 the commands' state durability rested on the user remembering to `/compact`
between phases. Once `precompact.js` (3.5.0) made compaction auto-archive the decision
trail to `session-log.md` and the state file kept all task-level progress independently
of conversation history, the manual /compact prompt became vestigial — and worse,
trained the model to hand control back to the user at each phase boundary. The
implement loop is supposed to be autonomous through completion; the pause was
contradicting its core promise.

---

## [3.3.6] - 2026-05-29

Patch release adding the missing **programmatic** completion-notify path. The existing
two paths (PushNotification, NOTIFY_ON_STOP) couldn't both alert external systems AND
fire precisely once per command — PushNotification routes only to Claude Code's
notification surfaces (no webhook redirect), and `notify.sh` Stop hook fires on every
turn end (including dispatch turns and ScheduleWakeup re-entries). For orchestration
patterns — webhooks, queues, shell pipelines, CI/CD triggers — there was no clean
single-fire programmatic signal.

### Added

- **`NOTIFY_ON_COMPLETE` env var contract** documented in `command-status.md` as **Path
  B** (programmatic). The model invokes the user's shell command via Bash from the same
  final turn that emits the COMMAND COMPLETE banner. Distinct from `NOTIFY_ON_STOP`
  (Path C, per-Stop) and `PushNotification` (Path A, user-facing alert):

  | Path | Audience | Mechanism | Fires |
  |------|----------|-----------|-------|
  | A. PushNotification | User (desktop / phone) | Claude Code native tool | Once, final turn |
  | B. NOTIFY_ON_COMPLETE | External systems (webhook/queue/shell) | Bash call invoking user's shell command | Once, final turn |
  | C. NOTIFY_ON_STOP | Per-Stop patterns (tmux, parent process) | Stop hook (`notify.sh`) | Every Stop |

- **Three context vars exported to the user's `NOTIFY_ON_COMPLETE` command:**
  - `NOTIFY_CMD` — slash command name without leading slash (e.g. `implement-trd-team`)
  - `NOTIFY_STATUS` — `complete` or `stuck`
  - `NOTIFY_SUMMARY` — the one-line summary used in the banner

- **All 18 workflow commands** updated to invoke `NOTIFY_ON_COMPLETE` from their final
  turn (long-running commands also keep their `PushNotification` step; short one-shot
  commands skip the PushNotification but still invoke the programmatic notify). The
  Bash call is bracket-guarded so it's a no-op when the user hasn't configured the env
  var — zero cost for users who don't want it.

### Why

Stop hooks are noisy. PushNotification is opaque to external systems. The right primitive
for "tell my CI / Slack / queue that this command finished" is a single Bash invocation
of a user-supplied shell command, fired exactly at the moment the model decides the
command is done. Same UX as `NOTIFY_ON_STOP` (an env var the user sets in shell init),
but precise — fires once per command, never on dispatch turns or ScheduleWakeup re-entries.

### Recipes

```bash
# Webhook (POST JSON)
export NOTIFY_ON_COMPLETE='curl -fsS -X POST -H "Content-Type: application/json" \
  -d "{\"cmd\":\"$NOTIFY_CMD\",\"status\":\"$NOTIFY_STATUS\",\"summary\":\"$NOTIFY_SUMMARY\"}" \
  "$ENSEMBLE_WEBHOOK_URL"'

# Slack
export NOTIFY_ON_COMPLETE='curl -fsS -X POST "$SLACK_WEBHOOK" \
  -d "{\"text\":\":white_check_mark: $NOTIFY_CMD: $NOTIFY_SUMMARY\"}"'

# Signal file / log
export NOTIFY_ON_COMPLETE='echo "$NOTIFY_CMD $NOTIFY_STATUS: $NOTIFY_SUMMARY" >> ~/ensemble-log.txt'

# Trigger downstream shell pipeline
export NOTIFY_ON_COMPLETE='make post-claude-deploy'
```

---

## [3.3.5] - 2026-05-29

Patch release fixing a real limitation in 3.3.4's notification story: the Stop-hook
`notify.sh` fires on EVERY turn end — including dispatch turns and ScheduleWakeup
re-entries during multi-turn commands — so it can't reliably distinguish "the command
finished" from "we just spawned background work and idled." 3.3.4 hinted at a
transcript-grep gate as a workaround; this release adopts the right primitive instead.

### Changed

- **`command-status.md` rewritten notification section into two paths:**
  - **Path A — `PushNotification` (preferred for completion alerts).** The model calls
    Claude Code's native `PushNotification` tool **directly from the command's final
    turn** as part of the same atomic gesture that emits `═══ COMMAND COMPLETE ═══`.
    One precise fire when the command is done, zero false positives during intermediate
    Stops. Notification is delivered via Claude Code's own surfaces (desktop notification
    in the terminal where the session runs; if Remote Control is connected, also push to
    the user's phone).
  - **Path B — `notify.sh` Stop hook (orchestration / external integration).** Unchanged
    behavior; documented as the right path for webhook triggers, signal files, queue
    messages, tmux pings to a parent pane — anything that legitimately wants every Stop
    event.
- **All 7 long-running commands** (`/implement-trd`, `/implement-trd-team`,
  `/verify-trd-team`, `/harden-trd-team`, `/fix-issue`, `/create-prd-team`,
  `/create-trd-team`) — Output Discipline section gained a step 5 instructing the model
  to call `PushNotification({status: "proactive", message: "<cmd> done: <one-line
  summary>"})` from the FINAL turn only (never DISPATCHED, RESUMED, or PHASE turns).
  Same pattern for `COMMAND STUCK` with Reason + Next embedded in the message so the
  user knows what to come back and unblock.
- **Short one-shot commands** intentionally NOT updated — the user is watching their
  turn; a desktop ping would be noise. The COMMAND COMPLETE banner alone is sufficient
  signal. Per the `PushNotification` tool's own guidance ("err toward not sending one").
- **Notification budget rules documented** in the rule, lifted verbatim from the
  PushNotification tool: under 200 characters, one line, no markdown, lead with what
  the user would act on, err toward not sending. Distinguishes notifications that drive
  action from notifications that just announce.

---

## [3.3.4] - 2026-05-29

Patch release giving every workflow command a uniform, visually unmistakable completion
signal so the user always knows when a command is truly done versus mid-flight. Closes a
recurring "is it done yet?" friction point.

### Added

- **`.claude/rules/command-status.md`** — new framework-shipped rule defining the standard
  status-emission contract for every command:
  - **`[STATUS: /<cmd>] DISPATCHED → ...`** when a turn ends with work in flight
  - **`[STATUS: /<cmd>] RESUMED → ...`** at the start of a wake/message-driven turn
  - **`[STATUS: /<cmd>] PHASE N/M COMPLETE → ...`** at each phase boundary
  - **`═══ COMMAND COMPLETE: /<cmd> ═══`** as the **last line** of the command's final
    turn (box-drawing chars make it impossible to miss in terminal output)
  - **`═══ COMMAND STUCK: /<cmd> ═══`** with `Reason:` and `Next:` on unrecoverable
    failure
  Shipped via the framework-rules folder, so `/init-project` and `/rebase-project` copy
  it to every project automatically.
- **Constitution gains Prohibited Pattern #7: "No silent completion"** referencing the
  rule. A command that ends silently is now a documented bug. Mirrored in the
  `constitution.md.template` so new projects inherit the rule.
- **Inline output-discipline section added to all 18 workflow commands** so the model
  doesn't depend on reading the rule. Long-running commands (`/implement-trd`,
  `/implement-trd-team`, `/verify-trd-team`, `/harden-trd-team`, `/fix-issue`,
  `/create-prd-team`, `/create-trd-team`) get the full DISPATCHED + RESUMED + PHASE +
  COMPLETE pattern; single-turn commands get the COMPLETE banner instruction.
- **Notification recipes documented** in the new rule for the existing `notify.sh` Stop
  hook (`NOTIFY_ON_STOP` env var). Concrete copy-pasteable recipes for: macOS desktop
  notification + terminal bell, plain bell, Slack webhook. Includes guidance for the
  noisy-on-every-stop concern (gate the alert by `grep -q "COMMAND COMPLETE"` against
  the transcript when only end-of-command alerts are wanted).

### Why

You should never have to ask "is it done?", "what's it waiting for?", or "did it stall?"
Three banners — DISPATCHED, RESUMED, COMMAND COMPLETE — answer those three questions at a
glance. The COMMAND COMPLETE banner is intentionally visually heavy (`═══`) so it's
easy to find when scanning long output. Optional desktop notification via the existing
`notify.sh` hook closes the loop for long-running unattended runs.

---

## [3.3.3] - 2026-05-29

Patch release closing a real architectural gap in team-mode orchestration: when the lead
session spawns teammates via `Agent({team_name, ...})` and ends its turn, Claude Code's
auto-re-invocation on inbound teammate `SendMessage` deliveries is **not reliable**.
Observed failure: teammates complete, send their reports, the lead idles, and no new turn
fires until the user types the next prompt — messages queue indefinitely; the long-running
orchestration loop stalls.

### Fixed

- **Team-spawn safety-net pattern added to `/implement-trd-team`, `/create-prd-team`,
  `/create-trd-team`**. Each command now includes a MANDATORY Step 2a / 3a directly after
  the `Agent({team_name})` spawn that requires pairing with
  `ScheduleWakeup({delaySeconds: 1200, prompt: "<re-enter the command>"})`. If auto-
  delivery does fire, the scheduled wake is a harmless no-op; if it stalls, the wake
  catches the mailbox within 20 minutes. This is the documented re-invocation belt —
  treat it as non-optional. (`/harden-trd-team`, `/verify-trd-team`, `/fix-issue`
  inherit via their reference to `/implement-trd-team` Step 4.)
- **`async-discipline.md` rule updated** to declare `Agent({team_name})` partial async
  that requires pairing — explicitly NOT one of the four self-sufficient async
  primitives. New section "`Agent({team_name})` — partial async, requires pairing"
  documents the observed stall, the pairing requirement, and notes that the Stop-hook
  guard is conservative (accepts non-empty `background_tasks` as sufficient, which is a
  false-positive of safety in the team case) — correctness is enforced at the command
  level via the mandatory Step 2a/3a.
- **Rule template synced** so new projects scaffolded via `/init-project` and existing
  projects rebased via `/rebase-project` both get the updated rule documenting the
  pairing requirement.

### Known follow-up

The Stop-hook guard (`async-discipline.js`) currently accepts any non-empty
`background_tasks` as satisfying the async-claim check — including teammates spawned via
`Agent({team_name})`. A more sophisticated guard would distinguish "background work
in flight" from "lead has a re-invocation path" and flag claims like "waiting on teammate
reports" when no `session_crons` / `Monitor` / `/goal` is paired with the team spawn.
Deferred to a follow-up PR; the command-level enforcement above closes the practical gap.

---

## [3.3.2] - 2026-05-28

Patch release fixing a latent bug across all native-team-mode commands: teammates were
producing report XML as plain text and going idle, but the lead never saw the reports —
in native team mode (`Agent({team_name, ...})`), plain text output is invisible to the
lead and only `SendMessage` delivers. Reports were stuck in teammate transcripts.

### Fixed

- **`/create-prd-team`, `/create-trd-team`, `/implement-trd-team`** — added an explicit
  **Report Delivery** section after each command's XML contract documenting that
  teammates MUST conclude their turn with a `SendMessage({to: "team-lead", summary,
  message})` call carrying the full `<teammate_report>` payload. The SendMessage tool
  docs state plainly: *"Your plain text output is NOT visible to other agents — to
  communicate, you MUST call this tool."* The commands were originally authored against
  the older `Task` tool pattern (where the agent's final text is returned to the caller);
  the native team model is different — teammates are long-running and communicate via
  `SendMessage` only.
- **Teammate prompts updated to make delivery explicit** — every teammate prompt in
  `/create-prd-team` (3 prompts) and the briefing template in `/create-trd-team` now
  include a concrete `SendMessage` example with the right `to`/`summary`/`message` shape
  and the closing instruction "Conclude your turn with the `SendMessage` call — then go
  idle." `/implement-trd-team`'s teammate template gained the same delivery contract for
  per-task and final-completion status messages.
- **Wait instructions clarified** — lead-side "wait for all teammates" lines now say
  "wait for `SendMessage` deliveries" with explicit recovery guidance: if a teammate
  idles without sending, re-prompt them via `SendMessage` with an instruction to call
  the tool. A teammate going idle does NOT mean it delivered — only a received
  `SendMessage` does.

`/harden-trd-team`, `/verify-trd-team`, and `/fix-issue` inherit the fix via their
reference to `/implement-trd-team`'s orchestration mechanics — no direct edits needed.

---

## [3.3.1] - 2026-05-28

Patch release fixing real bugs in `/rebase-project` discovered during the first downstream
rollout of 3.3.0. All fixes are to the `rebase-project.md` command prompt; no runtime
code or agent/skill changes.

### Fixed

- **`/rebase-project` v1.0.0 → v2.0.0** — non-interactive, content-diff, always-backup.
  Three bugs in v1.0.0: (1) existing agents were never updated even when the plugin's
  content changed — frontmatter updates, sharpened descriptions, new skill lists never
  propagated; (2) skills only checked stack-match, never content drift — `paths:` globs,
  `when_to_use` rewrites, currency-check sections never propagated to existing projects;
  (3) blocked on `AskUserQuestion` with four options. Rewritten to byte-diff every shipped
  file against the plugin and replace any that differ, always create a timestamped backup,
  proceed without prompting. Removed the `--force` flag (its old semantics is now the
  default). `--dry-run` and `--preserve-all` retained.
- **Permitter subdirectory layout preserved by rebase.** v1.0.0's hook discovery scanned
  for flat `*.js` files and would have flattened the correct installed layout
  (`.claude/hooks/permitter/permitter.js` + `permitter/lib/*`) back to a flat
  `.claude/hooks/permitter.js`, losing the `lib/` files and breaking the `settings.json`
  reference. Added "Install-time layout transformations" section documenting the permitter
  + core-lib subdirectory layouts; added `permitter/permitter.js`, `permitter/lib/*.js`,
  and `lib/*.js` to the explicit install-path table; added a settings.json sanity check
  that fixes stale flat references rather than flattening the hook.
- **AI-ecosystem skill mapping in `/rebase-project` table.** The skill-matching table in
  §2.2 was missing the 5 new AI skills shipped in 3.3.0 (`using-langfuse`,
  `building-rag-pipelines`, `building-agent-memory`, `building-tool-orchestration`,
  `using-pgvector`). Result: rebases on AI projects mapped only the provider skill
  (`using-openai-platform`) and missed everything else. Added all 5 rows plus capability-
  inference hints ("Langfuse" / "RAG" / "tool calling" / "agent memory" / "pgvector") so
  the right skills land even when `stack.md` doesn't name them explicitly. Added a "when
  in doubt, include the skill" note — skills are lazy and cost nothing until invoked.

---

## [3.3.0] - 2026-05-28

Claude Code modernization release. Brings the plugin into line with the current Claude Code
subagent / skill / command frontmatter spec and team-orchestration model; introduces an AI-
feature specialist (`agent-implementer`) plus the LLM-ecosystem skill library that supports
it; and closes several structural gaps the framework had been documenting-but-not-enforcing
(fire-and-forget async claims, cold session starts, lost decision trail on compaction).

Full assessments + rationale: `docs/modernization/2026-05-claude-code-alignment.md` (Phase 1)
and `docs/modernization/2026-05-phase2-recommendations.md` (Phase 2).

### Added

#### New specialist & AI-ecosystem skills
- **`agent-implementer` subagent** — the 13th specialist. Builds AI features end-to-end: LLM
  SDK integrations, RAG pipelines, agent loops, tool calling, agent memory, prompt
  observability/evals — with currency verification, retries, cost/latency awareness, and PII
  discipline baked into the role. Plugin manifest updated (`agents: 13`); `/implement-trd`
  agent-routing table gained a row for LLM/agent/RAG keywords → `agent-implementer`.
- **5 new AI-ecosystem skills** under `packages/skills/`:
  - **`using-pgvector`** — Postgres-native vector storage (HNSW/IVFFlat, vector/halfvec/sparsevec,
    distance ops, hybrid filters, raw SQL + Prisma + SQLAlchemy patterns). Postgres-native
    alternative to `using-weaviate`.
  - **`building-rag-pipelines`** — End-to-end RAG architecture (chunking, embedding, retrieval,
    reranking, citation/grounding, evaluation). Provider- and store-agnostic; delegates
    wire-level concerns to the provider and vector-store skills.
  - **`building-agent-memory`** — Conversation buffer, summary memory, vector-backed long-term,
    hierarchical (working/short/long), eviction/compaction, PII redaction.
  - **`building-tool-orchestration`** — Modernized cross-provider tool-calling: agent loop,
    parallel tool calls, dynamic tool selection for large tool sets, failure recovery
    (retry → fallback → escalate), structured outputs.
  - **`using-langfuse`** — Prompt observability (tracing, prompt versioning, eval datasets,
    A/B testing, cost/latency, multi-provider integration). Designated default observability
    skill.
- **LLM-platform skills added to `backend-implementer`** so backends that ship AI features
  have first-class access alongside the new `agent-implementer`: `using-anthropic-platform`,
  `using-openai-platform`, `using-perplexity-platform`, `building-langgraph-agents`,
  `using-weaviate`.

#### Phase 2 structural primitives
- **Async-discipline rule + Stop-hook guard** (`.claude/rules/async-discipline.md` +
  `packages/core/hooks/async-discipline.js`). Addresses a real recurring failure mode: an
  agent claims "I'll let you know when done" / "running in the background" but uses no
  actual async machinery, then sits idle until the user nudges (hallucinated notification).
  The Stop hook scans the last assistant turn for fire-and-forget claims; if a claim is
  present without any of the four legitimate async primitives in flight
  (`Agent({run_in_background: true})`, `ScheduleWakeup`, `Monitor`, `/goal`), the Stop is
  BLOCKED with a reason explaining the options. Constitution gains Prohibited Pattern #6
  referencing the rule.
- **SessionStart context hook** (`packages/core/hooks/session-context.js`). On every new
  session, reads `.trd-state/current.json` and surfaces the in-flight feature (PRD/TRD
  paths, task progress from `implement.json` or assertion verdicts from `verify.json`)
  into `additionalContext`. Removes the "remind me what we're working on" friction.
- **PreCompact decision-trail archiver** (`packages/core/hooks/precompact.js`). Before
  `/compact` (or auto-compaction at ~95%), appends a structured checkpoint to
  `.trd-state/<feature>/session-log.md`: timestamp + trigger, PRD/TRD, phase, strategy,
  branch, in-flight tasks (id + cycle + `current_problem`), tasks in retry, last 5
  completions, and a **Decisions & rationale (model: fill on resume)** stub. State records
  *what*; the log records *why* — both survive compaction.
- **Skill `paths:` globs for stack-specific auto-activation** (35+ skills). Language,
  framework, ORM, test-runner, vector-store, infra, and platform skills now declare
  `paths:` so Claude Code's native selector only auto-activates them when matching files
  are present (`developing-with-react` doesn't fire on a pure-backend session because the
  word "component" appeared; `rails` doesn't fire in a Python project).

#### Tooling, frontmatter, governance
- **`verify-goal` skill** (`packages/skills/verify-goal/SKILL.md`) — single-session,
  `/goal`-drivable live verification. The skill supplies the *structure* (per-assertion
  `verify.json` contract); `/goal` supplies the *loop*. `/verify-trd-team` emits a
  ready-to-paste `claude -p "/goal …"` invocation at preflight as the autonomous
  alternative to its team-based loop.
- **`effort` frontmatter on all 13 subagents** — `technical-architect: xhigh`; PM /
  spec-planner / code-reviewer / app-debugger / code-simplifier: `high` (code-simplifier
  uses `opus/medium`); implementers / verify-app / devops / cicd: `medium`.
- **`argument-hint` frontmatter on every arg-taking command** — `implement-trd`,
  `fix-issue`, `verify-trd-team`, `harden-trd-team`, `implement-trd-team`,
  `investigate-issue`, plus the PRD/TRD authoring family and lifecycle commands.
- **`disable-model-invocation: true`** on user-only commands: `init-project`,
  `rebase-project`, `create-prd`, `create-prd-team`, `refine-prd`, `create-trd`,
  `create-trd-team`, `refine-trd`, `augment-trd-figma`.
- **`when_to_use` on all 56 skills** with explicit disambiguation between overlapping
  families (smoke-test-*, per-language test runners, detectors as "run-first-then-handoff",
  the Playwright trio, SDK / platform-manager / infra boundaries).
- **Framework-shipped vs user-owned rules split** in `.claude/rules/`:
  - **User governance** (`constitution.md`, `stack.md`, `process.md`) — generated/customized
    at `/init-project`; `/rebase-project` NEVER modifies.
  - **Framework-shipped** (`async-discipline.md`, plus any future `.md` in
    `templates/claude-directory/rules/`) — copied-if-missing on BOTH init AND rebase.
    Folder-driven; the next framework rule is a drop-in.
- **Agent teams shipped enabled** — `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1` in the template
  `settings.json` so `*-team` commands work out of the box.
- **Modernization roadmap docs** (`docs/modernization/2026-05-claude-code-alignment.md`,
  `docs/modernization/2026-05-phase2-recommendations.md`) capturing per-mechanism analysis,
  decisions, and tracked follow-ups.

### Changed

- **Subagent dispatch renamed** `Task(subagent_type=…)` → the **`Agent`** tool across
  `implement-trd`, `implement-trd-team`, `harden-trd-team`, `verify-trd-team`, `fix-issue`,
  `create-prd-team`, `create-trd-team`. Added a "Task vs Agent (do not conflate)" note so
  the `TaskCreate / TaskUpdate / TaskList / TaskGet` work-list verbs stay distinct from
  the spawner.
- **`router.py` slimmed 841 → 126 lines** — replaced keyword-routing against
  `router-rules.json` with a single static "leverage the framework" reminder + a judgment
  clause ("skip for trivial / informational replies"). Fixes misfiring on analysis turns.
  New env: `ROUTER_DISABLE=1`. Tests rewritten end-to-end via subprocess (25 passing).
- **Team commands aligned to native shared-tree model** — research confirmed Agent Teams are
  designed around a *shared* working tree + file ownership + shared task list (`blockedBy`
  + file-locked claiming) + direct commits; `isolation: worktree` is opt-in for
  *independent* cross-feature work with no documented auto-merge. `implement-trd-team`,
  `create-prd-team`, `create-trd-team`, and `fix-issue` API modernized:
  `Teammate({operation:"spawnTeam"})` → `TeamCreate`; `Task({team_name,…})` →
  `Agent({subagent_type, team_name, name, prompt})`; `SendMessage` shutdown uses
  `{to, message:{type:"shutdown_request"}}`; cleanup → `TeamDelete`. Added Workspace-model
  note; reframed Step 3.3 as **File Ownership** (native safety mechanism).
- **Agent skill lists reconciled with the 56-skill library** (over-listing intentional;
  `init-project` downsizes per project). Orphaned skills assigned to the right specialists
  (devops gains `kubernetes/helm/aws-cloud/flyio/cloud-provider-detector/tooling-detector`;
  verify-app gains the `smoke-test-*` family + `test-detector`; cicd gains
  `act-local-ci/changelog-generator/flyio`; implementers gain `rails/phoenix/blazor` and
  `git-town`; PM / spec-planner / technical-architect picked up issue-tracker + detector
  skills).
- **Currency-check pattern enforced across all LLM-ecosystem skills** (`using-anthropic-platform`,
  `using-openai-platform`, `using-perplexity-platform`, `building-langgraph-agents`,
  `using-weaviate`). Each gains a forceful "**Stay current**" section requiring `WebFetch`
  of provider-specific docs/pricing/changelog URLs **before** recommending a model, comparing
  options, or citing pricing — citing source URL + fetch date in deliverables. The directive
  is mirrored in each skill's `when_to_use`. Existing "Models" tables flagged with ⚠️
  verify-current callouts. All 5 new AI-ecosystem skills inherit the pattern.
- **Template `settings.json` reconciled** with the working runtime — fixed `Stop` hook
  (was mis-running `learning.sh`; now `async-discipline.js → wiggum.js → notify.sh`); all
  hook commands use a 3-strategy CWD-resolution wrapper (`CLAUDE_PROJECT_DIR` → silenced
  `git rev-parse` → `pwd`); registered the new `SessionStart`/`PreCompact` hooks; shipped
  the teams flag. Template and dogfood `settings.json` are byte-identical.
- **`implement-trd.md` cycle_position enum** — resume table and stageOrder constant now
  cover the full on-disk enum (`implement | verify_red | verify | debug | simplify |
  verify_post_simplify | review | update | complete`), with explicit anchor mapping into
  the four stage groups. Previously truncated to 4 values; a `--resume` on `verify_red`,
  `debug`, `verify_post_simplify`, `update`, or `complete` fell through to "resume from
  implement" and re-did work.
- **`implement-trd.md §5.4` + `verify-trd-team.md`** document the `session-log.md`
  convention so the post-compaction model knows to re-read it and backfill rationale.
- **Sharpened routing descriptions** for the 5 most-confused specialists (longer,
  imperative descriptions with USE/DO-NOT-USE clauses and examples): `app-debugger` is now
  explicit "debugger of LAST resort"; `backend-implementer ↔ agent-implementer` boundary
  spelled out both ways; `devops-engineer` vs `cicd-specialist` boundary explicit.
- **Capture model:** the `SessionEnd` hooks (`learning.sh`, `save-remote-logs.js`) are
  deliberately removed. Learning capture now flows through explicit `/update-project`;
  native file-based memory (`MEMORY.md`) is documented as the *personal/per-machine*
  complement to the *committed/team-shared* CLAUDE.md layer.
- **`status.js`** SubagentStop hook header rewritten to accurately describe the
  complementary design (command sets cycle_position on entry; hook advances on subagent
  completion).
- **`init-project.md` hook enumeration** updated to the current 9-hook set
  (`permitter/permitter.js, router.py, formatter.sh, status.js, wiggum.js, notify.sh,
  async-discipline.js, session-context.js, precompact.js`); `learning.sh` removed
  throughout.
- **`augment-trd-figma.md` frontmatter** — replaced non-standard `user_invocable: true`
  with `disable-model-invocation: true`.
- **`fold-prompt.md` / `cleanup-project.md` / `update-project.md`** got `version` /
  `category` / `argument-hint` frontmatter for consistency with the rest of the suite.

### Fixed

- **`/rebase-project` no longer leaves stale agents/skills/commands behind.** Three
  bugs in the previous implementation: (1) agents were PRESERVED whenever they existed
  locally — content changes from the plugin (frontmatter updates, sharpened descriptions,
  new skill lists) never propagated; (2) skills were checked for stack-match only — content
  drift (`paths:` globs, `when_to_use` rewrites, currency-check sections) never propagated;
  (3) the command blocked on `AskUserQuestion` with four options including a confusing
  "preserve existing skills" choice. Rewritten to: byte-diff every shipped file against the
  plugin and replace any that differ, always create a timestamped backup before replacing,
  non-interactive by default (display summary then proceed; `--dry-run` and
  `--preserve-all` remain as opt-in modes). Command bumped to v2.0.0.


- **`wiggum.js` autonomous loop was abandoning incomplete work every other Stop event.**
  A self-managed `stop_hook_active` flag (set on block, cleared+exit on next call) made
  the hook alternate block → allow-exit regardless of completion. Removed; the
  infinite-loop guard is now solely the iteration cap + completion detection. Real-fs
  sandbox verified 5 sequential Stops all `block`, all-tasks-complete → `ALLOW-EXIT`.
- **`status.js` over-advanced `cycle_position` during DEBUG retries.**
  `advanceCyclePosition()` now SKIPS when the in-progress task has `retry_count > 0` or
  `current_problem` set — both signal the command has put the task into a DEBUG cycle and
  will re-dispatch verify after `app-debugger`. Added `'verify_red'` to `CYCLE_ORDER`
  (advances to `'implement'`) for TDD support.
- **Async-discipline false-positives on meta-discussion** (two iterations from real fires):
  - `stripCitations()` removes fenced code blocks, inline code spans, double-quoted
    strings before matching; single-quoted strings are stripped only when both quotes sit
    on word/sentence boundaries (preserving contractions like `don't`, `I'll`, `it's`).
  - `META_MARKERS` skips matches preceded within ~80 chars by `something like` /
    `for example` / `phrases like` / `the phrase` / `e.g.` / etc.
  - `readLastAssistantText` enforces a strict **turn boundary** — only scans assistant
    text produced AFTER the most recent user message, so earlier turns and hook-injected
    BLOCK_REASON content (user-side) can no longer leak into the scan.
  - `SELF_DOC_MARKERS` bypasses the entire match check when the text contains
    `[ASYNC-DISCIPLINE GUARD`, `async-discipline.md`, `async-discipline.js`, or the term
    `fire-and-forget` — self-evident meta-discussion.
- **`/init-project` no longer false-positives "existing installation" on a bare `.claude/`
  directory.** Detection now requires an **ensemble fingerprint** (`.trd-state/` dir, or
  `.claude/rules/constitution.md`, or `.claude/settings.json` with an `"ensemble"` block,
  or one of our specialist agent files in `.claude/agents/`). If `.claude/` exists without
  fingerprint → treated as greenfield-with-existing-`.claude/`: scaffold around it, preserve
  user files, merge the `ensemble` block into any pre-existing `settings.json`.
- **Hooks no longer break silently when `git` is missing or the directory isn't a repo.**
  Old wrapper `bash -c 'cd "$(git rev-parse --show-toplevel)" && X'` failed silently when
  git errored. New wrapper tries `CLAUDE_PROJECT_DIR` → silenced `git rev-parse` → `pwd`
  fallback. Applied across both template and dogfood `settings.json` (all hook commands,
  both JSON-valid).
- **Permitter scaffold dropped its `lib/` files silently.** The scaffold read the symlink
  target as a relative path, then resolved `[[ -d lib_dir ]]` against the *target project*'s
  CWD instead of the plugin dir, so `matcher.js` / `allowlist-loader.js` /
  `command-parser.js` never landed. Now anchored to the symlink's directory via
  `cd && pwd`. BATS scaffold suite: **42/42** (was 41/42).
- **`validate-init`** had the wrong permitter path (`permitter.js` vs the actual
  `permitter/permitter.js`), so it always reported "Missing required hook: permitter.js"
  even on a correctly scaffolded project. Path corrected. `validate-init` also now checks
  for `.claude/rules/async-discipline.md`.
- **`verify-app` had invalid `color: magenta`** per the current subagent spec (allowed:
  red/blue/green/yellow/purple/orange/pink/cyan). Changed to `pink`.
- **`app-debugger` body referenced a non-existent skill `playwright-test`.** Corrected to
  `writing-playwright-tests`.

### Removed

- **`router-rules.json` plumbing** (vestigial after the slim router):
  - Commands: `generate-router-rules`, `generate-project-router-rules`.
  - JSON files: all `router-rules.json` copies under packages/templates/dogfood.
  - References across `init-project.md`, `update-project.md`, scaffold, BATS tests,
    rebase docs.
- **`SessionEnd` hook block** (`learning.sh` + `save-remote-logs.js`) from both template
  and dogfood `settings.json`. Capture moved to explicit `/update-project`.

### Follow-ups (tracked, separate PRs)

- **#12** — repair hook jest harness (`mock-fs@5.2.0` incompatible with Node 25). New
  hook behavior verified via real-fs sandboxes pending jest harness repair.
- Scheduled autonomous PM/architect runs via `--agent` + `/schedule`.
- `memory: project` flag decision on `code-reviewer`, `app-debugger`, `technical-architect`.

---

## [3.2.0] - 2026-02-23

### Added

- **Agent Team commands** -- three new `/...-team` command variants using Claude Code's
  experimental Agent Teams for parallel multi-agent execution:

  - **`/create-prd-team`** (`packages/core/commands/create-prd-team.md`)
    Spawns parallel teammates (product-research, tech-feasibility, optional
    devils-advocate) for multi-perspective PRD analysis. Output structurally
    identical to `/create-prd`.

  - **`/create-trd-team`** (`packages/core/commands/create-trd-team.md`)
    Spawns domain-expert teammates (backend-arch, frontend-arch, quality-strategy,
    optional infra-perspective) who each propose tasks in their domain. Lead
    synthesizes into unified TRD with merged dependency graph and execution plan.

  - **`/implement-trd-team`** (`packages/core/commands/implement-trd-team.md`)
    Executes TRD work sessions in parallel -- one teammate per session within each
    phase. References `/implement-trd` templates (A.1-A.8), does not duplicate them.
    State files interoperable with sequential `/implement-trd`.

  Vendored copies in `.claude/commands/` for project runtime.

- **7 new skills** in `packages/skills/`:
  - `building-integrations` -- Third-party API integration patterns (webhooks,
    idempotency, retry with Polly, circuit breakers, HttpClientFactory)
  - `developing-with-dotnet` -- .NET 9 with Clean Architecture, MediatR CQRS,
    EF Core, minimal APIs (SKILL.md + REFERENCE.md)
  - `managing-azure-devops` -- Azure DevOps YAML pipelines, multi-stage deployments,
    template references, variable groups (SKILL.md + REFERENCE.md)
  - `playwright-automation` -- Production browser automation for RPA, web scraping,
    and workflow automation; distinct from E2E testing (SKILL.md + REFERENCE.md)
  - `using-azure-functions` -- Isolated worker model for .NET 8/9 with HTTP,
    Service Bus, Timer, and Durable Functions triggers (SKILL.md + REFERENCE.md)
  - `using-clerk` -- Clerk authentication with C# SDK, React integration,
    Svix webhook verification, organization multi-tenancy (SKILL.md)
  - `using-terraform-azure` -- Terraform with azurerm 4.x provider, Key Vault,
    Managed Identity, App Service, Azure Verified Modules (SKILL.md + REFERENCE.md)

- **Explicit skill invocation in delegation flow** -- skills declared in agent
  frontmatter are now actively injected into delegation prompts instead of
  relying on agents to independently discover them:

  - **`/create-trd`**: New `Skills` column in Master Task List phase tables,
    populated via dynamic discovery from target agent's frontmatter `skills:`
    list and each skill's description. New Section 4.1.2 "Skill Hints" with
    discovery instructions. Validation checklist updated.

  - **`/create-trd-team`**: `<skills>` element added to teammate task proposal
    XML contract. Teammate briefing includes skill discovery instructions.
    Synthesis preserves skill hints when merging tasks.

  - **`/implement-trd`**: Hardcoded keyword-to-skill table replaced with
    dynamic resolution (TRD Skills column > agent frontmatter fallback,
    intersected with agent's declared skills). New `<skills>` block with
    invocation instruction added to templates A.2 (IMPLEMENT), A.3 (VERIFY),
    A.6 (SIMPLIFY), A.7 (REVIEW). IMPLEMENT deliverables extended with
    SKILLS_USED and RULES_APPLIED reporting.

  - **`/implement-trd-team`**: `<skills>` element added to teammate task XML.
    Delegation instruction added to pass skills to subagents.

  Vendored copies in `.claude/commands/` updated.

- **`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` env var** added to project template
  (`packages/core/templates/claude-directory/settings.json`), project settings
  (`.claude/settings.json`), and global config (`~/.claude/settings.json`).

### Changed

- **Agent model assignments** -- all 12 agents now have explicit `model:` field:
  - **Opus**: product-manager, technical-architect, spec-planner, code-reviewer,
    code-simplifier, app-debugger
  - **Sonnet**: frontend-implementer, backend-implementer, mobile-implementer,
    verify-app, devops-engineer, cicd-specialist

- **Agent skill lists updated** -- new skills distributed to relevant agents:
  - `developing-with-dotnet` added to: backend-implementer, code-reviewer,
    code-simplifier, app-debugger
  - `using-azure-functions` added to: backend-implementer, devops-engineer,
    app-debugger, code-reviewer
  - `using-clerk` added to: frontend-implementer, backend-implementer,
    app-debugger, code-reviewer
  - `building-integrations` added to: backend-implementer, app-debugger,
    code-reviewer
  - `playwright-automation` added to: frontend-implementer, app-debugger,
    code-reviewer
  - `managing-azure-devops` added to: cicd-specialist, devops-engineer,
    code-reviewer
  - `using-terraform-azure` added to: devops-engineer, code-reviewer
  - Skill lists reformatted from inline to YAML list syntax for readability

- **Router injection templates** (`packages/router/lib/router-rules.json`)
  Added teammate routing hint to all 5 injection templates: "If spawning a
  teammate, use the most appropriate ensemble agent (subagent_type) for the task."

- **Plugin CLAUDE.md** (`packages/full/CLAUDE.md`)
  Added delegation guidance: "When delegating work -- whether via subagent or
  teammate -- always use the named agent matching the task domain."

- **`/init-project` command** -- support inline config for unattended initialization;
  expanded plugin-only commands (`init-project.md`, `rebase-project.md`).

- **`agent-validation.test.js`** -- updated to reflect new model field in agents.

## [3.1.0] - 2026-02-19

### Changed

- Consolidated `/implement-trd` with TaskTools integration for dependency chains
  and structural stage enforcement.
- Active cycle position advancement via `status.js` hook on SubagentStop.
- Context management: single-line result summaries, `/compact` recommendation
  at phase boundaries.
- State-write-before-delegate pattern for implement.json updates.
- SIMPLIFY template requires actual file reads and evidence.

### Added

- `resolve-project-root.js` lib for hooks that need project root resolution.
- `formatter.sh` hook for PostToolUse formatting.
- `save-remote-logs.js` improvements for session log capture.
- Verification level support in constitution.md (`unit-only`, `live-required`,
  `e2e-required`, `manual-required`).
- `[LIVE]` task marker for per-task verification level override.

## Prior Versions

See git log for history prior to changelog adoption.
