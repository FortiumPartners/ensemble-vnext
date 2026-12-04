# TRD: review-runs-in-sunstone-form

**Source PRD**: None — small change decided in session (workplan sunstone-metrics, feature F-9,
roadmap item 9 in `docs/plans/sunstone-metrics/roadmap.md`; owner rulings of 2026-12-02)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | With `ensemble.sunstoneMetrics` on, every end-of-run `/code-review` this framework runs (directly, or inside a `/ship-build` fix round's chained build) that has a measured end leaves exactly one `<project root>/.ensemble/pr-review/run/<runId>/final.json` in the form of Sunstone's writer (`pr-review-run.js:1973-2008` at commit c9a147fe): the light-mode top-level keys in Sunstone's order, 2-space indent, one trailing newline, file mode `0600`, directories `0700`, and a `metrics` block of Sunstone's keys, all integers except `agentsByRole` (object) and `orchestratorTurns` (`{atLeast, basis}`) | your instruction, 2026-12-03 (roadmap item 9 brief) | yes |
| O2 | With the setting on, every findings round of `/ship-build` (one pass of a `collect-findings` step, with the same pass's `fix-findings` step when one ran), read from `shipped.json`, leaves exactly one such `final.json` | your instruction, 2026-12-03 | yes |
| O3 | Every number in a `final.json` and every time in its review trace is computed by Sunstone's rules (`computeMetrics`, `pr-review-run-support.js:604-643`) from measured records — dispatch-ledger rows, `discovered.jsonl` rows, `shipped.json` runner-call times, subagent transcripts — under the mapping in Intended Change, with one stated deviation (a `/code-review`'s `wallMs`, which has no runner call to start from). A top-level key with no counterpart in our review is `null` and is named in that mapping; nothing is imitated | your instruction, 2026-12-03; owner rulings 2026-12-02 | yes |
| O4 | Each review run also leaves a review trace `<project root>/.ensemble/state/toolchain/trace-<runId>.jsonl` in Sunstone's review stage contract (`pr-review-timing.js:13-26`), and Sunstone's own `pr-review-timing.js` (vendored copy) run over it returns `ok: true` | your instruction, 2026-12-03 | yes |
| O5 | `packages/core/scripts/review-timing.js`, a port of Sunstone's `pr-review-timing.js` (`computeReviewTiming`, `formatReviewTiming`, `loadReviewTiming`, the CLI) with the read side of `pr-review-load.js` (Apache-2.0, attributed), prints for the same trace the same bytes as Sunstone's own module in both its `--json` and text forms | your instruction, 2026-12-03 | |
| O6 | With the setting absent, `false` or any value other than literal `true`, this feature writes nothing under `.ensemble/`: no `final.json`, no review trace, no `.ensemble/` directory. (`shipped.json`'s new `calls` log, TRD-003, is recorded whatever the setting, like the per-task times of roadmap item 1: it is a run record, not Sunstone output) | your instruction, 2026-12-03 | yes |

## Intended Change

**Before** (confirmed by reading and running on 2026-12-03): with the setting on, a command run's close
starts `run-trace-writer.js` detached (`packages/core/hooks/lib/command-log.js:237-253`), which writes
one command trace per run. Nothing writes a review run: no `.ensemble/pr-review/` path exists anywhere
in this repo, and there is no port of `pr-review-timing.js`. In the 16 end-of-run reviews this plan's
features recorded on 2026-12-03, every `/code-review` shows in the dispatch ledger as one forked agent
(`agent_type: general-purpose`, stop-row `label` `/code-review high --fix <base>...HEAD`), with no
other agent starting inside its window [ran]. `shipped.json` records each step result's end time
(`results[].at`) but not when a step started, and nothing records how long the sequencer's own calls
took [read].

**After:** the same detached writer also writes, per review found in the closed run, a `final.json`
and a review trace, by the mapping below.

### What counts as a review

| Review | Found by | One run per |
|---|---|---|
| End-of-run `/code-review` (`/implement-trd` §7.2, also when `/plan --implement` or `/verify-build` chains it) | a dispatch-ledger agent of the run's session, started inside the command run's window, whose **last** `stop` row's `label` begins `/code-review`. Any framework command run, `/ship-build` included (a `fix-findings` step's chained `/implement-trd --reconcile` runs its own end-of-run review inside the `/ship-build` run) | such agent |
| `/ship-build` findings round | in a `/ship-build` command run: the `shipped.json` record whose runner calls fall inside the run's window; a round is pass *p* of a `collect-findings` step plus the `fix-findings` step of the same repeat (or loop) body at pass *p*, when one ran | round |

### The window (`wallMs`)

- **Ship round:** Sunstone's rule unchanged: `endAt − min(calls[].startedAt)`, where the calls are the
  round's runner calls (below) and `endAt` is the last of them to end.
- **`/code-review`:** this protocol calls no runner, and Sunstone's rule gives 0 with no calls. The
  window is instead the review agent's own span: its ledger `start` row to its last `stop` row. This one
  deviation is stated in the TRD and in the writer's header. (Rejected: extending it to the row that
  records the result in `discovered.jsonl`, which would count the main session's delay in reading the
  result as orchestrator time.)

