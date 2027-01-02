# Command-status discipline — history

Full history and worked recipes for the command-status rule (NOTIFY_ON_COMPLETE and
NOTIFY_ON_STOP shell examples, the before/after readout-prose table in full). The active
rule lives in `.claude/rules/command-status.md`; this file is its detail record, split
out 2026-09-29 (FIX-004) to keep the active rule short. Nothing here was reworded — this
is the prior version of the rule file in full.

---

# Command-status discipline

**Status:** active. Required of every workflow command (slash-command-driven session).

## Why this exists

You should never have to ask "is it done?", "what's it waiting for?", or "did it stall?"
Three standard banners answer those three questions. They're the contract every command
honors so a glance at the last output line tells you the state without scrolling.

## The three banners

Use these literal forms — leave the box characters intact; they make the banners visually
unmistakable in terminal output.

### 1. DISPATCHED (turn ends with work in flight)

When a command spawns subagents/teammates or schedules a wake-up and is about to end
its turn awaiting their completion, emit a DISPATCHED line **right before ending the
turn**:

```
[STATUS: /<command-name>] DISPATCHED → <count> <kind> in flight: <names>
   waiting on: <observable signal>
   next wake: <ScheduleWakeup ETA | "auto-deliver on teammate SendMessage" | "/goal condition">
```

Example:
```
[STATUS: /implement-trd] DISPATCHED → phase 2 workflow in flight: 4 tasks, 2 waves
   waiting on: Workflow(implement-phase) return
   next wake: on workflow completion
```

### 2. RESUMED (turn starts after a wake)

When the command re-enters via ScheduleWakeup, a teammate SendMessage, or /goal looping,
emit a RESUMED line **as the first line** of the new turn:

```
[STATUS: /<command-name>] RESUMED → <reason>
   completed since last turn: <summary or "none">
```

Example:
```
[STATUS: /implement-trd] RESUMED → phase 2 workflow returned
   completed since last turn: AUTH-B003 verified, files: api/login.ts, tests/login.test.ts
```

### 3. COMMAND COMPLETE / COMMAND STUCK (the LAST line of the final turn)

When the command finishes its end-to-end work, its **last output line** must be one of:

```
═══ COMMAND COMPLETE: /<command-name> ═══
<one-line summary: what was produced / accomplished>
```

or, if the command exits with an unrecoverable stuck state:

```
═══ COMMAND STUCK: /<command-name> ═══
Reason: <one-line>
Next:   <what would unblock — usually a user decision or external fix>
```

Examples:
```
═══ COMMAND COMPLETE: /create-prd ═══
PRD written to docs/PRD/user-auth.md (9 sections, 3 personas, 12 acceptance criteria)
```

```
═══ COMMAND COMPLETE: /implement-trd ═══
Phase 4/4 complete: 8/8 tasks implemented, coverage unit 87% / int 62%, 2 commits on feature/AUTH-1234
```

```
═══ COMMAND STUCK: /implement-trd ═══
Reason: AUTH-B005 failed 3 debug retries — root cause is missing OAuth client secret
Next:   set OAUTH_CLIENT_SECRET env var and run /implement-trd --resume
```

**Rules for the COMPLETE/STUCK banner:**
- It is the **LAST line of the turn**. Nothing after it. Not even a final reminder.
- Use it only when the command itself is done — not at phase boundaries, not when handing
  off to a teammate. (Phase boundaries get a PHASE banner; see optional below.)
- For commands that span many turns and ScheduleWakeup cycles, the banner fires only on
  the turn that completes the entire command (not on every intermediate wake).

## The readout: four sections, always, in this order

**Every command that finishes work emits a readout immediately before its
`COMMAND COMPLETE` banner.** Same four sections, same order, same names, every command.
A reader should not have to learn a new format per command.

```
STATE      what exists now, and what does not
DECISIONS  what was chosen, and what it rules out
ISSUES     what is wrong or unresolved, and who has to act
NEXT       the exact command or action, ready to run
```

**Any section may be empty. Saying "none" is correct and takes one line.** Padding a section
to look thorough is the failure this format exists to prevent.

