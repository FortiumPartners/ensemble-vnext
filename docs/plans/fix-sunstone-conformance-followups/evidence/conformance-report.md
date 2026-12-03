# Sunstone dashboard conformance run (feature F-15 of workplan sunstone-metrics)

**Run:** 2026-12-03, from branch `feature/150-sunstone-dashboard-conformance-run` at 1509070d (`origin/main` with all
eight prerequisite features merged). **Reference:** Sunstone-Partners/ensemble at
c9a147fedb5b1ec25a51e6e3b29930bc99f701ac. It was shallow-cloned to `/private/tmp/claude-501/sunstone-ref/ensemble`,
outside this checkout, with its remote removed and every file made read-only. Every consumer below ran from that
clone **unchanged**. Two of them, `trd-cli.js` and `toolchain-cli.js`, need `js-yaml` and `ajv`, which the clone does
not install. Those came in through `NODE_PATH` from a separate folder, at the versions Sunstone's lockfile pins
(ajv 8.17.1, js-yaml 4.1.1). The clone itself was never touched. `br` 0.6.0 was installed with
`cargo install beads_rust --version 0.6.0 --locked`, using the rustup toolchain, because Homebrew's Rust 1.93 can no
longer load its LLVM library.

**Fixture:** slot 1, `.trd-state/sunstone-metrics-conformance/evidence/live/work/slot-1`. It is a tiny Node project
("textkit") and its own git repository, with `ensemble.sunstoneMetrics: true` and `ensemble.beads: true`. All evidence
paths below are relative to `.trd-state/sunstone-metrics-conformance/evidence/`.

## Result: 9 of 12 formats pass, 3 fail

| # | Format (what we write) | Sunstone consumer | Result |
|---|---|---|---|
| 1 | Usage telemetry, `.ensemble/telemetry/usage.jsonl` | `packages/telemetry/bin/ensemble-stats.js` | **PASS** |
| 2 | Span traces, `.ensemble/state/toolchain/trace-<run>.jsonl`, with per-agent stats on agent spans | `run-trace.js` summarize (`toolchain-cli.js trace summarize`) | **PASS** |
| 3 | Review run `final.json` and its review trace | `pr-review-timing.js` (`pr-review-cli.js timing`) | **FAIL**: not exercised, nothing written |
| 4 | Review wall-time cohort document (`review-walltime-cohort/1`) | `pr-review-walltime.js` (`pr-review-cli.js walltime`) | **PASS** |
| 5 | PR cohort input (`pr-metrics.js collect`) | `pr-review-metrics.js` (`pr-review-cli.js metrics`) | **PASS** |
| 6 | Beads store, read as `br list --all --limit 0 --json` | `lib/estimate-actual.js` | **PASS**\* |
| 7 | Same | `trd-cli.js status` and `list` | **PASS**\* |
| 8 | Same | `trd-cli.js workstream-status` | **PASS**\* |
| 9 | Requirement-status line (`sunstone-reqs.js req-status`) | `trd-cli.js req-status` semantics | **FAIL**: figures not plausible |
| 10 | Eval suite log and per-skill baseline (`evals/results/`, `evals/baselines/claude/`) | `evals/compare.js` | **PASS** |
| 11 | Eval coverage inputs (skills layout, `evals/exemptions.json`) | `evals/coverage.js` | **FAIL**: sees no skills |
| 12 | Command lifecycle events to a trusted handler | a recording shell handler under `.ensemble/hooks.yaml` | **PASS** |

\* The beads store came from our own writers, `beads.js` and the `beads-lifecycle.js` hook, driven by hand over the
real TRD and the real build. The live `/implement-trd` run never created it (see "What did not run as planned").

## Per format

### 1. Usage telemetry: PASS
- **Consumed:** `ensemble-stats.js --dir <slot> --json` exited 0, and so did the text form. Output:
  `live/consumers/ensemble-stats.json` and `.txt`.
- **Plausible:** it counts `plan` 1, `implement-trd` 1, and agent `agent-implementer` 1, which is exactly the two
  commands and one subagent the two headless sessions ran. No skill was used, and none is counted.
- **Form:** every line is `{ts, session_id, kind, name}` in Sunstone's key order, as in `live/consumers/usage.jsonl`.
  `name` is the raw slash name (`plan`). No field differs.

### 2. Span traces and per-agent stats: PASS
- **Consumed:** `toolchain-cli.js trace summarize --run-id <id> --project-root <slot>` exited 0 for both traces, in
  `--json` and text form. Output: `live/consumers/summary-<run>.json` and `.txt`.
