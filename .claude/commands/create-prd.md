---
name: create-prd
description: Create comprehensive Product Requirements Document from product description
version: 2.0.0
argument-hint: "[product-description-or-issue-ref] [--publish]"
# Expensive, and its description matches how a user would phrase the task —
# so it must not be picked up by description match. Scope authorization is autonomy.md's job, not this flag's.
disable-model-invocation: true
---

Create a comprehensive Product Requirements Document (PRD) from a product description
or feature idea. Delegates to @product-manager for user analysis, acceptance criteria
definition, and structured requirements documentation.

## User Input

```text
$ARGUMENTS
```

If no arguments provided, conduct a user interview to gather product description.

---

## Step files

This file is the core. The rest of the command is in the step files below.

1. Open a step file only with the Read tool, never `cat` or another shell command, one file at a
   time, and only when this run takes its path.
2. **Read when** governs only this command's own run, with its own flags. A session sent here by
   another command for a named section reads it in this file when this file holds it; when the
   section has moved, it opens the file of the row whose Sections cell lists it, whatever that
   row's Read when says.
3. Do not act on a step from memory of its file. Every step begins with its Read: before anything else in this step, Read its file(s), even if familiar.
4. After a compaction, re-read every step file this run's flags and path pulled in before acting.
5. A step file that cannot be read is a STUCK condition: `═══ COMMAND STUCK: /create-prd ═══` with a
   `Reason:` naming the file and a `Next:` saying to restore it with `/rebase-project`.

| Sections | File | Read when |
|---|---|---|
| 1a. Writing a brief from a long conversation | `.claude/contracts/create-prd-brief.md` | only when a brief is written: the source includes this session's conversation |
| Final step: session fidelity (the body; the heading and its first paragraph stay in the core) | `.claude/contracts/create-prd-session-fidelity.md` | at the final step, only when the PRD was sourced from this session (no verbatim source document) |
| Fallback: verifier return contract, reconcile, Diagram Requirements, Validation Checklist, Appendix C's "DECIDE FIRST" guidance | `.claude/contracts/create-prd-fallback.md` | only when the Workflow tool is unavailable |

---

## Agent Delegation

This command delegates to **@product-manager** from the vendored `.claude/agents/` directory.
The product-manager specializes in PRD creation, user research, and requirements definition.

---

## Output Management

### File Location
Save to `docs/PRD/<feature-name>.md`

Use lowercase, hyphenated names:
- `docs/PRD/user-authentication.md`
- `docs/PRD/checkout-flow.md`

### State Update
Update `.trd-state/current.json`:
```json
{
  "prd": "docs/PRD/<feature-name>.md",
  "trd": null,
  "status": "prd-created",
  "branch": null
}
```

---

## Usage

```
/create-prd <product description or feature idea> [--publish]
```

`--publish` — publish this run's document even where the kind is off by default (a standalone flag token; `ensemble.publishArtifacts: false` still wins). A PRD does not publish by default. Strip the flag from the description before using it.

### Examples

```
/create-prd User authentication with OAuth2 support
/create-prd E-commerce checkout flow with payment integration
/create-prd Real-time notification system for mobile app
```

---

## Handoff

After PRD creation:
1. **`/refine-prd`** — answers the `## Open Questions` this command raised. Interactive by
   default (each question put to the owner); `--auto` has a product-manager answer from the
   corpus and code, marking each **answered** / **default** / **OWNER-CALL**.
2. **`/audit-prd`** — runs the verification wave: source fidelity both directions, whether
   any of it already exists, conformance. Consumes and rewrites `## Could Not Verify`.
3. **`/create-trd`** — generates technical requirements.

`create → refine → audit` is the full-quality path. Each command has exactly one job: create
designs, refine gets human judgment in, audit verifies.

The TRD will reference:
- Goals for success criteria
- Non-goals for scope boundaries
- Risks for contingency planning
- Acceptance criteria for test generation


---

## Execution: the workflow is the orchestrator

**The stages below run as a saved workflow, not as prose you re-interpret.** Invoke it:

```
Workflow({ name: "create-prd", args: {
  source: "<verbatim doc path or empty>",
  brief: "<brief path or empty>",
  prd: "docs/PRD/<feature>.md",
  feature: "<feature>",
  project: "<dir, when the PRD is about a codebase other than this one>"
} })
```

**Pass `project` whenever you are designing for a repository other than the one this session
runs in.** Without it the corpus stage indexes *this* repo's design docs and hands the author
another project's decisions as its own, and every path the author checks resolves against the
wrong tree. It is also carried into the `/audit-prd` handoff the script prints.

**The workflow does not own every stage.** Source resolution and brief assembly stay in the
main agent (it is the only thing holding the conversation), and the final readout is printed
by the main agent. The script owns corpus indexing and authoring — its `meta.phases` is the
authoritative count.

**The script does NOT verify.** Verification is `/audit-prd`, a separate command that runs
the wave against any PRD — this one, or one written by hand years ago. Create writes; audit
checks. See "Verification" below.

If the workflow is unavailable, Read `.claude/contracts/create-prd-fallback.md` first, then run the stages as it describes them.
Say which path you took in the COMMAND COMPLETE summary, so a surprising result can be attributed.

---

## Workflow: source, author, verify

### 0. Resolve the source

Establish what this PRD is accountable to, and record the path (or issue key) in the PRD
header. Sources come in three kinds and they compose:

| Kind | How to obtain it |
|---|---|
| **A file in the repo** — spec, ticket export, story, design doc | Read it. |
| **An external issue** — Jira, Linear, GitHub, Sentry | **Fetch it.** Check for an MCP server or skill that reaches that tracker before concluding you cannot. Pull the issue body *and its comment thread* — requirements routinely live in comment 14, not the description. If no tool reaches it, say so and ask for the text rather than designing from the issue key alone. |
| **This session's conversation** | The transcript is the source. Record its path. |