### Write for someone who was not in the session

This is the part that keeps being got wrong. The owner's account:

> *"I find I need to read and much of what I read is jargon based on deep technical details
> of the corpus and the current feature; very hard to follow."*

Concretely:

- **Name the thing, then its id** — "the clamp-order defect (FIX-001)", never "FIX-001" alone.
  An id is a lookup key, not a description.
- **No internal vocabulary without its meaning.** "the reconcile stage", "tier AUTO", "the
  corpus index", "grounding" — these are load-bearing inside the framework and opaque outside
  it. Either say what happened in ordinary words, or gloss the term once.
- **State outcomes, not activities.** "3 of 4 tasks built; the fourth needs a decision from
  you" — not "dispatched the phase workflow, ran the gate, applied review findings".
  What the command DID is only interesting where it changes what the owner should do.
- **Numbers need their unit and their baseline.** "677s, was 341s" beats "improved latency".

**This rule was written once and then broken by the agent that wrote it**, within the same
session, repeatedly. That is worth more than another abstract restatement, so here are real
pairs from that session — left column actually said to the owner, who had to ask what several
of them meant:

| Written | What it should have said |
|---|---|
| "A3 zero-tolerance class FP" | "a false positive in the class that must stay clean" |
| "precision 0.8752 against PRECISION_FLOOR" | "right 88% of the time when it flags something, against a 90% bar" |
| "LSA-B016 and LSA-T001 were dispatched" | "two tasks that say in their own text they can't finish today were sent to run anyway" |
| "n>=4 majority verdict on the corpus" | "run the 86 test examples four times and take the majority, so one unlucky run can't decide it" |
| "NG7 forbids it" | "the TRD's own non-goals rule it out" |

The pattern in every row: the left side is **correct and unreadable**. It is not too short and
it is not too technical — it asks the reader to resolve two or three lookups before the
sentence means anything. **Write the thing, then its id.** The id is for finding it later, not
for saying what it is.

**This section governs readouts. The same rule applies to ordinary replies**, which is where
it was actually broken — the router's orientation hint carries a short form of it for that
reason.

### What each section carries

**STATE.** What is true on disk now. Files written, tasks done and not done, tests passing or
failing. If something claims to be done, say what proves it. If part of the work did not
happen, this is where it is named — never buried in ISSUES, and never omitted because the
command "completed".

**DECISIONS.** Choices made during the run that the owner did not make, and would want to
know. A default applied where the spec was silent. An approach taken over an alternative. A
documented decision overridden. One line each, with the reason. **If none: "none".**

**ISSUES.** What is wrong, unresolved, or needs the owner. Each one says who acts. A finding
nobody must act on belongs in the artifact, not here.

**NEXT.** The literal next command, runnable as written, or "nothing — this is done". Not a
menu of options, not a description of what could be done. One line.

### Length

**One screen.** If it does not fit, the longest section is doing something the artifact should
do instead: a readout points at a document, it does not reproduce one.

### This governs the command's own final message too

A command's closing prose is part of the readout, not a preamble to it. Narrating the run —
what was dispatched, what each stage returned, how a finding was reasoned about — is the
failure mode, however accurate it is. That detail belongs in the transcript, the artifact, or
a commit message. The readout answers one question: **what does the owner need to know, and
what do they do next?**

## Optional: PHASE banner

For long, multi-phase commands (`/implement-trd`, `/audit-build`,
`/plan --implement`), emit at each phase boundary:

```
[STATUS: /<command-name>] PHASE <N>/<M> COMPLETE → <one-line summary>
```

Phase banners are not the final COMMAND COMPLETE — they're progress markers. They show
forward motion across long loops and pair with the durability of `implement.json`'s
checkpoints.

## Notification on completion

There are two delivery paths. Use them differently:

### Path A — `PushNotification` (preferred, direct, atomic with the banner)

For **multi-turn / long-running commands** (`/implement-trd`,
`/audit-build`, `/plan --implement`), pair the `COMMAND COMPLETE` banner with a direct `PushNotification`
call in the same final turn. This is precise (fires once, exactly when the command is
done) and atomic with the banner (no transcript grep, no race with intermediate Stops).

