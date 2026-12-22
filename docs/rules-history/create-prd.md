# Retired passages of /create-prd

Passages removed from `/create-prd` when it was split into a core and step files
(`docs/TRD/split-create-trd-and-create-prd.md`, 2026-12-21). Each is history or reasoning and
carries no rule a run must follow; the rules that sat beside them stay in the command, a step file
or the authoring contract. The text is as it stood at commit 35444848. Nothing here is read by the
command.

---

## Execution: the script is maintained with this prose

The script is `.claude/workflows/create-prd.js`. It owns sequencing, fan-out, and the schemas
that force structured findings. **Read it before changing any stage description here** — the
prompts live in the script; this file carries the content rules the script's agents are told
to read.

Three things the script gives you that this prose cannot:

- **`agent({schema})` enforces the findings contract** at the tool-call layer, and the model
  retries on mismatch. Stated as prose, the contract is a request.
- **The corpus index is a cheap script variable**, not something the author reads. One
  `haiku` pass greps headings and decision tables; the author inherits the index and never
  opens the corpus itself.
- **Sequence is `await`, not instruction.** The corpus stage cannot be reordered after
  authoring, where it would be useless.

---

## Verification is a separate command: the two handoff sections

Create ends by writing two sections that make the handoff explicit:

Both are required output, and both are how the artifact declares its own state. A PRD that
claims certainty it does not have is the failure this whole pipeline exists to stop.

---

## Verifier return contract: the persistence scope note

> **Scope note, 2026-09-20.** What follows is about FINDINGS PERSISTENCE and remains correct.
> It is not an argument against forking generally: THIS command runs a forked session-fidelity
> pass as its final step, and P6 — the decision that ruled forks out — was overturned on all
> three of its premises (`docs/modernization/item-10-prd-path.md` §2.2). The two are
> different questions: findings must be inspectable ON DISK, which a fork does not provide;
> a fidelity check must hold the CONVERSATION, which only a fork does. The pass lives here and
> NOT in `/audit-prd`, which routinely runs in a fresh session that never saw the design —
> see that command's "Session fidelity is `/create-prd`'s job".

---

## Appendix C guidance: the live run behind "decide, don't ask"

The rule stays in `create-prd-fallback.md` ("decide it and record the decision, rather than ask
it"). The report that prompted it, as the command carried it:

> Reported from a live run 2026-08-20: a PRD raised "a number of items
> as blockers that were not important or relevant at all" — the failure is
> not that the questions were unanswerable, it is that they were **askable** and got asked
> instead of decided.
