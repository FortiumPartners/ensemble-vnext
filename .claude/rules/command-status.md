# Command-status discipline

**Status:** active. Required of every workflow command.

## The three banners

Use these literal forms.

### 1. DISPATCHED (turn ends with work in flight)

After spawning subagents/teammates or scheduling a wake-up, when ending the turn to await
them, emit **right before ending the turn**:

```
[STATUS: /<command-name>] DISPATCHED → <count> <kind> in flight: <names>
   waiting on: <observable signal>
   next wake: <"auto-deliver on completion" | ScheduleWakeup ETA, external waits only | "/goal condition">
```

Schedule no fallback wake-up for work Claude Code already tracks (a `Workflow`, a background
`Agent` or `Bash`): each re-invokes the session on completion, and a leftover timer keeps it
reading busy. `ScheduleWakeup` is for state the harness cannot see: a CI run, a deploy, a remote queue.

### 2. RESUMED (turn starts after a wake)

On re-entry via ScheduleWakeup, a teammate SendMessage or /goal looping, emit **as the first
line** of the turn:

```
[STATUS: /<command-name>] RESUMED → <reason>
   completed since last turn: <summary or "none">
```

### 3. COMMAND COMPLETE / COMMAND STUCK (the LAST line of the final turn)

A finished command ends on one of these (STUCK when unrecoverably stuck):

```
═══ COMMAND COMPLETE: /<command-name> ═══
<one-line summary: what was produced / accomplished>

═══ COMMAND STUCK: /<command-name> ═══
Reason: <one-line>
Next:   <what would unblock — usually a user decision or external fix>
```

It is the **LAST line of the turn**, nothing after it, and only for the whole command: not phase
boundaries or teammate handoffs; across many wake-ups, only the turn that completes it.

## The readout: four sections, always, in this order

**Every command that finishes work emits a readout immediately before its
`COMMAND COMPLETE` banner**, with these four names in this order:

```
STATE      what exists now, and what does not
DECISIONS  what was chosen, and what it rules out
ISSUES     what is wrong or unresolved, and who has to act
NEXT       the steps to take now, in order, ready to run
```

An empty section says "none" in one line; never pad.

- **STATE**: what is true on disk: files written, tasks done and not done, tests passing or
  failing. Say what proves a "done"; a part that didn't happen is named here, never buried in ISSUES.
- **DECISIONS**: choices the owner didn't make and would want to know (a default applied, an
  approach taken, a documented decision overridden), one line each with the reason.
- **ISSUES**: a finding nobody must act on belongs in the artifact, not here.
- **NEXT**: the few steps to take now (usually one to three), numbered, in order, or "nothing —
  this is done"; never a menu. Each step is a line saying what to do; one fenced block per slash
  command goes under its line, nothing else inside, for a one-tap copy. A step that is not a slash
  command (a merge, a PR, a commit) is its line alone, never a shell command.

**Length: one screen**; an overflowing section points at a document instead of reproducing it.
**This governs the command's own closing prose too**: do not narrate the run (what was dispatched,
what each stage returned); say what the owner needs to know and do next.

### Write for someone who was not in the session

For readouts and ordinary replies alike:

- **Name the thing, then its id**: "the clamp-order defect (FIX-001)", never "FIX-001" alone.
- **No internal vocabulary without its meaning** ("tier AUTO", "grounding"): gloss it once.
- **State outcomes, not activities**: "3 of 4 tasks built; the fourth needs a decision from you".
- **Numbers need their unit and their baseline**: "677s, was 341s" beats "improved latency".

## Optional: PHASE banner

Long multi-phase commands (`/implement-trd`, `/audit-build`, `/plan --implement`) emit at each
phase boundary `[STATUS: /<command-name>] PHASE <N>/<M> COMPLETE → <summary>`.

## Every command also

- **Run records** (`.trd-state/`) go to the records ref, never into a commit: `.claude/contracts/command-completion.md`.
- **Documents** are published only through the resolver (`.claude/lib/artifacts.js`); **Never publish a document holding a credential**: `.claude/contracts/command-completion.md`.
- **Notify:** every command runs `.claude/hooks/notify-complete.sh "<cmd>" "<complete|stuck>" "<summary>"` on its COMMAND COMPLETE or STUCK turn (it also records that no command is active, which the Stop judge reads; a chained run leaves it to its caller), and long-running commands also send a push notification: `.claude/contracts/command-completion.md`.

## Enforcement

No hook checks these banners; a command ending with neither COMPLETE nor STUCK is a bug to fix.

**Exception: a command that CHAINS into another** emits no banner; the chained
run's banner ends it. `/plan --implement` invokes `/implement-trd`; `/implement-trd --chained` (called by `/verify-build`) and `/audit-build --chained` (called by
`/implement-trd`) emit none, and the caller's banner ends the run. Likewise
`/plan --implement` on a sweep list chains `/sweep` then `/verify-build`:
`/sweep --chained` and `/verify-build --chained` emit none and skip `notify-complete.sh`, so
the run ends on `/plan`'s or `/implement-trd`'s banner. The invariant is **one banner per RUN,
not one per command name**.

---

History: `FortiumPartners/ensemble-vnext`, `docs/rules-history/command-status.md`.
