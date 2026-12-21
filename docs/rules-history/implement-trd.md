# Retired passages of /implement-trd

Passages removed from `/implement-trd` when it was split into a core and step files
(`docs/TRD/split-implement-trd-core-and-steps.md`, 2026-12-21). Each describes a step or a
structure that no longer exists, or the reasoning behind its removal, and carries no rule a run
must follow. The text is as it stood at commit c21a99d9. Nothing here is read by the command.

---

## Step 4.3: the per-phase review prompt (removed 2026-08-28)

**`reviewPrompt` — REMOVED 2026-08-28 (plan item 14, owner ruling).** The gate no longer
runs a per-phase code review, so this prompt is no longer assembled and
`implement-phase.js` no longer reads it. Review happens ONCE, at the end of the run
(Step 7), over the whole branch diff — automatically, still dispatched by this command.

Why: across every `implement.json` in the framework repo — **279 tasks, 11 features** —
there are zero failed tasks and zero retries. The phase gate's failure path has never
fired, so the argument for it ("bounds failure to one phase; a phase-1 defect cannot
compound into phase 4") describes something with no observed instances. What the review
actually did was find-and-fix inline, which the end-of-run pass does over a larger diff.
The owner priced the one property that survived — gates run before each checkpoint commit,
so committed work was reviewed work: *"Committed work with possible issues is acceptable.
PRs are where we consider it complete, tested code."*

This is the same removal made for `gate:code-simplifier` on 2026-08-18, for the same
reason: a stage paid once per phase, forever, for benefit nobody could point at.

---

## Step 4.3: why per-phase review findings were applied (historical, before 2026-08-28)

**Historical (before 2026-08-28), kept for the reasoning.** Why apply rather than count: until 2026-08-16 this prompt said only "Report the total
finding count", and nothing downstream did anything with the number: Step 4.4 does not gate
on it and Step 5.1 writes it into a commit message. Every finding from every per-phase review
was therefore reduced to an integer and discarded — while `review 4 finding(s)` in the git log
read like diligence.

The asymmetry was backwards. Step 7.2's end-of-run review applies what it finds (`--fix`); the
per-phase review is the *cheaper* place to fix, because the diff is small, scoped, and the
work just happened. Fixing at the end of the run means fixing across a branch-wide diff with
the context cold.

---

## Step 6: the session-coordination map and the legacy pointer file (retired, ITR-B006)

**On the retired session-coordination map and the legacy pointer file (ITR-B006, D13):**
neither appears in the schema above or anywhere in Step 1.2/1.3 any more. The
session-coordination map existed for cross-implementation coordination that NG13 descopes;
it held an empty object on every `implement.json` this project ever produced, so removing
it changes nothing observable. The pointer file is untracked (`.gitignore`) and out of the
active-TRD resolution chain entirely — Step 1.2 derives the active TRD from the branch name
or from the single in-progress, unclosed state file instead.

---

## Step 7.1: feature-scale hardening pass (removed 2026-08-28)

### 7.1 Feature-scale hardening pass — REMOVED 2026-08-28

This dispatched three `code-reviewer` agents (edge-case, contract-compliance, and
cross-phase-regression lenses) over the full branch diff, applying findings inline.

**It was redundant with §7.2, which reads the same diff moments later with a better
reviewer.** Measured head-to-head on one real run (`implement-one-task`, 2026-08-28):

| | §7.1 — three `code-reviewer` agents | §7.2 — built-in `code-review` skill |
|---|---|---|
| findings | 7 (4 applied, 3 open) | 2, both real, plus 1 out-of-range |
| caught the `agent-routing.js` scaffold blocker | yes | **yes** |
| found the tracked `.pyc` that dirties every clone | no | **yes**, with the timestamp-validation mechanism worked out |
| found `dispatch.jsonl` append-conflicting across branches | no | **yes** |
| stated what it checked and deliberately did NOT report | no | **yes**, with reasons |

The one thing §7.1 did that §7.2 did not was **apply** what it found — because §7.2 was
invoked without `--fix`. That is now fixed: §7.2 passes `high --fix`, which is the owner's own
long-standing manual workflow (`/code-review high --fix`) and applies findings to the working
tree after the review.

So the lens fan-out is not lost coverage; it is one weaker pass deleted in favour of one
better pass that now also applies. Review still happens automatically, in-loop, once per run.
