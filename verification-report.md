# Functional Verification Report: review-runs-in-sunstone-form

**Source PRD**: docs/TRD/review-runs-in-sunstone-form.md § Intended Change
**Success definition**: .trd-state/review-runs-in-sunstone-form/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 27 total — 27 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 27 of 27 proven — uncovered: none
**Must pass**: 25 of 25 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | With the setting on, a closed command run whose session has a dispatch-ledger agent that started inside the run's window and whose **last** `stop` row's `label` begins `/code-review` leaves exactly one `final.json` under `<root>/.ensemble/pr-review/` for that review, and one review trace | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-1.txt | 1 |
| FS-2 | An agent whose last `stop` row's label does not begin `/code-review` (including one whose earlier stop row did), or that started outside the run's window, produces no review run | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-2.txt | 1 |
| FS-3 | A `/code-review` run inside a `/ship-build` command run (the end-of-run review of a `fix-findings` step's chained `/implement-trd --reconcile`) gets its own `final.json`, separate from the ship round's | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-3.txt | 1 |
| FS-4 | With the setting on, a `/ship-build` run leaves exactly one `final.json` per findings round: pass *p* of a `collect-findings` step together with the same repeat body's `fix-findings` step at pass *p* when one ran, read from the `shipped.json` record whose runner calls fall inside the run's window | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-4.txt | 1 |
| FS-5 | A `final.json` is written only for a review with a measured end, and carries `"ok": true` and `"status": "DONE"`, never `"ADJUDICATE"` | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-5.txt | 1 |
| FS-6 | The `final.json` top-level keys appear in Sunstone's light-mode order; `prState`, `reducedReview`, `statePath` and each of `mode`, `tier`, `depth`, `gate`, `reviewStatus`, `ledger`, `carry`, `votes`, `security`, `coverage`, `notReviewed`, `approvals`, `protection`, `precheck`, `unavailable` are `null`; `reReview`, `triage`, `adjudicate`, `adjudicatedBy`, `adjudications`, `rereadResults` and `restated` are absent | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-6.txt | 1 |
| FS-7 | `final.json` is written with file mode 0600 | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-7.txt | 1 |
| FS-8 | One review run per run id: when a `final.json` or trace for that run id already exists, a second writer pass leaves both byte-for-byte unchanged | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-8.txt | 1 |
| FS-9 | The writer creates `<root>/.ensemble/pr-review/.gitignore` containing `*` and a newline, once; a `.gitignore` already there is never overwritten | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-9.txt | 1 |
| FS-10 | With `ensemble.sunstoneMetrics` absent or false, a run that holds a `/code-review` agent and a ship findings round writes nothing under `<root>/.ensemble/` — no `final.json`, no review trace, no `.gitignore` | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-10.txt | 1 |
| FS-11 | A `/code-review` run's metrics: `wallMs` is the review agent's ledger `start` row to its last `stop` row; `runnerCalls` 0, `dispatchRounds` 1, `agentsDispatched` 1, `agentsByRole` `{"reviewer": 1}`, `adjudicationCalls` 0, `runnerMs` 0; no `triageCalls` key | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-11.txt | 1 |
| FS-12 | A ship round's `wallMs` is `endAt − min(calls[].startedAt)` over the round's runner calls, `endAt` the last of them to end; `runnerCalls` counts each `next` that handed out the round's `collect-findings` or `fix-findings` step at pass *p* and each `record` of it, from `shipped.json` `calls`; `runnerMs` is Σ `max(0, endedAt − startedAt)` over those calls | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-12.txt | 1 |
| FS-13 | `agentActiveMs` is the length of the union of each counted review agent's `[ledger start, ledger stop]` interval (overlaps counted once), and `orchestratorOnlyMs` is `max(0, wallMs − runnerMs − agentActiveMs)` | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-13.txt | 1 |
| FS-14 | `orchestratorTurns` is `{ "atLeast": runnerCalls + dispatchRounds, "basis": <Sunstone's ORCHESTRATOR_TURNS_BASIS sentence> }`, the sentence matching Sunstone's word for word | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-14.txt | 1 |
| FS-15 | In a ship round, a `code-reviewer` agent that started inside the `collect-findings` step window counts as `verifier`, one that started inside the `fix-findings` step window counts as `reviewer`, `agentsByRole` keys follow first-dispatch order, and there is no `security` key; a step window runs from the start of the `next` call that handed the step out to the end of its `record` call | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-15.txt | 1 |
| FS-16 | Agents in a round that are not `code-reviewer` (`app-debugger`, implementers, the verifiers of a chained `/implement-trd --reconcile`) and any `/code-review` agent inside the round are not counted in `agentsDispatched` or `agentsByRole`; their time falls in the round's `orchestratorOnlyMs` | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-16.txt | 1 |
| FS-17 | Waves are numbered from 1 per review run and separately per role: agents of one role ordered by start, an agent joining the current wave when it starts before every agent of that wave has stopped, otherwise opening the next wave; `dispatchRounds` is the number of waves | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-17.txt | 1 |
| FS-18 | Ledger rows that `stop` with no `start` row are not counted, and a review run whose window holds such rows of the review agent's `prompt_id` gets a `warnings` line naming how many | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-18.txt | 1 |
| FS-19 | A counted agent with no `stop` row has its interval end at the window's `endAt`, gets only a `span_start` line in the trace, and is named in `warnings` | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-19.txt | 1 |
| FS-20 | `runId` is `pr<N>-<first 12 of headSha>-<floor(W0/1000)>` for a ship round whose record has an `open-pr` result with `data.pr`; otherwise `<slug>-<first 12 of headSha>-<floor(W0/1000)>`, the slug being the feature folder `current.json` names, else the command name; characters outside `[A-Za-z0-9_-]` become `-`, the id matches `^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$`, and with no `headSha` the middle part is dropped | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-20.txt | 1 |
| FS-21 | `headSha` for a `/code-review` is the 40-hex id from the feature's `discovered.jsonl` `[review-pending] /code-review on <id>` row timed between the run's start and the agent's stop, nearest the agent's start, so two reviews in one run each get their own; for a ship round it is the `collect-findings` result's `data.judgedHead`; otherwise `null` with a `warnings` line | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-21.txt | 1 |
| FS-22 | `baseSha` for a `/code-review` is the full commit id resolved from the label's range base only when the label holds a whole `<base>...HEAD` with a 7-40 hex base; a branch-name base or a label cut short with `…` gives `null` with a `warnings` line; a ship round's `baseSha` is `null` | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-22.txt | 1 |
| FS-23 | The review trace is written as `trace-<runId>.jsonl` beside the command traces, in the same line form, every span's `parent_id` is `null`, and `pr`, `round` and `wave` attrs are integers | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-23.txt | 1 |
| FS-24 | A `/code-review` trace holds a `review` phase span over the window (start attrs `{round: 1, headSha}` with no `max_concurrent_agents`, end attrs `{phase: "done"}`) and one `review.reviewer` agent span at its ledger start and stop (start attrs `{agent: "<agent_type>-<agent_id>", role, round, wave}`, end attrs with `state: "arrived"`, `last_message_ts` and the `agent-stats.js` figures), and no `review.verdict`, `review.head-read`, `review.gate`, `review.classifier`, `review.second-assessor` or `review.security-lane` span | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-24.txt | 1 |
| FS-25 | A ship-round trace holds the `review` phase span with `round` *p* and the `pr` when one exists, `review.verifier` and `review.reviewer` agent spans for its counted agents, and a `review.verdict` phase span at the round's last `record` call with start attrs `{round, headSha}` | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-25.txt | 1 |
| FS-26 | Sunstone's `pr-review-timing.js` run over each written trace reads it and reports the critical path missing, for the reason its own fail-closed rule gives: a `/code-review` has no verifier and no verdict; a clean ship round has no reviewer; a ship round with findings has its verifier before its reviewer | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-26.txt | 1 |
| FS-27 | `writeReviewRuns` and the writer CLI throw nothing on malformed or missing records (absent ledger, unreadable `shipped.json`, no `discovered.jsonl`), and the command trace is still written | .trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-27.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

