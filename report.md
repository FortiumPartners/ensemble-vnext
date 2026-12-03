# Metrics parity: Sunstone's Ensemble vs Ensemble vnext + Forge

**Date:** 2026-12-02. **Reference read:** `Sunstone-Partners/ensemble`, branch `main`, commit
`c9a147fedb5b1ec25a51e6e3b29930bc99f701ac` (merge of PR #450, 2026-11-17), a shallow read-only clone
outside this checkout. Citations to that repository are written `ss:<path>:<line>`, and citations to this
repository are written `vn:<path>:<line>`. **Licence:** Apache-2.0 with a NOTICE file (`ss:LICENSE`, `ss:NOTICE`). We
may copy its code or definitions if we keep the licence text and the Sunstone Partners attribution.
Licensing blocks nothing below.

---

## The answer

**Yes. We can collect and report every metric Sunstone's Ensemble actually ships, and Claude Code puts
no metric out of reach.** About a fifth of them we already have in the same or a stronger form:
- token totals
- agent timing from the subagent start/stop log
- verification and audit counts
- CI wall time
- feature and stage timing through Forge

Most of the rest are **could build**. They are small, deterministic Node scripts over data we already
hold or can fetch with `gh`. For the larger part, the work is copying a definition, not inventing one.
**What we cannot do is reproduce some metrics *in the same way*.** Their method depends on tooling we do
not run:
1. **The Pi-runtime figures.** These are the eval cost read from Pi's own `usage.cost.total`, and a
   command duration ended by the model calling a "command complete" tool. Pi is a second agent runtime
   Sunstone supports and we do not.
2. **The per-agent job statistics read from the "omp" harness's job status.** These are requests, cost
   in USD, context tokens and the model that ran, read from `proc://<id>`. Claude Code has no
   job-status endpoint. We can derive the same numbers from Claude Code's own session files, and for
   tokens, duration and effort they are better: measured, not self-reported. Cost would be computed
   from a price table, never read off the vendor.
3. **The metrics built on the "beads" issue tracker.** These are the estimate-vs-actual ratio, the
   coverage % kept as tracker comments, and bead counts by status. We track work in TRDs and
   `implement.json`, not beads, so these become "defined differently". There is one real gap: our task
   timestamps are stamped per phase, not per task, so a per-task actual duration needs a small fix first.
4. **Their committed historical baselines.** These are a 169-PR review cohort and a wall-time baseline
   taken by hand from a maintainer's local omp session files. They describe their repository and their
   machine. We can compute our own baselines by the same rules, but not theirs.

No Sunstone metric goes to a hosted service. There is no OpenTelemetry, Sentry, PostHog or metrics
backend (`ss:docs/guides/pr-review-metrics.md:5-6`: "No dashboard, no scheduler, no new dependency").
So no item is blocked by a service we lack.

A caution on what "parity" buys. **Much of Sunstone's metric code runs only when a maintainer runs it
by hand.** That covers the PR cohort metrics, the 5x speed-up grading, the reviewer eval score and the
recall guard; no command, skill or CI workflow calls them (inventory B, part A). Their two richest
sources of figures are written by the model:
- **Span tracing:** the model decides where each span starts and ends.
- **Per-agent stats:** the dispatching model passes them in. Their own docs say most of these come back
  null, and that effort and model are "what you asked for, not what ran"
  (`ss:packages/development/skills/pr-review-cycle/reference/review-run.md:246,255-256`).

Matching the *definitions* is cheap. Copying the *capture method* would in several places be a step
down from what Claude Code already exposes to us.

---

## What each side has (one paragraph each)

**Sunstone's Ensemble** measures six areas, about 100 metric entries in total:
- **Usage telemetry.** An opt-in plugin, off by default, counts uses of each command, skill and agent
  type to `.ensemble/telemetry/usage.jsonl` and ranks them with `ensemble-stats`.
- **Run tracing.** Spans are written to `.ensemble/state/toolchain/trace-<run>.jsonl`. A summary gives
  wall time split by phase, human wait vs machine time, the critical path and the slowest subagent per
  round.
- **PR review.** Per-review timing and the review runner's own `final.json` metrics; a review wall-time
  cohort graded against a 5x target; and cohort review-process metrics over merged PRs: human
  approvals, wait on human, rounds to pass, reverts, incidents.
- **Requirement tracking.** Checklist completion %, requirement satisfied/pending counts, a
  traceability verdict report, and the gap count from the completion check.
- **The eval framework** (`evals/`). Per run: outcome, cost in USD, duration, turns and an optional
  judge score. Per skill: pass rate with the skill loaded and without, k-of-n reliability, uplift,
  committed baselines with a regression check, and a coverage list of skills with evals.
- **Development-loop scores.** Model-scored PRD and TRD readiness on 1–5; complexity on 1–10;
  estimate-vs-actual in `/ensemble:retro`; a local CI gate with queue wait and local-vs-hosted speed.

**We have** two things. **Ensemble vnext** has:
- three operator scripts:
  - `token-usage.js`: tokens by project, model or day, read from session files
  - `run-profile.js`: agent count, wall time, orchestrator overhead and parallelism, read from the
    subagent start/stop log
  - `hook-verdict-rate.js`: how often the Stop discipline judge blocks
- per-feature run records on `refs/ensemble/records/<slug>`:
  - task status and retries
  - review finding counts per phase
  - verification runs, criteria proven vs the 50% coverage floor
  - audit round tallies
  - a findings ledger
  - test-suite durations
  - ship steps and CI wall time
  - flaky-CI counts
- an eval framework: check pass counts, rubric scores 1–5 with a Welch t-test, and session duration

**Forge** reports per feature, per stage (`forge_feature_metrics`): wall, working and waiting
milliseconds, and tokens split into input, output, cache-read and cache-write, including background
agents. It also reports product ship flow (`forge_product_ship_flow`). Live on this product today, over 30
days: 66 features completed, ship wall-clock median 12.7 min and p90 34.5 min, working median 23.1
min, and 1 escalation, which waited 0.6 min.

---

## Metric-by-metric table

Classes: **HAVE**, same definition. **DIFF**, we have it but defined differently, with the difference
named. **BUILD**, could build: rough effort is S (under a day), M (1–3 days) or L (a week or more), and
where it would live. **CANNOT**, cannot do it the same way, for the reason given. **N/A**, not a live
metric in Sunstone (proposed, removed or test-only).

"Ours" names the closest thing we have.

### 1. Usage telemetry — `ss:packages/telemetry/`

| Sunstone metric (unit) | Definition and capture (citation) | Ours | Class |
|---|---|---|---|
| Command invocations (count) | Each typed `/name` prompt; UserPromptSubmit hook appends `{ts,session_id,kind,name}` to `.ensemble/telemetry/usage.jsonl`, opt-in (`ss:packages/telemetry/hooks/record.js:26-31,66-77`) | `router.py` writes one per-session state file, overwritten each run (`vn:.trd-state/_command-runs/`) — no history | **BUILD S**: an append-only line in `router.py`'s existing slash-command branch, to `.trd-state/_usage.jsonl` |
| Skill invocations (count) | PostToolUse matcher `Skill`, name from `tool_input.skill` (`record.js:34-37`; `hooks/hooks.json:14-25`) | none | **BUILD S**: a PostToolUse `Skill` hook in `packages/core/hooks/`, same file |
| Subagent dispatches by type (count) | PostToolUse `Task\|Agent`, `subagent_type` (`record.js:38-41`) | dispatch ledger has one start/stop row per subagent with `agent_type` (`vn:.claude/hooks/dispatch-ledger.js:78-95`); `run-profile.js` counts by type | **DIFF**: ours counts every subagent (also untyped and Workflow ones, labelled `workflow-subagent`) and adds duration; theirs counts completed typed calls only. Ours is gitignored and rotates at 1 MB, so no long-run history |
| Ranking report (`ensemble-stats`, all-time, per kind) | `ss:packages/telemetry/bin/ensemble-stats.js:35-58,124-138` | none | **BUILD S**: `packages/core/scripts/usage-stats.js` |
| Zero-use components (list) | Repo inventory minus used names (`ensemble-stats.js:86-122`) | `packages/skills/framework-skills.txt` is our skill inventory | **BUILD S**: same script, `--inventory` over `framework-skills.txt`, `.claude/commands`, `.claude/agents` |

### 2. Command lifecycle — `ss:packages/lifecycle-claude/`, `ss:packages/agent-core/src/lifecycle-hooks/`

| Sunstone metric | Definition | Ours | Class |
|---|---|---|---|
| Command run duration (ms) | Prompt submit → **first Stop** in Claude Code, so one turn, not the whole command (`ss:packages/lifecycle-claude/src/main.ts:137,188`; admitted at `ss:docs/guides/command-lifecycle-hooks.md:440`). Not stored; piped to user-configured handlers only | `router.py` stamps the start (`ts`) and `notify-complete.sh` fires on the real COMMAND COMPLETE/STUCK | **BUILD S, and better**: write `{command, started, ended, status}` at `notify-complete.sh`. Ours ends at true completion; theirs cannot in Claude Code |
| Command run outcome (succeeded/failed/cancelled) | Stop = succeeded even when waiting on the user (`main.ts:211-215`) | COMPLETE vs STUCK banner state (`notify-complete.sh`) | **DIFF**: ours is `complete`/`stuck` at the true end; no `cancelled` (we could add it from SessionEnd) |
| Command duration in Pi, ended by the model's `ensemble_command_complete` tool | `ss:packages/agent-core/src/lifecycle-hooks/run-tracker.ts:91-106,146-167` | — | **CANNOT (Pi only)**: see C1 |
| Handler duration / status (ms; enum) | Per user-defined handler (`shell-runner.ts:211,225-238,285-299`) | `NOTIFY_ON_COMPLETE` runs one user command, unmeasured | **BUILD S**, low value: time the `notify-complete.sh` dispatch |

### 3. Workflow run records — `ss:packages/agent-core/src/new-feature/`, `fix-issue/`

| Sunstone metric | Definition | Ours | Class |
|---|---|---|---|
| new-feature / fix-issue run record (state, stage, `createdAt`/`updatedAt`, `revision`) | `.ensemble/new-feature/<id>.json`, never deleted (`ss:packages/agent-core/src/new-feature/types.ts:54-74`, `run-index.ts:246-274,426-454`) | `implement.json` + run records on `refs/ensemble/records/<slug>`, one commit per command run (`vn:.claude/lib/record-ref.js:3-50`) | **HAVE**, stronger: ours is versioned on a git ref, reaches origin and Forge. No `revision` counter, but the ref's commit count is the same thing |

### 4. Span tracing — `ss:packages/development/lib/run-trace.js`

| Sunstone metric | Definition | Ours | Class |
|---|---|---|---|
| Span duration (ms) | Monotonic delta; model calls `toolchain-cli trace start/end` per the `pr-merge-trace` skill (`run-trace.js:20-26,335-349`; `toolchain-cli.js:1115-1205`) | dispatch ledger start/stop per subagent — automatic, but agents only | **DIFF**: ours times subagents automatically from hooks; theirs times any span the model chooses to open. Phase spans: **BUILD M**, a `record-span` call in `implement-phase.js` and the command prompts, file under `.trd-state/<feature>/trace.jsonl` (on the ref, unlike the ledger) |
| Run wall time + exact phase partition + unaccounted (ms, %) | Sweep-line so phases + unaccounted = wall (`run-trace.js:33-43,375-443`) | `run-profile.js`: `wallMs`, `busyMs`, `idleMs` (`vn:packages/core/scripts/run-profile.js:152-185`); Forge: per-stage wall/working/waiting | **DIFF**: Forge's stage split is the coarse equivalent (stage = command); within-command phase split needs the span work above |
| Human wait vs machine time (ms) | Union of `human-wait` spans the model wraps around each user prompt (`run-trace.js:45-46,457-474`) | Forge `waiting_ms` = wall − working, per stage | **DIFF**: Forge's waiting includes all idle time, not only waiting for a person. A pure human-wait figure: **BUILD S** from `AskUserQuestion` tool timings in the session file |
| Inclusive per-name totals, critical path, top 5 spans, slowest subagent per round | `run-trace.js:445-537` | `run-profile.js`: `byType`, `longest` | **BUILD S** once spans exist (copy the algorithm) |
| Trace health (unfinished, orphan, clock anomalies) | `run-trace.js:555-558` | `dispatch-ledger.js --open` lists unfinished agents | **DIFF / BUILD S** |

### 5. PR review — `ss:packages/development/lib/pr-review-*.js`

Our review happens in `/implement-trd` (one `/code-review` over the branch) and in `/ship-build`
(`collect-findings`/`fix-findings`). There is no review *runner* with its own trace. Their per-review timing
therefore maps onto our subagent start/stop log plus the run records.

| Sunstone metric | Definition | Ours | Class |
|---|---|---|---|
| Review wall, agents active, orchestrator-only time and %, time before first dispatch (ms) | From the runner's own spans; agents end at last message (`ss:.../pr-review-timing.js:34-40,845-940`) | `run-profile.js` gives wall, busy, idle for any run | **DIFF**: ours ends an agent at SubagentStop (theirs at its last message, removing an idle tail of up to 7 min). `--feature` and a time window select the review. **BUILD S** to add "time before first dispatch" and a last-message end from the subagent session file |
| Critical path per round (reviewer→verifier→verdict, ms) | `pr-review-timing.js:549-612` | none | **BUILD M**: only meaningful if our review keeps a round structure; it does for `/ship-build` repeat loops (`shipped.json results[]`) |
| Per-stage table, agents by role | `pr-review-timing.js:615-633,873-893` | `run-profile.js byType` | **HAVE** (by agent type) |
| Host load (1-min load average min/mean/max) | Optional 30 s `os.loadavg()` sampler (`pr-review-load.js:57-62,150`) | none | **BUILD S**: a sampler started beside the phase workflow; low value |
| Agent stats: tool calls, turns, effort, model, retries, 429s (count/name) | **Model self-report** in the `collect` payload (`pr-review-run-support.js:651-730`); mostly null on their harness | Claude Code writes, per subagent, a session file (`<session>/subagents/*.jsonl`; path on the ledger's stop row, `vn:dispatch-ledger.js:142`) whose assistant messages carry `usage` and the effort that ran (`"effort":"medium"` observed), and the Agent tool result carries `totalTokens`, `toolUses`, `durationMs` (observed in local session files, 2026-12-02) | **BUILD M, and better**: measured, not self-reported. Retries/429s only partly: API error messages appear in session files (`isApiErrorMessage`) but no retry counter |
| Runner metrics in `final.json`: wallMs, runnerCalls/Ms, dispatchRounds, agentsDispatched, agentsByRole, orchestratorTurns.atLeast, agentActiveMs, orchestratorOnlyMs | `ss:pr-review-run-support.js:618-649`, written at `pr-review-run.js:2000-2012` on every run | `run-profile.js` covers all but runner calls/turns; not written automatically | **BUILD S**: run `run-profile.js --json` at feature close and write `profile.json` into the state folder (goes on the ref). Turns: exact from the session file, where theirs is a lower bound |
| Review wall time per tier and round: median, p75 (min) | `pr-review-walltime.js:297-355` | none; Forge ship-flow gives median/p90 of ship time per product | **BUILD M** in `packages/core/scripts/review-walltime.js`; needs a "tier" (our `/plan` weight or TRD size could serve) |
| Speed-up factor vs baseline, graded at 5x; `fiveX.claim` | `pr-review-walltime.js:497-527,568-713` | none | **BUILD S** after the above (copy the grading rules); their baseline numbers are theirs, see C4 |
| Sizing constants (minutes per file, minimum agent deadline 22 min, verifier 8 min) | Fitted from observed runs, hard-coded (`pr-review-sizing.js:107-244`) | none (we have no review deadlines) | **N/A** to us unless we adopt deadlines; then **BUILD M** from our ledger |
| Review plan "cost gate" (reviewers, verifiers, slices, time bound; no dollars) | Prompt-only table (`ss:.../cost-gate-and-concurrency.md:13-36`) | none | **BUILD S** if wanted; not a measurement |

### 6. PR cohort review-process metrics — `ss:packages/development/lib/pr-review-metrics.js` (run by hand)

All of these read GitHub data fetched with `gh pr view` and computed by `pr-review-cli metrics`
(`ss:pr-review-metrics.js:233-318`). The one committed result covers 169 PRs from 2026-07-03 to 2026-10-24.

| Sunstone metric | Ours | Class |
|---|---|---|
| Human approvals per PR (median, p95) | none | **BUILD S** (copy; `gh` is authorised here) |
| Human comments (total, median/p95 per PR) | none | **BUILD S** |
| Wait on human (hours, median/p95; no-response PRs excluded) | none; `ship-review.js` matches a review but stores no latency (`vn:.claude/lib/ship-review.js` header) | **BUILD S** |
| Rounds to pass (median/p95/mean/max) and share needing 5+ | `shipped.json` `results[]` holds each repeat pass of `fix-findings` | **DIFF/BUILD S**: ours can count fix passes per feature from `shipped.json`; the GitHub-derived figure is a copy |
| Noise rate (findings answered wrong/intentional/unimportant ÷ presented) | `discovered.jsonl` findings + resolutions (237 findings, 59 resolutions across 44 local refs) | **BUILD M**: needs a "response" class on each resolution row |
| Reverts, incidents (guardrail inputs) | none | **BUILD S** (`git log`, `gh issue list --label incident`) |
| Per-tier breakdown; cohort size/span; target reductions 30/50/30% and guardrail | none | **BUILD S** (copy `compareCohorts`) |
| Open-to-merge median/p75, first-review latency, review wait (hours; jq recipes, `ss:docs/guides/pr-review-cycle-time-pilot.md:116-274`) | Forge ship flow: ship wall median 12.7 min, p90 34.5 min (30 days) | **DIFF**: Forge measures our ship stage (feature start of ship → merge), not PR open → merge; first-review latency **BUILD S** |

### 7. Requirements and completion — `ss:packages/development/lib/trd-cli.js`, `trd-checks.js`

| Sunstone metric | Ours | Class |
|---|---|---|
| TRD checklist completion (done/total, % overall and per phase) — `trd-checks.js:438-472,520` | `implement.json` task status counts per phase | **HAVE** (counts are derivable; no printed % — **BUILD S** in a status script) |
| Requirement satisfaction counts SATISFIED/IN_PROGRESS/PENDING/NOT_PLANNED — `trd-checks.js:478-517` | `audit-index.json` requirements with `served_by[]`; audit-build traceability | **DIFF**: ours is the audit's verdict (served by a task and proven by a test), not a tracker-comment rule |
| Traceability chain verdicts + report `docs/req-traceability/*.md` — `trd-cli.js:1464-1537` | `/audit-build` report `audit-build-report.md` with traceability as the headline check | **HAVE**, different location (`.trd-state/<feature>/`, on the ref, published as an artifact) |
| Completion gap count + report `docs/reports/*-completion-*.md` | `audit-rounds.jsonl` `{defects, testGaps, uncovered, deferred}` per round | **HAVE**, different location |
| Phase coverage % (unit / integration) and gate result — model reports it, stored as a tracker comment and in the checkpoint commit message (`ss:.../phase-3-quality-gate.md:15-25`) | the phase gate asks `verify-app` for coverage % (`vn:.claude/commands/implement-trd.md:1251-1252`) but **nothing stores it** | **BUILD S**: write it into the checkpoint via `checkpoint()` in `implement-state.js` |
| Phase tests passed/total | `test-battery.json` per suite: status, `durationSeconds`, failures, base-branch failures (`vn:.claude/lib/test-baseline.js:6-14`) | **HAVE** (plus suite duration, which they lack) |
| Build-wave summary (tracks dispatched/succeeded/failed, `elapsed_seconds` model-written, stdout only) | phase workflow results in `implement.json` | **DIFF**: ours persisted; no model-written elapsed figure |
| Bead counts, completion %, staleness days, workstream ready/blocked — `trd-cli.js:919-1106`, `workstream-status.js:19-76` | `implement.json` per feature; Forge workplan status | **DIFF**: no beads; equivalent counts from task status. Staleness: **BUILD S** |

### 8. Scores and retros

| Sunstone metric | Ours | Class |
|---|---|---|
| PRD readiness score 1–5 (model, frontmatter, gates the build) — `ss:.../phase-5-adversarial-review-and-readiness-gate.md:28-42` | `/audit-prd` verdict and findings | **DIFF**: we audit and fix rather than score. **BUILD S** if a number is wanted (model-written either way) |
| TRD design readiness score 1–5 | `/audit-trd` | **DIFF** as above |
| Complexity score 1–10 and route (regex heuristics) — `ss:lib/complexity-analyzer.js:483-502` | `/plan` weight classification (`plan-weight.js`) | **DIFF**: ours sizes into trivial/small/medium, not a 1–10 score |
| Estimate vs actual ratio (median, p90): `(Nh)` in a bead title vs bead created→closed — `ss:lib/estimate-actual.js:17-75` | none; our TRDs carry no hour estimates and per-task timestamps are per-phase | **BUILD M**: needs (a) true per-task start/end in `implement-phase.js`, (b) an estimate field in TRD tasks. Forge per-stage wall time already gives actual feature durations |
| PRD success-metric status met/not met/unmeasured (model, in `docs/retros/`) | none | **BUILD M**: a retro step reading the PRD's success metrics; model-judged on both sides |
| What shipped, incidents (lists) | Forge feature timeline; `closed.json`, `shipped.json` | **DIFF**: per feature, not per release; **BUILD S** for a per-release roll-up |
| API smoke results for the user's app | verification exercise records | **N/A**: it measures the product under test, not the framework |

### 9. Local CI gate — `ss:packages/development/lib/local-ci-*.js`

| Sunstone metric | Ours | Class |
|---|---|---|
| Gate queue wait (ms, per-home lock) | none (no local CI gate) | **BUILD only with the gate**; not worth it alone |
| Local gate pass per Node version → GitHub commit status | CI runs on GitHub; `wait-ci` reads it | **DIFF**: we use hosted CI; no local gate |
| Local vs hosted speed (one manual run: local cold 334 s, warm 304 s, hosted 185 s) | `ci-time.js`: CI wall seconds, job count, three slowest jobs vs a 10-min budget (`vn:.claude/lib/ci-time.js:29-80`) | **HAVE** for hosted CI; local side N/A |
| PR cycle-time baseline (open-to-merge median 105.9 min, CI wait median 2.6 min; 30 PRs) | Forge ship flow (median 12.7 min) | **DIFF**: see section 6 |
| Side-effect ledger (`ledger-<run>.jsonl`) | `custody.json` head moves; `shipped.json` step results | **DIFF**: an audit trail on both sides, not a metric |

### 10. Eval framework — `ss:evals/`

| Sunstone metric | Definition | Ours (`vn:test/evals/framework/`) | Class |
|---|---|---|---|
| Run outcome pass/fail/timed_out/incomplete | All deterministic graders pass (`ss:evals/lib/results.js:18-30,252-285`) | binary checks per spec, pass counts per variant (`aggregate.js:346-387`) | **HAVE** (no `incomplete` class for provider errors — **BUILD S**) |
| Run cost (USD), `costEstimated` | `total_cost_usd` from the final line of `claude -p --output-format stream-json` (`ss:evals/lib/runners/claude.js:54-70`) | **none**; our eval has no tokens or cost | **BUILD S**: same flag, same field, in `run-eval.js`. Identical method; Claude Code exposes it |
| Run cost in Pi (`usage.cost.total`) | `ss:evals/lib/runners/pi.js:180-210` | — | **CANNOT (Pi only)**: C1 |
| Duration (ms, harness clock) | `ss:evals/run.js:140,216` | session duration from `metadata.json` (`aggregate.js:328-340`) | **HAVE** |
| Turns | `num_turns` | none | **BUILD S** (same field) |
| Skill invoked (bool) | `Skill` tool_use in the stream (`arms.js:67-71`) | `verify-components.sh` regex over the session log (`:26-29`) | **HAVE**, different method |
| Judge score | 0..1, any judge ≠ model under test, last 8000 chars (`judge.js:37-93`) | 1–5 rubric ± 0.25 on Opus 4.5 (`vn:test/evals/framework/judge.js:49`) | **DIFF**: scale and input differ |
| Pass rate per arm; with-skill vs baseline | `arms.js:130-169` | per variant; baseline / framework / full-workflow | **HAVE** (3 variants vs their 2 arms) |
| Reliability k of n (default 4 of 5) | `exec.js:257-301` | none | **BUILD S** |
| Uplift = with-skill rate − baseline rate | `arms.js:118-121` | Welch t-test between variants on rubric scores (`aggregate.js:137-204`) | **DIFF**: ours is a significance test on scores, theirs a pass-rate difference; adding uplift is **S** |
| Suite totals, `totalCostUsd`, `peakCommittedUsd`, spend cap $50 | `run.js:717-745`, `limits.json` | none | **BUILD S** after cost |
| Committed baselines + regression check (exit 1) | `results.js:379-408,551-571` | baseline comparison of means in the report (`aggregate.js:742-760`), not committed | **BUILD S** |
| Skill eval coverage evaluated/exempt/missing | `ss:evals/lib/coverage.js:116-150` | none | **BUILD S** over `framework-skills.txt` |

### 11. Not live in Sunstone (no parity needed)

| Item | State |
|---|---|
| Foreman operator dashboard (`ss:docs/PRD/PRD-2026-019-operator-dashboard.md`) | Draft PRD for a different product, Foreman; no code. **N/A** |
| Migration dashboard (`ss:docs/MIGRATION_DASHBOARD.md`) | Hand-written, frozen Dec 2025. **N/A** |
| `ensemble-metrics` package and its `METRICS_API_URL` service | Removed (`ss:CHANGELOG.md:272`); env vars survive only in stale docs (`ss:docs/guides/environment-variables.md:15-17`). **N/A** |
| Model usage/cost log with a price map | Removed at core 5.0.0 (`ss:packages/core/CHANGELOG.md:45`). **N/A**, but note it is the precedent for a price table (B3 below) |
| Permitter latency P50 < 30 ms / P99 < 100 ms | Jest assertions only. **N/A** |

### Things we have that Sunstone does not (for completeness)

The comparison runs both ways, so these are listed too:
- **Tokens per stage and per feature** (Forge), and tokens by project, model and day (`token-usage.js`).
  Sunstone ships no token metric at all.
- **Working vs waiting time per stage** and **ship-flow median/p90 with escalations by cause** (Forge).
- **Verification criteria proven vs a coverage floor**, must-pass proven, and fix rounds.
- **Flaky-CI counts across features**, CI wall time against a budget, and test-suite durations
  against the base branch.
- **Precision/recall, latency and USD per call for the Stop discipline judge**
  (`vn:test/discipline-corpus/replay/`).

---

## The "cannot do" items, with evidence

### C1. Metrics that exist only on the Pi runtime

**What:** two metrics. The first is eval cost on Pi, the sum of each assistant message's
`usage.cost.total` (`ss:evals/lib/runners/pi.js:180-210`). The second is a command's duration ended by
the model calling the `ensemble_command_complete` tool (`ss:packages/agent-core/src/lifecycle-hooks/run-tracker.ts:91-106`;
`ss:packages/pi-extension/src/lifecycle/adapter.ts`). Pi also displays each lifecycle handler's time
(`adapter.ts:495,521-535`).
**Why we cannot:** Pi is a separate agent runtime, and Ensemble vnext targets Claude Code only
(`vn:.claude/rules/stack.md`, "Primary Platform"). Sunstone's own guide says Claude Code has no
command-finished signal and no such tool (`ss:docs/guides/command-lifecycle-hooks.md:440`).
**What we do instead:** on Claude Code, our COMMAND COMPLETE/STUCK banner and `notify-complete.sh`
already mark the true end of a command. A command-duration log built on it (build item 2) gives the
figure the Pi path gives, and more accurately than Sunstone's own Claude Code path, which stops at the
first turn.

### C2. Per-agent job statistics read from the omp harness (`proc://<id>`)

**What:** per agent, the request count, cost in USD, context tokens, context window, the model that
ran, the thinking level and final status. A measurement script reads these from the omp harness's
job record (`ss:docs/guides/review-speedup-v26-2026-11-11/tools/v26-lib.js.txt:105-122,268-283`).
That script is committed only as `.js.txt` evidence, not shipped code. omp is the coding harness
Sunstone's maintainers ran the review campaigns on (their committed wall-time baseline was measured
from `~/.omp/agent/sessions/.../*.jsonl`, `ss:docs/guides/pr-review-walltime.md:129-184`).
**Why we cannot do it the same way:** Claude Code has no job-status endpoint for a subagent, and it
reports a USD figure only for a whole `claude -p` run (`total_cost_usd`), not per subagent.
**What we can do instead (build item 3):**
- Claude Code writes each subagent's session file (`<session>/subagents/agent-*.jsonl`), and our
  subagent start/stop log already records its path at stop (`vn:.claude/hooks/dispatch-ledger.js:142`).
- From that file we get per-agent tokens (all four classes), API message count (= requests), model
  per message, and the effort that actually ran. `"effort":"medium"` was observed on messages in local
  session files today.
- The Agent tool result carries `totalTokens`, `toolUses` and `durationMs`.
- This is **more** than Sunstone captures in shipped code. **The one thing that stays different is
  USD:** it would be tokens × a price table we maintain, labelled an estimate. That is the approach
  Sunstone itself shipped and then removed (`ss:packages/core/CHANGELOG.md:45`).
- `token-usage.js` deliberately refuses to price (`vn:packages/core/scripts/token-usage.js:26-28`).
  Pricing per agent would reverse that decision, so it is the owner's call.

### C3. Metrics tied to the "beads" issue tracker

**What:**
- **Estimate vs actual.** The `(Nh)` estimate in a bead's title against the bead's created → closed
  wall clock (`ss:packages/development/lib/estimate-actual.js:17-75`).
- **Coverage % as a tracker comment.** Unit and integration coverage stored on the story bead
  (`ss:.../ensemble-beads-build/references/phase-3-quality-gate.md:23`).
- **Bead counts.** By status, plus readiness/blocked and staleness (`ss:lib/trd-cli.js:919-1106`,
  `ss:lib/workstream-status.js`).

**Why not the same way:** we do not use beads (the `br` tracker). Work lives in TRDs, `implement.json`
and Forge workplans. These are a different capture method, not something the platform denies, so
each has a "defined differently" twin in the table above.

**The real gap:** our per-task timestamps are written per phase (every task in a phase shares one
`started_at`/`completed_at`; inventory D1). So "actual duration per task" is not available until the
phase workflow stamps each task itself (build item 6).

### C4. Their committed historical baselines

**What:**
- **Review cohort baseline:** 169 merged PRs (`ss:docs/guides/review-baseline-2026-10-27.json`).
- **Wall-time baseline:** 6 runs, taken by hand from omp session files
  (`ss:docs/guides/review-walltime-baseline-2026-11-07.json`).
- **Local CI measurement:** one run (`ss:skills/local-ci-gate/MEASUREMENT.md`).
- **PR cycle-time baseline:** 30 PRs (`ss:skills/local-ci-gate/BASELINE.md`).

**Why not:** these measure their repository, their reviewers and their machine. Even their own CI
cannot re-read the session files behind the wall-time baseline. We can apply the same rules to our
history; for example, GitHub holds every merged PR of `FortiumPartners/ensemble-vnext`. But the
numbers will be ours, not a reproduction of theirs.

---

## Reporting parity (aggregation, breakdowns, format, location)

| Aspect | Sunstone | Us today | Gap |
|---|---|---|---|
| **Where results live** | Local, gitignored or uncommitted files under `.ensemble/` (`telemetry/usage.jsonl`, `state/toolchain/trace-*.jsonl`, `pr-review/*/final.json`); `evals/results/` gitignored; committed Markdown only for retros (`docs/retros/`), traceability (`docs/req-traceability/`), completion (`docs/reports/`) and campaign evidence (`docs/guides/review-speedup-*`) | Per-feature files under `.trd-state/<feature>/`, pushed to `refs/ensemble/records/<slug>` (reach origin and Forge, not the PR); reports published as private claude.ai artifacts; Forge holds stage metrics server-side | Our records travel and theirs do not. The one thing of ours that stays local is the subagent start/stop log (gitignored, excluded from the ref at `vn:.claude/lib/record-ref.js:284`) |
| **Output format** | JSON on stdout plus a text table per CLI; Markdown reports filled by the model from computed values (`ss:docs/guides/review-speedup-*/tools/build-report.js.txt`) | Text table or `--json` per script; Markdown reports; Forge JSON over MCP | Equivalent |
| **Aggregation** | Medians and p75 (type 7 or nearest-rank), p95, nearest-rank p90; minimum cohort sizes (20 PRs and 30 days; 3 PRs per stratum) below which a result is `unknown`, never pass/fail | Forge: median and p90 over features in a window; eval: mean/median/stddev and a Welch t-test; replay: median/p90 latency | No minimum-cohort rule anywhere on our side. **BUILD S**: a shared `stats.js` (median, p75, p90, p95, minimum-n → `unknown`) |
| **Breakdowns** | Per kind (command/skill/agent), per tier and round, per role, per arm, per stratum, per release | Per stage, per feature, per product (Forge); per project, model or day (tokens); per agent type (run-profile); per variant (eval) | Missing on our side: per tier/size, per release, per command name |
| **Time windows** | Telemetry: all-time only; cohorts: explicit date ranges; retro: tag to tag | Forge: last N days (≤ 90); `token-usage.js --days`; `run-profile.js --since` | Ours is better here |
| **Who runs it** | Mostly a maintainer by hand; automatic only for the review runner's `final.json`, the run trace when the model follows the skill, telemetry when opted in, and evals on demand | Forge automatic; run records automatic; scripts by hand | Similar. The build items below say which to make automatic |
| **External service** | None (GitHub via `gh` by hand; GitHub Actions for evals on manual trigger) | Forge (our own orchestrator); GitHub via `gh` | None needed |

---

## Recommended build list (by value)

The ordering weighs three things: value to the owner (does it answer a question we cannot answer
today?), the effort, and whether it closes a parity gap or only copies a hand-run tool. Effort is
S (under a day), M (1–3 days) or L (a week or more).

1. **Cost and turns in our eval framework (S).** `run-eval.js` should run `claude -p
   --output-format json` (or stream-json) and keep `total_cost_usd` and `num_turns` per session.
   `aggregate.js` should report them per variant, with a suite total and a spend cap. This is the
   same method and field Sunstone uses (`ss:evals/lib/runners/claude.js:54-70`). Today our eval
   cannot say what a variant costs.
2. **Command run log (S).** On every framework slash command, `router.py` appends
   `{ts, session, command}` and `notify-complete.sh` appends `{ts, session, command, status}` to
   `.trd-state/_usage.jsonl`; a PostToolUse `Skill` hook adds skill uses. A `usage-stats.js` then
   ranks by count, lists zero-use components from `framework-skills.txt` and gives median and p90
   command duration. This is parity with Sunstone's telemetry and lifecycle duration, and it is
   accurate to the command's true end, which theirs is not on Claude Code.
3. **Per-agent tokens, turns, tool calls, effort and duration from subagent session files (M).**
   - Extend `token-usage.js` to read `<session>/subagents/*.jsonl` (also closes open issue #180,
     which notes fan-out spend is understated).
   - Add `--by agent`, joining on the agent ids in the subagent start/stop log.
   - USD only if the owner reverses the "no pricing" decision (C2).
   - This exceeds Sunstone's self-reported agent stats.
4. **Write a run profile into every feature's records (S).** Call `run-profile.js --feature <f> --json`
   at feature close (audit pass, or `/close-feature`) and save `profile.json` in the state folder,
   so the figures reach the records ref and Forge. This puts the subagent timing on the ref without
   moving the gitignored log. It is our equivalent of Sunstone's per-run `final.json`.
5. **Store coverage % in the phase checkpoint (S).** `checkpoint()` in `implement-state.js` gains
   `coverage {unit, integration}` from the phase gate's return. It closes a gap against our own
   constitution, whose floors are unit ≥ 60% and integration ≥ 50%: those floors are currently never
   recorded.
6. **True per-task start and end in the phase workflow (S–M).** `implement-phase.js` stamps each
   task when its implementer starts and returns. This is a prerequisite for any estimate-vs-actual
   figure and for per-task timing.
7. **PR cohort metrics from GitHub (S–M).** Port `computeMetrics`/`compareCohorts`
   (`ss:pr-review-metrics.js:233-596`, Apache-2.0 with NOTICE) to
   `packages/core/scripts/pr-metrics.js`, fed by `gh pr list/view`. It covers human approvals,
   comments, wait on human, rounds to pass, reverts and incidents, with the 20-PR / 30-day minimums.
   Add first-review latency and open-to-merge, which Forge's ship flow does not cover because it
   starts at the ship stage.
8. **Shared statistics helper (S).** One `stats.js` with median, p75, p90, p95 and a minimum-n rule
   returning `unknown`, used by items 2, 3, 7 and 9, so every report aggregates the same way.
9. **Eval reliability, uplift, committed baselines and coverage (S each).** k-of-n reliability, a
   pass-rate uplift beside the existing t-test, `test/evals/baselines/` with a regression exit code,
   and an evaluated/exempt/missing list over `framework-skills.txt`.
10. **Phase spans and a trace summary (M).** A `record-span` helper called by `implement-phase.js`
    and the long commands, written to `.trd-state/<feature>/trace.jsonl` (on the ref), plus a port of
    `summarize` (`ss:run-trace.js:375-642`). It gives the within-command phase split, the critical
    path and human-wait time.
11. **Review wall time by size and round, with a speed-up grade (M).** Only worth doing if a review
    speed target is set; it needs items 4 and 10 first.
12. **Retro: release roll-up and PRD success-metric status (M).** A per-release roll-up of
    `closed.json`/`shipped.json`/Forge timelines, plus a model-judged pass over the PRD's success
    metrics.

**Not recommended:**
- **Host-load sampler:** low value.
- **Local CI gate and its queue/speed metrics:** we use hosted CI, and `ci-time.js` already measures it.
- **Sizing constants:** we set no review deadlines.
- **Model-written readiness scores:** our audits fix the document instead of scoring it.
- **Copying Sunstone's figures:** C4.

---

## Sources

The detailed inventories behind this report have file:line citations for every metric. Inventory A
covers telemetry, lifecycle, tracing, requirements and the CI gate. Inventory B covers PR review and
evals. A third covers vnext. They were working files in the session scratchpad, so the citations above
carry the evidence on their own. Forge figures come from `forge_product_ship_flow`, product
`c0a57f53-7f4c-4970-bcd0-b21365ca88fc`, 30 days, read 2026-12-02. Claude Code session-file fields were
checked against 29 local session files modified in the last 3 days.