- **Plausible:** the `/plan` trace has a wall time of 46.5 s, against a 57 s session that includes start-up. The
  `/implement-trd` trace has 42.7 s of wall time, with one agent span of 16.3 s (17:20:53.4 to 17:21:09.7). The
  transcript shows that agent launched at 17:20:53 and finishing just before 17:21:10. Unaccounted time 0, orphan
  spans 0, clock anomalies 0, warnings `[]`.
- **Form:** the agent span's end attributes come in Sunstone's `STAT_FIGURES` order: `state, last_message_ts,
  tool_calls, turns, retries, retries_reason, rate_limits, effort, model`. The values were 6 tool calls (the
  transcript shows 6), 5 turns, and `retries: null` with a reason, as Sunstone requires for a null figure. The trace
  file is `live/consumers/trace-c6b0718f-861a-4fd1-9b9b-dd3095b974b0.jsonl`, lines 2-3. No field differs.

### 3. Review run and review timing: FAIL (not exercised)
- **Field:** the whole file. No `final.json` under `.ensemble/pr-review/run/` and no review trace was written,
  because the live build ran no end-of-run `/code-review` (`live/implement.jsonl`: one `Agent` call, no `Skill` or
  `Workflow` call).
- **Consumer output:** none. `pr-review-timing.js` had nothing to read. Driving the review-run writer by hand would
  have meant inventing ledger rows for a review that never happened, so it was not done.
- **Earlier evidence, not this run:** the review-runs feature compared `final.json` key order and the timing output
  with Sunstone's code on built fixtures. See `.claude/verification-notes.md`, "Exercising
  review-runs-in-sunstone-form".

### 4. Review wall-time cohort: PASS (real data)
- **Input:** `node packages/core/scripts/review-cohort.js baseline --out review-cohort/baseline-cohort.json`. It reads
  this repository's past end-of-run reviews from the records refs: 73 runs across 39 PRs.
- **Consumed:** `{"action":"summarize","cohort":…} | pr-review-cli.js walltime` exited 0. Output:
  `review-cohort/sunstone-summarize.json`.
- **Plausible:** six tier/round strata, with medians from 1.66 min (low, re-review) to 7.98 min (high, first). Bigger
  PRs take longer and first reviews take longer than re-reviews. 0 excluded.
- **Form:** our `review-walltime.js walltime` output is byte-identical to Sunstone's (`ours-summarize.json`), and the
  document's embedded `metrics` block equals Sunstone's summary minus `ok`. No field differs.

### 5. PR cohort metrics: PASS
- **Input:** `pr-metrics.js collect --since 2026-11-20 --until 2026-12-03 --repo FortiumPartners/ensemble-vnext`.
  Read-only `gh`: 36 merged PRs and 2 revert commits. Saved in `pr-cohort/cohort-input.json`, kept local because it
  holds raw PR comments.
- **Consumed:** `pr-review-cli.js metrics < cohort-input.json` exited 0 (`pr-cohort/sunstone-metrics.json`).
- **Plausible:** `prCount` 36, with 0 human approvals and 0 human comments. That is right for this repository, where
  PRs merge under Forge with no human review. `meetsMinSpanDays: false` is correct, because the window was 12 days.
- **Form:** our `pr-metrics.js metrics` over the same input is **byte-identical** (`ours-metrics.json`). No field
  differs.

### 6-8. Beads: estimate-actual, trd-cli status and list, workstream-status: PASS\*
- **Input:** `beads.js scaffold` over the real `docs/TRD/add-truncate.md` (`live/beads-driven/01-scaffold.txt`). It
  created 1 epic, 1 phase bead and 2 task beads. A second scaffold created 0. Then, in a real build's order: claim
  task 1, close it through our real SubagentStop hook `beads-lifecycle.js`, claim task 2, close it through the hook,
  `settle`, the `phase` gate, `close-epic` (`04-lifecycle-real-order.txt`). The store was read with `br list --all
  --limit 0 --json` (`br-list.json`).
- **Consumed:** all three exited 0. Output in `live/consumers/`: `estimate-actual.json`, `trd-cli-status.json`,
  `trd-cli-list.json`, `workstream-status.json`.
- **Plausible:**
  - `estimate-actual` lists both tasks, each 1 h estimated against 0.02 h actual (the driven lifecycle took about a
    minute). Median ratio 0.02, and `withoutEstimate` 2, which is the epic and the phase bead, as Sunstone counts
    them.
  - `trd-cli status` gives `bead_counts {total 3, closed 3}` and `completion_pct` 100: the phase bead and the two
    tasks, with the epic excluded by Sunstone's own rule.
  - `workstream-status` gives 2 tasks, both closed.
