## Deriving the success definition

**Who does this:** a `product-manager` agent, given **the source and nothing else** — no TRD
path, no TRD excerpt, no task list — with one narrow, stated exception: the TRD's objectives, as
`{id, text}` pairs — the must-pass ones on a PRD source, every one on a section source (see "A
stated exception to the isolation rule," below). It does not know what was built; it knows only
what was asked for.

**Five source kinds are valid.** The loop needs a statement of what success looks like; a PRD
is one way to supply that, not the only one. Whichever of the first four applies, the agent
receives **that source alone** (plus the objectives described below); the fifth, `spec`, is never derived by an agent at all:

| Source | Given to the agent as | Used when |
|---|---|---|
| **PRD** | the PRD path | feature work |
| **Reproduction** | the extracted `## Reproduction` text | a defect: steps, actual, expected |
| **Intended change** | the extracted `## Intended Change` text | a small change decided in conversation |
| **Behaviour preserved** | the extracted `## Behaviour Preserved` text | a refactor: the tests that passed before, and the surface that must not move |
| **Spec** | not given to any agent: the criteria are copied verbatim by `spec-scope.js criteria` from the spec section, never derived | a sweep file (`.sweep.md`), or a TRD whose header has `**Source spec**: <path> § <section>` — the spec already lists the acceptance criteria |

**The isolation rule is the same for the four derived kinds, and it is why reproduction,
intended change and behaviour preserved are passed as EXTRACTED TEXT rather than as a TRD
path.** A deriver that can see the task list writes
criteria the plan satisfies by construction, and verification becomes circular — it confirms
the plan was followed rather than that the outcome was reached. A reproduction and a recorded
decision are statements of *outcome*, and stay legitimate sources; the TRD file that happens
to contain them also contains the plan, and must never be handed over.

**A stated exception to the isolation rule: objectives.** An objective statement is an outcome
statement, not plan, which is why the TRD's `## Objectives` rows may cross, as id and text only.
This is a deliberate, narrow departure, not drift. What crosses, and what it is used for, depends
on the source kind.

**PRD source: must-pass objectives only.** When the TRD marks objectives `Must pass`, the deriver
receives those objectives as `{id, text}` only — no Source column, no tasks, no TRD path. They are
used for one thing: the deriver marks, in each criterion's `Must pass` cell, the objective id(s)
that criterion proves. It never writes a criterion to cover an objective the source does not
support — the citation rule is unchanged and an objective is never a `Cites` source, so such an
objective is simply left uncovered, and the run reports it rather than passing.

**Section source (`reproduction`, `intended-change`, `behaviour-preserved`): every objective.**
The deriver receives every row of the Objectives table as `{id, text}` only, in two labelled lists,
"Must-pass objectives" and "Other objectives". It receives no Source column, plan, task list, TRD
excerpt beyond the section, or TRD path.

- Every objective ends with at least one criterion, or with a note under `## Untestable objectives`
  naming its id and why it is untestable. None is dropped silently. One criterion may prove several
  objectives if it names each.
- An objective is a legitimate `Cites` source here: a criterion for an objective the section does
  not restate cites the objective's id.
- A `Must pass` cell names only ids from "Must-pass objectives". A criterion for an unmarked
  objective leaves it blank and names the objective in `Cites`.
- A must-pass objective with only an untestable note is still uncovered and still blocks
  `satisfied`.

**Output:** `.trd-state/<feature>/success-definition.md` —

```markdown
# Functional Success Definition: <feature>

**Source**: docs/PRD/<feature>.md   <!-- or: §Reproduction | §Intended Change | §Behaviour Preserved (the section label alone) | <spec path> § <section> -->
**Source kind**: prd | reproduction | intended-change | behaviour-preserved | spec
**Derived**: <ISO8601>
**Criteria**: <n>

<!-- Source kind `spec`: the rows are a spec section's acceptance criteria, copied verbatim by
     `spec-scope.js criteria`, never derived by an agent. -->

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | A user can sign in with a valid password and reach the dashboard | FR-2, §4 line 51 | HTTP transcript: POST /auth/login → 200 with a session cookie; screenshot of the dashboard | [read] | locator | | O1 |
| FS-2 | A repeated submit does not create two orders | domain-derived: payment flows must not double-charge | Two POSTs with one idempotency key → one row in `orders` | domain-derived | locator | | |
| FS-3 | Each of the 32 design frames renders pixel-for-pixel against its reference PNG | FR-9, §2 line 14 | screenshot of each frame, paired against that frame's design PNG (see "Alignment artifacts," below) | [read] | judge-only — pixel/colour comparison, no text assertion is possible | 32 | |

<!-- Section sources only, and only when an objective has no criterion. A bullet list, never a
     table. -->

## Untestable objectives

- O3: <why>
```

**The `Source` header on a section source is the section label alone**: `§Reproduction`,
`§Intended Change` or `§Behaviour Preserved`, never a TRD path. The deriver is not given the TRD
path, and no dispatch supplies one for this header. The report shows the TRD path from the run's
recorded `prd_path`, not from this file.

**The citation rule (mandatory).** Every row's `Cites` column names **a line or section of the
source** — a PRD line, the reproduction's expected-behaviour line, the recorded decision — or, on
a section source only, an objective id from the two lists — or
the row is labelled `domain-derived` with its reasoning written out inline in that same
column — never bare. A row that can do none of these — nothing in the source supports it, it
cites no objective id (section sources only) and no domain reasoning is stated —
is **dropped, not invented**. This mirrors the PRD-authoring contract's
own rule: a missing criterion surfaces as a gap in coverage someone can notice; a fabricated
one is executed as if it were real and consumes a debug round before anyone questions it.

**The empty-definition rule.** Zero rows is a legitimate outcome, not a failure. When the
source yields no criteria that satisfy the citation rule, the file is still written, with
`**Criteria**: 0` and one paragraph explaining why — which line(s) were considered and why
none qualified. Any `## Untestable objectives` notes are
still written. A missing file and an empty-but-present file are different failures and must
never be reported as the same thing: a missing file means the derive step did not run or
died; an empty file means it ran and correctly found nothing to check.

**`Evidence that would prove it` is a target, not a contract.** The exerciser aims to produce
that artifact. An exerciser that produces a *different* artifact proving the same functional
statement is not wrong — it records why in its notes rather than treating the definition's
suggestion as mandatory.

**Alignment artifacts.** Where the functional statement is itself a matching claim — it says
the build follows a design, a spec, or a contract — `Evidence that would prove it` must name
an artifact that proves ALIGNMENT with what was asked for, not only evidence that the code
ran. "Screenshot of the dashboard" proves the page rendered; it does not prove the dashboard
matches its design. Pair the artifact against the thing it is supposed to match — the
screenshot against its design PNG, a control-flow trace against the specified flow — and name
that pairing as the target. This strengthens the existing column; it does not add a second
one.

**`Parts`, only when the criterion's own sentence enumerates a count.** "Each of the 32 design
frames," "all 5 endpoints" — the number is written in the functional statement itself, and
`Parts` carries it forward so anyone reading the definition sees up front that the criterion
has 32 parts and cannot pass until all 32 do. Nothing downstream reads the column yet: the loop
and the report still rule on the criterion as a whole. Derive
it from that sentence alone: never by counting artifacts, parsing the source document, or
estimating. **Blank is the correct value whenever no count is stated, and blank must never be
read as 1.** `Parts` REPORTS a count; it does not measure progress against one — that needs a
locator per part, which is only as granular as the locator work above provides. State that
limit in the definition itself: **a criterion carrying a `Parts` count cannot pass
incrementally.** It resolves `met` only when every part is proven; 30 of 32 proven is not a
partial pass, it is `not_met` with the shortfall named. See "Check criteria" in `functional-verification-evidence.md`, where a
design check is selected, per-frame progress lives in its rows, and the `Parts` criterion is
ruled from them rather than carrying its own separate count.

---

## Must pass — the objectives a criterion proves

The success-definition table's `Must pass` column follows `Parts`; a `Board class` column
(below) may follow it. Columns are read by header name, so position is free. A
cell holds the objective id or ids the criterion proves (`O3` or `O3, O4`), naming objectives
the TRD's `## Objectives` table marked `Must pass`; an unmarked objective's id never goes here.
**Blank means ordinary.** An absent
column, or an absent cell, reads as blank — the same convention `Tier 1` uses — so a
definition written before this column existed, and a check row appended afterwards, parse
unchanged. A check row's `Must pass` cell is blank; a `core` row carries its must-pass standing in
`Board class` instead (next paragraph).

**`Board class` — the design-comparison classes.** An optional column valued `core`,
`evidence-only` or blank (ordinary), read by header name like `Tier 1`; an absent column or
cell reads blank. Only `check:verify-design-comparison` rows built from a `design-map.json`
carry a value (`design-criteria.js comparison-rows` decides it). A `core` row is must-pass
with no objective id: it joins the must-pass set without naming a `## Objectives` entry, so
it is never uncovered and never needs a `Must pass` cell. An `evidence-only` row never blocks: its card is produced for review, but a failure on it is not a gap for Debug, is not
filed as a follow-up, and the row is left out of the
coverage ratio. A value that is neither is ordinary and reported. An `evidence-only` row
whose `Must pass` cell names a declared must-pass objective stays must-pass and is reported.

**Naming the objective, not a bare yes, is what makes coverage checkable:** a must-pass
objective that no criterion names is *uncovered*, and an uncovered objective blocks
`satisfied` exactly as an unproven must-pass criterion does. A cell naming an id that is not
a declared must-pass objective is treated as ordinary. The marking is made by the deriver
under the exception stated in "Deriving the success definition," or copied by
`spec-scope.js criteria` on the spec path; it is never added later by the Judge or the
exerciser.

**The test for marking one.** A plan marks an objective `Must pass` when its failure would
break a main user flow, leave data lost or corrupted, expose private data, or charge money or
AI spend wrongly. Neither the Judge nor the exerciser applies this test to a failure: the mark
is made at plan time and read, never judged at run time. The Judge's schema and prompt carry
no materiality field.

---

