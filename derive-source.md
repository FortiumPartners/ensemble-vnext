## Intended Change

**Before** (confirmed by reading and running on 2026-12-03): with the setting on, a command run's close
starts `run-trace-writer.js` detached (`packages/core/hooks/lib/command-log.js:236-251`), which writes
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
| `baseSha` | `/code-review`: the label's range base when the label holds a whole `<base>...HEAD` and the base is 7-40 hex, resolved to a full id with `git rev-parse --verify --quiet <base>^{commit}` (spawnSync, array args). Otherwise `null` with a `warnings` line: a branch name may have moved since, and a label cut short (it comes from the subagent's description, which Claude Code truncates with `…`; 11 of the 16 recorded labels are cut) is never resolved from its prefix. Ship round: `null` (`open-pr` records the base as a branch name) |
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

