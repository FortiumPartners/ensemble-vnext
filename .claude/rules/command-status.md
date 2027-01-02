# Command-status discipline

Required of every workflow command.

## The three banners

Use literally.

### 1. DISPATCHED (turn ends with work in flight)

Emit **right before ending** a turn that awaits subagents, teammates or a wake-up:

```
[STATUS: /<command-name>] DISPATCHED → <count> <kind> in flight: <names>
   waiting on: <observable signal>
   next wake: <"auto-deliver on completion" | ScheduleWakeup ETA, external waits only | "/goal condition">
```

Schedule no fallback wake-up for work Claude Code already tracks (a `Workflow`, a background
`Agent` or `Bash`). `ScheduleWakeup` is for state the harness cannot see: a CI run, deploy or remote queue.

### 2. RESUMED (turn starts after a wake)

Emit **as the turn's first line**:

```
[STATUS: /<command-name>] RESUMED → <reason>
   completed since last turn: <summary or "none">
```

### 3. COMMAND COMPLETE / COMMAND STUCK (the LAST line of the final turn)

End on one of these (STUCK when unrecoverable):

```
═══ COMMAND COMPLETE: /<command-name> ═══
<one-line summary: what was produced / accomplished>

═══ COMMAND STUCK: /<command-name> ═══
Reason: <one-line>
Next:   <what would unblock — usually a user decision or external fix>
```

Nothing follows it. It is for the whole command only: not phase boundaries or teammate
handoffs; across many wake-ups, only the completing turn.

## The readout: four sections, always, in this order

**Every command that finishes work emits it immediately before its `COMMAND COMPLETE`
banner**.
An empty section says "none" in one line; never pad.

- **STATE**: what exists and doesn't, as on disk: files written, tasks done and not, tests passing
  or failing. Say what proves a "done"; name what didn't happen here, never bury it in ISSUES.
- **DECISIONS**: unasked choices the owner would want to know (defaults, approaches,
  documented decisions overridden) and what they rule out, one line each with the reason.
- **ISSUES**: what is wrong or unresolved and who must act; other findings belong in the artifact.
- **NEXT**: the few steps to take now (usually one to three), numbered, in order, or "nothing —
  this is done"; never a menu. Each step is a line saying what to do, with one fenced block per
  slash command under it, nothing else inside (one-tap copy). Other steps (merge, PR,
  commit) are the line alone, never a shell command.

**Length: one screen**; overflow points at a document.
**The command's closing prose too**: don't narrate the run (dispatches, stage returns); say
what the owner needs to know and do next.

### Write for someone who was not in the session

For readouts and replies alike:

- **Name the thing, then its id**: "the clamp-order defect (FIX-001)", never "FIX-001" alone.
- **No internal vocabulary without its meaning** ("tier AUTO", "grounding"): gloss it once.
- **State outcomes, not activities**: "3 of 4 tasks built; the fourth needs a decision from you".
- **Numbers need their unit and their baseline**: "677s, was 341s" beats "improved latency".

## Optional: PHASE banner

Long multi-phase commands (`/implement-trd`, `/audit-build`, `/plan --implement`) emit at
phase boundaries `[STATUS: /<command-name>] PHASE <N>/<M> COMPLETE → <summary>`.

## Every command also

See `.claude/contracts/command-completion.md`.

- **Run records** (`.trd-state/`) go to the records ref, never into a commit; read the contract before the first write.
- **Documents** publish only if asked (`--publish`/setting), via `.claude/lib/artifacts.js`; **Never publish a document holding a credential**.
- **Notify:** every command runs `.claude/hooks/notify-complete.sh "<cmd>" "<complete|stuck>" "<summary>"` on its COMMAND COMPLETE or STUCK turn (it also tells the Stop judge no command is active; a `--chained` run leaves it to its caller); long-running ones also push-notify.

## Enforcement

No hook checks banners; a command ending with neither COMPLETE nor STUCK is a bug to fix.

**Exception: a command that CHAINS into another** emits no banner; the chained run's banner
ends it (`/plan --implement` invokes `/implement-trd`). `/implement-trd --chained` (from
`/verify-build`), `/audit-build --chained` (from `/implement-trd`) and `/refine-trd --chained`
(from `/plan --implement`) emit none; the caller's ends the run. Likewise `/plan --implement` on a sweep list chains `/sweep` then
`/verify-build`: `/sweep --chained` and `/verify-build --chained` emit none and skip
`notify-complete.sh`, so the run ends on `/plan`'s or `/implement-trd`'s banner. **One banner
per RUN, not per command name.**

History: `FortiumPartners/ensemble-vnext`, `docs/rules-history/command-status.md`.
