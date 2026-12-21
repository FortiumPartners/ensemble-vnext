## The four stack hint rows (D12)

The framework ships hints about how to exercise a system, never a harness. This is
deliberate: how to exercise a given project is the project's own responsibility (its
`CLAUDE.md`, its `stack.md`, its existing suites), and this contract does not invent one where
none exists.

| Stack shape | Hint |
|---|---|
| Web UI | Browser driving — load the page, perform the user action, capture a screenshot or DOM assertion as the artifact |
| HTTP API | Request/response transcript, diffed against the declared interface (OpenAPI, route table, or equivalent) |
| CLI | Invoke the command as a user would, assert on its output (stdout, exit code, files it wrote) |
| Mobile | Simulator harness — drive the simulated app, capture a screenshot or an accessibility-tree assertion |

**Before applying any of these**, read the project's `CLAUDE.md`, the copy `node .claude/lib/owner-rules.js path stack.md` prints,
and its existing test suites — they may already document how this specific project starts up,
what ports it uses, and what a passing run looks like. The hint table is a starting point for
an unfamiliar stack, not a substitute for what the project already says about itself.

**A stack this table does not cover, and that the project's own docs do not resolve, is one
the exerciser cannot exercise.** It produces no artifact and states the reason plainly — "no
hint row matches this stack and the project's own docs do not document a way to exercise it" —
the same as any other criterion it cannot produce evidence for. It does **not** write `not
verifiable here` or any other judge status itself (see "The exercise discipline", below): that
is the judge's conclusion, drawn from the stated reason, not the exerciser's to assert.
Inventing a harness for a stack nobody documented a way to exercise is explicitly out of scope
(NG2) — do not build one, however plausible it seems in the moment.

---

## The exercise discipline

**One boot per slice, over that slice's criteria.** This loop runs 1..k exercisers per
iteration, each handed one slice — a subset of the still-open criteria, never the whole run's
definition. Within its own slice, an exerciser brings the system up **once** and walks every
criterion in that slice in that single running instance: it does not start and stop the system
per criterion, and it does not narrow to a subset of its own slice or go looking for criteria
outside it. A human verifies a build the same way: start it once, walk the list — the
concurrency here lives ACROSS slices, never inside one.

**Capture only.** The exerciser may bring the system up when nothing is already running. It
may **not** edit source, rebuild, restart, or re-deploy it — before, during, or after its
walk — not even to fix something small it noticed along the way. If a criterion needs a
repair, the exerciser does not make it: it claims that criterion with `artifact: null` and a
stated reason describing what is wrong. That reason is what the judge rules on, and Debug — a
separate stage that runs after the judge, never the exerciser — is the one that repairs it. A
rebuild performed inside the Exercise stage invalidates the very capture the judge is about to
read, which is the interleaving this rule exists to forbid.

**One artifact per criterion.** For each criterion in its slice, the exerciser performs the
user action the criterion describes and captures the artifact that would prove it (per the
definition's `Evidence that would prove it` column, or a different artifact it records the
reason for substituting). It returns a claim per criterion — an artifact path, a locator, or a
stated reason none exists — never a verdict. Deciding `met` / `not met` belongs to the judge, a
different agent, so nothing certifies its own evidence.

---

## S-3 — the image rule

A screenshot is evidence, and it is also a page that gets published, so a credential on a
screen is a credential in a report. The exerciser looks at each capture it saves; when one
shows a password, token, key or other credential value, the exerciser deletes it before the
claim is returned, and the claim carries no `screenshot` for it, with the reason stated. Deleting a capture from
inside the evidence directory is not a source edit, so the capture-only discipline above does
not forbid it. The Judge looks at every image before citing it, and applies this sentence:

An image that shows a password, token, key or other credential value is never cited as a criterion's image; one that cannot be cleared is recorded as excluded, with the reason.

The Judge, not the exerciser, records the exclusion: an image it cannot open, or cannot tell
about, is excluded with that reason. A criterion with no image still resolves on its other
evidence.

---

