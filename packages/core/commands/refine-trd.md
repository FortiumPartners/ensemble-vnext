---
name: refine-trd
description: Pipeline stage after /create-trd and /audit-trd. Closes the TRD's open questions and runs a challenge pass that can strike unsourced requirements.
version: 1.0.0
argument-hint: "[path-to-trd] [--auto] [--chained] [--source <path>] [--publish] [feedback]"
# Model-invocable because /plan calls it. The description opens on the pipeline position so a
# user's phrasing of the task does not select it; scope authorization stays autonomy.md's.
---

Refine and enhance an existing Technical Requirements Document based on stakeholder
feedback, technical review, or identified gaps. Delegates to @technical-architect
for iterative refinement. Updates TRD while maintaining version history and traceability.

## User Input

```text
$ARGUMENTS
```

Strip the flags, and `--source`'s value, before reading the rest as feedback.

## Agent Delegation

This command delegates to **@technical-architect** from the vendored `.claude/agents/` directory.
The technical-architect specializes in technical requirements refinement and architecture decisions.

## Modes

`/refine-trd` exists to get judgment the author did not have into the artifact. The author
recorded every such gap in the TRD's `## Open Questions` section — that section is this
command's input.

| Mode | Who answers | When |
|---|---|---|
| **Interactive** (default) | **You.** Each open question is put to you with `AskUserQuestion`. | A human is available. Your judgment is the point. |
| **`--auto`** | Two subagents: a `product-manager` closes the open questions, a `technical-architect` runs the challenge pass. | Unattended runs, or a first pass to shrink the list before you look. |

**The autonomy exemption is conditional on mode, not on command name.** `autonomy.md` exempts
this command because interactive mode's purpose is to ask. `--auto` obeys autonomy discipline
like any other command and asks nothing.

`--chained` is for callers only and implies `--auto`; both passes still run (see "Under `--chained`").

### Putting a question to the owner

