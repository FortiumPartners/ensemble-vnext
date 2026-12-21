**Fallback.** If the workflow is unavailable, run the stages below directly as described —
the content rules, mandates and readout format are identical either way. Grounding agents
still write their `### <TASK-ID>` blocks to `blocks-*.md` files (and sizing to `sizing.json`)
under a fresh `.trd-state/<feature>/findings/grounding/<UTC stamp>` directory rather than into
the TRD, and you then run the same `trd-grounding.js assemble --trd <trd> --dir <that dir>`
step before the wave profile. In beads mode
(`node .claude/lib/beads.js enabled` prints `{"enabled":true}`), add the line `BEADS MODE: on` to
the author's prompt yourself, as the workflow does; without it the TRD carries no task estimates.

Give the author the workflow's own mandate:

> Read .claude/contracts/trd-authoring.md first. It is the complete binding instruction set
> for this job -- the typing rule and the document structure. Do NOT read
> .claude/commands/create-trd.md; it carries orchestration detail you do not need and would
> pay for on every turn. Do not restate the contract back to me; apply it.

```
1. TRIAGE                1 cheap subagent (haiku) — is this one coupled change, or a
     list of unrelated items that arrived together? Runs before authoring because
     that stage is the expensive one; a list is redirected to /sweep instead.

2. CORPUS                1 cheap subagent (haiku) — indexes related PRDs/TRDs already
     in the repo (path, decisions, superseded-by) so the author inherits provenance
     instead of re-deciding it. A map, not a summary.

3. AUTHOR                1 subagent (technical-architect, fresh context)
     Sees the PRD + constraints + repo.
     Types every line it writes — objective | decision | task — and records
     decisions in the Key Technical Decisions table WITH alternatives.

4. GROUND                1 subagent when the task list is small; fans out to up to 6
     agents in parallel on a larger one (4 tasks per agent), each grounding a disjoint
     set of tasks and writing its blocks to its own file under grounding_dir. A sizing
     agent writes sizing.json beside them. No agent writes the TRD: after the workflow
     returns, `trd-grounding.js assemble` puts Section 10 (and the Deferred-by-design
     table) into it.
     GENERATIVE — reconciles the decisions against the codebase: consistency, reuse,
     what becomes unreachable, per-task context.

5. READOUT               main agent — prints the readout, COMMAND COMPLETE,
     and names /audit-trd as the next step. The TRD is NOT verified yet.

   ── /audit-trd runs the rest, as a separate command, whenever you choose ──

6. INDEX                 1 cheap subagent — re-derives objectives/decisions/tasks
     from the DOCUMENT, so audit works on any TRD, not just one create wrote.

7. VERIFY                5 subagents, parallel, read-only, none may invent.
     Findings live in script variables, never in an orchestrator context.

8. RECONCILE             1 subagent — applies what survives, REJECTS bad findings
     naming the file that refutes each, and rewrites ## Could Not Verify.
```

**Grounding runs inside create, not as part of /audit-trd's verify wave — but it is not
always one agent.** It is *generative* — it writes task context rather than finding
faults — so the rule that independent fan-out is for verification never applies to a
single grounding agent's OWN set of tasks; each agent still decides its assigned tasks
alone. What fan-out buys here is throughput on a large task list, not a second opinion:
above 4 tasks the work is split into disjoint chunks (never more than 6 agents; parallel()
caps higher anyway) so no two agents ground the same task, and each writes its blocks to its own file. The
command then assembles Section 10 from those files with `trd-grounding.js assemble` — code,
not an agent. It runs *after* decisions exist, because grounding a
decision that has not been made is meaningless.

**Fan out for verification; never for generation.** Independent agents demonstrably
outperform a single one when challenging and checking, and manufacture when generating.

**Grounding still runs inside create**, sequentially and alone, because it is *generative* —
it writes task context rather than finding faults, and fan-out is for verification only. Four
grounding agents in parallel would produce four opinions about which code to reuse. The
findings grounding notices as a side effect are **reported, not applied**: a generative agent
applying its own findings blurs the line this pipeline depends on. `/audit-trd` applies them.

**Fan out for verification; never for generation.** Independent agents demonstrably
outperform a single one when challenging and checking, and manufacture when generating.

### Verifier return contract — FALLBACK PATH ONLY

> What follows is the RETURN contract, and that part is still fallback-only. Under
> `.claude/workflows/create-trd.js` it is not merely unnecessary — it is impossible: the
> script's schema requires a full findings array and rejects a one-line receipt.
> Findings live in script variables there and never enter the orchestrator's context.


**Each verifier writes its findings to a file and returns ONE line.**

```
.trd-state/<feature>/findings/<verifier-name>.json     (mkdir -p as needed)
```

Return exactly: `<n> findings → <path>` (or `0 findings` and write nothing).

Do **not** return the findings themselves as prose. Five verifiers returning full findings
lists is the single largest contribution to this command's context cost, and the orchestrator
does not read them — the reconcile stage does. All the orchestrator needs is five one-line
receipts.

