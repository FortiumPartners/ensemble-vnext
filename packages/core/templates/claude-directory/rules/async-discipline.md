# Async-discipline rule

**Status:** active. Case A of the model-judged `Stop` hook `discipline-stop` (source
`packages/core/hooks/prompts/discipline-stop.source.md`).

## The rule

**Never claim async work** ("I'll let you know", "running in the background", "I'll report
back") without one of these **in the same turn**:

1. `Agent({run_in_background: true, …})`
2. `ScheduleWakeup({delaySeconds, …})`
3. `Monitor`
4. `/goal <condition>`: **the one with no bound, so not first**; only for conditions
   machine-checkable AND reachable (else prefer `ScheduleWakeup`).

Otherwise **do the work synchronously and report inline.**

## What counts as "async machinery in flight"

- `hookData.background_tasks` non-empty. **Exception: `Bash({run_in_background: true})` does
  not appear there** yet does notify: a turn naming a checkable process (task id, PID, log
  file) is allowed. A platform-armed task (an artifact's live-updates watch) does not count.
- `hookData.session_crons` non-empty (`ScheduleWakeup` / `/schedule`).
- `Monitor` or `/goal` active: `Stop` does not fire.

## Teammate spawns — auto-delivery satisfies the rule

A teammate's `SendMessage` re-invokes the lead; a `ScheduleWakeup` or `/goal` alongside is
optional.

## What counts as a violation (judged, not pattern-matched)

An ASSERTION in the final message, however phrased, that something will notify or resume you,
unbacked by the payload. Talk *about* such claims (rules, quoted examples) is not one;
ambiguous fails open. **No "about to" escape**: "I'm going to dispatch those three now," turn
ends, nothing dispatched, is a violation. Narration followed by doing it in the same turn is
fine.

### How the platform actually asks the question

The hook arrives as a stopping `Condition:` where "unclear" means **block**; write the prompt
source for that.

## Override

**Loop guard:** `stop_hook_active` is not reliably honoured; the bound is
`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP="1"` in settings `env`. A judge error or timeout allows.
`Stop hook error: …` is how a block displays (upstream, anthropics/claude-code#62139); do not
diagnose it. An allow is silent or says `no case A or B`; longer is worth measuring
(`hook-verdict-rate.js`).

**No kill switch, runtime or build-time.** To change or disable: edit the source, run
`build-judge-prompts.js` then `generate-hooks-artifacts.sh`, deliver via `--refresh`. Never set
`if` on a `Stop`/`SubagentStop` hook: with no tool call to match, it silently disables the hook.

## SubagentStop has no model judge

Removed; **the lead's `Stop` guard is unaffected**.

## Orchestration pattern: dispatch, end the turn, nudge only if late

Dispatch with `Agent({run_in_background: true, name: "be-001", ...})` and **end the turn**:
completion re-invokes you, so no fallback `ScheduleWakeup`. That (unavailable to subagents) is
for external waits only: CI, deploy, remote queue.

For long-running work, read the ledger, not memory:
`node .claude/hooks/dispatch-ledger.js --open` (`--json`, `--session <id>`) lists subagents not
yet stopped; a stalled-but-running agent shows only there. Nudge it with `SendMessage` (context
intact). File: `.trd-state/<feature>/dispatch.jsonl` (else `_dispatch.jsonl`), last event per
`agent_id` (`prompt_id` is unstable).

History: `FortiumPartners/ensemble-vnext`, `docs/rules-history/async-discipline.md`.