- **Form:** titles, types, labels and blocks edges match Sunstone's scaffold, with two differences:
  - **Task title text loses backticks.** We write ``[trd:add-truncate:task:FIX-001] - [ ] **FIX-001**: Add
    truncate(text, max) to src/text.js and export it (1h)``. Sunstone copies the task line verbatim, so it would
    keep the backticks. Cause: our parser strips them from the description cell (`packages/core/lib/trd-parser.js:116`),
    and `beads-plan.js:247` builds the title from that cell. No consumer reads past the `[trd:…]` prefix and the
    `(Nh)` estimate, so no metric changes.
  - **The gate comment prints an empty integration figure:** `Quality gate result: PASS | unit: 100% | integration:
    | strategy: unit`. This is deliberate (`.claude/lib/sunstone-reqs.js:690-701`, where beads pass `''` for a null
    figure). No Sunstone code parses the comment.
- **Seen while driving:** real `br` 0.6.0 refuses to claim a task whose blocker is still open (`cannot claim blocked
  issue`, `03-failures.txt`). In a real build that does not arise, because the hook closes a task before its
  dependent is claimed. Each refusal was logged and the run went on. The first pass, in the wrong order, also left an
  extra gate comment on the phase bead.

### 9. Requirement status: FAIL (figures not plausible; form identical)
- **Consumed:** `sunstone-reqs.js req-status docs/TRD/add-truncate.md --state-dir .trd-state/add-truncate` exited 0
  (`live/consumers/req-status-ours.json`). Its top-level and per-requirement keys and order are identical to
  Sunstone's `trd-cli.js req-status` output.
- **Field:** `requirements[].status` and `summary`. Our line reports `{"SATISFIED":1,"NOT_PLANNED":3}`: objectives
  O1-O3 are `NOT_PLANNED`, though the delivered tests cover all three and pass 8 of 8.
- **Why:** both sides apply Sunstone's rule, "a requirement whose tasks include no test task is `NOT_PLANNED`"
  (`.claude/lib/sunstone-reqs.js:351`, Sunstone `trd-checks.js:492`). `/plan` wrote the implementation task, FIX-001
  (serves O1, O2, O3), without its tests, and put every test in FIX-002, which serves only O4
  (`live/work/slot-1/docs/TRD/add-truncate.md:83-84`). A dashboard would show a fully tested change as 75% unplanned.
- **Consumer output, Sunstone over the same TRD:** `{"checklist":{"total":0,…},"requirements":[],…}`
  (`req-status-sunstone.json`). Sunstone's parser reads only `- [ ] **ID**` checklist lines, and our TRDs use table
  rows, so it sees nothing. That is why our req-status line exists; it is not a separate defect.

### 10. Eval results: PASS
- **Input:** one real eval, `eval/frontend-design-mini.yaml`, with one baseline arm and one with-skill arm, a repeat
  of 1, and a binary check. It ran with `run-eval.js` under `EVALS_REPO_ROOT=eval/root` (Sunstone switch on): rc 0,
  2 sessions, $0.30. It wrote `eval/root/evals/results/default-2026-12-03T17-18-12-962Z.json` and
  `eval/root/evals/baselines/claude/frontend-design.json`.
- **Consumed:** `EVALS_RESULTS_DIR=… EVALS_BASELINES_DIR=… node evals/compare.js --json` exited 0
  (`eval/consumers/compare.json`): status `ok`, with-skill rate 1 → 1, uplift 0 → 0, no store errors.
- **Plausible:** both arms wrote the page, so uplift 0 is right. Records carry the reported model `claude-opus-5-5`;
  the suite log's top-level `model: "default"` and its file name follow Sunstone's rule when no `--model` is given
  (`run.js:718-723`). The comparison is against a baseline written by the same run, so it only shows the files are
  read and compared, not a regression check. No field differs.

### 11. Eval coverage: FAIL
- **Field:** the skill layout that `coverage.js` reads, plus `evals/skills/<skill>/eval.json`. Sunstone looks for
  `packages/<package>/skills/<skill>/SKILL.md` (Sunstone `evals/lib/coverage.js:69-98`). Ours is
  `packages/skills/<skill>/SKILL.md`, and we write no `eval.json` per skill.
