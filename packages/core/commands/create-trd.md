---
name: create-trd
description: Take an existing PRD and create Technical Requirements Document with architecture, task breakdown, and execution plan
version: 2.0.0
argument-hint: "[path-to-prd] [--publish] [--design docs/ui/<slug> [--boards <ids>]]"
# Expensive, and its description matches how a user would phrase the task —
# so it must not be picked up by description match. Scope authorization is autonomy.md's job, not this flag's.
disable-model-invocation: true
---

This command takes a comprehensive Product Requirements Document (PRD) and creates a
Technical Requirements Document (TRD) with architecture design, task breakdown, and
execution plan. Delegates to @technical-architect for technical planning.

## User Input

```text
$ARGUMENTS
```

Remove a standalone `--publish` token first (remember it for the publish step); it is never
the path. If no path provided, resolve from `.trd-state/current.json` field `prd`.
Error if neither available.

A TRD may be built from a design. The design is `--design docs/ui/<slug>`, or a
`docs/ui/<slug>` path the PRD names. The flags and their values (`--design <dir>`, `--boards <ids>`) are not part of the PRD path: remove each flag **and its value**, or the path ends up wrong.
`--design` alone is not a source: the PRD (or transcript) is still required.

With `--design`, or a `docs/ui/<slug>` path the PRD names, Read
`.claude/contracts/create-trd-design.md` first, then follow it before running the workflow.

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
5. A step file that cannot be read is a STUCK condition: `═══ COMMAND STUCK: /create-trd ═══` with a
   `Reason:` naming the file and a `Next:` saying to restore it with `/rebase-project`.

| Sections | File | Read when |
|---|---|---|
| Design input (`--design docs/ui/<slug>`) | `.claude/contracts/create-trd-design.md` | with --design, or when the PRD names a docs/ui/<slug> path (--boards is valid only with --design) |
| Fallback: running the stages without the workflow (Workflow, stages 1-8), verifier return contract, reconcile, PRD Import Requirements, Diagram Requirements, Validation Checklist, Plan Mode's timing-and-install paragraph, "Grounding still runs inside create" | `.claude/contracts/create-trd-fallback.md` | only when the Workflow tool is unavailable |

---

## Agent Delegation

This command delegates to **@technical-architect** from the vendored `.claude/agents/` directory.
The technical-architect specializes in TRD creation, architecture design, and implementation planning.

---

## Plan Mode

The TRD operates in **plan mode** - it generates an execution plan but does NOT execute
implementation.

---

## Output Management

### File Location
Save to `docs/TRD/<feature-name>.md`

### State Update
Update `.trd-state/current.json`:
```json
{
  "prd": "docs/PRD/<feature-name>.md",
  "trd": "docs/TRD/<feature-name>.md",
  "status": "trd-created",
  "branch": null
}
```

---

## Execution: the workflow is the orchestrator

**Resolve beads mode first, once.** Run `node .claude/lib/beads.js enabled` (the only reader of
`ensemble.beads`; never read the setting yourself) and pass its answer as the boolean `beads`
below: `true` when it prints `{"enabled":true}`, otherwise `false`.

**The stages run as a saved workflow, not as prose you re-interpret.** Invoke it:

```
Workflow({ name: "create-trd", args: {
  prd: "<prd path>",                        // or omit and pass transcript
  trd: "docs/TRD/<feature>.md",
  feature: "<feature>",
  transcript: "<session transcript path>",  // REQUIRED when requirements were settled
                                            // in-session: it is the only channel that
                                            // carries them. The script hard-fails when
                                            // neither prd nor transcript is given.
  design: { dir: "docs/ui/<slug>", boards: [...], data: "docs/ui/<slug>/grounding/data.md" },
                                            // only with --design (see "Design input")
  project: "<dir>",                         // REQUIRED when the TRD designs a codebase
                                            // other than the repo this session runs in.
  beads: true,                              // the result of `node .claude/lib/beads.js enabled`
                                            // (`{"enabled":true}` is true, anything else false),
                                            // resolved once, here, and passed as a boolean. With
                                            // true the author adds an hour estimate to each task row.
  grounding_dir: ".trd-state/<feature>/findings/grounding/<UTC stamp>"
                                            // a FRESH directory per run (stamp like
                                            // 20261030T101500Z). Grounding agents write their
                                            // blocks here; a reused directory lets an earlier
                                            // run's blocks into this TRD.
} })
```

**Right after the workflow returns, put the grounding into the TRD.** The workflow's agents do
not write Section 10 or the Deferred-by-design table; they write block files and a sizing file
into `grounding_dir`, and one deterministic helper does the write:

```bash
node .claude/lib/trd-grounding.js assemble --trd "<trd-path>" --dir "<grounding_dir>"
```

It prints one JSON object (`written`, `blocksFound`, `grounded`, `ungrounded`, `unknown`,
`deferred`, `sizing`). Run it before the wave profile below, which parses the TRD.

