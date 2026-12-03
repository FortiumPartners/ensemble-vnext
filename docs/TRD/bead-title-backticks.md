# TRD: bead-title-backticks

**Source PRD**: None — defect; feature F-5 of workplan fix-sunstone-conformance-followups

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | A bead task title carries the task's description exactly as the TRD table cell has it, backticks included, as Sunstone's scaffold does | the reproduction below; owner ruling, 2026-12-03 | yes |
| O2 | Every other user of the parser still gets the stripped description it gets today | owner's call in the brief (default taken), 2026-12-03 | |

## Reproduction

### Steps

The fixture TRD is in commit `441ab379` (local `main`, not on this branch), so read it with git.
This command writes nothing and is safe to repeat:

```bash
git show 441ab379:docs/plans/fix-sunstone-conformance-followups/evidence/add-truncate-trd.md | node -e 'const p=require("./packages/core/lib/trd-parser.js"),b=require("./packages/core/lib/beads-plan.js");const md=require("fs").readFileSync(0,"utf8");for(const t of b.buildPlan({parsed:p.parseTrd(md),markdown:md,trdPath:"docs/TRD/add-truncate.md",prdPath:null}).plan.tasks)console.log(t.title)'
```

### Actual

[ran 2026-12-03]

```text
[trd:add-truncate:task:FIX-001] - [ ] **FIX-001**: Add truncate(text, max) to src/text.js and export it (1h)
[trd:add-truncate:task:FIX-002] - [ ] **FIX-002**: Add node:test tests for truncate to test/text.test.js (1h)
```

Root cause [ran]: `parseTrd` keeps only the description after `stripMarkup`
(`packages/core/lib/trd-parser.js:416-420`), and `buildPlan` makes the title from it
(`packages/core/lib/beads-plan.js:247`).

### Expected

```text
[trd:add-truncate:task:FIX-001] - [ ] **FIX-001**: Add `truncate(text, max)` to `src/text.js` and export it (1h)
[trd:add-truncate:task:FIX-002] - [ ] **FIX-002**: Add node:test tests for `truncate` to `test/text.test.js` (1h)
```

## Decision

The parser adds one field, `rawDescription`, to each task beside `description`. It is the trimmed
cell text without `stripMarkup`, joined as `title: description` when the table has both columns,
just like `description`. `buildPlan` builds the title from `rawDescription`, with the same
whitespace collapse and the same length limit as now. The "more than one hour figure" warning
keeps reading the title text.

Rejected: changing `stripMarkup` itself, because it feeds every other user of the parser.

Size: 6 files touched (trd-parser.js and beads-plan.js under packages/core/lib, their two copies
in .claude/lib, and the two test files).

Predecessor: optional beads tracking (merged 2026-12-03, bf599810) already provides beads-plan.js
and beads-plan.test.js; the new test goes in that file. Nothing is rebuilt.

## Non-Goals

- No change to `stripMarkup`, task ids, open questions or any other stripped field.
- No rewrite of beads already created: the mirror matches a bead by its title prefix and does not edit titles.
- No change to epic or phase titles, or to the bead description's own sections.
- No other feature of the workplan.

## Verification Artifacts

None apply — a library change with no screen, data view, design or flow.

## Verification Environment
**Environment**: local
**Refresh**: nothing — tests and libraries read the working tree
**Cannot be checked there**: nothing known for this change

## Open Questions

None.

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Expose the raw description cell from the parser and build bead task titles from it, with tests | O1, O2 | None | The Reproduction command prints exactly the Expected titles; a Jest case in beads-plan.test.js asserts an exact title with backticks and fails on the old code; parser Jest cases assert `rawDescription` keeps backticks and bold while `description` stays stripped, with a Description column alone, a title column alone and both; all existing cases in beads-plan.test.js, beads.test.js and trd-parser.test.js pass; the .claude/lib copies are byte-identical to packages/core/lib |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/trd-parser.js`, `packages/core/lib/beads-plan.js`, `.claude/lib/trd-parser.js`, `.claude/lib/beads-plan.js`, `packages/core/lib/trd-parser.test.js`, `packages/core/lib/beads-plan.test.js`
- **Reuse:** `trdWith` and `plan` helpers in beads-plan.test.js; the `descriptionCell` and `taskTitleCell` values already in scope in trd-parser.js [read]
- **Replaces:** the `task.description` read at beads-plan.js:247 [read]
- **Follow:** packages/full/lib entries are links to packages/core/lib, so they need no edit; .claude/lib holds tracked copies to re-copy [ran]
- **Careful:** `br` is spawned with an argument array (beads.js:104), so backticks never reach a shell [read]. A title near the 480-character limit may now be cut where it was not before; the full text is then kept in the bead description by existing code [read]. Baseline before the change: 176 tests pass in the three test files [ran]

## Could Not Verify

- No PRD was supplied to the build audit (2026-12-03), so the change was checked against this TRD only, not against a product requirement.
- Sunstone's captured scaffold output in this repo (`test/fixtures/sunstone/beads/cli-plan_scaffold_plan.json`, for example line 475) keeps backticks in task titles. Out of scope: Sunstone's own source was not re-read, so whether it also copies every other kind of markup unchanged is not confirmed.
- Known limit, not a requirement here: markup inside the hour figure itself (such as a backtick between the bracket and the number) stops the title reading as an estimate. The build audit ran the pattern and confirmed it. The TRD format rule asks for a plain `(Nh)`.
