# Spike: what `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP=1` governs on Claude Code 2.1.337

Date: 2026-12-04. Report only; no code changed. Installed CLI: **2.1.337** (`claude --version`).

## Answer

- **No Ensemble hook uses `asyncRewake`** (or `async`). Every hook shipped in the three settings files, the plugin `hooks.json` files and the hook manifest is a foreground `command` hook. The one exception is the `discipline-stop` judge on `Stop`, which is a foreground `prompt` hook.
- **The cap now governs two counters**, not one. Both read the same variable, which defaults to 8, and `0` turns a counter off.
  1. **Foreground Stop/SubagentStop blocks.** This is the counter Ensemble relies on, and it is unchanged. discipline-stop still gets exactly one corrective turn in a row.
  2. **Background `asyncRewake` wakes.** This counter is new in 2.1.333. With the cap at 1, a second quick wake in a row is held back to the next turn instead of starting one. **No Ensemble hook is affected.** Any `asyncRewake` hook that an owner or another plugin adds to an Ensemble project is affected.
- **Recommendation: keep `"1"`.** The value still does exactly what Ensemble set it for. The new effect touches only hooks Ensemble does not ship, and it holds their output rather than dropping it. The documentation should name the second counter (follow-up 1).

## 1. Hooks Ensemble ships (all foreground)

Sources read: `.claude/settings.json`, `packages/full/.claude/settings.json`, `packages/core/templates/claude-directory/settings.json` (all three identical), `packages/core/hooks/hooks.manifest.json`, `packages/full/hooks/hooks.json` (empty) and `packages/router/hooks/hooks.json`. A search of the whole repository for `asyncRewake` / `rewake` finds nothing.

| Event | Hook | Type | Can it block? |
|---|---|---|---|
| Stop | discipline-stop | prompt (`claude-sonnet-5`, 60s) | **yes**, the only blocking Stop hook |
| Stop | command-log.js | command | no. On Stop it returns at most a `systemMessage`. Its `decision: block` path runs only in `start` mode, called from the router on UserPromptSubmit |
| Stop | notify.sh | command | no |
| SubagentStop | status.js, dispatch-ledger.js, beads-lifecycle.js | command | no. None of them exits 2 or returns a decision |
| UserPromptSubmit, PostToolUse, SubagentStart, SessionStart, SessionEnd, PreCompact | router.py, formatter.sh, usage-telemetry.js, dispatch-ledger.js, session-context.js, runtime-refresh.sh, command-log.js, precompact.js | command | not counted by the Stop counter |

## 2. What the docs and changelog say

- **2.1.333 changelog:** "Fixed an `asyncRewake` hook that keeps exiting quickly with code 2 waking Claude in an endless loop; wakes now stop after 8 in a row (`CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` changes it)".
- **Hooks reference, command-hook fields:** `asyncRewake`: "If `true`, runs in the background and wakes Claude on exit code 2…"
- **Env-vars page** (read from a summary, not verbatim): the cap is the "maximum number of consecutive times a Stop or SubagentStop hook may block the turn from ending before Claude Code overrides it and ends the turn anyway (default: 8). Set to `0` to disable the cap." The page does not mention the `asyncRewake` counter.
- **2.1.336:** "a `/goal` at its Stop-hook limit". This confirms that `/goal` uses the same Stop-hook limit (see §3.1).
- **Gaps:** the changelog for 2.1.320–2.1.329 and the "Run hooks in the background" section of the hooks page were not read verbatim. The binary reading below is the primary evidence.

## 3. What the 2.1.337 binary does

Read from `~/.local/share/claude/versions/2.1.337`. The code is minified, so the names below are its own.

### 3.1 Foreground Stop/SubagentStop counter (unchanged)

