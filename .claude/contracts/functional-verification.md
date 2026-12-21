# Functional verification contract

**This is the complete, binding instruction set for the functional-verification loop** —
deriving a success definition from a source, exercising a system against it, judging the
evidence, and fixing what is genuinely broken. It is read by four different agents at four
different moments (the success-definition author, the exerciser, the judge, and the
debugger), each of whom sees only the sections that apply to their stage. None of them reads
`verify-functional.js` or `implement-trd.md`; this file, with the role files it lists for you, is the whole of what they need.

Every role reads this file first, then each file the `## Role files` table at its end lists for that role.

Three properties hold across every stage below and are not repeated at each one:

- **Evidence outranks assertion.** A criterion is gated first by a deterministic check — the
  artifact exists, is non-empty, and is newer than the code it claims to prove — before any
  agent is asked what the artifact shows.
- **The judgment is delegated; the control flow is not.** Whether a criterion is met is an
  agent's call. Whether the loop continues, stops, or has stalled is arithmetic in
  `packages/core/lib/functional-verification.js`, never an agent's own reading.
- **This loop assumes the requirements are fundamentally implemented.** It looks for the
  divergence that survives a green test suite, not a wholly absent capability. A wholly
  absent capability is an implementation failure caught upstream, and it is the one thing
  this loop refuses to iterate on.

---

## Evidence markers — the key travels with the grounding

Notes and reports produced by this loop carry evidence markers, same convention as TRD
grounding:

| Marker | Means | How much to trust it |
|--------|-------|----------------------|
| `[ran]` | Someone executed this and read the output | **Most trustworthy.** Treat as fact. |
| `[read]` | Someone opened the file and verified the claim | Trust it. |
| `[inferred]` | Deduced, not checked | **Verify before you rely on it.** |

Any line written into `.claude/verification-notes.md` (see "The notes file", below) carries
one of these three markers. An unmarked line is a claim of uniform-looking precision this
convention exists to prevent — do not write one.

---

## The four judge statuses, and the unbuilt/misbehaving boundary (D14)

The judge assigns exactly one of four statuses to each criterion:

| Status | Means | Ever a gap? |
|---|---|---|
| `met` | The evidence, having passed the deterministic gate, actually shows the criterion is satisfied | No |
| `not_met` | The capability exists and was exercised, but the evidence shows it does not do what the criterion requires | **Only when its kind is `build-defect`** — only `build-defect` gaps are handed to the debugger (the cause vocabulary is in `functional-verification-debug.md`, which only the debugger reads) |
| `not_verifiable` | The project has no way to exercise this criterion — no harness matches its stack, or nothing in the project's own docs authorizes a target | No — this is not a gap and is never handed to the debugger |
| `unbuilt` | The capability the criterion names is **absent**, not misbehaving — there is nothing here to debug, only something to build | No — this is not a gap in the debugger's sense; it ends the loop |

**The unbuilt/misbehaving boundary is the load-bearing distinction in this contract.**
`app-debugger`'s own stated exclusion is *"anything that's really a missing feature — that's
implementation work, not debugging."* Honoring that boundary means: a criterion the judge
assigns `unbuilt` is **never** hidden inside `not_met` and never handed to the debugger. It
ends the loop immediately, even when ordinary `not_met` gaps exist alongside it — a report
that iterates on the fixable half while staying silent about "this was never built" is the
more misleading of the two possible outputs.

**Do not collapse `unbuilt` into `not_verifiable`, and do not collapse either into `not_met`.**
The three answer different questions and each one licenses different next steps:

- `not_met` → keep debugging, there is code here to fix.
- `not_verifiable` → nothing this loop can do; the project does not offer a way to check.
- `unbuilt` → stop; this was never delivered, and no amount of debugging fixes that.

Reporting `not_verifiable` for something that is actually `unbuilt` recreates exactly the
"green for a check that never ran" failure this loop exists to catch. Reporting `unbuilt` for
something that is actually just broken wastes the one exit that is supposed to mean
"implementation did not deliver this."

---

## The notes file — `[read]` / `[ran]` / `[inferred]`, and correct-don't-work-around

`.claude/verification-notes.md` is what the verifier has learned about running this specific
project, across every run of this loop. It is committed (see S-1, below). It grows with every run and is never read
whole: the agent that needs it first lists the headings, which carry the subject, the
date and the feature, and reads the entries filed under the feature at hand. For each
path, command, library, check skill or environment its own criteria depend on, it looks
up where the file mentions that name and reads only those entries. A new finding is
added as a fresh entry at the end. A correction edits only the entry it concerns, and the
file is re-read just before anything is written to it.

**Every line added to it carries one of the three evidence markers** from the top of this
contract — `[read]`, `[ran]`, or `[inferred]` — stating how the note was established, so the
next reader knows how much to trust it without re-deriving that themselves.

**Correct, don't work around.** When the notes reveal that a documented way of exercising the
project is wrong — a stale port number, a command that no longer exists, a stack hint that
does not apply — the correction goes into the notes as a new marked line. It is not silently
routed around by inventing an ad hoc workaround that leaves the stale note in place for the
next run to trip over again. A workaround fixes one iteration; a correction fixes every
iteration after it.

---

## S-1 — the credential rule

`.claude/verification-notes.md`, the report, and the success definition record **where** a
credential comes from, **never its value**. "Test account credentials are in `.env.test`
under `TEST_USER_EMAIL` / `TEST_USER_PASSWORD`" is a legitimate note. The email address or
password itself is not, under any evidence marker. This file is committed, so this rule is not
optional — a value written once is a value in git history permanently.

---

## S-2 — the authorization rule

The verifier exercises only a target the project authorizes: an environment listed in
§1 of the copy `node .claude/lib/owner-rules.js path verification.md` prints (an unlisted one is not authorized), or an explicitly
local/ephemeral instance (a dev server the exerciser itself
starts and stops, a local database, a simulator). Where `verification.md` §1 does not list a
target, the exerciser produces no artifact and states the reason — "target not listed in
verification.md §1 and not a local/ephemeral instance" — never to
a guessed endpoint, and never to a production or shared environment the project did not name. An
unauthorized target is not a quality problem; it is a production-impact one, and silence in
the project's docs is exactly where an agent would otherwise improvise its way into exercising
something it should not touch. The judge is the one who reads that stated reason and resolves
the criterion to `not_verifiable here` — the exerciser states the reason, it does not name the
status.

**A `must not be touched` environment is not reachable at all — not even for a read.**
`verification.md`'s data-permission column can mark an environment `must not be touched`, and
that is stricter than `read-only`: `read-only` still authorizes exercising a live instance so
long as nothing is written, while `must not be touched` forbids reaching it in any capacity,
reads included. A criterion needing such an environment is treated exactly like one whose
target no project document authorizes at all — no artifact, a stated reason, `not_verifiable`
on the judge's reading of it — and no amount of "only reading, nothing written" makes it an
exception.

---

## Role files

Each role reads this file, then the files below that name it in the second column, in this order.

| File | Read by |
|------|---------|
| `.claude/contracts/functional-verification-derive.md` | deriver |
| `.claude/contracts/functional-verification-evidence.md` | deriver, exerciser |
| `.claude/contracts/functional-verification-exercise.md` | exerciser |
| `.claude/contracts/functional-verification-debug.md` | debugger |