**Every question states a recommendation.** Each question in an `AskUserQuestion` call marks
one option "(Recommended)", lists it first, and gives a one-line reason for it in that
option's description (a multi-select batch of findings marks each finding instead, below).
When no option is better than the others (the evidence supports each reading equally, or the
choice is purely the owner's preference), say so plainly in the question text, and say why,
rather than marking one at random.

**Base the recommendation on what this command already does, not on taste.** For an open
question, recommend the author's recorded assumption, or the default this command names for
it, unless evidence you can cite says otherwise. For a finding, recommend what the
non-interactive mode would do with it. Where that mode would stop rather than decide (a
contradiction it reports as STUCK), or does nothing with the finding, there is no
recommendation to borrow: say so, as above. A recommendation is held to the same sourcing as a
finding: cite what supports it, never judgment alone.

**In a multi-select batch of findings, the rule applies to each finding.** Mark
"(Recommended)" on every finding you recommend applying and list those first. A question
holds at most four options, so put at most four findings in one question, group them by
action, and split a larger batch across questions (up to four per call). A question also needs
at least two options, so ask a finding left alone in its group as its own apply-or-skip
question. The option's label carries a short plain name and the id. Its description carries
what the finding is, what applying it changes, and why you do or do not recommend it.

**Explain each item in plain words, never by its id alone.** Write "the uptime target nothing
in the source asks for (NFR-3)", not "NFR-3". The owner has to be able to decide from the
question alone, without opening the artifact.

This is the owner's rule (2026-11-04): "refine commands need to clearly state if there's a
recommended path!" It exists because a batch of findings sent with no recommendations cost a
second round of questions.

---

## Phase 0: Answer the open questions

### Interactive

Read `## Open Questions`. For each one, use **`AskUserQuestion`** — one question per call, with
the author's assumption offered as an option so a default is always one keystroke away.

Give real options, not a blank prompt. The author already stated what it assumed and what
goes wrong if that is mistaken; put both in front of the user. Batch related questions into
one call where the tool allows it, and ask the highest-consequence one first — the owner may
stop reading. Follow **Putting a question to the owner**, above.

Do not ask questions the artifact already answers, and do not re-ask something the changelog
records as settled. A question the source resolved is a question the author should not have
raised; strike it and say so.

### `--auto`

**`--auto` closes every question. It leaves nothing open.**

The point of `--auto` is an unattended run that produces a finished artifact. A question left
open ships an incomplete document and gates nothing downstream — `/create-trd`, `/audit-*` and
`/implement-trd` all run straight over it. So every question gets a decision, and the owner
reviews the decisions afterwards rather than being waited on.

Spawn **one `product-manager` subagent** for this phase specifically — separate from whichever
agent runs the Phase 1 challenge pass. The two jobs are different: Phase 0 is product judgment
about what the owner would most likely want; Phase 1 is technical checking against code. One
agent doing both blurs the mandates.

Give it the open questions, the source, the design corpus and the codebase. Every answer
carries one of:

| Verdict | Meaning |
|---|---|
| **answered** | Evidence settles it. Cite the file, line, or document. |
| **default** | No evidence, but one choice is clearly conventional here. Say why, and that it is a default. |
| **OWNER-CALL** | Genuinely the owner's to make — business priority, scope trade-offs, risk appetite, naming, or a case where the evidence supports two reasonable readings. **Decide it anyway**, on the owner's behalf, and make the decision maximally reviewable. |

**`OWNER-CALL` is the one that matters, and "decide anyway" is the point.** Do not leave it
open and do not disguise it as `answered`. Record, in its `Decided Questions` row:

- the question, unchanged
- **the decision taken**
- **the reasoning** — what you weighed, and what you would have needed to decide differently
- an explicit marker that this was the owner's call, taken in their absence

The owner reads these and countermands what they disagree with. That only works if the
thinking is visible: a decision with no reasoning cannot be reviewed, only accepted. A
confident answer with its basis hidden is the failure this format exists to prevent — the
measured case being an author with no source for a performance target inventing one, where
everything downstream then treated it as real.

**The readout LEADS with every `OWNER-CALL` decision**, before removals, additions or anything
else. They are the reason the owner is reading it.

**The corpus states intent; the code states fact.** A design document is evidence of what was
decided, never of what exists. Where they disagree, the code wins and the disagreement is
itself worth reporting.

### Closing a question (both modes)

Write the answer into the task or criterion it affects, remove its row from the open-questions
table, and add a row to a level-2 `Decided Questions` section placed directly before the
open-questions section. Keep it level 2 and keep "Open Questions" out of its heading, or its rows
count as open. Append to an existing table. An emptied open-questions section reads `none`.
An interactive answer is `answered`, citing the owner and the date.

```
## Decided Questions

| ID | Question | Decision | Reasoning | Verdict |
|----|----------|----------|-----------|---------|
| OQ-1 | How many retries? | Three | No evidence; taken for the owner. A measured failure rate would change it | OWNER-CALL |
```

---

## Phase 1: Challenge pass (runs in both modes)


**Deletion is a first-class outcome of this command.** This is the change that matters:
previously every question this command asked was about what was *absent* — missing
considerations, insufficient granularity, opportunities missed, concerns not addressed —
so running it against a TRD carrying fabricated requirements made things worse. Asked
"are there performance concerns not addressed?", the honest answer *adds* a latency
criterion. This command must be able to take things out.

Type every line first — **objective | decision | task**, by nature not by section (a
measurable threshold is an objective wherever it appears). Then apply:

| Check | Applies to | Question |
|---|---|---|
| **Provenance** | objectives | Does it trace to the PRD, a named constraint, a measurement, or the user? |
| **Severity** | objectives | Is the *strictness* sourced, not just the requirement's existence? Anything exceeding a `constitution.md` floor must state why. |
| **Omission** | source → TRD | Which source objectives never appear in the TRD at all, and are not under Non-Goals? |
| **Buildability** | decisions | Can this be built as specified? |
| **Consistency** | pairs | Does it contradict a sibling — or a document that supersedes it? |
| **Derivation** | tasks, delivery machinery | Does every task, flag, rollout phase and guard name the objective it serves? |
| **Grounding** | tasks | Does every task carry a grounding block? Is anything the plan replaces left unnamed? |
| **Citations** | cross-artifact refs | Grep every referenced ID in the live target document; fail on a miss. |

**Severity applies to your own findings too.** A finding asserting *"this will regress
checkout"* or *"this needs a guard"* carries the same sourcing burden as an objective.
Inflating severity is the observed reviewer failure here, far more than striking valid
requirements — *"You've become far too conservative — this is a preproduction beta system;
I am currently the only user."*

**Never strike a requirement on judgment.** *"REQ-4 traces to nothing in the PRD"* is
checkable and permitted. *"I think REQ-4 is unnecessary"* is manufactured and forbidden.

### Phase 1b: Living-document handling

**Artifacts here are living documents** — many carry several versions and supersession
markers. A one-shot audit re-run on v1.5.1 will flag legitimately-derived v1.2.0
requirements as unsourced.

**On refinement, the source is: the original source ∪ every ruling cited in the changelog.**
Read the changelog before judging provenance.
Provenance and Omission are checked against that source.

**The original source** is the first of these: `--source <path>` when given; the file the TRD's
`Source PRD` header names, when it exists; `docs/plan/<trd basename>.investigation.md`, when it
exists. A `--source` path that does not exist is STUCK, naming the path. When none resolves,
judge as before, from what the TRD and its changelog cite.

**Protected requirements.** Nothing the source carries is ever struck and never lowered. When the
TRD or its source record carries `**Source spec**:`, the named spec section is also source:
never edit the Objectives table and never strike a task serving one of its criteria. An open
question about such a criterion closes with the criterion as written, recorded as an OWNER-CALL.
An owner's interactive answer overrides the first rule ("drop O3" is applied and cited in the
changelog). It never overrides the spec lock. If the TRD or its PRD carries a supersession
marker, resolve what supersedes it and treat that as in-scope — a TRD verified against a
retired design certifies a retired design.

