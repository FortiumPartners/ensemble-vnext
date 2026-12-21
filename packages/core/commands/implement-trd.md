---
name: implement-trd
description: Execute TRD implementation with staged specialist delegation, dependency-tracked tasks, risk-aware debugging, and quality gates
argument-hint: "[trd-path] [--resume] [--reconcile] [--include-deferred] [--reset-state] [--verify] [--no-verify] [--chained] [--publish] [--shipping] [--sweep-flag <text>]"
version: 4.0.0
category: implementation
---

> **Usage:** `/implement-trd [trd-path] [options]` from project root with `docs/TRD/` directory.
>
> **Arguments:**
> - `<trd-path>` - Path to TRD file (optional — derived from the current branch name, or from the single in-progress, unclosed TRD, if omitted; see Step 1.2)
> - `--resume` or `--continue` - Resume from last checkpoint (attempts session resume first)
> - `--reconcile` - **Make the delivered state match the TRD.** Re-attests every task claiming
>   success against disk, reopens the ones disk contradicts, then runs everything outstanding
>   — including tasks added to the TRD since the last run. Use after `/audit-build` finds a
>   gap. NOT a synonym for `--resume`: see below.
> - `--include-deferred` - Dispatch deferred-by-design tasks (tasks listed under `## Deferred by design`) instead of setting
>   them aside and reporting them (§4.1a)
> - `--reset-state` - Clear state file and start fresh (requires confirmation)
> - `--verify` - The functional-verification pass runs **by default** (VCON O6; supersedes the
>   old opt-in default, D11): dispatches a background success-definition derive early (Step
>   3.6) and, at the tail of the run, an outcome-bearing verification loop (Step 8). Passing
>   this flag explicitly is redundant on its own, but it means something paired with
>   `--resume`: with BOTH set EXPLICITLY and a non-terminal (`outcome: null`)
>   `.trd-state/<feature>/verification-state.json` on disk, the run skips the derive pass and
>   the whole phase loop and re-enters that **interrupted** verification loop directly (§3.6
>   step 0) — never a `satisfied`/`stalled`/`stuck`/`unbuilt`/`insufficient-coverage`/`must-pass-unproven`/`setup-failure` one, which
>   is a finished loop, not one to re-enter. `--resume` **without** an explicit `--verify` never
>   takes that branch, even though verification now runs by default elsewhere in the command —
>   it keeps its existing meaning (resume the implementation checkpoint) and runs the phase loop
>   as usual.
> - `--no-verify` - Opt out of the functional-verification pass entirely: no derive agent is
>   dispatched, no `.trd-state/<feature>/success-definition.md` appears, and Step 8 is
>   skipped — Step 9's banner reads `not run (--no-verify set)`. It does not skip Step 7.3's
>   audit: the code audit still runs, and Step 9 then closes the feature on the audit alone.
> - `--publish` - Publish this run's verification report and check pages even where `ensemble.publishArtifacts` leaves that kind off by default (a standalone flag token; `ensemble.publishArtifacts: false` still wins). Passed on by `/plan --implement`; not `--implement`.
> - `--chained` - **For callers only** (`/verify-build`'s fix loop, verification-fix-loop TRD §3.3,
>   D2), never typed by hand: skips the derive pass, §3.6a's environment preflight, Step 7.3's audit,
>   Step 8, and §9.0a's publishing; emits no banner, no `notify-complete.sh`, no `PushNotification`. Ends
>   with one handoff line, `[STATUS: /implement-trd] RETURN → …`, reporting the build back to
>   its caller instead of the usual four-section readout (§3.7).
> - `--shipping` - **For `/ship-build` only** (ship-build TRD D14), never typed by hand, and valid
>   only together with `--reconcile --chained`: lets the fix run pass §1.2's closed-feature guard
>   without reopening the feature (no §1.3 branch switch, no §1.3a `current.json` write,
>   `closed.json` untouched) and skips §9.0's push, so a fix reaches the remote only through
>   `/ship-build`'s next push step, after re-verification (§3.7).
> - `--sweep-flag "<text>"` - **For callers only** (`/plan`'s sweep chain, preflight D14), never
>   typed by hand: the one-line flag `/plan` carries when a sweep file's swept fixes were
>   committed without being verified because the environment, not the code, was broken. Step 9's
>   ISSUES prints the text verbatim. It changes nothing else about the run.
>
> **Examples:** `/implement-trd`, `/implement-trd --resume`, `/implement-trd --reconcile`, `/implement-trd docs/TRD/user-auth.md`, `/implement-trd --no-verify`, `/implement-trd --resume --verify`, `/implement-trd docs/TRD/user-auth.md --reconcile --chained`

---

## User Input

```text
$ARGUMENTS
```

Parse: TRD path, `--resume`/`--continue`, `--reconcile`, `--include-deferred`,
`--reset-state`, `--verify`, `--no-verify`, `--chained`, `--publish`, `--shipping`, `--sweep-flag "<text>"`. Verification runs by default; `--no-verify` opts out;
`--verify` is still parsed explicitly, and doing so alongside `--resume` is exactly what §3.6
step 0 checks for. `--chained` (§3.7) is for callers only — `/verify-build`'s fix loop, `/audit-build`
and `/ship-build` are the things that pass it. `--shipping` (§3.7) is for `/ship-build` only. `--sweep-flag` is likewise for callers only — `/plan`'s sweep chain is the
one thing that passes it — and its text is carried to Step 9's ISSUES unchanged.

---

## Execution Model

```
PREFLIGHT -> RESUME CHECK -> PARSE TRD + BUILD GRAPH -> PHASE LOOP -> END-OF-RUN REVIEW -> AUDIT -> FUNCTIONAL VERIFICATION -> CLOSE (when verification allows) -> COMPLETE

  Functional verification RUNS BY DEFAULT (VCON O6, supersedes D11's opt-in default).
  `--no-verify` opts out of both stages (§3.6 and Step 8). `--verify` is still accepted explicitly
  and is redundant on its own -- the one place it still changes behaviour is paired
  with `--resume` (composition note, §3.6 step 0).

Phase Loop (per phase N):
  mark this phase GROUP's tasks in_progress (state-write-before-dispatch)
  -> Workflow(implement-phase, {trd, phase: N, tasks, gate, project})
       (per task, inside the workflow: IMPLEMENT -> checks -> [self-debug on fail])
       (phase gate, inside the workflow: verify-app; review runs once, at Step 7)
  -> command runs the full deterministic battery (resolved per project) at the phase gate
  -> on failure: retry the WHOLE phase (whole-phase retry, capped) or STUCK
  -> checkpoint + commit + PHASE banner -> next phase (no pause)
```

---

## Step files

This file is the core. The rest of the command is in the step files below, in the order they run.
Every `§` and `Step` number is found through this table.

1. Open a step file only with the Read tool, never `cat` or another shell command, one file at a
   time, and only when its step first starts in this run: never ahead of that step or its Read when.
   Do not act on a step from memory of its file. A file already read is read again only after a
   compaction (rule 3).
2. **Read when** governs only this command's own run, with its own flags and settings. A session
   sent here by another command, such as `/verify-build` or `/audit-build` saying "read
   /implement-trd §8.1a and follow it", opens the file of the row that lists the cited number,
   whatever that row's Read when says.
3. After a compaction, follow **Re-reading after a compaction**, below, before acting.
4. A step file that cannot be read is a STUCK condition naming the file, ended as §10.1 ends one:
   under `--chained`, the line `[STATUS: /implement-trd] RETURN → STUCK: cannot read <file>` and no
   banner; otherwise `═══ COMMAND STUCK: /implement-trd ═══` with a `Reason:` naming the file and a
   `Next:` saying to restore it with `/rebase-project`.

| Sections | File | Read when |
|---|---|---|
| Step 1: §1.0, §1.1, §1.2, §1.3, §1.3a, §1.4, §1.5, §1.6 | `.claude/contracts/implement-trd-1-preflight.md` | always |
| Step 2: §2.1, §2.1a, §2.2 | `.claude/contracts/implement-trd-2-resume-flags.md` | only with --reset-state, --reconcile, --resume or --continue |
| Step 2: §2.3, §2.4 | `.claude/contracts/implement-trd-2-state-check.md` | always |
| Step 3: §3.1 | `.claude/contracts/implement-trd-3-parse.md` | always |
| Step 3: §3.1b | `.claude/contracts/implement-trd-3-beads.md` | only with ensemble.beads on (§3.1b: `node .claude/lib/beads.js enabled --text` reports it) |
| Step 3: §3.2, §3.3, §3.4, §3.5 | `.claude/contracts/implement-trd-3-delegation.md` | always |
| Step 3: §3.6 | `.claude/contracts/implement-trd-3-derive.md` | unless --chained. Under --no-verify, read it for §3.6 step 1's PRD resolution order, which §7.3 uses, and dispatch nothing from it. On --resume --verify it holds §3.6 step 0's gate |
| Step 3: §3.6a | `.claude/contracts/implement-trd-3-environment.md` | unless --chained (--no-verify does not skip §3.6a: its owner-rules notices and needs-owner environments reach Step 9) |
| Step 3: §3.7 | `.claude/contracts/implement-trd-3-chained.md` | only with --chained (--shipping is valid only with --chained) |
| Step 4: §4.0, §4.1, §4.1a, §4.2, §4.3, §4.4 | `.claude/contracts/implement-trd-4-phase-loop.md` | always |
| Step 5: §5.1, §5.2, §5.3, §5.4 | `.claude/contracts/implement-trd-5-checkpoint.md` | always, when Step 4 starts |
| Step 6 (state file schema) | `.claude/contracts/implement-trd-6-state.md` | always (read at §2.3, which validates against its schema) |
| Step 7: §7.2, §7.3 | `.claude/contracts/implement-trd-7-review-audit.md` | always |
| Step 8 (introduction) | `.claude/contracts/implement-trd-8-verify-intro.md` | always |
| Step 8: §8.1, §8.1a, §8.1b, §8.2, §8.3, §8.4, §8.5 | `.claude/contracts/implement-trd-8-verify.md` | unless --no-verify or --chained |
| Step 9: §9.0, §9.0a, §9.1 | `.claude/contracts/implement-trd-9-completion.md` | always |
| Step 10: §10.1, Error Handling, Task Priority, Task Timeout, Compatibility | `.claude/contracts/implement-trd-10-stuck-errors.md` | always: when Step 4 starts, or at the first failure or STUCK condition if that comes earlier |

### Re-reading after a compaction

Before acting: (1) re-read `.trd-state/<feature>/session-log.md`; (2) find the current step with
the rule below; (3) re-read every file this run's flags and settings pulled in: `2-resume-flags`
with --reset-state, --reconcile, --resume or --continue, `3-beads` with ensemble.beads on,
`3-chained` under --chained; (4) re-read the current step's files and the files it takes inputs
from, as the table after the rule gives them. A step file that cannot be read is STUCK (rule 4);
never carry on from memory.

### Finding the current step after a compaction

This applies after a compaction only. A run started with --resume or --continue begins at Step 1
and finds its place through §2.2 and Step 4's `phase_cursor`. Read
`.trd-state/<feature>/implement.json`; the first line that matches decides.

1. No `implement.json`: Step 1.
2. Started with --resume or --continue and an explicit --verify, and
   `.trd-state/<feature>/verification-state.json` has a top-level `outcome` of `null`: Step 8, at
   §8.2. Steps 4 to 7 do not run on this path.
3. Every task `pending` and no checkpoint (Step 1.0's start file): Step 1. Steps 1 to 3 run again.
4. A task whose status is neither `success` nor `deferred`: Step 3 from §3.1, then Step 4 at
   `phase_cursor`. Step 3 runs again, each file as its Read when holds. Do not run Steps 1 and 2 again.
5. Step 7 not proven done in this run: Step 7. Under --no-verify or --chained this line always
   matches once every task is done; under --chained, Step 7 runs §7.2 only. Otherwise Step 7 is
   proven done by (a) a `functional_verification.runs` entry with `command` `/implement-trd` and
   `started_at` at or after `state.run_started_at`, or (b) an `audit` field whose `runId` is not
   null and equals the `runId` of a round in `.trd-state/<feature>/audit-rounds.jsonl` whose `ts`
   is at or after `state.run_started_at`. An `audit` field alone is not proof.
6. Neither --no-verify nor --chained, and the last `functional_verification.runs` entry with
   `command` `/implement-trd` and `started_at` at or after `state.run_started_at` is missing or has
   `outcome: null`: Step 8. Entries from earlier runs never count.
7. Otherwise: Step 9.

On the line 2 path, once its loop has ended, the continued run's `run_started_at` and run entry
count as this run's for lines 5 and 6, and the session goes to Step 9. An `implement.json` that
does not parse is handled by §2.3/§2.4; this rule never repairs state.

Files to re-read, by current step (each name is `.claude/contracts/implement-trd-<name>.md`):

| Current step | Files | Why the others |
|---|---|---|
| Step 1 | `1-preflight` | |
| Step 2 | `2-state-check`, `6-state` | §2.3 validates against the schema |
| Step 3 | `3-parse`, `3-delegation`, `3-derive`, `3-environment`, each as its Read when holds | |
| Step 4 or 5 | `1-preflight`, `3-parse`, `3-delegation`, `4-phase-loop`, `5-checkpoint`, `6-state`, `10-stuck-errors` | strategy, floors and non-goals, task graph, prompts, schema, STUCK rules |
| Step 7 | `7-review-audit`, `3-derive` (not under --chained), `6-state`, `10-stuck-errors` | PRD order, `audit` field |
| Step 8 | `8-verify-intro`, `8-verify`, `3-derive`, `3-environment`, `6-state`, `10-stuck-errors` | §3.6, §3.6a |
| Step 9 | `9-completion`, `8-verify-intro`, `6-state`, `10-stuck-errors` | what a skipped verification records; `audit` and `functional_verification` |

---

## Output discipline (see `.claude/rules/command-status.md`)

This command spans multiple turns. Emit these standard status lines so the user always knows the state:

1. **DISPATCHED** — when a turn ends with subagents/teammates in flight or a wake scheduled:
   ```
   [STATUS: /implement-trd] DISPATCHED → <count> <kind> in flight: <names>
      waiting on: <observable signal>
      next wake: <"auto-deliver on completion" | ScheduleWakeup ETA, external waits only>
   ```

2. **RESUMED** — at the START of each new turn after a wake or teammate message:
   ```
   [STATUS: /implement-trd] RESUMED → <reason>
      completed since last turn: <summary | "none">
   ```

   **On every RESUMED turn, read the dispatch ledger before deciding anything:**

   ```bash
   node .claude/hooks/dispatch-ledger.js --open
   ```

   Do NOT reconstruct the in-flight set from memory. This command runs long enough to be
   compacted mid-loop, and the dispatch list is exactly what a summary drops. The ledger is
   written by hooks on `SubagentStart`/`SubagentStop`, so it is correct whether or not this
   turn remembers anything.

   Act on what it reports:
   - **Nothing open** — every dispatched subagent finished. Fold their results into
     `implement.json` and continue the loop.
   - **Something open and progressing** — leave it alone and end the turn; its completion re-invokes the session.
   - **Something open and suspiciously old** (running far longer than its stage's peers,
     or flagged `[resumed after discipline block]`) — nudge it rather than killing it:
     ```
     SendMessage({to: "<agent_id>", message: "status check — what have you completed so far, and what is blocking you?"})
     ```
     The agent resumes with its full context. There is deliberately no timeout: a timeout
     kills work that may be nearly done, and this framework does not use one here.

   `--json` gives machine-readable output; `--session <id>` scopes to this session.
   See `async-discipline.md` § "Orchestration pattern: dispatch, end the turn, nudge only if late".

3. **PHASE N/M COMPLETE** — at each phase boundary (progress marker, NOT completion):
   ```
   [STATUS: /implement-trd] PHASE <N>/<M> COMPLETE → <summary>
   ```

4. **COMMAND COMPLETE** — as the LAST line of the FINAL turn (only when the whole command is truly done; never at phase boundaries):
   ```
   ═══ COMMAND COMPLETE: /implement-trd ═══
   <one-line summary>
   ```

5. **PushNotification ON FINAL TURN ONLY** — this is a long-running command; the user has likely walked away. In the same final turn that emits COMMAND COMPLETE, also call:
   ```javascript
   PushNotification({
     status: "proactive",
     message: "implement-trd done: <one-line summary, under 200 chars, leads with what they'd act on>"
   })
   ```
   On `COMMAND STUCK`, send a `PushNotification` whose message states the Reason + Next action (the user needs to come back to unblock). Do NOT send notifications on intermediate Stops, DISPATCHED turns, RESUMED turns, or PHASE boundaries — only the truly-final turn. If the push tool reports "not sent," that's expected; do not retry.

6. **PROGRAMMATIC NOTIFY ON FINAL TURN ONLY** — for orchestration / webhooks / queues / shell pipelines, invoke the user's `NOTIFY_ON_COMPLETE` shell command via Bash on the SAME final turn:
   ```bash
   .claude/hooks/notify-complete.sh "implement-trd" "complete" "<one-line summary>"
   ```
   For `COMMAND STUCK`, set `NOTIFY_STATUS="stuck"` and use the Reason as the summary. The bracket-guard means it's a no-op when the user hasn't configured it. Same single-fire timing as the PushNotification — only on the truly-final turn.

Nothing after the COMMAND COMPLETE banner. On unrecoverable failure use `═══ COMMAND STUCK: /implement-trd ═══` with Reason + Next (and the PushNotification above).


---

## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)

This command runs **autonomously** from this invocation to the COMMAND COMPLETE banner.
**Do NOT pause mid-flow to ask the user to confirm decisions, review artifacts, verify
checkpoints, or defer to stakeholders.** The user already authorized the run by invoking
the command; do not ask them to authorize it again, in pieces.

`AskUserQuestion` is permitted ONLY in these four cases:

1. **Genuine requirement ambiguity** — the PRD/TRD/stack.md is silent on a decision
   that MUST be made, AND no reasonable default exists from documented constraints.
   *Try a default first; ask only if none fits.*
2. **Missing information that cannot be derived** — a value not in the codebase, env,
   config, or anywhere derivable (a user-specific URL, API key not in env, etc.).
3. **Truly irreversible destructive operations** — `--reset-state` with progress,
   `git push --force`, deleting user-authored files. Routine state mutations do NOT
   qualify.
4. **STUCK conditions** — retry exhaustion after the documented mitigations have run.

Outside these four cases: **decide based on documented constraints, document the
rationale in the artifact, and proceed.** The user iterates via `/refine-prd`,
`/refine-trd`, or `/implement-trd --resume` — not via mid-loop confirmation prompts.

Forbidden patterns:
- "Should I proceed to phase N+1?" → no — emit PHASE banner, proceed.
- "Please review this artifact before I continue." → no — finish the artifact, emit
  COMMAND COMPLETE.
- "Multiple approaches possible; which do you prefer?" → pick the best fit, document
  why, mention alternatives in the artifact if useful.
- "Should I check with product/legal/stakeholders?" → no — decide based on documented
  goals; the user can correct via /refine-*.
- "Checkpoint reached. Continue?" → continue. Always.
- "I'll continue unless you want me to pause." / "Want me to keep going, or pause for a look?" → **HEDGED OFFERS ARE STILL OFFERS.** Just proceed without announcing. If you draft a sentence offering to pause, delete it and continue.
- "Given the previous step went cleanly, do you want me to pause and review?" → self-defeating: you just acknowledged there's nothing to address. PROCEED.

### Autonomy is the default, not a mode

The COMMAND COMPLETE banner is the first and only return of control. A STUCK condition after
retry exhaustion is the one thing that stops a run early. Everything in the table above is
forbidden unconditionally — there is no flag that turns this on, and none that turns it off.
