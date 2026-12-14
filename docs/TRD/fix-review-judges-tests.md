# TRD: fix-review-judges-tests

**Source PRD**: None — defect; brief at `docs/plans/fix-review-judges-tests/brief.md`

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | The end-of-build review (§7.2) is told, verbatim, to judge the tests as well as the code | your instruction, 2026-12-13 | yes |
| O2 | The run records still read the review's base commit from its label when the `/code-review` args carry more than one line | the reproduction below | |

## Reproduction
### Steps
1. `grep -c "Also judge the tests, with the same care as the code." packages/core/commands/implement-trd.md .claude/commands/implement-trd.md`
### Actual
Both print 0. §7.2 runs `/code-review high --fix {branch_base}...HEAD` with nothing about tests. [ran]
### Expected
The `Skill` call's `args` hold `high --fix {branch_base}...HEAD`, one blank line, then the instruction:

> Also judge the tests, with the same care as the code. For each test in the diff, decide whether it would fail if the behaviour it names were broken. Report as a finding: every test that would still pass, every test that asserts nothing or asserts the wrong thing, and every requirement in the project's requirements and design documents that no test covers. These are correctness findings, not nits. List each one separately, in addition to your other findings: they do not count towards the usual limit on the number of findings, and no other finding is left out to make room for them. Fix each one by correcting the test or adding the missing one, and run the tests afterwards.

### Root cause
The call's args carry no instruction about tests (`implement-trd.md` §7.2). [ran]

## Decision
Put the instruction in the `Skill` call's `args`, after a blank line: the args are what the skill reads as the typed message, and a prose line beside the call could not be checked mechanically. The `--shipping` paragraph refers to §7.2's call, so the text lives in one place.

A multi-line args string changes the review agent's description, which Claude Code cuts to `/code-review high --fix <base>...HEAD\n\nAlso …` (seen in existing subagent `.meta.json` files). `review-run-writer.js` `resolveBase` rejects a label ending in `…` and expects `...HEAD` at the very end, so it must instead find `<base>...HEAD` followed by whitespace or the end of the label, wherever it sits (this also holds if the newlines are ever flattened to spaces). A base cut mid-id has no `...HEAD` after it and still warns. This is only the fallback: the base recorded in the `[review-pending]` row is still used first.

In the command file the args string is written with a real blank line inside the fenced block (not a `\n` escape), and the prose test pins that.

absorbed: `resolveBase` range match — the review works without it, but this change is what would break that fallback.

size: 8 files touched (implement-trd.md and its copy, one new prose test, review-run-writer.js, its copy and its test, docs/reference/implement-trd.md, CHANGELOG.md)

## Non-Goals
No change to other review paths (`/plan`'s TRD reviewer, ship-build's fix-findings judge and request-review step, `/sweep`, `/audit-build`). No action on the possible drop in non-test findings. No release.

## Verification Artifacts

None apply — this change has no UI design, no interaction diagram and renders no data.

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add the test-judging instruction to §7.2's `Skill` args, make the `--shipping` paragraph refer to it, refresh the `.claude/` copy, add the prose test, update the reference doc and CHANGELOG | O1 | None | `npx jest packages/core/commands/implement-trd-review-tests-prose.test.js` passes and would fail if the instruction were removed, reworded or moved out of the args; `diff packages/core/commands/implement-trd.md .claude/commands/implement-trd.md` prints nothing |
| FIX-002 | Make `resolveBase` find the `<base>...HEAD` range anywhere in the label, with a test, and refresh the `.claude/lib` copy | O2 | None | a test with label `/code-review high --fix <sha7>...HEAD\n\nAlso …` and no recorded base yields the full base id and no warning, and fails without the change; the same label with the newlines flattened to spaces resolves too; a label cut inside the base or inside `...HEAD` still warns |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`, `packages/core/commands/implement-trd-review-tests-prose.test.js`, `docs/reference/implement-trd.md`, `CHANGELOG.md`
- **Reuse:** the read/slice helpers pattern in `packages/core/commands/cleanup-project-notes-prose.test.js` [read]
- **Replaces:** the args string at `implement-trd.md:1876` and its quotation at line 1218 [ran]
- **Follow:** the instruction is verbatim as quoted under Reproduction > Expected. The CHANGELOG line under `## [Unreleased]` states the measured result: with the instruction 22 of 22 planted defects found (was 17), 4 of 4 weak or wrong tests (was 0), 13 of 13 weak or missing tests in unmodified builds (was 0); cost 7.2 minutes and $2.96 a run (was 2.9 minutes and $1.77); on unmodified builds 11 real non-test flaws against 14, one run each, possibly chance. The test also asserts each changed `.claude/` file is byte-identical to its `packages/core` source (including the lib of FIX-002). [read]
- **Careful:** lines 1857 and 1867 mention `/code-review high --fix` as history; leave them. `packages/full` reaches these files by symlink. [ran]

### FIX-002
- **Touches:** `packages/core/lib/review-run-writer.js`, `packages/core/lib/review-run-writer.test.js`, `.claude/lib/review-run-writer.js`
- **Reuse:** the existing `labelled(...)` base-resolution tests near line 625 of the test file [read]
- **Replaces:** the end-of-label anchor and blanket `…` rejection in `resolveBase` (line 230) [read]
- **Follow:** `resolveBase` keeps never throwing; it returns `{ sha, warning }` [read]
- **Careful:** the two copies of the lib are identical today and must stay so [ran]

## Could Not Verify
State after `/audit-build` on 2026-12-13. Both tasks (FIX-001, FIX-002) were checked against the delivered code and their tests pass; they are not listed here.

- **The review's measured improvement with the instruction** (22 of 22 planted defects, 4 of 4 weak tests, the cost figures in the CHANGELOG) is Forge's harness measurement (records ref `refs/ensemble/records/task-open-code-review-isolated-harness` in islayjames/forge). Out of scope: the audit checks that the CHANGELOG states the figures, not that they hold; nothing here re-ran the harness.
- **Validation against product requirements.** No PRD was supplied to the audit (this defect's source is `docs/plans/fix-review-judges-tests/brief.md`), so the audit checked the TRD against the code, not the TRD against its source: whether the TRD left out or narrowed anything the brief asked for is unchecked.