```
let Co = CLAUDE_CODE_STOP_HOOK_BLOCK_CAP ?? 8;
if (Co > 0 && Qt > Co) { /* "A hook blocked the turn from ending Qt consecutive times—overriding and ending turn." */ ... return {reason:"completed"} }
... guards: { stopHookActive: true, stopHookBlockingCount: Qt }
```

- **Cap 1:** the first block continues the turn (one corrective turn). A second block in a row ends the turn with a warning. On the main thread, outside teammates, it also raises a high-priority "stop-hook-block-cap" notification.
- **When the count resets:** a continuation that calls ordinary tools resets the count to 0. It survives only a turn whose tool calls are all goal-housekeeping tools (for example `ProposeGoal`). So "one in a row" means one block with no real work between it and the next block, not one block per session.
- **`/goal` shares this counter.** It registers itself as a session `Stop` hook, and a `not_met` verdict is a blocking error. Under cap 1, a `/goal` turn that ends twice in a row without real tool work is cut off. A goal whose continuations do work keeps resetting the count. This is not new behaviour, but the Ensemble docs do not state it.
- **discipline-stop: no change** from what `.claude/rules/async-discipline.md` (Override) describes.

### 3.2 Background `asyncRewake` counter (new since 2.1.333)

```
function KTn(event, command, durationMs) {
  let g = CLAUDE_CODE_STOP_HOOK_BLOCK_CAP ?? 8;
  if (g <= 0 || !EVENTS.has(event)) return true;              // EVENTS: UserPromptSubmit, SessionStart, InstructionsLoaded,
                                                              // PreCompact, PostCompact, SubagentStop, MessageDisplay, Stop, StopFailure
  wakes.set(event+" "+command, durationMs >= 2000 ? 0 : (wakes.get(...) ?? 0) + 1);
  if (sum(wakes) <= g) return true;                           // wake normally
  if (durationMs >= 60000) return true;                       // long-running hooks always wake
  notify("A background hook woke Claude g consecutive times—holding its output for the next turn. ...");
  return false;                                               // output delivered passively: "(started no turn: hook wake limit reached)"
}
```

The wake counts reset at the start of each new main-thread turn that is not itself a stop-hook continuation, and after a normal tool-use turn.

**What cap 1 does here:**
- Only hooks with `asyncRewake: true` on the listed events are counted.
- A wake from a hook that ran for at least 2s resets that hook's count.
- The count is **summed across all such hooks**. So two different quick background hooks, each waking once in a row, already exceed a cap of 1.
- Hooks that run for 60s or longer always wake.
- Over the cap, the output is not dropped. It is attached to the next turn without starting one.

**Effect on Ensemble:** none, because no Ensemble hook sets `asyncRewake`. Because the cap lives in project settings `env`, it applies to every `asyncRewake` hook in an Ensemble project, including user-level hooks and other plugins' hooks. With cap 1, such a hook gets one quick wake in a row instead of eight.

## 4. Should the value change?

**No. Keep `"1"`.**
- Raising it would weaken the discipline-stop loop guard, which is the reason it exists. The judge does not reliably honour `stop_hook_active`: the 2026-09-23 transcript shows five blocks in a row under the old default of 8.
- `0` would turn both counters off.
- The new effect only touches hooks Ensemble does not ship, and it holds their output to the next turn rather than losing it.
- No separate variable exists for the `asyncRewake` counter, so the two cannot be set independently.
- If a future Ensemble hook needs `asyncRewake`, revisit this then. Such a hook should run for at least 2s (or 60s), or accept that its output is held.

## 5. Follow-ups (for the owner; not acted on)

1. Add the `asyncRewake` counter and the `/goal` sharing to `.claude/rules/async-discipline.md` (Override), its template copy and `docs/reference/hooks.md`. Today they say the cap means "one corrective turn" and name only Stop/SubagentStop.
2. Confirm §3.1 and §3.2 with a live probe in a fixture slot, in the style of `docs/modernization/probes/U3-loop-bound.md`. This report comes from reading the binary and the docs, not from an observed run.