### The metrics block, key by key (Sunstone's order)

| Key | `/code-review` | Ship round |
|---|---|---|
| `wallMs` | the window above | Sunstone's rule over the round's runner calls |
| `runnerCalls` | `0`: the protocol calls no runner (a true count, not a stand-in) | the round's sequencer calls: each `next` that handed out the round's `collect-findings` or `fix-findings` step at pass *p*, and each `record` of it, as logged in `shipped.json` `calls` (new, TRD-003) |
| `dispatchRounds` | number of waves (below): `1` | number of waves |
| `agentsDispatched` | review agents: `1` | review agents (below) |
| `agentsByRole` | `{ "reviewer": 1 }` | keys in first-dispatch order: `verifier` for a `code-reviewer` agent that started inside the `collect-findings` step (it judges which findings are real and above the bar, as Sunstone's verifiers vote on candidates); `reviewer` for a `code-reviewer` agent that started inside the `fix-findings` step (it reads a diff for weakened tests). No `security` key: we have no security lane |
| `adjudicationCalls` | `0`: no runner call carries an orchestrator adjudication | `0`, same reason |
| `triageCalls` | absent (Sunstone writes it only in full mode; ours is no mode) | absent |
| `orchestratorTurns` | `{ atLeast: runnerCalls + dispatchRounds, basis: <Sunstone's ORCHESTRATOR_TURNS_BASIS sentence, word for word> }` | same |
| `runnerMs` | `0` | Σ `max(0, endedAt − startedAt)` over the round's runner calls |
| `agentActiveMs` | union of each review agent's `[ledger start, ledger stop]`; an agent with no stop ends at `endAt` (we have no deadline to use; Sunstone uses `min(deadlineAt, endAt)`) | same |
| `orchestratorOnlyMs` | `max(0, wallMs − runnerMs − agentActiveMs)`, Sunstone's clamped subtraction | same |

**Review agents and waves.** One rule for both kinds: an agent counts when its job includes reading
code to judge it; an agent whose job is only to change code does not. So the `/code-review` agent
counts as a `reviewer` even though `--fix` lets it apply what it finds (one agent, which we cannot
split). A ship round's review agents are the session's ledger agents with `agent_type: code-reviewer`
that started inside a round step's window (from the start of the `next` call that handed the step out
to the end of its `record` call). Other agents in a round — `app-debugger`, the implementers and
verifiers of a chained `/implement-trd --reconcile` — only change code: they are not counted, and
their time falls in `orchestratorOnlyMs` (named under Could Not Verify). A `/code-review` agent inside
a round is not counted in the round either: it is its own review run (above), and its time also falls
in the round's `orchestratorOnlyMs`. Ledger rows that stop with no `start` row (in the 2026-08-16
measurement, `/code-review`'s own child agents appeared only so) have no measured interval: they are
not counted, and each review run whose window holds such rows of the review agent's `prompt_id` gets a
`warnings` line naming how many. **Waves**, numbered from 1 per review run and, as Sunstone does, separately
for reviewers and for verifiers: agents of one role ordered by start; an agent joins the current wave
when it starts before every agent of that wave has stopped, otherwise it opens the next wave.

### Top-level keys (Sunstone's light-mode order)