### Phase 2: Apply

**Interactive:** present findings grouped by action, ask, apply the user's decisions. Follow
**Putting a question to the owner**, above.

**Non-interactive:** remove unsourced requirements and list them; lower unsourced
severities to the `constitution.md` floor and list them; report buildability failures with
evidence; raise contradictions as STUCK, since resolving them needs a judgment call.

Then refine as asked — clarify, restructure, add what the feedback genuinely calls for.
Adding is legitimate; adding *unsourced* is not, and anything this command adds is subject
to the same checks above.

### Phase 3: Output

**1. TRD Update** — update in place, increment version, add a changelog entry recording
what was removed as well as what was added.

**2. Cross-references** — verify PRD alignment, update task IDs if changed, re-grep every
cross-artifact citation.

---

## Readout


**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session.
Any section may be "none". The command-specific content below fills those sections; it does
not replace them.

**STATE opens with the `TRD: … SOURCE: …` line below, in every closing readout, even when nothing
changed.** Write the source file's path (`docs/plan/<slug>.investigation.md`), never "the
investigation record". With no source file resolved, write `SOURCE: none, judged from the TRD and
its changelog`. **Every line after it names the action, not the classification.**

```
TRD: docs/TRD/<feature>.md    SOURCE: <resolved source file> + changelog rulings

  REMOVED — nothing in the source asks for these (2)
    A5     latency p95 <= 2000ms      no PRD line, no measurement, no user instruction

  LOWERED TO THE CONSTITUTION FLOOR — strictness had no source (1)
    Q-1    unit coverage 90% -> 60%   no reason was given for exceeding the floor

  ADD BACK — in the source, missing here (1)
    PRD 5.1 concurrent tool calls >=50 RPS — not present, not in Non-Goals

  CANNOT BE BUILT AS WRITTEN (1)
    D5     runtime kill switch        a prompt hook runs no code that can read an env var

  STUCK — these contradict, and choosing needs you (1)
    B009 deletes the code D5's rollback path depends on

  ADDED THIS PASS (3)
    ...  each with its source
