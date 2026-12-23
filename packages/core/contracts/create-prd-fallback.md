**Fallback.** If the workflow is unavailable, run the stages in create-prd.md's "Workflow: source,
author, verify" and the sections below directly as described —
the content rules, mandates and readout format are identical either way.

Give the author the workflow's own mandate:

> Read .claude/contracts/prd-authoring.md first. It is the complete binding instruction set
> for this job. Do NOT read .claude/commands/create-prd.md -- it carries orchestration detail
> you do not need and would re-cache on every turn.

#### Verifier return contract — FALLBACK PATH ONLY

> **This section applies only when running WITHOUT the workflow.** Under
> `.claude/workflows/create-prd.js` it is not merely unnecessary — it is impossible: the
> script's schema requires a full findings array and rejects a one-line receipt.
> Findings live in script variables there and never enter the orchestrator's context.


**Each verifier writes its findings to a file and returns ONE line.**

```
.trd-state/<feature>/findings/<verifier-name>.json     (mkdir -p as needed)
```

Return exactly: `<n> findings → <path>` (or `0 findings` and write nothing).

Do **not** return the findings themselves as prose. Three verifiers returning full findings
lists is the single largest contribution to this command's context cost, and the orchestrator
does not read them — the reconcile stage does.

Findings are per-run scratch: overwrite them each invocation, and never treat a stale file
as current.

Each finding is an object with at minimum:

```json
{ "check":      "provenance|severity|omission|grounding|conformance",
  "why":        "the source, contradiction, or failed lookup — REQUIRED",
  "confidence": "high|medium|low — REQUIRED",
  "id":         "the PRD's own ID; OMIT for omission findings, which have none",
  "line":       "the text as written; OMIT for omission findings",
  "source_ref": "for omission findings: where in the SOURCE it is stated",
  "action":     "delete|add-back|record-rejection|lower|check-reasoning" }
```

### 4. Reconcile — 1 subagent

One subagent reads the findings files plus the draft, applies them, and drafts the readout.
It spawns nothing. The readout it drafts carries the
`CHECK MY GUESSES` block that create-prd.md's "Readout" section describes, from the PRD's
`## Open Questions`.

Keeping this out of the main agent is deliberate: applying N findings means re-reading the
draft and editing it repeatedly, which is the other half of this command's context cost.
The main agent receives the finished readout, prints it, and emits COMMAND COMPLETE.

**Why findings go to disk rather than into a fork.** A fork inherits post-compaction
context, and this is a *review* stage — the evidence must stay inspectable. Findings on disk
can be re-read, diffed, and cited by ID after the fact; findings summarised through an
intermediate agent cannot. The whole purpose of this command is making manufactured
requirements visible, so the one thing not to do is bury the reasoning behind them.

**The source package stays in the main agent** and is not forked. Its input is already in
main context — a source document is one file read, and a session-derived brief has no tool
calls at all — so there is nothing to offload. Forking it would inherit post-compaction
context and silently drop the oldest decisions, which is precisely what the brief exists to
carry (recorded as P6 in `docs/modernization/item-10-prd-path.md`, with its
concurrent-session qualification in that document's §2.1).

---

## Diagram Requirements

**MANDATORY**: Use Mermaid syntax for all diagrams. Do NOT use ASCII art.

Acceptable diagram types:
- `graph TB/LR` - Flowcharts and architecture
- `sequenceDiagram` - Interaction flows
- `journey` - User journeys
- `erDiagram` - Data relationships
- `stateDiagram-v2` - State machines

There is **no diagram quota.** A quota is an instruction to manufacture, and a diagram
restating a table nobody was confused by is noise that hides the useful ones.

Include a diagram where it shows something a reader would otherwise reconstruct by hand —
a multi-actor flow, a non-obvious system boundary, a journey with real branching. A
single-screen feature with three acceptance criteria does not need one.

### Validation Checklist

Before completing, verify:
- [ ] Every requirement traces to the user's words, a source document, a measurement, or a named constraint
- [ ] Nothing the source asked for is missing — anything dropped is listed under Non-Goals
- [ ] No invented numbers; any number present carries its source, and aspirational ones say so
- [ ] All features have acceptance criteria
- [ ] Non-goals are specific and actionable
- [ ] Priority labels (P0/P1/P2) assigned to all features
- [ ] Decisions section records rejected alternatives with revisit conditions
- [ ] Unverified claims are labelled "Belief, not fact" with a named way to settle them

---

## Where the command's wording differed from the authoring contract

The contract's "Appendix C: Open Questions" template is a three-column table. The command's
guidance for that appendix, and its four-column table, are:

```markdown
**DECIDE FIRST. This section is for what you could not decide, not for what you would
rather not.** Every row costs the owner attention, and a table of eight questions where
one matters trains them to skim past the one that matters.

Before a question goes in this table, it must survive all four:

| Test | If it fails |
|---|---|
| Is the answer in the source package, the corpus, or the code? | Answer it. Cite where. |
| Is there a conventional default for this stack or domain? | Apply it. Say it was a default. |
| Would a reasonable reader of the source infer this? | Infer it. Record the inference. |
| Does a wrong guess here cost more than a round-trip with the owner? | If no — **decide it**. |

**What genuinely belongs here:** business priority and scope trade-offs, risk appetite,
naming the owner will live with, a case where the evidence supports two readings and they
lead somewhere materially different, and anything needing information that exists only in
the owner's head — a URL, a credential's location, an external commitment.

**What does not:** a technical choice with a conventional answer, anything the source
already settles, a preference you could infer and record, or a detail whose wrong guess is
cheap to correct later via `/refine-prd`. A question you could answer by deciding is not an
open question: decide it and record the decision, rather than ask it.

**Every row states its own consequence**, so the owner can triage without reading the whole
PRD — which is the actual ask. A question with no stated consequence is unrankable:

| Question | What I assumed | What breaks if that's wrong | Status |
|----------|----------------|------------------------------|--------|
| [The one specific decision] | [The default applied] | [Concretely, what has to change] | Open |

An empty Appendix C is a **good** outcome, not a gap.
```