| Key | Value |
|---|---|
| `ok` | `true` |
| `status` | `"DONE"`: written only for a review with a measured end; neither protocol has an adjudication step, so never `"ADJUDICATE"` |
| `runId` | ship round with a PR (`data.pr` of the record's `open-pr` result): `pr<N>-<first 12 of headSha>-<floor(W0/1000)>`, Sunstone's default. Otherwise `<slug>-<first 12 of headSha>-<floor(W0/1000)>`, the slug being the feature folder `current.json` names, else the command name; characters outside `[A-Za-z0-9_-]` become `-`, cut so the id matches `^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$`. With no `headSha` the middle part is dropped. `W0` is the window's start |
| `headSha` | `/code-review`: the 40-hex id in the `[review-pending] /code-review on <id>` row of the feature's `discovered.jsonl`, timed between the run's start and the agent's stop, nearest the agent's start (so two reviews in one run each get their own). Ship round: the round's `collect-findings` result `data.judgedHead`. Else `null` with a `warnings` line |
| `baseSha` | `/code-review`: the base recorded in the review's own `[review-pending] /code-review on <head> base <40 hex>` row (the full id of `git merge-base {branch_base} HEAD`, the commit the three-dot review diffs from, written at dispatch by `/implement-trd` §7.2). A row with no `base` (written before it was recorded, or under `--shipping` where `{branch_base}` is unset) falls back to the label's range base when the label holds a whole `<base>...HEAD` and the base is 7-40 hex, resolved to a full id with `git rev-parse --verify --quiet <base>^{commit}` (spawnSync, array args). Otherwise `null` with a `warnings` line: a branch name may have moved since, and a label cut short (it comes from the subagent's description, which Claude Code truncates with `…`; 11 of the 16 recorded labels are cut) is never resolved from its prefix. Ship round: `null` (`open-pr` records the base as a branch name) |
| `prState` | `null`: no record holds the PR's state at review time, and it is never inferred |
| `mode`, `tier`, `depth`, `gate`, `reviewStatus`, `ledger`, `carry`, `votes`, `security`, `coverage`, `notReviewed`, `approvals`, `protection`, `precheck`, `unavailable` | `null`: no counterpart. We select no light/full mode, assign no tier or depth, evaluate no merge gate inside the review, keep no finding ledger in Sunstone's shape (`discovered.jsonl` rows carry no verification tally), take no votes, run no security lane, measure no slice coverage, and read no approvals, branch protection or precheck |
| `reReview`, `triage` | absent, as in Sunstone's light mode (they appear only in full mode) |
| `warnings` | array of strings: what the writer could not measure for this review (a missing pending row, an agent with no stop row, a base that is a branch name) |
| `reducedReview` | `null` (Sunstone's value when nothing was reduced; we never reduce a review) |
| `statePath` | `null`: we write no `pr-<N>.json` state report |
| `metrics` | the block above |
| `adjudicate`, `adjudicatedBy`, `adjudications`, `rereadResults`, `restated` | absent, as Sunstone omits them when they do not apply |

### The review trace

`trace-<runId>.jsonl` beside the command traces, same line form, every span's `parent_id` `null` as in
Sunstone's captured review trace, integer `pr`, `round` and `wave` attrs as Sunstone writes them:

| Span | Kind | Times | Attrs (start / end) |
|---|---|---|---|
| `review` | phase | the window | `{pr?, round, headSha?}` / `{phase: "done"}` (no `max_concurrent_agents`: we have no cap) |
| `review.reviewer`, `review.verifier` | agent | ledger start and stop | `{agent, role, round, wave}` (`agent` unique in the run: `<agent_type>-<agent_id>`) / `{state: "arrived", last_message_ts, ...figures}` from `agent-stats.js`, as the command trace stamps them; no stop: `span_start` only |
| `review.verdict` | phase | ship round only: the round's last `record` call (a `/code-review` has no measured verdict moment inside its window, so none is written) | `{round, headSha?}` / `{}` |

`round` is `1` for a `/code-review`; for a ship round it is the pass *p*. No `review.head-read`,
`review.gate`, `review.classifier`, `review.second-assessor` or `review.security-lane` span is written:
we have none of those stages, and Sunstone's report shows each as "no span recorded".

**Sunstone's critical path is reported missing for every review this writes**, by its own fail-closed
rule (`pr-review-timing.js:576-596`: the chain is reviewer waves, then verifier waves, then the
verdict; a missing step or a step out of order makes the round missing): a `/code-review` has no
verifier and no verdict; a clean ship round has no reviewer; a ship round with findings runs its
verifier (the `collect-findings` judge) before its reviewer (the `fix-findings` diff judge). This is
the honest reading, not a defect, and the tests assert the reason.

### Where and when it is written

`run-trace-writer.js`'s CLI (the detached process the command run log already starts) collects the
run's records once, writes the command trace, then calls the new `review-run-writer.js`
`writeReviewRuns(root, run, records)`. Writes go through `sunstone-mode.js`: `writeAtomic(root, file,
text, 0o600)` for `final.json`, `ensureStateDir` and `appendLine` for the trace. One review run per run
id: an existing `final.json` or trace is left alone. The writer creates `.ensemble/pr-review/.gitignore`
containing `*\n` once (never overwritten), through a new gated create-only helper in `sunstone-mode.js`, so review runs stay out of git in a project that does not
ignore them already (Sunstone's own repository ignores `.ensemble/pr-review/` in its root
`.gitignore`). Nothing exported throws.

## Decision

Build review runs after the fact from records the framework already measures, written by the same
detached writer that writes command traces, so no command's prose changes and nothing is opened or
closed by a model. Add one measurement where Sunstone's rules need one we lack: `ship-sequencer.js`
logs each `next` and `record` call's start and end on `shipped.json` (`calls`, entries
`{call, step, pass, startedAt, endedAt}`, the `call`/`startedAt`/`endedAt` names of Sunstone's
`run.calls`, `pr-review-run.js:332`), so a ship round's `wallMs`, `runnerCalls` and `runnerMs` are Sunstone's
formulas over measured calls. Rejected: treating a whole step as one runner call (its time would
overlap the agents' and drive `orchestratorOnlyMs` to 0 by construction); deriving step starts from
the previous result's `at` (that is when the cursor moved, not when the step was handed out).

OWNER-CALLs taken by the planner, for the owner to review:
- The `orchestratorTurns` basis sentence and lower-bound rule are kept word for word, so the field
  means on our side what it means on Sunstone's; exact turn counts live on the agent spans.
- Top-level `final.json` keys with no counterpart are `null` rather than omitted, so the key set stays
  identical; `reReview`/`triage` stay absent because Sunstone's light mode omits them.
- A `/code-review`'s window is its agent's own ledger span, since the protocol calls no runner and
  Sunstone's rule would give 0.
- Ship-round roles: the `collect-findings` judge is a `verifier`, the `fix-findings` diff judge a
  `reviewer`; an agent counts when its job includes judging code, so fixing-only agents are not review
  agents and the `/code-review` agent (which also fixes) is.
- `prState` and the ship round's `baseSha` are `null` rather than looked up when the writer runs,
  because a value read later is not the value at review time.
- `.ensemble/pr-review/.gitignore` is written so review runs never land in a commit.
- The ported timing report keeps Sunstone's host-load reason byte for byte, so it names Sunstone's
  sampler (`node lib/pr-review-load.js sample ...`), which this repo does not ship (a Non-Goal).

size: 22 files touched (new: `packages/core/lib/review-run-writer.js` with its `.claude/lib/` copy,
`packages/full/lib/` symlink and test, `packages/core/scripts/review-timing.js` and its test, the two
vendored Sunstone files, the pin helper and its test; changed: `packages/core/lib/run-trace-writer.js`,
its `.claude/lib/` copy and its test, `packages/core/lib/ship-sequencer.js`, its `.claude/lib/` copy and
its test, `packages/core/lib/sunstone-mode.js`, its `.claude/lib/` copy and its test,
`test/fixtures/sunstone/README.md`, `docs/reference/hooks.md`, `NOTICE`)

predecessor: span traces in Sunstone form (merged 2026-12-03, 767c59f7) already provides the detached
writer and its launch, `collect()` (ledger rows, per-agent figures), `sunstone-mode.js`'s gated
writers, `run-trace-summary.js` `readTrace`/`tracePath`, the vendored `run-trace.js` and its pin, and
`test/helpers/sunstone-form.js`; per-agent stats (merged 2026-12-03, f9293069) already provides
`agent-stats.js` `sunstoneFigures` and the pinned `parseAgentStats` reference.
rebuilds: none — every task reuses these; no task re-tests them.

absorbed: `shipped.json` has no runner-call times — a ship round's `wallMs`, `runnerCalls` and `runnerMs` cannot be computed by Sunstone's rules without them  [BLOCKS]
not absorbed: exporting `ship-sequencer.js` `loadState` — not needed: `ship-record-dir.js` `resolveRun(stateDir, tracked, { local: true })` already reads a detached record without `loadState`'s fetch and restore side effects
absorbed: `sunstone-mode.js` has no gated create-only writer — the `.ensemble/pr-review/.gitignore` cannot be written once through the symlink guard otherwise  [BLOCKS]
not absorbed: the 6 Jest and 2 BATS failures already on `main` (setup-skill `cp -RL` tests, design-criteria fixture, rebase-engine `generate --check`) — separate, this works without them

The description's acceptance criteria (form test against the captured `final.json`, differential
timing test, setting-off test) are the checks of this change itself; none is beyond it, none cut.

## Non-Goals

- Changing any command's prose, the dispatch ledger, `discovered.jsonl`, the command run log or the
  command trace's spans.
- Writing Sunstone's `run.json`, `briefs/`, `slices/`, `results/` or `pr-<N>.json` state report.
- A `pr-review-load.js` sampler (host load is reported missing with Sunstone's reason).
- Counting agents that `/code-review` itself dispatches with no measured start (see Could Not Verify).
- The review wall-time cohort (roadmap item 10) and the PR cohort metrics (item 11), built separately.
- Modifying, pushing to or opening anything on Sunstone-Partners/ensemble.

## Verification Artifacts

None apply — the outputs are JSON and JSONL files and a CLI's text, proven by Jest form and
differential tests; no screen, design or user flow is involved.

## Verification Environment

**Environment**: local (this working tree: `npx jest`)
**Refresh**: nothing — tests read the working tree
**Cannot be checked there**: a review run written at the close of a real live `/implement-trd` or
`/ship-build` session (the fixture runs stand in for them).

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| TRD-001 | Vendor Sunstone's `packages/development/lib/pr-review-timing.js` and `pr-review-load.js` at commit c9a147fe, byte for byte, into `test/fixtures/sunstone/reference/development/` (beside the vendored `run-trace.js` and `toolchain/`, which they require). New `test/helpers/sunstone-review-timing-reference.js` pins both by SHA-256 plus the three run-trace files, and loads `pr-review-timing.js` only when all match. List the two files in the fixture README's "Vendored references" | O4, O5 | None | A Jest test asserts the pins (`pr-review-timing.js` `677af1130dbf7eaffc219f7ac6a8e8d0de1b1ebecac6114eba42f1d66235a55d`, `pr-review-load.js` `63222f57662f167a957d10028e43ebc4826791dd9ff2bcd64735874dc0eb9fff`) and that the loader throws, naming the file, when a copy in a temp directory is altered by one byte; the pinned module's `loadReviewTiming` over the captured `test/fixtures/sunstone/capture/out-run/trace-run1.jsonl` (copied into a temp project) returns `ok: true` with the figures of `test/fixtures/sunstone/capture/out-run/timing.json` (wall 289700, activeMs 283800, orchestratorOnly 5900) |
| TRD-002 | Port into `packages/core/scripts/review-timing.js` (Apache-2.0 header naming both source files and the commit): `computeReviewTiming`, `formatReviewTiming`, `loadReviewTiming`, `main` and their helpers from `pr-review-timing.js`, and `loadPath`, `parseLoadSamples`, `readLoadSamples` from `pr-review-load.js`, reading the trace through `run-trace-summary.js` `readTrace`/`tracePath`. CLI as Sunstone's: `node review-timing.js <runId> [--cwd <projectRoot>] [--json]`, same texts and exit codes | O5 | TRD-001 | Jest differential test: for the captured `trace-run1.jsonl` and for a review trace written by TRD-004's writer from its fixtures, our `--json` and text stdout equal, byte for byte, the pinned Sunstone module's `main` over the same project, with the same exit code; also for a missing trace (exit 1) and a trace with an unparseable line. The test fails if any key is renamed, reordered or added |
| TRD-003 | `packages/core/lib/ship-sequencer.js`: on the paths that already save the state — `next` handing out a step, `next` refusing one as not authorized, and a successful `record` — append `{call, step, pass, startedAt, endedAt}` (`call` `"next"` or `"record"`; epoch-ms integers taken at entry and just before the save that persists it) to `state.calls`, created when absent. Paths that save nothing (`done`, a load error, an unknown step) log nothing. Byte copy to `.claude/lib/ship-sequencer.js`. Document `calls` in the header's STATE paragraph | O2, O3 | None | Jest: with an injected clock, a `start`, `next`, `record` sequence leaves `calls` holding one `next` and one `record` entry for that step and pass, with `startedAt ≤ endedAt` and the clock's values; a `record` refused (wrong step) and a `next` on a finished run append nothing and save nothing; a refused-as-not-authorized `next` appends one `next` entry; a record written before this change (no `calls`) loads and gains the key on the next call. The existing `ship-sequencer.test.js`, `ship-build.seam.test.js` and the core/`.claude` mirror checks stay green |
| TRD-004 | New `packages/core/lib/review-run-writer.js` (byte copy in `.claude/lib/`, symlink in `packages/full/lib/`): `findReviews(root, run, records)`, pure `buildReviewRun(review)` returning `{runId, finalJson, traceLines}` by the mapping in Intended Change, and `writeReviewRuns(root, run, records)` (gated on `sunstoneEnabled`; `writeAtomic` with `0o600` for `final.json`; `ensureStateDir`/`appendLine` for the trace; `.ensemble/pr-review/.gitignore` once through a new `sunstone-mode.js` `writeOnce(root, file, text, opts)` — gated and symlink-guarded like the other writers, `flag: 'wx'`, an existing file left alone (byte copy to `.claude/lib/`, Jest cases in `sunstone-mode.test.js`); skips an existing run id; reads `shipped.json` with `ship-record-dir.js` `resolveRun(stateDir, tracked, { local: true })`, never `loadState`). Sunstone attribution header naming `pr-review-run.js` and `pr-review-run-support.js`, with `ORCHESTRATOR_TURNS_BASIS` copied verbatim | O1, O2, O3, O4, O6 | TRD-001, TRD-002, TRD-003 | Jest, in temp projects with the setting on. (a) A fixture `/implement-trd` run: ledger rows for one `/code-review` agent (plus an agent of another session and one outside the window), a `[review-pending]` row and its resolving row, a subagent transcript: `final.json` passes `expectSameForm` against `test/fixtures/sunstone/capture/out-run/repo/.ensemble/pr-review/run/run1/final.json` with every null-by-mapping key listed as `nullable` and, on both sides, `metrics.agentsByRole` set to `{}` first (its keys are values, not form: the fixture's are `reviewer`, `security`, `verifier`), then asserted by value; its top-level keys equal the fixture's in order; the file ends `}\n` with one newline, is `JSON.stringify(x, null, 2) + '\n'`, has mode `0600` and its directory `0700`; `metrics` equals values computed by hand from the fixture times (`runnerCalls` 0, `agentsByRole` `{reviewer: 1}`, `orchestratorTurns.atLeast` 1, `basis` equal to the one the vendored `pr-review-run-support.js` `computeMetrics` returns). A truncated label (ending `…`) gives `baseSha` `null` and a `warnings` line; a whole hex base resolves through git in the temp repo. Two `/code-review` agents in one run get two runs, each with its own pending row's `headSha`. (b) A fixture `/ship-build` run with a PR and two rounds (a found round with a `fix-findings` step whose `code-reviewer`, `app-debugger` and chained-build `/code-review` agents ran, then a clean round): three `final.json` files — two with run ids `pr<N>-<12 hex>-<seconds>` for the rounds, one for the chained `/code-review`; the first round with `agentsByRole` keys `verifier` then `reviewer`, the `app-debugger` and the `/code-review` agent uncounted in it, `runnerCalls` 4, and `wallMs`, `runnerMs`, `agentActiveMs`, `orchestratorOnlyMs` each equal to the value computed by hand from the fixture times. (c) For each written review trace, the pinned Sunstone `loadReviewTiming` returns `ok: true` and equals `review-timing.js --json` byte for byte; its `wall.ms` equals that run's `metrics.wallMs`, its `activeMs.ms` is at most `metrics.agentActiveMs`, and `criticalPath` is missing with the reason the mapping predicts (no verifier and no verdict for a `/code-review`, no reviewer for the clean round, out of order for the found round). (d) A second `writeReviewRuns` changes no byte. (e) With the setting absent, `false` and `"true"`: no file and no `.ensemble/` |
| TRD-005 | Wire it in: `run-trace-writer.js`'s CLI calls `collect` once, passes the records to `writeRunTrace(root, run, records)` (new optional third parameter; `collect` still runs when it is omitted) and then to `writeReviewRuns`, each in its own try. Byte copy to `.claude/lib/`. Add a "Review runs" paragraph to `docs/reference/hooks.md` §10a beside "Span traces"; list `review-run-writer.js` and `review-timing.js` in the root `NOTICE`'s ported files | O1, O2, O6 | TRD-004 | Jest: the run-trace-writer CLI, run as a child process over the TRD-004 (a) fixture with the setting on, leaves both the command trace and the review run; with it off, neither. A `writeReviewRuns` that throws (injected) still leaves the command trace. The existing `run-trace-writer.test.js` and `command-log.test.js` stay green |

## Task Grounding

### TRD-001
- **Touches:** `test/fixtures/sunstone/reference/development/pr-review-timing.js`, `test/fixtures/sunstone/reference/development/pr-review-load.js`, `test/helpers/sunstone-review-timing-reference.js`, `test/helpers/sunstone-review-timing-reference.test.js`, `test/fixtures/sunstone/README.md`
- **Reuse:** `test/helpers/sunstone-run-trace-reference.js` (`PINNED`, `pinMismatches`, the load-only-when-pinned pattern) and its three pinned files, which `pr-review-timing.js` and `pr-review-load.js` require as `./run-trace` and `./toolchain/run-id` [read]
- **Replaces:** nothing — no copy of either file exists in this repo [ran]
- **Follow:** copy from a read-only shallow clone of Sunstone-Partners/ensemble at c9a147fedb5b1ec25a51e6e3b29930bc99f701ac outside this checkout (one was made at `/private/tmp/claude-501/sunstone-ref/ensemble`); never modify, push to or open anything on it [ran]
- **Careful:** the README lists `reference/` files as "not outputs" so fixture-walking tests skip them; add the new ones there. `trace-run1.jsonl` must be placed at `<tmp>/.ensemble/state/toolchain/trace-run1.jsonl` for `loadReviewTiming` to find it; the captured `timing.json` holds absolute scratch paths in `hostLoad.reason` and `tracePath`, so compare the figures, not those strings [read]

### TRD-002
- **Touches:** `packages/core/scripts/review-timing.js`, `packages/core/scripts/review-timing.test.js`
- **Reuse:** Sunstone `pr-review-timing.js` (whole module apart from `defaultDeps`'s requires) and `pr-review-load.js:51-128` (`loadPath`, `parseLoadSamples`, `readLoadSamples`) [read]; `packages/core/scripts/run-trace-summary.js` `readTrace`, `tracePath` (exported, ported from `run-trace.js`) [read]; `packages/core/scripts/run-trace-summary.test.js` for the differential-test pattern [read]
- **Replaces:** nothing [ran]
- **Follow:** port verbatim apart from the module shape, as `run-trace-summary.js` did; `packages/full/scripts` is a symlink to `../core/scripts`, so no copy is needed [ran]
- **Careful:** the host-load reason text embeds `loadPath(...)` and the sampler command; keep it byte-identical or the differential test fails on every trace. Sunstone's report over a trace with no verdict span is still `ok: true` with the critical path missing [ran]

### TRD-003
- **Touches:** `packages/core/lib/ship-sequencer.js`, `.claude/lib/ship-sequencer.js`, `packages/core/lib/ship-sequencer.test.js`
- **Reuse:** `next` (`ship-sequencer.js:861-923`) and `record` (`:940-1057`) already load and save the state once each; `now()` (`:554`) for the ISO stamps elsewhere [read] (line numbers as of this branch's head)
- **Replaces:** nothing — `handedOut` holds `{step, pass}` only and results hold only their end time `at` [read]; `next`'s early returns at `:864-873` save nothing, and only the not-authorized path (`:879-889`) and the hand-out (`:914-918`) save [read]
- **Follow:** `packages/full/lib/ship-sequencer.js` is a symlink to `../../core/lib/ship-sequencer.js`; `.claude/lib/` holds a byte copy [ran]; additive keys only, so a record written before this change still loads (`parseState` is a plain `JSON.parse`, `:560-566`) [read]
- **Careful:** `next` saves with `{ localOnly: true }` and `record` may detach the record to the records ref; append the call before the save that persists it, not after, and never add a save to a path that has none (on a detached run each save is a records-ref commit). Tests that `toEqual` a whole state may need `calls` added [inferred]

### TRD-004
- **Touches:** `packages/core/lib/review-run-writer.js`, `.claude/lib/review-run-writer.js`, `packages/full/lib/review-run-writer.js`, `packages/core/lib/review-run-writer.test.js`, `packages/core/lib/sunstone-mode.js`, `.claude/lib/sunstone-mode.js`, `packages/core/lib/sunstone-mode.test.js`
- **Reuse:** `sunstone-mode.js` `sunstoneEnabled`, `writeAtomic` (creates directories `0o700`, writes the file with the given mode through a temp file and rename), `ensureStateDir`, `appendLine` [read]; `run-trace-writer.js` `collect` output (`ledger`, `agentStats` by `agent_id`) and its span-line serialization (`span_start`/`span_end` keys and order, `crypto.randomBytes(6)` ids, `mono_ms` = the epoch ms) [read]; `agent-stats.js` `sunstoneFigures`, `WHY_NO_PATH`, `WHY_UNREADABLE` [read]; `ship-record-dir.js` `resolveRun(stateDir, tracked, { local: true })` (`:220`, exported) for `shipped.json`, including a record detached to the records ref, with no fetch and no restore (`ship-sequencer.js` `loadState` calls `recordRef.ensure`, which may fetch and restore files, `:576`) [read]; `sunstone-mode.js` `gate`/`guard` for the new `writeOnce` [read]; `discovered.jsonl` rows: pending `{ts, foundBy: "code-review", summary: "[review-pending] /code-review on <40 hex>"}` and resolving `{ts, resolves: <pending ts>, resolvesSummary, summary}` [ran]; `test/helpers/sunstone-form.js` `expectSameForm` with `nullable` [read]; the vendored `pr-review-run-support.js` `computeMetrics` (exported; `ORCHESTRATOR_TURNS_BASIS` itself is not), checked against `test/helpers/sunstone-agent-stats-reference.js`'s pins (`pinMismatches()` empty) before requiring it; that helper's loader returns only `parseAgentStats` [read]
- **Replaces:** nothing [ran]
- **Follow:** Sunstone `computeMetrics` (`pr-review-run-support.js:604-643`) and `unionMs` for the arithmetic, and the answer literal at `pr-review-run.js:1973-2006` for key order; the run-id charset `^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$` [read]; a lib reached from a hook's detached child never throws [read]
- **Careful:** a `/code-review` agent's label is on its stop row only, so pair rows by `agent_id` first (as `buildTrace` does). Ledger labels are cut by Claude Code with `…` (11 of 16 recorded); never resolve a cut prefix. Find `shipped.json` for a `/ship-build` run in the feature folder `current.json` names, in each `ship-sweep-*` folder and in any `.trd-state/*/` folder holding one, and keep only records whose `calls` fall in the run's window. Resolve `git rev-parse` with `spawnSync('git', [...], {cwd: root})`, never a shell string. The captured fixture `final.json` is mode `0644` on disk (git does not keep `0600`), so assert our file's mode, not the fixture's [read]

### TRD-005
- **Touches:** `packages/core/lib/run-trace-writer.js`, `.claude/lib/run-trace-writer.js`, `packages/core/lib/run-trace-writer.test.js`, `docs/reference/hooks.md`, `NOTICE`
- **Reuse:** the CLI block at `run-trace-writer.js:349-355` and `writeRunTrace` (`:331-345`), as they stood at the base commit f9293069 (on this branch: `writeRunTrace` `:333-347`, the new `writeRunRecords` `:354-366`, the CLI `:370-376`) [read]; `docs/reference/hooks.md` "Span traces" paragraph (`:504-513`) for the wording pattern [read]; `NOTICE`'s "Ported code" list [read]
- **Replaces:** the CLI's single `writeRunTrace(root, run)` call [read]
- **Follow:** `command-log.js` `traceClosedRun` stays unchanged: it already launches this CLI only with the setting on [read]
- **Careful:** `collect` reads large session files; call it once and share the result, and keep each writer's failure from stopping the other. `collect` now runs even when the command trace already exists (`writeRunTrace` returned early before), because the review runs still need the records [read]

## Could Not Verify

State after the delivered-code audit of 2026-12-03 (all five verifiers reported; it checked the
delivered code and its Jest tests against this TRD's objectives and tasks and found no unbuilt or
untested task):

- **No PRD was supplied** (this is a `/plan` TRD from in-session owner rulings), so the delivered
  code was checked against this TRD only, never against product requirements: whether the TRD
  itself omits or misstates something the owner wanted is unchecked.
- **Not exercised live (out of the audit's scope: its environment is the local working tree).** No
  live `/implement-trd` or `/ship-build` session has been run with the setting on: the review runs
  are proven on fixture records built from real record shapes (the 16 ledger rows and the
  `discovered.jsonl` rows read on 2026-12-03), not on a real close. Two behaviours depend on that:
  - Agents that `/code-review` itself dispatches: in 16 of 16 runs recorded on 2026-12-03 none had a
    `start` row inside the review's window, but in the 2026-08-16 measurement its children appeared
    as `stop` rows only, with no `agent_type`, and one such row lies inside a recent review's window.
    Such rows have no measured start, so they are not counted; the run's `warnings` names how many.
    Whether live runs produce such rows now is unmeasured.
  - A review still running when its command run closes has no `stop` row, so no review run is
    written for it (the writer runs once per close).
- **Meaning with no Sunstone counterpart to check against** (a reader's caveat, not testable):
  - In a `fix-findings` round, the time spent by fixing agents (`app-debugger`, a chained reconcile
    build) is not review-agent time, so it is counted in `orchestratorOnlyMs`. Sunstone's review has
    no fix stage to compare with; a reader of a ship round's `orchestratorOnlyMs` should know this.
  - A `/code-review` run inside a `/ship-build` fix round gets its own review run, and its time also
    counts in that round's `orchestratorOnlyMs`.
- **Sunstone `pr-review-run.js` citations** (`:332`, `:1973-2008`) cannot be checked from this
  repository: that file is not vendored. They were checked on 2026-12-03 against a read-only clone
  of Sunstone-Partners/ensemble at c9a147fe outside this checkout, where they resolve. The other
  Sunstone citations resolve in the vendored copies under
  `test/fixtures/sunstone/reference/development/`, which are byte-identical to that commit.
