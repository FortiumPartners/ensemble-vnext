---
name: audit-build
description: Pipeline stage after /implement-trd. Runs the delivered-code audit wave against a TRD and its PRD (traceability is the headline check), writes the audit report, and chains /implement-trd --reconcile for tasks found unbuilt unless --report-only. A passing audit closes the feature.
version: 1.0.0
argument-hint: "[path-to-trd] [--prd <path>] [--project <dir>] [--report-only] [--publish] [--chained --defer-close | --chained --close-deferred [--verified]]"
---

Verify the code that was actually delivered against what the TRD specified and what the PRD
required — and confirm every requirement has both an implementation and a test proving it.

## User Input

```text
$ARGUMENTS
```

If no path is given, use `current.trd` from `.trd-state/current.json`. If `--prd` is omitted,
use `current.prd` from the same file.

Once `<feature>` is known (the TRD's basename without its extension), restore the feature's
records if this worktree lacks them, before anything is written into `.trd-state/<feature>/`:

```bash
node .claude/lib/record-ref.js ensure --state-dir .trd-state/<feature>
```

Any outcome but `present` or `restored` means no record: carry on as before. A `failed` outcome is
one ISSUES line, "records ref could not be fetched".

**No TRD (D14).** No path argument was given, AND `current.json` is either absent or its
`trd` is null or empty (this is exactly what closing a feature leaves behind) → do not call
the workflow. End immediately:

```
═══ COMMAND STUCK: /audit-build ═══
Reason: no TRD path given and .trd-state/current.json names none (closing a feature clears it)
Next:   /audit-build docs/TRD/<feature>.md
```

**Parse `--report-only`.** Present → produce the findings and stop at the readout; absent →
the automatic `/implement-trd --reconcile` chain ("But it DOES close the loop") applies.

**Parse the caller-only modes.** `--chained --defer-close` and `--chained --close-deferred`
(`--verified` only with the second) are for callers only, never typed by hand: `/implement-trd`
and `/verify-build` pass them, like `/implement-trd --chained`. `--chained` is always passed with
exactly one mode; a mode given without `--chained` is ignored and the run is a standalone one.
Both are stated in "Caller-only modes", below. With neither, nothing in this command changes.
Under `--chained`, the **No TRD** exit above ends `[STATUS: /audit-build] RETURN → STUCK: no TRD path given and .trd-state/current.json names none` instead of the banner.

---

## What this command is for, and what it replaces

`/audit-prd` and `/audit-trd` verify **documents** — internal soundness, provenance,
buildability, consistency with the source they claim to trace to. Neither one opens the
delivered code. **This command does nothing else.** It answers three questions:

1. **Verification** — does the code match the TRD's tasks?
2. **Validation** — does it match the PRD's requirements?
3. **Traceability** — does every requirement have both an implementation AND a test proving
   it?

The third is the headline, and it is the check nothing else in this pipeline performs.
**A requirement with code and no test is a GAP, not a pass.** That is the acceptance
criterion, stated explicitly.

## Step files

This file is the core. The rest of the command is in the step files below, in the order they run.
Every step number and section name this command cites is found through this table.
1. Open a step file only with the Read tool, never `cat` or another shell command, one file at a
   time, and only when its step first starts in this run: never ahead of that step or its Read when.
   Do not act on a step from memory of its file. Every step begins with its Read: before anything else in this step, Read its file(s), even if familiar. A file already read is read again only after a
   compaction (rule 3).
2. **Read when** governs only this command's own run, with its own flags and settings. A session
   sent to a section of this command, by another command citing one of its steps by number
   ("`/audit-build` step 4"), or by a step of this command ("Write the records, once, last", the
   Readout's "Unsynced boards", "the `trd-hash` form Execution gives"), opens the file of the row
   that lists that section or number, whatever that row's Read when says.
3. After a compaction, follow **Re-reading after a compaction**, below, before acting.
4. A step file that cannot be read is a STUCK condition naming the file. Under `--chained`: the
   line `[STATUS: /audit-build] RETURN → STUCK: cannot read <file>` and no banner. Otherwise
   `═══ COMMAND STUCK: /audit-build ═══` with a `Reason:` naming the file and a `Next:` saying to
   restore it with `/rebase-project`, then `notify-complete.sh "audit-build" "stuck"`.

| Sections | File | Read when |
|---|---|---|
| What it checks, What it may NOT do, But it DOES close the loop, Rejecting a bad finding, Could Not Verify, Execution, Guarding the TRD edit, Writing the audit report | `.claude/contracts/audit-build-audit.md` | when the run starts, after User Input; under `--chained --close-deferred`, only at that mode's step 2, for the argument form of `trd-hash` that Execution gives (`trd-hash '{"trd":"<trd-path>"}'`), which that step names without it |
| After the workflow returns: step 0, step 1, step 2, step 3 | `.claude/contracts/audit-build-rounds.md` | unless `--chained --close-deferred`; when the workflow returns, or when a re-audit's scope is `none` (no workflow runs) |
| After the workflow returns: step 4 | `.claude/contracts/audit-build-4-close.md` | unless `--report-only`: after step 2's `decide`; under `--chained --close-deferred`, at that mode's step 3, which runs step 4's close branch |
| Before a re-audit, choose its scope; On a re-audit | `.claude/contracts/audit-build-reaudit.md` | only on a re-audit (the ledger already has a round), after Execution's snapshot and before its workflow call; never under `--chained --close-deferred` |
| Notes and deferrals, Out-of-scope items, Test findings, Commit the TRD, Publish, record the report, Write the records, Open the pull request | `.claude/contracts/audit-build-finish.md` | always: after step 4 (after step 2 under `--report-only`); under `--chained --close-deferred`, at that mode's step 3, for the pull request |
| Caller-only modes | `.claude/contracts/audit-build-chained.md` | only with `--chained` and one caller mode; read when User Input parses the mode |
| `--chained --defer-close` | `.claude/contracts/audit-build-defer-close.md` | only with `--chained --defer-close`; read when User Input parses the mode |
| `--chained --close-deferred`: its steps 1 to 4 | `.claude/contracts/audit-build-close-deferred.md` | only with `--chained --close-deferred`; read when User Input parses the mode |
| Readout, Unsynced boards | `.claude/contracts/audit-build-readout.md` | when the workflow returns, before the audit report is written, on every path that writes one (`--report-only` and `--chained --defer-close` included): the report holds the readout verbatim and this file sets its wording. Otherwise at the end of a run without `--chained`. Under `--chained --close-deferred`, at that mode's step 3, for the "Unsynced boards" check it cites |

### Re-reading after a compaction

Before acting: (1) find the current step with the rule below; (2) re-read every file this run's
flags and inputs pulled in: under `--chained`, `chained` and `defer-close`, or `chained` and
`close-deferred`; (3) re-read the current step's files and the files it takes inputs from, as the
table after the rule gives them. A step file that cannot be read is STUCK (rule 4); never carry on
from memory.

### Finding the current step after a compaction

This applies after a compaction only. The first line that matches decides. Nothing here writes
anything or repairs state, and every line is tied to the current run: a file an earlier run left
behind never places the session. The snapshot `.trd-state/<feature>/trd-before-audit.md` is the
first thing Execution writes, on every run that reaches it (`audit-rounds.js trd-snapshot`), so a
file newer than it was written in this run. It shows that Execution began, not that the workflow
was dispatched: on a re-audit the scope choice follows it, then `trdHash`, the deferred list and
the `Workflow` call, which a scope of `none` never makes.

1. `--chained --close-deferred`: that mode's steps. If the ledger holds the `consume-close` line
   for `audit.runId` (`closeConsumedAt`): its step 3 after `consume-close` (the unsynced-boards
   check, the pull request), then its step 4. Else, if `closed.json` is newer than the pending
   round's `ts`: its step 3 at `consume-close`. Else: its step 1.
2. This session has an `audit-build` Workflow call that has not returned: Execution, waiting for
   it. Never dispatch it a second time. No file shows a dispatch before the workflow's first write,
   so only the session can tell.
3. `audit-build-report.md` is not newer than the snapshot and no ledger round has `ts` at or after
   it: if this session's `audit-build` Workflow call has returned, "Guarding the TRD edit", then
   the report; otherwise Execution after the snapshot, which is not taken again: the scope choice on
   a re-audit, then `trdHash`, the deferred list and the `Workflow` call, which a scope of `none`
   does not make.
4. `--report-only`: the finishing steps (the report record and the records write), then the
   readout.
5. No ledger round has `ts` at or after the snapshot: "After the workflow returns", step 1.
6. A round of this run is recorded, no deferred-close line for its run id exists, and `closed.json`
   is not newer than the round: run `decide` again (it reads only the ledger, so it returns the
   same answer). With `chain` true and the chained fix run not yet returned (a task it was given
   still `pending` or `in_progress` in `implement.json`): step 3, at the wait for its RETURN line.
   Otherwise: step 4.
7. Otherwise: the finishing steps, then the readout or, under `--chained`, the RETURN line.

Files to re-read, by current step (each name is `.claude/contracts/audit-build-<name>.md`):

| Current step | Files | Why the others |
|---|---|---|
| Execution | `audit`, and `reaudit` on a re-audit | |
| steps 0 to 3 | `rounds`, `audit`, and `readout` when `audit-build-report.md` is not newer than the snapshot | the chaining rules and the report section; the readout wording the unwritten report must hold |
| step 4 | `4-close`, `rounds` | `decide` and the counts |
| the finishing steps | `finish`, `4-close` | the close record and the `anchorCommit` rule |
| `--chained --close-deferred` | `close-deferred`, `4-close`, `finish`, `readout`, `audit` | the close branch, the pull request, the unsynced-boards check, the `trd-hash` form |

`readout` is otherwise re-read when its Read when next holds, after the current step.

---

## Output discipline (see `.claude/rules/command-status.md`)

**Under `--chained` (either mode), emit no banner, run no programmatic completion notify and send no PushNotification:** the run ends with its one `RETURN →` line, printed as its own line of text even when the run is inline in its caller's turn (see "Caller-only modes"), and its caller's banner ends the run. Everything below is the standalone form.

**End your final turn with the banner — last line of output, nothing after it:**

```
═══ COMMAND COMPLETE: /audit-build ═══
<one-line summary of what was produced>
```

On unrecoverable failure, use `═══ COMMAND STUCK: /audit-build ═══` followed by `Reason:` and `Next:` lines.

**Programmatic completion notify** — on the same final turn, invoke the user's `NOTIFY_ON_COMPLETE` shell command (if set) for webhook/queue/shell-pipeline integration:

```bash
.claude/hooks/notify-complete.sh "audit-build" "complete" "<one-line summary>"
```

For `COMMAND STUCK`, set `NOTIFY_STATUS="stuck"`. The bracket-guard makes this a no-op when not configured.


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