**Both a document and a conversation is the common case** — a ticket, then refined live —
and the refinement usually overrides the ticket. Treat neither as automatically winning; for
supersession, Read `.claude/contracts/create-prd-brief.md`.

### 1. Build the source package

**Distillation is a lossy transform. Apply it only where nothing else can carry the
information.** Paraphrasing a faithful source manufactures drift.

| Case | What to pass to the author and every verifier |
|---|---|
| A source document exists | The document **verbatim and unaltered**. Do not summarise, restate, or clean it up. The document *is* the source package. |
| Defined in session only | A brief at `docs/PRD/<feature>.brief.md`, because nothing else can carry it. The brief is an authoring input and a *checkable claim about the transcript* — it is not the baseline. |
| Both | The verbatim document **plus** a brief covering only the in-session delta, clearly separated. The brief must not restate the document. |

The two classes carry different risk, and separating them makes that visible: a verbatim
document is low-risk (someone wrote it down deliberately, outside this session), while
session-distilled content is where requirements get invented and an aside becomes an
acceptance criterion.

When a brief is written (the source includes this session's conversation), Read
`.claude/contracts/create-prd-brief.md` first, then write it as that file says.

### 2. Author

One `product-manager` subagent, fresh context, seeing the source package **verbatim** plus
the repository. A PRD is synthesis and needs one voice; merged reports produce a stitched
document.

### 3. Verification is a separate command

**This command does not verify. `/audit-prd` does.**

**Say so in the readout**: the PRD is not verified until `/audit-prd` has run.


---

## Final step: session fidelity — did the PRD keep what you told it?

**Run this whenever the PRD was sourced from this session** (no verbatim source document).
Skip it when a source document exists — `/audit-prd`'s `source-fidelity` verifier checks the
PRD against that file and does it better, because a file is a complete record and a
conversation is not.

The fork to dispatch, its prompt, and what to do with what it returns are in
`.claude/contracts/create-prd-session-fidelity.md`: Read it now, before anything else in this step.

---

## Readout


**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session.
Any section may be "none". The command-specific content below fills those sections; it does
not replace them.

**Show your guesses in the message itself**, not as a pointer to the PRD. When the author made
decisions the source did not state, print the `CHECK MY GUESSES` block below: copy it from the
workflow's `readout`; on the fallback path, write it from the PRD's `## Open Questions`, most
costly to get wrong first, at most 10 lines then `+N more in docs/PRD/<feature>.md §Open
Questions`. DECISIONS carries the count and points at that block. With none, omit the block.

Emit at `COMMAND COMPLETE`, before the banner. One screen.

**Every line names the action, not the classification.** Readouts here have been rejected
repeatedly for being unreadable — *"I DO NOT UNDERSTAND what action you expect me to take on
these?"* A heading like "Unsourced requirements" tells the reader nothing to do.

```
PRD: docs/PRD/<feature>.md    SOURCE: <document path | transcript path>

  CHECK MY GUESSES — decided without a source (2)
    OQ-1  [what I picked] — my guess
    OQ-3  [what I picked] — my guess

  ADD BACK — in the source, missing from this PRD (1)
    Source records an LLM rewrite of descriptions; the PRD does not carry it

  RECORD THIS REJECTION — decided in the source, not written down (1)
    Source rejects a queue-based design on cost; the PRD does not say so

  DELETE — nothing in the source asks for these (2)
    NFR-3   [an uptime target]         no source
    REQ-7   [a latency figure]         no source

  LOWER — the requirement is real, the strictness is not (1)
    NFR-1   [a throughput figure]      the need is sourced; the number is not

  CHECK THE REASONING — derived, not stated (1)
    SEC-1   tenant isolation           reasoning: multi-tenant by design

  NO ACTION — sourced, listed for completeness (5)
    NFR-2   Postgres for persistence   <- stack.md
    ...
```

Ordered by how expensive the failure is to find later — **missing requirements first**,
because dropping one is commoner than inventing one. Items with no action need no review;
if there are 40 of them, print the count as one line, not forty.

---

## Output discipline (see `.claude/rules/command-status.md`)

### Artifact link (see `command-completion.md`)

First read any stored URL: `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind prd`
(empty output means none). Ask first: `node .claude/lib/artifacts.js publish --kind prd` (add `--requested` when this run's arguments carry `--publish`). On `publish: on`, publish the PRD with
`Artifact({ file_path: "docs/PRD/<feature>.md", icon: "document" })` — the markdown FILE, never a
rendering of it — passing the stored URL as `url:` when there is one. Emit the link ABOVE the
banner. A failed publish is one line of prose and nothing more; it never blocks the banner. On `publish: off (…)`, make no publish call and name the local path. A resolver error (a non-zero exit, or output with no `publish:` line) reads as `publish: off`, never as on, plus one ISSUES line: "publish setting could not be read: <stderr>".

**Then ALWAYS record the document, whether or not publishing is on** (this sits outside the
publish switch): `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind prd --path docs/PRD/<feature>.md --command /create-prd`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off`, pass `--url ""`). No command writes `artifacts.json` by hand.

**End your final turn with the banner — last line of output, nothing after it:**

```
═══ COMMAND COMPLETE: /create-prd ═══
<one-line summary of what was produced>
```

On unrecoverable failure, use `═══ COMMAND STUCK: /create-prd ═══` followed by `Reason:` and `Next:` lines.

**Programmatic completion notify** — on the same final turn, invoke the user's `NOTIFY_ON_COMPLETE` shell command (if set) for webhook/queue/shell-pipeline integration:

```bash
.claude/hooks/notify-complete.sh "create-prd" "complete" "<one-line summary>"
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