- **Consumer output:** the `coverage.js` CLI reads only its own repository and has no root override, so its
  unchanged `computeCoverage({repoRoot, skillsDir, exemptionsFile})` was called on this checkout. It returned
  `{"rows":[],"errors":[],"counts":{"evaluated":0,"exempt":0,"missing":0,"total":0}}`, with the text `total 0: 0
  evaluated, 0 exempt, 0 missing` (`eval/consumers/coverage-sunstone-over-ours.*`).
- **Ours:** `sunstone-evals.js coverage --json` produces Sunstone's `{rows, errors, counts}` shape over our skill
  list (`eval/consumers/coverage-ours.json`). It lists `frontend-design` as `missing` even after the eval above,
  because "evaluated" means an eval definition exists, not that a result does. A shared dashboard that runs
  Sunstone's `coverage.js` over our repository would show zero skills.

### 12. Command lifecycle events: PASS
- **Setup:** a scratch project (`lifecycle/proj`) holds the slot's `.claude/` runtime, `.ensemble/hooks.yaml` with one
  shell handler, `node ./rec.js`, that appends its stdin, and a throwaway `HOME` (`lifecycle/home`). It was trusted by
  **Sunstone's own** `lifecycle.cjs trust`, which wrote `home/.ensemble/trusted-hooks.json`. Our real hooks
  (`router.py` on UserPromptSubmit, `notify-complete.sh`, `command-log.js` on Stop and SessionEnd) were fed the
  payloads Claude Code sends. The same handler then recorded Sunstone's `lifecycle.cjs` for comparison.
- **Consumed:** our sender honoured Sunstone's trust record and delivered 6 events (`lifecycle/events-ours.jsonl`):
  `/plan` succeeded, `/plan` was cancelled at session end, and `/create-prd` failed (it ended STUCK).
- **Plausible:** durations of 148-364 ms match the gaps between the driven hook calls. `password=hunter2` arrives as
  `password=[REDACTED]`, as in Sunstone's events.
- **Form:** each event kind has Sunstone's exact key order: `event, run_id, command, arguments, cwd, session_id,
  timestamp[, outcome, duration_ms[, reason]]`. The JSON is compact, the command is `ensemble:<name>`, and the
  handler gets the same environment variable set as under Sunstone (`env-ours.txt` vs `env-sunstone.txt`). One
  difference in content, not form: our `failed` reason is the command's own STUCK summary (`no source given`).
  Sunstone's Claude adapter fails only with fixed strings, but `reason` is a free string in its payload.

## What did not run as planned
- **The live build skipped its own pipeline.** The headless `/plan` run behaved: a light TRD in 57 s, with `(1h)`
  estimates because beads mode is on. The headless `/implement-trd docs/TRD/add-truncate.md` run in the same slot
  read the TRD and sent both tasks to one `agent-implementer`. It wrote no `implement.json`, ran no phase workflow,
  scaffolded no beads, and ran no `/code-review`, audit or verification. Its own readout says so
  (`live/implement.jsonl`). The command was loaded in that session (it is listed under `slash_commands`), and
  `Workflow` and `Skill` were available. `/task` runs each step once, so the build was not repeated. Formats 6-9
  were therefore driven with our writers over the real TRD and build, and format 3 could not be exercised.

## Follow-ups (none acted on)
1. Re-run a full `/implement-trd` in a fixtures slot that actually follows its pipeline (phase workflow, beads,
   end-of-run `/code-review`), then exercise format 3 (review run and `pr-review-timing.js`) and repeat formats 6-9
   with beads written by the live build. Evidence: format 3 above; `live/implement.jsonl`.
2. Find out why a headless `/implement-trd` on a two-task light TRD bypassed the command and dispatched one
   implementer, and whether it happens outside fixtures. Evidence: `live/implement.jsonl`, lines 9-15.
3. Make requirement status plausible for TRDs whose tests sit in a separate task. Either `/plan` gives each
   implementation task its own tests or a `-TEST` task, or our req-status line treats a test task that names an
   objective's implementation task as that objective's test. Evidence: format 9.
4. Decide whether eval coverage should be readable by Sunstone's `coverage.js`. That would mean a Sunstone-shaped
   `packages/<package>/skills/` layout view and per-skill `evals/skills/<skill>/eval.json`. Otherwise, record that
   coverage is reported only through our `sunstone-evals.js coverage`. Evidence: format 11.
5. Minor: keep backticks in bead task titles so they equal Sunstone's verbatim checklist line (format 6-8, title
   text; `trd-parser.js:116`). No metric depends on it.
