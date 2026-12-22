# Retired passages of /create-trd

Passages removed from `/create-trd` when it was split into a core and step files
(`docs/TRD/split-create-trd-and-create-prd.md`, 2026-12-21). Each is history or reasoning and
carries no rule a run must follow; the rules that sat beside them stay in the command, a step file
or the authoring contract. The text is as it stood at commit 35444848. Nothing here is read by the
command.

---

## PRD Import Requirements: why the verb is "Copy"

**"Copy", not "map" — and this verb was the defect.** The two rows above used to read
*"Copy"* for Non-Goals and *"Map to"* for Acceptance Criteria, and a TRD written against them
did exactly that: §8 Non-Goals reproduced in full, 41 acceptance criteria present only as ID
references. The owner's verdict was *"the TRD feels written as a response rather than a design
document that is itself the context for implementation. It cannot stand on its own."*

It was not the author drifting. The template got what it asked for. An implementer opening
that TRD cannot see what it is accountable to without opening the PRD as well, and an
implementer that has to reconstruct the requirement from an ID will reconstruct it wrong.

---

## Execution: the script is maintained with this prose

The script is `.claude/workflows/create-trd.js`. It owns sequencing, fan-out, and the schemas
that force structured findings. **Read it before changing any stage description here** — the
prompts live in the script; this file carries the content rules the script's agents are told
to read.

Three things the script gives you that this prose cannot:

- **`agent({schema})` enforces the findings contract** at the tool-call layer, and the model
  retries on mismatch. Stated as prose, the contract is a request.
- **The corpus index is a cheap script variable**, not something the author reads. One
  `haiku` pass greps headings and decision tables; the author inherits the index.
- **Sequence is `await`, not instruction.** Grounding cannot be reordered ahead of authoring,
  where grounding a decision nobody has made yet is meaningless.

---

## Execution: why `project` matters

**`project` is not optional decoration.** The Ground stage's entire job is reading real code;
unscoped, it greps the authoring repo and every grounding block it writes is confidently,
uniformly wrong. The same argument scopes the corpus index and `.claude/rules/*` lookups, and
is carried into the `/audit-trd` handoff the script prints — the measured cost of not having
it was 6 of 9 findings wrong, five at high confidence.

---

## Verification is a separate command: the two handoff sections

Both are required output. They are how the artifact declares its own state, so anyone can
open a TRD and see what has been checked without running anything.

---

## Verification is a separate command: buildability

**Buildability is the cheapest check and the one never performed.** *"Can this be built as
written?"* costs one agent. In this project's own history, a specified mechanism was designed
around, built against, and deferred *around* before anyone asked whether it could exist —
it could not.

---

## Verifier return contract: persistence on both paths

> **PERSISTENCE applies to BOTH paths as of 2026-09-20.** The workflow's grounding stage now
> writes `.trd-state/<feature>/findings/grounding.json` itself, because scoping this contract
> to the fallback left the path that actually runs exempt from it — and a run produced 20
> findings, nine "cannot be built as written", that existed only in one context window.

---

## Wave profile: why it runs in this command

**Why it belongs here rather than at implementation time.** Width is decided by how tasks
were cut and which files each one touches — both settled in this command. By the time
`/implement-trd` runs, the only remaining option is to pay for it. A real 17-task TRD came
out at 1.70 tasks per wave and ran below serial speed; printing that here is the owner's
chance to send it back to `/refine-trd` for a nine-minute fix instead of a six-hour run.

---

## Skills column: why no agent has a `skills:` key

The rule stays in `create-trd-fallback.md` ("Do NOT read a `skills:` key from the agent
frontmatter: no agent has one"). The history behind it, as the command carried it:

> Hardcoded `skills:` preloads were removed from all 13 agents in 4.1.1 (`c4962d0`) in favour
> of deterministic per-project assignment
