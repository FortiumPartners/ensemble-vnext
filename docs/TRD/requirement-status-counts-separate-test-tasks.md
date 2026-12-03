# TRD: requirement-status-counts-separate-test-tasks

**Source PRD**: None — defect from the Sunstone conformance run (item 3)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | A requirement served by an implementation task with no test of its own counts, as its tests, the tasks that touch a test file and list that implementation task in their Dependencies | the reproduction below; owner's default in the brief, section 3 | yes |
| O2 | On the add-truncate TRD with both tasks done, the summary is `SATISFIED: 4` and `NOT_PLANNED: 0` | the reproduction below | |
| O3 | The output's keys and their order stay identical to Sunstone's `req-status`, and a TASK that already has a test of its own (or a `-TEST` sibling) contributes the same tests as today | your instruction, 2026-12-03 (reporting alignment ruling) | yes |

## Reproduction

### Steps

In an empty scratch folder with `.claude/settings.json` = `{"ensemble":{"sunstoneMetrics":true}}`, the evidence TRD
(`git show 441ab379:docs/plans/fix-sunstone-conformance-followups/evidence/add-truncate-trd.md`) saved as
`docs/TRD/add-truncate.md`, and `.trd-state/add-truncate/implement.json` giving FIX-001 and FIX-002 status `success`:

```
node packages/core/lib/sunstone-reqs.js req-status docs/TRD/add-truncate.md --state-dir .trd-state/add-truncate --root <scratch>
```

### Actual

`{"SATISFIED":1,"IN_PROGRESS":0,"PENDING":0,"NOT_PLANNED":3}`: O1, O2 and O3 have `tests: []`. [ran]

Root cause [ran]: `requirementStatus` looks only at tasks that serve the requirement. FIX-001 serves O1 to O3 but is
not a `-TEST` task, has no `FIX-001-TEST` sibling and touches no test file. FIX-002 holds the tests and depends on
FIX-001, but serves only O4, so it is never considered.

### Expected

`{"SATISFIED":4,"IN_PROGRESS":0,"PENDING":0,"NOT_PLANNED":0}`; O1, O2 and O3 each list FIX-002, state `closed`.

## Decision

size: 4 files touched (packages/core/lib/sunstone-reqs.js, .claude/lib/sunstone-reqs.js, packages/core/lib/sunstone-reqs.test.js, docs/TRD/requirement-and-completion-figures-in-sunstone-form.md)

predecessor: requirement and completion figures (merged 2026-12-03, 94353e44) already provides: the byte-for-byte
`req-status` comparison with Sunstone's capture, the `selfTestedRoot` fixture builder, `isSelfTested`.
Nothing is rebuilt; the byte comparison is reused as the key-order check.

In `requirementStatus`, add a FOURTH, last branch to the existing `if / else if` chain. When a serving task is not a
test task, has no `-TEST` sibling and is not self-tested, add every task whose `dependencies` directly include it and
whose grounding Touches names a test file (`TEST_FILE_RE`).

- The fallback is per TASK, not per requirement. The owner's rule covers every requirement the implementation task
  serves, so when O1 is served by a tested task A and an untested task B, and C holds B's tests, O1 lists A and C and
  reads `IN_PROGRESS` until C closes. Reading it `SATISFIED` while B's tests are open would overstate it. Measured by
  the review over this repository's TRDs with the planned rule: 75 requirements change, 32 of them already had a test.
- "Implementation task" is read as a task with no test of its own. (OWNER-CALL) Without that, a later feature task
  that carries its own tests would be counted as a test of every tested task it builds on.
- Rejected: looking at dependents only when the whole requirement has no test (the review's suggestion). It narrows
  the owner's rule and hides open tests, as above.
- Direct dependencies only. A transitive rule would let any late test task count as a test of everything before it.
- A `-TEST` task that depends on the implementation task and touches a test file counts too: the owner's rule says
  "a task that touches a test file". (OWNER-CALL)
- A dependent that is itself a feature task carrying its own tests also counts. That is the owner's default, taken
  literally; nothing in the TRD can tell the two apart.
- Rejected: changing `/plan` to write a test per task (the owner ruled it out).

not absorbed: `buildChain` (the traceability report) has the same gap; `req-status` works without it. Effect, accepted: for such a
requirement `req-status` can say `SATISFIED` while the traceability report shows no test and `PARTIAL`. Reported, not built.
not absorbed: items 1, 2, 4 and 5 of the conformance list; built separately.

## Non-Goals

- No change to `buildChain`, `completionReport`, `isTestTask`, `isSelfTested`, `/plan` or the beads files.
- No new output key, no new CLI flag. Sunstone's repository is never modified.

## Verification Artifacts

None apply — a command-line library with no screen, design or user flow; Jest and the CLI run prove it.

## Verification Environment
**Environment**: local
**Refresh**: nothing — tests and libraries read the working tree
**Cannot be checked there**: nothing known

## Open Questions

None.

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Count a dependent task's tests in `requirementStatus`, with Jest cases and the as-built doc row | O1, O2, O3 | None | A Jest case with the add-truncate shape gives O1 to O3 the test FIX-002 and `SATISFIED: 4`, and fails on today's code; with FIX-002 pending those three read PENDING, and in_progress reads IN_PROGRESS; with FIX-002's Touches naming no test file, or with its dependency on FIX-001 removed, O1 to O3 read NOT_PLANNED; a transitive-only dependent does not count; a self-tested task, and a task with a `-TEST` sibling, contribute only today's tests when a dependent task also touches a test file; a requirement served by a tested task A (done) and an untested task B whose dependent C holds tests (pending) lists A and C and reads IN_PROGRESS; the case asserts the top-level and per-requirement key order; the existing byte comparison with Sunstone's capture still passes; both copies of the library are byte-identical |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/sunstone-reqs.js`, `.claude/lib/sunstone-reqs.js`, `packages/core/lib/sunstone-reqs.test.js`, `docs/TRD/requirement-and-completion-figures-in-sunstone-form.md`
- **Reuse:** `touchesOf`, `TEST_FILE_RE`, `stateOf` and the parser's `dependencies` array [ran]; the test file's `selfTestedRoot` builder style, `inputsOf`, `statusOf` and `cli` helpers [read]
- **Replaces:** nothing is deleted; the header list of changes to Sunstone's code, the doc's "req-status test set" row and its Decision list each gain the new rule [read]
- **Follow:** the existing `else if` chain at `packages/core/lib/sunstone-reqs.js:343-348` [read]; edit the core copy, then copy it over `.claude/lib/`; `packages/full/lib/sunstone-reqs.js` is a symlink to the core copy [ran]
- **Careful:** only `requirementStatus` changes; `isSelfTested` is shared with `buildChain` and must keep its meaning [read]

## Could Not Verify

- No PRD was supplied to the build audit, so checking the delivered code against product requirements was not done.
- The original fixture slot is gone, so the original run record was not checked. The build audit ran the reproduction on a
  rebuilt copy with a minimal `implement.json`: the old code and the new code gave the Actual and Expected results above.
- The evidence TRD was read from commit 441ab379, which is only on local `main`, not on this branch or any remote branch
  known here. Whether another clone can read it was not checked.