**The workflow does not own every stage.** Source resolution stays in the main agent
(it is the only thing holding the conversation), and the final readout is printed by the
main agent. The script owns corpus indexing, authoring and grounding — its `meta.phases` is
the authoritative count.

**The script does NOT verify.** Verification is `/audit-trd`, a separate command that runs
the wave against any TRD — this one, or one written by hand years ago. Create writes; audit
checks. See "Verification is a separate command" below.

If the workflow is unavailable, Read `.claude/contracts/create-trd-fallback.md` first, then run the stages it describes.
Say which path you took in the COMMAND COMPLETE summary, so a surprising result can be attributed.

---

## Workflow

```
0. RESOLVE SOURCE        main agent
     PRD (normal path) + stack.md + constitution.md + the codebase.
     Session-derived additions → record the transcript path in the TRD header.
     If the PRD carries a supersession marker, resolve what supersedes it and
     treat that as in-scope source — a TRD verified against a retired PRD
     certifies a retired design.
```

---

## Verification is a separate command

**This command does not verify. `/audit-trd` does**, and it carries the full wave —
provenance, severity, derivation, omission, buildability, consistency, citations,
conformance — with the findable-only mandate and the reject-bad-findings discipline. See
`.claude/commands/audit-trd.md` for what each verifier checks.

---

## Wave profile — run this before the readout

The workflow cannot compute it (workflow scripts have no filesystem access and cannot
`require`), so the main agent does, once, after the workflow returns:

```bash
node -e '
  const { parseTrd } = require("./.claude/lib/trd-parser");
  const { buildGraph, renderWaveProfile } = require("./.claude/lib/task-graph");
  const fs = require("fs");
  const p = parseTrd(fs.readFileSync(process.argv[1], "utf8"), { path: process.argv[1] });
  renderWaveProfile(buildGraph(p.tasks, p.grounding)).forEach((l) => console.log(l));
' "<trd-path>"
```

Put its output in the readout under `STATE`. One line, plus — when the plan is close to
serial (average width under 2) — which edge kind dominates it, the critical path as a task-ID
chain, and the serializing files only when shared files are that dominant kind.

## Design approval — after the TRD is written (only with `--design`)

Approve exactly the boards step 1 of `create-trd-design.md` kept, against the source commit its step 3 recorded, the same
path `/refine-design --approve` uses (D18):

```bash
node .claude/lib/design-map.js approve --dir docs/ui/<slug> --ids <kept ids> --commit <source commit> --runtime <runtime path> --message "chore(design): <slug> boards approved by /create-trd"
```

Never edit `status` by hand (AC-F2.3). Take the runtime as `.claude/contracts/design-commands.md`
section 1 step 3 says (read-only: this command creates no canvas). A `renderSkipped` or render
`errors` in the result is an ISSUES line, never STUCK; approval still stands. If the call
fails (the design folder changed during the run, or a board moved to `building` or out of the
map meanwhile), it changes nothing: report its error under ISSUES, never STUCK, leave the boards
unapproved and do not move them to `building`; the TRD stays written. Otherwise move the same boards:

```bash
node .claude/lib/design-map.js transition --dir docs/ui/<slug> --ids <id,id> --to building --trd docs/TRD/<feature>.md
```

then commit the map (`git add docs/ui/<slug>/design-map.json`, commit message
`chore(design): <slug> boards to building`).

## Grounding report — run this just before the readout

The TRD on disk is the only truth about grounding, so read it back after `assemble` (and after
any edit since):

```bash
node .claude/lib/trd-grounding.js report --trd "<trd-path>"
```

Take three things from its JSON, not from the workflow's own return:

- **Grounded count** — `grounded` over the Master Task List, for `STATE`.
- **Ungrounded list** — `ungrounded`, the tasks with no grounding block in the TRD. A
  non-empty list goes in `ISSUES`, one line naming the tasks (an agent that returned blocks
  but wrote no file shows up here). It is reported, never STUCK: `/implement-trd` warns again
  about each one when it parses the TRD.
- **Deferred check** — compare `report`'s `deferred` ids with the workflow's returned
  `deferred` ids. A difference goes in `ISSUES`. `sizing` of `missing` or `invalid` means the
  sizing result never reached the TRD: report that in `ISSUES`, and never read it as "nothing
  was deferred".

## Readout


**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session.
Any section may be "none". The command-specific content below fills those sections; it does
not replace them.

Emit at `COMMAND COMPLETE`, before the banner. One screen.

**Every line names the action, not the classification.** Readouts in this project have been
rejected repeatedly for being unreadable — *"I read your full response but come away not
knowing what ACTUAL action should I be taking next"*. A heading like "Unsourced severities"
tells the reader nothing to do. Write what to do.

