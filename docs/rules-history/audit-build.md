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

