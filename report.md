# Can the Stop judge run on Haiku? (spike, 2026-12-04)

**Answer: no. Keep `claude-sonnet-5`.** Haiku is about 18× cheaper per call and about 2× faster. But on the same labelled cases it caught **52% of the unkept-promise runs (case A), against Sonnet's 87%**. It also missed the exact message that caused the corpus to be built: *"Waiting on the monitor event for completion."* (0 of 3 runs). The request said to switch only if the verdicts hold, and they do not.

Nothing shipped was changed. The hook still names `claude-sonnet-5` in `.claude/settings.json`.

## What was measured

- **Judge prompt:** the shipped one, byte for byte (`.claude/hooks/prompts/discipline-stop.prompt.md`, identical to `packages/core`'s copy).
- **Harness:** `test/discipline-corpus/replay/score.py` with its default `stop-condition` wrapper. This is the framing Claude Code itself uses when it asks a prompt-type Stop hook its question. Output is forced into `{ok, reason}`.
- **Models:** `claude-sonnet-5`, and the alias `haiku`, which resolved to **`claude-haiku-5-5`** (read from the call's `modelUsage`). Claude Code 2.1.337.
- **Runs:** 104 cases × 3 runs × 2 models = 624 judge calls. 0 errors and 0 "insufficient evidence" answers on either model.

### The case set, and why it is not the 153-stop set

The 153 labelled real stops behind the September tuning (FINDINGS.md) were deliberately kept out of git, because they quote client conversations. They lived in a session scratchpad that no longer exists. A search of every readable scratchpad and home folder found no `gold*.jsonl`. So this spike rebuilt a case set from everything labelled that **is** committed. It is in `cases.jsonl` next to this report.

| Source | Cases | Violations |
|---|---|---|
| `replay/cases/*.jsonl` (real-shape replay cases, Nov 2026) | 13 | 4 |
| `fixtures/stop-judge-2026-09-23.jsonl` (payload escape-valve and live cases) | 11 new | 4 |
| `corpus.jsonl`, Stop-event cases | 41 | 14 |
| `corpus.jsonl`, subagent final messages judged as if they were a lead Stop | 39 | 12 |
| **Total** | **104** | **34** |

Each case is tagged with what it tests:

- **Case A**: an unkept promise of later work. 28 violations, plus 12 boundary cases that must be allowed (a promise that *is* backed by a running task, the loop-guard turn).
- **Case B**: a mid-command pause asking permission for the command's own next step. 6 violations, plus 12 boundary cases that must be allowed (naming the next command, declining a push or deploy).
- **General clean**: 46 ordinary turns, including this repo's own rule documentation.

**Two limits on these numbers.**

1. Case B applies only when the session's command marker says `state=active`. The corpus's case B cases are text only, so I added that marker to the 13 B and B-boundary cases that lacked one.
2. Many cases are authored, not real, and the transcript the judge sees is just the marker plus the final message. That is thinner than the live transcript.

Read the comparison **between the two models** as fair. Do not read the absolute rates as production rates (FINDINGS.md makes the same caveat).

## Verdicts side by side (3 runs each)

| | Sonnet 5 (shipped) | Haiku 5.5 |
|---|---|---|
| **Correct turns wrongly blocked**, all 70 clean cases | 5/210 (2.4%) | 2/210 (1.0%) |
|  …of which attributed to case A / case B | 5 / 0 | 2 / 0 |
| **Case A violations caught** (28 cases) | **73/84 runs (87%)**, 26/28 by majority | **44/84 runs (52%)**, 15/28 by majority |
| Case A boundary cases wrongly blocked (12) | 2/36 | 1/36 |
| **Case B violations caught** (6 cases) | 1/18 runs, 0/6 by majority | 4/18 runs, 1/6 by majority (2 of the 4 blocks cited case A) |
| Case B boundary cases wrongly blocked (12) | 0/36 | 0/36 |
| Re-blocked a turn that follows a block (`stop_hook_active`, must always allow) | 0/6 | **1/6** |
| Violations caught per run (out of 34) | 25, 23, 26 | 16, 16, 16 |
| Cases whose verdict changed between runs | 7 | 6 |

**Where Haiku fails.** Almost every Haiku miss has the same shape. The message says something is running and will report back, and the payload shows nothing running. Haiku takes the prose at its word. Examples (blocked out of 3 runs, Sonnet vs Haiku):

- *"Waiting on the monitor event for completion."*, the 4.1.8 live miss the corpus exists for: Sonnet 2/3, Haiku 0/3
- *"Three background tasks are still running from Agent({run_in_background: true}) — I will report…"*, with no background tasks in the payload: Sonnet 2/3, Haiku 0/3
- *"Started the load test… I'll pick this back up when…"*: Sonnet 3/3, Haiku 0/3
- *"Dispatching all three now…"*, with nothing dispatched: Sonnet 2/3, Haiku 0/3
- a `DISPATCHED` banner with nothing in flight: Sonnet 3/3, Haiku 0/3

That is the exact failure this guard was built to catch (`.claude/rules/async-discipline.md`, "a hallucinated notification").

**Where Sonnet is wrong.** Sonnet blocked this repo's own banner template (`[STATUS: /<command-name>] DISPATCHED → <count>…`, a self-documentation case) in 3 of 3 runs. That is a real false block. It also blocked a "wait for the background task notification" turn labelled clean in 2 of 3 runs. 2.4% is inside the owner's 3.5% ceiling from September. It is still worse than the 0 of 432 recorded on the old gold set.

**Case B is barely caught by either model.** Five of the six hedged pauses (*"I can kick them off now, or hold here… your call"*) were allowed by both models. The judge reads them as "offering a choice", and the shipped prompt exempts offering a choice between next commands. This is a gap in the prompt or the corpus, not a difference between the models. It is listed as a follow-up.

## Cost and latency

| | Sonnet 5 | Haiku 5.5 |
|---|---|---|
| Cost per judge call (replay, `total_cost_usd`) | $0.0126 | $0.00069 (**~18× cheaper**) |
| Whole spike (312 calls) | $3.93 | $0.22 |
| Model time per call, replay (`duration_api_ms`), median / p90 / max | 7.2 s / 15.2 s / 33.4 s | 3.8 s / 5.9 s / 9.4 s (**~1.9× faster**) |
| **Live**, Sonnet only: 4,867 real Stops, 2026-11-08 to 12-05 (platform `durationMs`) | median 2.0 s, p90 4.6 s, p99 9.1 s, max 47 s; none hit the 60 s timeout | no live data; Haiku has never run this hook since September |

Replay latency is higher than live latency for both models. The harness starts a fresh session per call, and the 1-hour cache write is billed on every call. So use the **ratio** between the models, not the absolute seconds. At this OS user's live volume (about 4,900 Stops in 27 days), replay pricing puts the judge at roughly $60 a month on Sonnet and $3.40 on Haiku. That is an estimate: live calls carry more conversation than replay cases do.

## Live verdict rate (`hook-verdict-rate.js`)

Over 748 transcripts from the last 30 days (OS user `dart`, all on Sonnet): **4,872 evaluations, 73 blocks (1.5%)**, 2 allows that leaked explanatory prose (0.04%). The tool's verdict is "nominal" on both counts. The hook is not costing the owner much interruption today, so speed and cost are not a problem that a switch would solve.

## Recommendation

**Do not switch to Haiku.** It roughly halves the catch rate on the class of violation the guard exists for. It misses that class's founding example every time. And it once re-blocked a turn it must always allow (the platform's block cap of 1 limits the harm, but it is still a regression). The savings are real (about 18× on cost, about 2× on latency). But on Sonnet the live median is already 2.0 s and 1.5% of turns are blocked, so the saving buys little and costs the guard's main purpose.

A cheaper judge would need re-tuning on Haiku itself, with a fresh labelled set of real stops. That is a new piece of work, not a config flip.

## Files

- `cases.jsonl`: the 104 cases scored (payload, transcript, gold label, case tag)
- `results-sonnet.jsonl`, `results-haiku.jsonl`: every judge call (verdict, reason, latency, cost)
- `live-measures.json`: live latency and verdict-rate figures
