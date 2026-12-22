# Retired passages of /audit-build

Passages removed from `/audit-build` when it was split into a core and step files
(`docs/TRD/split-verify-build-and-audit-build.md`, 2026-12-21). Each explains why the command is
shaped as it is or how a past defect was found, and carries no rule a run must follow: the
operative rules are in the step files. The text is as it stood at commit 35444848. Nothing here is
read by the command.

---

## Why the command is model-invocable (frontmatter comment, lines 6-12)

These lines were a YAML comment inside the frontmatter. The frontmatter's keys and values are
unchanged.

```text
# MODEL-INVOCABLE as of 2026-10-21, owner-requested ("verify and audit steps need to be model
# invocable"), the same change /plan received on 2026-09-26. The flag guarded one thing,
# accidental selection by description match, and the remedy is now in the description: it
# opens on the MECHANISM (where the command sits and what it runs) rather than echoing how a
# user phrases the task. Scope authorization is unchanged and stays autonomy.md's: a command
# runs to its own banner, and a Skill() call by an agent that has decided to run it is a
# different act from a description match.
```

---

## Why the `--report-only` parse step exists (lines 48-50)

The sentence that closed the "Parse `--report-only`" paragraph. The rule before it stays in the
core: present, produce the findings and stop at the readout; absent, the automatic
`/implement-trd --reconcile` chain applies.

```text
The flag was documented at
§"`--report-only` suppresses the chain" before any step parsed it, so a user who typed it got
a full implementation run anyway.
```

---

## What the command replaces (lines 76-81)

This command **replaces the per-task acceptance-criteria job** that used to run inside
`code-reviewer` during the implement loop (removed from that loop by the task that preceded
this one — `code-reviewer` stays on disk and in the scaffolded agent set, only its per-task
loop references moved here). Acceptance-criteria checking now happens once, over the whole
delivered surface, instead of once per task.

---

## The measured case this exists to catch (lines 82-89)

## The measured case this exists to catch

`sanitize_error_detail()` was documented in a design doc, inherited as fact through two
review passes, and **never existed in `src/` at all** — 0 hits in code, 5 in docs. A document
audit (`/audit-trd`) does not find that; it is checking the document's internal soundness, and
the document was internally consistent about a function that was never written. Only a check
that greps the delivered tree — this command's `traceability-audit` — finds it.

---

## Why chaining is the default: the measured cost of not chaining (lines 135-139)

The opening paragraph of "But it DOES close the loop — chaining is the default (2026-09-20,
owner)". The rule it argued for (split the gaps by whether they need a decision; only the first
chains) stays in `audit-build-audit.md`.

Reporting a gap and leaving the owner to carry it into the TRD by hand was measured costing
several turns of confusion, with "completion" and "most of the work wasn't done" both true and
neither reconcilable without a human in the middle. Turning a gap into a task is a mechanical
transform and nothing performed it.

---

## How traceability decides a requirement is proven (lines 100-121)

The section `## How traceability decides a requirement is proven — not just claimed`. It describes
what the `traceability-audit` and `test-quality-audit` verifiers are instructed to do; those
instructions live in the workflow's verifier prompts (`packages/core/workflows/audit-build.js`), and
the one-line summary of each verifier stays in `audit-build-audit.md` under "What it checks".

The easy way to fake this check is to report "has a test" whenever a test file merely imports
or exercises the same module. The verifier is instructed against that explicitly:

- It must find the **implementation** by reading the code's behavior, not by matching a
  function name that sounds right.
- It must find a test that asserts the requirement's **outcome** — the return value, the
  error path, the specific rejected input the requirement names — not a test that runs the
  code and checks nothing beyond "did not throw."
- A requirement documented in a design doc and referenced across two review passes is
  **still zero implementation** if grepping `src/` returns zero hits. The verifier is told to
  grep the tree directly and never assume presence from document mentions.
- `test-quality-audit` runs as a second, independent pass over a sample of the tests the
  traceability check would have accepted, specifically hunting for tautological assertions
  (mocking the exact thing under test, asserting the mock was called) and happy-path-only
  coverage that would pass the literal "a test exists" bar while proving little.

Together these mean the check that matters — implemented AND proven — cannot be satisfied by
a decoy test, and cannot be defeated by a document that insists something exists when the tree
says otherwise.
