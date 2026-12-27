## Intended Change

size: 14 authored files (test-baseline.js, implement-start.js and their tests, eight command and contract text files, two prose tests), plus their vendored copies under `.claude/` and one CHANGELOG entry.

Root cause [read]: the gate prompt orders the full suite and the gate agent runs before the command's narrowing rule, so that rule only ever sees a finished full run.

predecessor: the battery fix for issue #156 (merged 2026-11-16, c245fd72) already provides: reuse of a same-tree run, related-test narrowing rules, background running, the base-branch baseline, and `implement-trd-battery.test.js`. This change reuses all of them and extends them to the gate agent's prompt.

What runs, before and after:

| Point | Before | After |
|---|---|---|
| Phase gate (gate agent) | every suite in full | unit in full; integration and e2e related to the phase's files (full on the triggers in O1) |
| Re-gate after a failed phase or a one-task fix | every suite in full again | unit in full; previous failures plus tests related to what changed since that gate |
| After the last phase, before review and audit | nothing | every suite in full (reused if this exact content already ran in full) |
| At an audited close | nothing (a battery run for the Sunstone report only, with the setting on) | the full record is reused, or rechecked for what changed since it |

Regression argument, and its limit: for the code the phases built, a test a phase gate ran before is still run by the narrowed gate or by the full run before review, so a regression there is caught before close, only later. Code changed **after** that run (review, audit and verification fixes) is rechecked narrowed by `rerun-scope.md`, not in full. An integration or e2e test that reaches the changed code with no import link (HTTP, database, spawned process, file read) can be missed there unless the recheck picks it. This is the brief's default, and the PR says so. Also outside the close check: `/close-feature` (the owner's say-so, including after the audit cap, whose last fix run is not re-audited), and `/ship-build`'s post-close fixes, which keep their narrowed gates, custody checks and CI.

Expected effect, **unmeasured**: in the reported run (36 to 40 minute integration suite, at least 5 full runs in one feature, about 3 to 3.3 hours of gate time on integration) this becomes one full run of 36 to 40 minutes plus the narrowed runs. Measure on that product's next run by summing the `duration` of every `record-run` for the integration suite, split by `scope`, and comparing with the 184 and 203 minute gate totals.

Live check of the wait method [ran 2026-12-27, Claude Code 2.1.358, a `verify-app` agent dispatched by `agent()` in a Workflow, headless fixture slot; transcript at `.trd-state/phase-gate-narrow/evidence/live/gate-agent-probe.jsonl`]: `Bash` with `run_in_background` is directly callable. `Monitor` is deferred and needed `ToolSearch` `select:Monitor` first. Both worked. `Monitor` returns at once and "is stopped when you give your final answer", so it cannot hold the agent's turn.