Findings are per-run scratch: overwrite them each invocation, and never treat a stale file
as current.

Each finding is an object with at minimum:

```json
{ "check":      "provenance|severity|omission|buildability|consistency|derivation|grounding|citation|conformance|dependency",
  "why":        "the source, contradiction, or mechanism failure — REQUIRED",
  "confidence": "high|medium|low — REQUIRED",
  "id":         "the TRD's own ID; OMIT for omission findings, which have none",
  "line":       "the text as written; OMIT for omission findings",
  "source_ref": "for omission findings: where in the SOURCE the missing objective is stated",
  "action":     "delete|lower-to-floor|add-back|unbuildable|pick-one|confirm-wanted|check-reasoning|fix-citation|drop-dependency" }
```

### Reconcile — 1 subagent

One subagent reads the findings files plus the draft, applies them, and drafts the readout.
**It spawns nothing** — the verify wave has already run, and a reconcile agent that spawned
its own verifiers would be nesting this stage does not need (`constitution.md` §1 permits nesting, but asks that
it be shallow and purposeful).

Keeping reconcile out of the main agent is deliberate: applying findings across five
verifiers means re-reading the draft and editing it repeatedly, which is the other half of
this command's context cost. The main agent receives the finished readout, prints it, and
emits COMMAND COMPLETE.

**Why findings go to disk rather than into a fork or a nested orchestrator.** A fork
inherits post-compaction context, and this is a *review* stage — the evidence must stay
inspectable. Findings on disk can be re-read, diffed, and cited by ID afterwards; findings
summarised through an intermediate agent cannot, and `constitution.md` §1 names exactly that
cost: *"a wrong conclusion several layers down arrives as a confident summary with its
reasoning discarded."* This command exists to make manufactured requirements visible, so
burying the reasoning behind them is the one trade not worth making.

**Stage 0 stays in the main agent** and is not forked. Its inputs are already there, so
there is nothing to offload, and a fork would inherit post-compaction context and lose the
oldest decisions.

---

**IMPORTANT**: Execution plans contain NO timing estimates or duration predictions, in either mode.
Plans organize work by logical dependencies, not calendar time. The one exception is outside
the execution plan: in beads mode (`ensemble.beads` is `true`) each Master Task List row's
Description ends with an hour estimate `(<N>h)`, per the contract's "Task Estimates" section.
Beads mode is the opt-in `ensemble.beads` setting in `.claude/settings.json`; it needs the `br`
CLI, installed with `cargo install beads_rust --version 0.6.0 --locked`.

## PRD Import Requirements

When creating the TRD, import and reference these PRD sections:

| PRD Section | TRD Usage |
|-------------|-----------|
| **Non-Goals** | Copy to TRD; implementation agents check against these for scope creep |
| **Risks** | Incorporate into Risk Assessment with technical mitigations |
| **Acceptance Criteria** | **Copy into the TRD, stated in full**, then map each to test requirements and verification tasks |
| **Goals** | Define success criteria for implementation |

**The TRD carries its own requirements.** State each acceptance criterion in full, under its
ID, so the document is self-contained. Cite the PRD for provenance, never in place of the text.

## Diagram Requirements

**Use Mermaid syntax for all diagrams. Do NOT use ASCII art.**

There is **no diagram quota**. A quota is an instruction to manufacture, and a diagram that
restates a table nobody was confused by is noise that makes the real ones harder to find.

Include a diagram where it shows something a reader would otherwise have to reconstruct:
a component topology that isn't obvious from the task list, a data flow crossing several
services, a dependency graph with real parallelism in it. For a single-service change with
four sequential tasks, prose and the task table are clearer than a gantt chart.

### Validation Checklist

Before completing, verify:
- [ ] Task ID prefix is unique within project
- [ ] All tasks have unique IDs following convention
- [ ] All tasks have dependencies documented
- [ ] Parallelization opportunities identified
- [ ] Non-goals imported from PRD
- [ ] **Every PRD acceptance criterion appears in the TRD, stated in full** — not as an ID
      reference. Provenance is not presence: a TRD can name where a requirement came from
      while never saying what it is, and the checklist used to pass such a document
- [ ] Every objective carries provenance, or is labelled `domain-derived` with reasoning
- [ ] Every number exceeding a `constitution.md` floor states why, inline
- [ ] Every decision names the objective it serves
- [ ] Where the repo already contains code: every task has a grounding block, and anything
      superseded appears in a `Replaces` line (an empty block is legitimate for genuinely
      greenfield work — see §10)
- [ ] Skills column populated for implementation tasks (P, F, B categories)
- [ ] No timing estimates in the execution plan (in beads mode a Master Task List row ends with `(<N>h)`, which this does not forbid)

## Where the command's wording differed from the authoring contract

A TRD with none marked is valid, and verification then behaves as it
does today.

**Do NOT read a `skills:` key from the agent
frontmatter: no agent has one.** Hardcoded `skills:` preloads were removed from all
13 agents in 4.1.1 (`c4962d0`) in favour of deterministic per-project assignment
