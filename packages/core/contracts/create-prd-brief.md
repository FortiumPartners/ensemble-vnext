#### 1a. Writing a brief from a long conversation — supersession is the whole problem

A discovery conversation is not a specification. It is a record of thinking, and thinking
changes direction. **The conversation contains positions that were abandoned, and abandoning
them was the work.** A brief that flattens it into "everything discussed" reinstates every
dead end as a requirement.

Four failures, all observed in this class of input:

| Failure | What it looks like |
|---|---|
| **Superseded position taken as current** | The first answer captured, when a later exchange replaced it. |
| **Exploration taken as commitment** | *"Could we also do X?"* — asked, discussed, never adopted — becomes REQ-7. |
| **Rejection silently dropped** | X was considered and ruled out. The brief omits it entirely, so the author re-proposes it. |
| **Aside promoted** | A passing remark about performance becomes an acceptance criterion. |

The third is the subtle one: **a rejection is a finding, not an absence.** Dropping it loses
information, and the next author rediscovers the same dead end.

**Write the brief in three registers. Every line goes in exactly one.**

```markdown
## Settled
Conclusions as they stand at the END of the conversation. These are the requirements.
| What | Where it was settled |
|---|---|

## Superseded
Positions held earlier and replaced. Recording these is what stops an earlier position
leaking back in, and what lets a reader see the decision was made rather than missed.
| Earlier position | Replaced by | Why |
|---|---|---|

## Raised, not adopted
Explored and not taken up — including things nobody ever said no to, that simply were not
chosen. NOT requirements. They belong in the PRD's Rejected Alternatives, not its
Requirements.
| Idea | Status at end of conversation |
|---|---|
```

**The resolution rule: the later statement wins.** When the conversation contradicts itself,
the position stated last is the one that holds — unless the speaker explicitly returned to
the earlier one, in which case *that* return is the last statement. Read the conversation
**backwards from the end** when resolving a contradiction: the end is where the conclusions
are, and reading forwards makes the first plausible statement feel authoritative.

**A question is not a requirement.** *"What about X?"*, *"Could we...?"*, *"Should this
also...?"* commit to nothing. Promote one only if the conversation went on to answer it and
adopt the answer. If it was asked and never resolved, it is not a requirement and not a
rejection — **it is an Open Question**, and it goes in that section of the PRD where `/refine`
will put it back in front of the owner.

**When you cannot tell whether something was settled, do not guess.** Uncertain
settled-vs-explored is the exact case Open Questions exists for. Guessing wrong in the
*adopt* direction manufactures a requirement; guessing wrong in the *drop* direction loses
one silently, which is worse because nothing downstream can detect it.

**The brief is a checkable claim.** Every Settled line names where it was settled, so a
verifier — or you, later — can go back to the transcript and confirm the conversation
actually concluded that. A brief line with no locator is unfalsifiable, which is how invented
requirements survive.