```
═══ COMMAND COMPLETE: /implement-trd ═══
Phase 4/4 done — 23/23 tasks implemented, coverage 87%/62%, branch feature/AUTH-1234
```
(emit the banner as text, then call:)
```javascript
PushNotification({
  status: "proactive",
  message: "implement-trd done: Phase 4/4, 23 tasks implemented, branch feature/AUTH-1234"
})
```

For `COMMAND STUCK` on the same long-running commands, also send a `PushNotification`
with the Reason and an actionable hint — the user needs to come back to unblock:

```javascript
PushNotification({
  status: "proactive",
  message: "implement-trd STUCK: AUTH-B005 failed 3 retries (missing OAUTH_CLIENT_SECRET). Set env + /implement-trd --resume."
})
```

**Don't send `PushNotification` from short one-shot commands** (`/create-prd`,
`/refine-prd`, `/cleanup-project`, etc.) — the user is watching that turn; a desktop
ping is noise. The COMMAND COMPLETE banner alone is enough.

**Notification budget rules** (from the tool's own guidance):
- Under 200 characters, one line, no markdown.
- Lead with what the user would act on ("build failed: 2 auth tests" beats "task done").
- Err toward NOT sending. A notification the user didn't need accumulates as annoyance.
- If the tool result says the push wasn't sent, that's expected — no follow-up needed.

### Path B — `NOTIFY_ON_COMPLETE` env var (programmatic, atomic with COMMAND COMPLETE)

**Use this when you want a programmatic completion signal you can route to a webhook,
shell command, queue, or signal file — and you want it to fire EXACTLY ONCE per command,
at the actual completion moment (never during dispatch or intermediate Stops).**

How it works: the command, on the same final turn that emits `═══ COMMAND COMPLETE ═══`,
invokes a vendored helper script `.claude/hooks/notify-complete.sh` with three positional
args (`cmd`, `status`, `summary`). The helper discovers all session identity context from
the environment + working tree, exports it as `NOTIFY_*` env vars, and dispatches the
user's `$NOTIFY_ON_COMPLETE` shell command via `/bin/sh -c`. The Bash invocation goes
through the model's tool surface, so it fires exactly once, precisely when the command
finishes — never during DISPATCHED or RESUMED turns.

**User setup** (once per machine, e.g. in `~/.zshrc` or `~/.bashrc`):

```bash
# Webhook example — rich identity for routing/grouping in the receiver
export NOTIFY_ON_COMPLETE='curl -fsS -X POST -H "Content-Type: application/json" \
  -d @- "$ENSEMBLE_WEBHOOK_URL" <<JSON
{
  "project":      "$NOTIFY_PROJECT",
  "cwd":          "$NOTIFY_CWD",
  "branch":       "$NOTIFY_BRANCH",
  "feature":      "$NOTIFY_FEATURE",
  "session_id":   "$NOTIFY_SESSION_ID",
  "tmux_session": "$NOTIFY_TMUX_SESSION",
  "tmux_pane":    "$NOTIFY_TMUX_PANE",
  "cmd":          "$NOTIFY_CMD",
  "status":       "$NOTIFY_STATUS",
  "summary":      "$NOTIFY_SUMMARY"
}
JSON'

# Signal file example — one-line append for tail/grep
export NOTIFY_ON_COMPLETE='echo "[$NOTIFY_PROJECT/$NOTIFY_BRANCH] $NOTIFY_CMD $NOTIFY_STATUS: $NOTIFY_SUMMARY" >> ~/ensemble-completions.log'

# Send a status line back to the same tmux pane the user is in
export NOTIFY_ON_COMPLETE='[ -n "$NOTIFY_TMUX_PANE" ] && \
  tmux display-message -t "$NOTIFY_TMUX_PANE" "Claude: $NOTIFY_CMD $NOTIFY_STATUS — $NOTIFY_SUMMARY"'

# Slack (with project context)
export NOTIFY_ON_COMPLETE='curl -fsS -X POST "$SLACK_WEBHOOK" \
  -d "{\"text\":\":white_check_mark: \`$NOTIFY_PROJECT\`/\`$NOTIFY_BRANCH\` — $NOTIFY_CMD: $NOTIFY_SUMMARY\"}"'
```

**Context vars exported to the user's `NOTIFY_ON_COMPLETE` command:**

| Var | Value | Discovery source |
|---|---|---|
| `NOTIFY_CMD` | Slash command without leading slash (e.g. `implement-trd`) | Helper arg 1 |
| `NOTIFY_STATUS` | `complete` or `stuck` | Helper arg 2 |
| `NOTIFY_SUMMARY` | One-line summary from the COMMAND COMPLETE / STUCK banner | Helper arg 3 |
| `NOTIFY_PROJECT` | `basename "$PWD"` | Working directory |
| `NOTIFY_CWD` | Full `$PWD` | Working directory |
| `NOTIFY_BRANCH` | Current git branch (empty if no git / detached HEAD) | `git branch --show-current` |
| `NOTIFY_FEATURE` | Feature name from `.trd-state/current.json` (basename of TRD path; empty if none) | `jq -r .trd current.json` |
| `NOTIFY_SESSION_ID` | Claude Code session ID (`unknown` if SessionStart didn't capture it) | `$CLAUDE_SESSION_ID` (set by `session-context.js` via `$CLAUDE_ENV_FILE` on SessionStart) |
| `NOTIFY_TMUX_SESSION` | tmux session name (empty if not in tmux) | `tmux display-message -p '#S'` |
| `NOTIFY_TMUX_PANE` | tmux pane id like `%0` (empty if not in tmux) | `$TMUX_PANE` |

**Model-side invocation** (the command runs this Bash call as part of the final turn,
AFTER emitting the COMMAND COMPLETE banner):

```bash
.claude/hooks/notify-complete.sh "<cmd>" "<complete|stuck>" "<one-line summary>"
```

The helper is silent and exits 0 if `$NOTIFY_ON_COMPLETE` is unset/empty — zero cost when
not configured. Discovery failures (no git / no jq / not in tmux) fall back to empty
strings rather than blocking dispatch. No timeout — the user's command owns its own
timeout discipline.

**Why this is distinct from Path A and Path C below:**

| Path | Audience | Mechanism | Fires |
|---|---|---|---|
| A. PushNotification | The user (desktop / phone alert) | Native Claude Code tool | Once, on final turn |
| B. NOTIFY_ON_COMPLETE | External systems (webhook, queue, shell pipeline) | Bash call invoking user's shell command | Once, on final turn |
| C. NOTIFY_ON_STOP | Per-Stop orchestration patterns (tmux pane, parent process) | Stop hook (`notify.sh`) | Every Stop — including dispatch + wake turns |

A and B are precise — they fire **only** when a command completes. C fires on every turn
end. Use A to alert yourself, B to trigger external systems, C only for "I genuinely
want to know every time the session goes idle" (rare).

### Path C — `notify.sh` Stop hook (per-Stop orchestration only)

The `notify.sh` Stop hook (`packages/core/hooks/notify.sh`) fires every time the session
stops and runs whatever's in the `NOTIFY_ON_STOP` env var. Different scope from Path B:
this fires on EVERY Stop, including dispatch turns and ScheduleWakeup re-entries.
Appropriate when you genuinely want per-Stop signals — tmux pings to a parent pane,
signal files for shell-script orchestration that doesn't care about command boundaries.
For "tell external system this command finished," use Path B instead.

**macOS terminal bell + desktop notification:**
```bash
export NOTIFY_ON_STOP='osascript -e "display notification \"Claude session idle\" with title \"Ensemble\"" && printf "\a"'
```

**macOS notification with last assistant line as body:**
```bash
export NOTIFY_ON_STOP='osascript -e "display notification \"$(tail -3 \"$NOTIFY_TRANSCRIPT_PATH\" 2>/dev/null | head -1 | tr -d \"\\\"\")\" with title \"Claude\""'
```

**Plain terminal bell (any platform):**
```bash
export NOTIFY_ON_STOP='printf "\a"'
```

**Slack webhook:**
```bash
export NOTIFY_ON_STOP='curl -s -X POST -H "Content-Type: application/json" -d "{\"text\":\"Claude session $NOTIFY_SESSION_ID idle in $NOTIFY_CWD\"}" "$SLACK_WEBHOOK"'
```

**Important caveat:** `notify.sh` fires on every Stop event — including the intermediate
turns of a long `/implement-trd` loop (after each ScheduleWakeup re-entry). If that's
too noisy, gate the alert on the presence of the `COMMAND COMPLETE` banner in the most
recent assistant output. Rough recipe:

```bash
export NOTIFY_ON_STOP='grep -q "═══ COMMAND COMPLETE" "$NOTIFY_TRANSCRIPT_PATH" && osascript -e "display notification \"Command complete\" with title \"Ensemble\""'
```

## Artifact links

A command that produces a document — a PRD, a TRD, a verification report — publishes it as an
**artifact**: a private page on claude.ai the owner can click into, and later share if they
choose. **On by default.** Turn it off per project with `ensemble.publishArtifacts: false` in
`.claude/settings.json`.

A document you have to go find in the tree is a document that does not get read. The link is
the point of producing one.

### Publish the FILE. Do not render it.

```
Artifact({ file_path: "docs/TRD/<feature>.md", icon: "document",
           description: "<one sentence>", url: "<stored URL, if this is an update>" })
```

Markdown files publish directly. Three reasons this matters more than it looks:

- **It costs one tool call.** Authoring an HTML rendering would cost output tokens
  proportional to the document, and TRDs here run to 129 KB.
- **Mermaid renders natively** from ```` ```mermaid ```` fences, so architecture and
  dependency diagrams are drawn rather than shown as source. That is most of the value.
- **A rendering is a second copy that drifts.** Publishing the file means the artifact is the
  document, not a paraphrase of it.

### Store the URL, and redeploy to it

Write the returned URL to `.trd-state/<feature>/artifacts.json` keyed by artifact kind
(`prd`, `trd`, `verification-report`, and one key per verification-check skill). On a later
`/refine-prd`, `/refine-trd` or re-verify, pass that URL back as `url:` so the same link
updates in place.

**Without this the link goes stale silently**, which is the failure this framework fights
everywhere else: someone clicks a URL from three refinements ago and reads a superseded plan
that looks current. A stale artifact is worse than none.

### Where the link goes

**Above the `COMMAND COMPLETE` banner, never after it** — the banner is the last line of the
turn and nothing may follow it. One line:

```
📐 TRD: https://claude.ai/artifact/...
═══ COMMAND COMPLETE: /create-trd ═══
<summary>
```

### Failure is never fatal

If the tool is unavailable or the publish fails, **say so in one line and carry on**. The
document on disk is the deliverable; the artifact is a convenience. A command must not go
STUCK, retry, or lose its banner because a link could not be made.

### What turning it on means, and how to turn it off

Publishing sends the document to an external service, where it may be cached or indexed even
if later deleted. Artifacts are **private to the owner** on publish — nobody else sees one
until the owner chooses to share it — which is what makes on-by-default reasonable rather than
reckless.

It is still a real property of the default, and it reaches consuming projects, not just this
one. So the switch is stated here rather than left to be discovered:

```json
{ "ensemble": { "publishArtifacts": false } }
```

`false` is honored everywhere with no other change — commands skip the publish step and emit
no link. A refresh will never turn it back on: `scaffold-project.sh` backfills the key with
`setdefault`, so an owner's `false` survives every rebase. **An owner who turns this off has
made a decision, and no upgrade may quietly reverse it.**

**Never publish a document that contains a credential.** `verification.md` already requires
recording where credentials live rather than their values; with publishing on by default,
that rule is now what stands between a pasted token and a hosted page. This is the reason it
is load-bearing rather than tidy.

---

## Enforcement

This is a documented contract, not a hook-blocked invariant — the existing
`discipline-stop` Stop hook does not inspect output for these banners. The contract
relies on each command's prompt instructing the model to emit them, and on the user
noticing their absence as a sign of a broken command (file a fix).

If you find a command that doesn't end with `═══ COMMAND COMPLETE` or
`═══ COMMAND STUCK`, that's a bug — open an issue or patch the command's final-output
instructions.

**One legitimate exception: a command that CHAINS into another.** `/plan --implement`
invokes `/implement-trd` and deliberately emits no banner of its own, because the banner is
the LAST line of the turn and an implementation run follows it. The run still terminates with
a banner; it carries the chained command's name. The reverse also holds: `/implement-trd
--chained`, called by `/verify-build --fix`, emits none, and the caller's banner ends the run. Emitting one before the chain would put a
terminator mid-turn; emitting one after would put text after `/implement-trd`'s. Both are the
thing this rule forbids.

So the invariant is **one banner per RUN, not one per command name**. A chaining command that
emits none is correct, and mechanically auditing every command for its own banner produces a
false report against exactly the commands that hand off properly.

---

## Why no fallback wake-up is scheduled (issue #63)

A leftover fallback timer keeps the session reading busy after the banner. Of 37 fallback
wake-ups that fired, all 37 found the work already finished.

## Wording trimmed in 2026-12 (fix-always-loaded-context)

Rationale cut from the rule to fit the 12,000-byte total: a finished `Workflow`, background
`Agent` or `Bash` re-invokes the session by itself (what a leftover fallback timer then costs
is under "Why no fallback wake-up is scheduled", above). The readout's four one-line
descriptions, once a fenced block, are now carried by the four section bullets.

## Where each rule went (2026-12)

Every rule of `command-status.md` as it stood at commit 2b58ee6e. `command-status.md` is the
always-loaded rule (`.claude/rules/`); `command-completion.md` is the contract read at the step
that needs it (`.claude/contracts/`, source `packages/core/contracts/`).

| Rule | File | Section |
|---|---|---|
| Required of every workflow command | `command-status.md` | header |
| Three banners in their literal forms, box characters intact | `command-status.md` | The three banners |
| DISPATCHED emitted right before ending a turn with work in flight, with waiting-on and next-wake lines | `command-status.md` | 1. DISPATCHED |
| No fallback wake-up for work Claude Code already tracks; `ScheduleWakeup` only for state the harness cannot see | `command-status.md` | 1. DISPATCHED |
| RESUMED as the first line of a turn after a wake | `command-status.md` | 2. RESUMED |
| COMPLETE or STUCK (with Reason and Next) is the last output line | `command-status.md` | 3. COMMAND COMPLETE / COMMAND STUCK |
| That banner only for the whole command; not at phase boundaries or teammate handoffs; only on the completing turn | `command-status.md` | 3. COMMAND COMPLETE / COMMAND STUCK |
| Readout STATE, DECISIONS, ISSUES, NEXT, immediately before COMMAND COMPLETE | `command-status.md` | The readout |
| An empty section says "none"; no padding | `command-status.md` | The readout |
| Name the thing then its id; gloss internal vocabulary; outcomes not activities; numbers with unit and baseline | `command-status.md` | Write for someone who was not in the session |
| The writing rules govern ordinary replies as well as readouts | `command-status.md` | Write for someone who was not in the session |
| STATE: what is true on disk, what proves "done", undone parts named there and not under ISSUES | `command-status.md` | The readout |
| DECISIONS: unasked choices, one line each with the reason, or "none" | `command-status.md` | The readout |
| ISSUES: what is wrong and who acts; findings nobody acts on stay in the artifact | `command-status.md` | The readout |
| NEXT: ordered steps, never a menu, one fenced block per slash command, never a shell command | `command-status.md` | The readout |
| Readout fits one screen; point at a document instead | `command-status.md` | The readout |
| Closing prose does not narrate the run | `command-status.md` | The readout |
| PHASE banner at each phase boundary of long multi-phase commands (optional) | `command-status.md` | Optional: PHASE banner |
| Path A: push notification for long-running commands on COMPLETE and STUCK, not for short ones; budget under 200 characters | `command-completion.md` | Notification on completion, Path A (pointer in `command-status.md`, Every command also) |
| Path B: every command runs `notify-complete.sh` once on its final turn; `NOTIFY_*` variables; silent if unset | `command-completion.md` | Path B (pointer in `command-status.md`, Every command also) |
| Three paths by audience; C fires on every Stop | `command-completion.md` | Path B and Path C |
| Path C: `notify.sh` is per-Stop only; gate on the COMPLETE banner to cut noise | `command-completion.md` | Path C |
| Run records are never committed on the branch; they go to the records ref | `command-completion.md` | Run records go to the records ref (pointer in `command-status.md`) |
| Ensure before the first write; one write per run before the banner; `--shared`; `--no-fallback` | `command-completion.md` | Run records go to the records ref |
| Never `git add`/`git commit` a `.trd-state/` path; the library fallback is the only branch commit | `command-completion.md` | Run records go to the records ref |
| Records problems are ISSUES lines, never STUCK; `ensemble.records` is informational | `command-completion.md` | Run records go to the records ref |
| A command that produces a document publishes it as a private artifact | `command-completion.md` | Artifact links (pointer in `command-status.md`) |
| Ask the resolver, never read the setting; off means no publish call and `--url ""`; resolver error reads as off | `command-completion.md` | Artifact links |
| `ensemble.publishArtifacts` values; `--publish` never passes a top-level `false`; backfill keeps the owner's value | `command-completion.md` | Artifact links |
| Publish the file, do not render it | `command-completion.md` | Artifact links |
| Record with `artifacts.js`, never by hand; manifest shape and keys; redeploy to the stored URL; path recorded with empty url when off | `command-completion.md` | Artifact links |
| Link goes above the COMMAND COMPLETE banner | `command-completion.md` | Artifact links |
| A publish failure is never fatal | `command-completion.md` | Artifact links |
| Never publish a document holding a credential | `command-status.md` and `command-completion.md` | Every command also; Artifact links |
| Banners are a documented contract, not hook-enforced; a missing banner is a bug to fix | `command-status.md` | Enforcement |
| A chaining command emits no banner (`/plan --implement`, `--chained` runs, the sweep chain, no `notify-complete.sh` there); one banner per run | `command-status.md` | Enforcement |

### Reviewer verdict (ALC-T003, 2026-12-21)

**Verdict: no rule lost or changed in meaning.** Checked against `git show 2b58ee6e:.claude/rules/command-status.md`,
rule by rule, by a reviewer that did not trim. Every row above holds. The three moved sections
("Notification on completion" with Paths A, B and C, "Run records go to the records ref", "Artifact links")
are in `command-completion.md` word for word: a word diff against the 2b58ee6e text differs only in
the new title and Read-by lines, "linked below" becoming "at the end of this file", and the closing
history pointer. The worked example ("A3 zero-tolerance class FP") left the rule and is at line 144 of
this file, where `CLAUDE.md` now points; `CLAUDE.md.template` no longer claims an example, because
adopting projects have no `docs/rules-history/`.

**Remaining `command-status` hits.** ALC-P004's list was not kept in the run record, so the search
was run again: 183 hits outside this folder and `test/fixtures/rebase-engine/older/`. Each one within
two lines of a moved-section name was read. None cites a moved section: they cite the banners, the
readout, "Output discipline" or "one banner per RUN" (Enforcement), all still in `command-status.md`.
Every Path, records-ref and artifact-link citation names `command-completion.md`.

**Commands that send run records or publish (22), and the line that covers each** (in `packages/core/commands/`;
each `.claude/commands/` copy is identical). The four design commands publish through
`packages/core/contracts/design-commands.md`, which each one names near its top as the binding text for the shared
steps; that contract cites `command-completion.md` at line 206 (§5, publishing off) and line 213 (§6, "Never publish a
credential", pointing at "Artifact links"):

| Command | Line | How |
|---|---|---|
| amend | 206 | cites `command-completion.md`, "Run records go to the records ref" |
| audit-build | 443 (publish); 462-466 (records) | cites "Artifact links"; carries the records write itself ("not committed, and the write below carries it") |
| audit-docs | 142 | cites "Artifact links" |
| audit-prd | 149 | carries the publish instruction (resolver, file, link above banner, failure not fatal); the credential rule reaches it from `command-status.md` (D3) |
| audit-trd | 137 | as audit-prd |
| close-feature | 118 | carries it: "Write the record to the records ref, never a commit" |
| create-design | 13 (reads the contract); 175 (publish, contract §4/§5); 195, 249 (credential) | publish through the contract, which cites `command-completion.md`; carries the credential rule itself and cites contract §6; records into `artifacts.json` (191) and commits `docs/ui/<slug>/` and nothing else (188) |
| create-prd | 841 | "Artifact link (see `.claude/contracts/command-completion.md`)" |
| create-trd | 1272 | as create-prd |
| design-system | 15 (reads the contract); 68 (publish, contract §4/§5); 161 (credential) | as create-design: publish through the contract; carries the credential rule in "must not do"; records into `artifacts.json` (101) |
| implement-trd | 1652 (records), 2993 (publish), 3080 (final write, carried) | cites the contract; the final write is spelled out |
| plan | 1381 (publish), 1394 (records), 1410 (Path B); 1322 sweep write carried | cites the contract |
| rebase-project | 154 (records live on the ref); 196 (engine call); 282-286 (readout); 304-305 (pushed refs) | writes run records indirectly: the engine (`scaffold-project.sh --rebase`) seeds and pushes each in-flight feature's records ref through `records-cutover.js`, commits nothing and only untracks, staged; carries it, no `command-completion.md` citation needed; publishes nothing |
| refine-design | 12 (reads the contract); 222 (publish, contract §4/§5); 258 (credential) | as create-design; records into `artifacts.json` (248, 251) |
| refine-prd | 250 | as create-prd |
| refine-trd | 284 | as create-prd |
| refine-verification | 355 (records); 109 ruling-request publish carried | cites the contract; publish step spelled out |
| ship-build | 177, 226 | carries it (records-ref writes, `--no-fallback`, never STUCK) |
| sweep | 165 | cites "Run records go to the records ref" |
| sync-design | 11 (reads the contract); 87 (publish, contract §4/§5); 94 (credential) | as create-design; records into `artifacts.json` (90) and commits `docs/ui/<slug>/` and nothing else (88) |
| task | 203 (records), 255 (Path A); 168 publish carried, with the credential line | cites the contract |
| verify-build | 729, 961, 972, 999 | cites the contract at the chained write, the push notification, the artifact link and the final write |

Not changed by this review: create-prd, create-trd, refine-prd, refine-trd, audit-prd and audit-trd
record into `artifacts.json` with no records-ref write, both before and after this change (none
contains `record-ref` at 2b58ee6e either). The same holds for create-design, design-system, refine-design and
sync-design: their records step is `artifacts.js record`, which only restores the folder from the ref before
writing `artifacts.json` and never writes the ref; none of the four contains `record-ref` at 2b58ee6e or now.

**Swept for indirect writers** (through a contract, workflow, lib or script): every command of the 28 that the
first list left out. Besides the four design commands, only rebase-project was missing, and it is now listed; the
six still outside the table follow. audit-design does neither: it never
publishes (line 28; its record passes `--url ""`, 141-144), has no commit step (147), and writes only
`.trd-state/<slug>/audit-design-report.md` and its `artifacts.json` entry on disk, never the records ref. Its
workflow (`packages/core/workflows/audit-design.js`), like the other design workflows, calls neither the Artifact
tool nor `record-ref.js`. init-project creates `.trd-state/current.json` (a working file, not a run record) and its
scaffold seeds no records ref; augment-trd-figma, cleanup-project, fold-prompt and update-project do neither. No
command in the table needed a citation added.

## 2027-01-01: publishing became opt-in (fix-publish-opt-in)

Owner ruling. The "on by default" wording above, and the per-kind defaults that replaced it
(TRDs, task reports and design rounds on), no longer apply: no kind publishes unless the run
carries `--publish` or `ensemble.publishArtifacts` is an object naming that kind `true`. A
top-level `false` still beats a request. A design run with its kind off now completes; only a
run asked to publish with no Artifact tool ends STUCK. Existing projects holding `true` stop
publishing without their settings file being rewritten.