```
TRD: docs/TRD/<feature>.md    SOURCE: docs/PRD/<feature>.md + stack.md + constitution.md

  DELETE — nothing in the source asks for these (2)
    A5     latency p95 <= 2000ms       no PRD line, no measurement, no user instruction
    NFR-9  99.9% uptime                no source

  LOWER TO THE CONSTITUTION FLOOR, or say why it's higher (1)
    Q-1    unit coverage above the floor   constitution.md sets the floor; no reason given

  ADD BACK — in the PRD, missing from this TRD (1)
    PRD 5.1 concurrent tool calls >=50 RPS — not in the TRD, not in Non-Goals

  CANNOT BE BUILT AS WRITTEN (1)
    D5     runtime kill switch         a prompt hook runs no code that can read an env var

  PICK ONE — these contradict (1)
    B009 deletes the code D5's rollback path depends on

  CONFIRM THESE ARE WANTED — invented machinery, no objective named (1)
    T-12   staged rollout behind a flag  serves no stated objective

  CHECK THE REASONING — derived from the domain, not from a document (1)
    SEC-2  no PII across tenants        reasoning: multi-tenant by design

  FIX THE CITATION — referenced ID does not resolve (1)
    cites PRD AC-F3.2; no such ID exists in docs/PRD/<feature>.md

  DROP THE DEPENDENCY — grounding could not justify this edge as a real one (1)
    B7 depends_on B3     B3 writes no file B7 reads and defines nothing B7 uses — narrative
                         order, not a dependency

  LONG TASKS — each of these is really several tasks under one ID (1)
    T-9    implements the migration, the API, and the CI guard — three changes under one ID

  NO ACTION — sourced, listed for completeness (6)
    ...
```

Ordered by how expensive the failure is to find later. If a TRD produces 40 sourced
objectives, the *count* is the finding — print it as one line, not forty.

**Cross-reference DROP THE DEPENDENCY against the critical path printed by the wave profile,
above.** Grounding can flag an edge as unjustified without knowing what it costs to keep —
that is the wave profile's job, not grounding's. An edge sitting off the critical path costs
nothing to keep even if it is narrative rather than real: removing it will not change
`avg width` or `waveCount`, only the graph's honesty. An edge sitting ON the printed chain is
the one worth acting on before `/implement-trd` pays for it wave after wave. Say which case
it is in the readout line rather than leaving the reader to check.

---

## Usage

```
/create-trd [path-to-prd] [--publish]
```

`--publish` — publish this run's document even where the kind is off by default (a standalone flag token; `ensemble.publishArtifacts: false` still wins).

Path is optional if `.trd-state/current.json` has PRD reference.

### Examples

```
/create-trd docs/PRD/user-authentication.md
/create-trd docs/PRD/checkout-flow.md
/create-trd   # Uses current.json
```

---

## Handoff

After TRD creation:
1. **`/refine-trd`** — answers the `## Open Questions` this command raised. Interactive by
   default; `--auto` has a product-manager answer from the corpus and code, marking each
   **answered** / **default** / **OWNER-CALL**.
2. **`/audit-trd`** — runs the verification wave and rewrites `## Could Not Verify`.
   **The TRD is not verified until this has run.**
3. **`/implement-trd`** — begins execution.

`create → refine → audit` is the full-quality path. Each command has exactly one job: create
designs, refine gets human judgment in, audit verifies.

The implementation phase:
- Uses execution plan for phasing and parallelization
- Checks non-goals to prevent scope creep
- References risks for contingency handling
- Tracks progress in `.trd-state/`


---

## Output discipline (see `.claude/rules/command-status.md`)

### Artifact link (see `command-completion.md`)

First read any stored URL: `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind trd`
(empty output means none). Ask first: `node .claude/lib/artifacts.js publish --kind trd` (add `--requested` when this run's arguments carry `--publish`). On `publish: on`, publish the TRD with
`Artifact({ file_path: "docs/TRD/<feature>.md", icon: "document" })` — the markdown FILE, never a
rendering of it — passing the stored URL as `url:` when there is one. Emit the link ABOVE the
banner. A failed publish is one line of prose and nothing more; it never blocks the banner. On `publish: off (…)`, make no publish call and name the local path. A resolver error (a non-zero exit, or output with no `publish:` line) reads as `publish: off`, never as on, plus one ISSUES line: "publish setting could not be read: <stderr>".

**Then ALWAYS record the document, whether or not publishing is on** (this sits outside the
publish switch): `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind trd --path docs/TRD/<feature>.md --command /create-trd`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off`, pass `--url ""`). No command writes `artifacts.json` by hand.

**End your final turn with the banner — last line of output, nothing after it:**

```
═══ COMMAND COMPLETE: /create-trd ═══
<one-line summary of what was produced>
```

On unrecoverable failure, use `═══ COMMAND STUCK: /create-trd ═══` followed by `Reason:` and `Next:` lines.

**Programmatic completion notify** — on the same final turn, invoke the user's `NOTIFY_ON_COMPLETE` shell command (if set) for webhook/queue/shell-pipeline integration:

```bash
.claude/hooks/notify-complete.sh "create-trd" "complete" "<one-line summary>"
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