```

## Expected Output

**Format:** Refined Technical Requirements Document (TRD)

**Location:** Same path as input TRD (in-place update)

**Structure:**
- **Updated TRD**: Enhanced TRD with feedback incorporated
- **Version History**: Changelog of updates and refinements
- **Refinement Summary**: Brief description of changes made

## Vendored Runtime

This command operates within the vendored `.claude/` runtime structure:
- Agent definitions: `.claude/agents/technical-architect.md`
- TRD location: `docs/TRD/`
- State tracking: `.trd-state/`
- Rules reference: `.claude/rules/constitution.md`

## Usage

```
/refine-trd [path-to-trd] [--auto] [--chained] [--source <path>] [--publish] [feedback]
```

`--publish` — publish this run's document even where the kind is off by default (a standalone flag token; `ensemble.publishArtifacts: false` still wins). Strip the flag from the feedback before using it.

**Path Resolution:**
- If `<path-to-trd>` is provided, use that path directly
- If no path provided, read from `.trd-state/current.json` field `trd`
- Error if neither available

### Examples

```
/refine-trd docs/TRD/user-authentication.md   # Explicit path
/refine-trd                                    # Uses current.json
/refine-trd --auto                            # Unattended: closes every open question, asks nothing
```

## Handoff

After refinement:
1. Review changes with stakeholders
2. Update `.trd-state/` if execution plan changed
3. Proceed to `/implement-trd` when ready for implementation
4. Or iterate with another `/refine-trd` if more feedback needed


---

## Output discipline (see `.claude/rules/command-status.md`)

### Artifact link (see `.claude/contracts/command-completion.md`)

First read any stored URL: `node .claude/lib/artifacts.js get --state-dir .trd-state/<feature> --kind trd`
(empty output means none). Ask first: `node .claude/lib/artifacts.js publish --kind trd` (add `--requested` when this run's arguments carry `--publish`). On `publish: on`, publish the refined TRD with
`Artifact({ file_path: "docs/TRD/<feature>.md", icon: "document" })` — the markdown FILE, never a
rendering of it — passing the stored URL as `url:` when there is one. Emit the link ABOVE the
banner. A failed publish is one line of prose and nothing more; it never blocks the banner. On `publish: off (…)`, make no publish call and name the local path. A resolver error (a non-zero exit, or output with no `publish:` line) reads as `publish: off`, never as on, plus one ISSUES line: "publish setting could not be read: <stderr>".

**Then ALWAYS record the document, whether or not publishing is on** (this sits outside the
publish switch): `node .claude/lib/artifacts.js record --state-dir .trd-state/<feature> --kind trd --path docs/TRD/<feature>.md --command /refine-trd`,
adding `--url <returned URL>` only when a publish returned one (on `publish: off`, pass `--url ""`). No command writes `artifacts.json` by hand.

**Without `--chained`, end your final turn with the banner — last line of output, nothing after it:**

```
═══ COMMAND COMPLETE: /refine-trd ═══
<one-line summary of what was produced>
```

On unrecoverable failure, use `═══ COMMAND STUCK: /refine-trd ═══` followed by `Reason:` and `Next:` lines.

**Programmatic completion notify** — on the same final turn, invoke the user's `NOTIFY_ON_COMPLETE` shell command (if set) for webhook/queue/shell-pipeline integration:

```bash
.claude/hooks/notify-complete.sh "refine-trd" "complete" "<one-line summary>"
```

For `COMMAND STUCK`, set `NOTIFY_STATUS="stuck"`. The bracket-guard makes this a no-op when not configured.

### Under `--chained`

The caller's banner ends the run: emit no banner, no readout and no `notify-complete.sh`, and skip
the Handoff. The artifact section above (publish and record) still runs, before those lines; a
failed publish is one line above them, never STUCK. Record with `--command /refine-trd`; the caller's own record does not replace it.

**Before any exit that would end `COMMAND STUCK`,** write the contradiction or failure as a row in the
TRD's `## Open Questions` table: a new `OQ-` id, and the matter in plain words with the ids it
involves. Give the row a cell for every column the table already has, or the parser drops it. Make
the section and an `| ID | Question |` table where there is none. Do it before the
artifact section. `/plan` counts that table and builds nothing while that table has a row.

**Hand back by running this last, in the same call as the artifact record, then continue the
caller's next step in the same turn:**

```bash
node .claude/lib/trd-parser.js docs/TRD/<feature>.md --refine-return
```

Its output, read from the TRD, is the hand-back; do not type the lines yourself (typed ones were
dropped in most live runs). One `OWNER-CALL` line per such decision, then the return line:

```
OWNER-CALL <what was decided, in plain words> (<id>): <decision>. Why: <reason>
[STATUS: /refine-trd] RETURN → complete, <n> questions closed, <k> OWNER-CALL
```

Every exit that would end `COMMAND STUCK` prints this instead, from the open row:

```
[STATUS: /refine-trd] RETURN → STUCK: <the contradiction in plain words, with both ids, or what failed>
```

**Keep the added cost down.** Each turn of yours re-reads the whole session. Dispatch both agents
in one message, wait for both, then make every TRD edit in one script. The audit has just checked
grounding, citations and buildability: the challenge agent checks those only where an answer
changes a task, makes every other Phase 1 check by reading the TRD and its source once, and runs
no code.
