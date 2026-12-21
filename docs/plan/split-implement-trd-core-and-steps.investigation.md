# Investigation: split-implement-trd-core-and-steps

**Kind**: refactor
**Weight**: medium
**Route**: plan

Source: docs/plans/prompt-size-reduction/roadmap.md item 1 (feature F-1). Base commit: c21a99d9.

## Objectives
| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | packages/core/commands/implement-trd.md is 20,000 bytes or less (wc -c) and every step file it names exists in packages/core/contracts/ and .claude/contracts/ | roadmap item 1, acceptance 1 | yes |
| O2 | A written inventory accounts for every instruction of the old file: in the core, in a named step file, or moved to docs/rules-history/implement-trd.md because its step no longer exists. None is dropped silently | roadmap item 1, acceptance 2 | yes |
| O3 | Every flag path (resume, continue, reconcile, verify, no-verify, include-deferred, reset-state, chained) reaches the same instructions as before | roadmap item 1, acceptance 3 | yes |
| O4 | A size test in packages/core/commands/ fails when a command core exceeds 20,000 bytes; commands not yet split are listed by name with their size at c21a99d9 as a ceiling they may not exceed | roadmap item 1, acceptance 4 | yes |
| O5 | No existing test is deleted or weakened; Jest, pytest and BATS pass, including the test that .claude/ matches packages/ | roadmap item 1, acceptance 5 | yes |
| O6 | A headless fixture run of /implement-trd on a small TRD completes and its transcript shows each step file read at its step | roadmap item 1, acceptance 6 | yes |

## Behaviour Preserved

Tests that pass BEFORE this change:
  npm ci && npx jest --no-watchman                 [ran 2026-12-21: 177 suites, 7075 passed, 2 skipped]
  pytest packages/router/tests                     [ran 2026-12-21: 175 passed]
  bats test/integration/tests/runtime-integrity.test.sh packages/core/scripts/scaffold-project.test.sh   [ran 2026-12-21: 197 planned, no "not ok"]

Tests that pass AFTER this change:
  the same three commands, plus the new size test

Public surface that must not move:
  /implement-trd's name, frontmatter (argument-hint included), flags, steps, step numbers
  (other commands cite them as "implement-trd §8.1a" etc.), gates, banners, defaults, and the
  records it writes.

## Decision
Mechanical split by section, not a rewrite: the existing text moves verbatim into step files; the core
keeps usage, argument parsing, execution model, the every-step rules (output discipline, autonomy,
state-write-before-dispatch) and a step index. Rewriting for brevity is rejected: it cannot be
inventoried and would change behaviour.

- Step files are flat: packages/core/contracts/implement-trd-<step>.md, mirrored to .claude/contracts/.
- The core's step index maps every step and section number to its file, says when the file is read
  (and when it is not: flag or setting makes it unnecessary), and says to read it again after a
  compaction or resume, locating the current step from .trd-state/<feature>/implement.json. The index
  is what lets "read /implement-trd §8.1a and follow it" in verify-build.md and audit-build.md keep
  working without growing those files past their ceiling.
- The shared test helper returns core + step files in ORIGINAL step order (the core's head, then the
  step files, then the core's tail sections), so section-slicing tests keep working. Every existing
  test that reads implement-trd.md content switches to the helper; byte-identity tests compare the
  core and every step file with its mirror. Tests that walk packages/core/commands/ must also cover
  the step files, or their checks are weakened.
- The helper is generic (command name -> core + packages/core/contracts/<command>-*.md in a declared
  order), so later splits reuse it. It must not pick up unrelated contracts.
- The fix-always-loaded-context plan has NOT merged (origin/main = c21a99d9 on 2026-12-21): keep
  today's citations. Re-check before the final commit and carry its new citations if it has.
- Retired passages move to docs/rules-history/implement-trd.md: Step 7.1 (line 1858), the removed
  reviewPrompt text (line 1375), the "Historical, kept for the reasoning" passage (line 1395), and
  similar (the retired session-coordination map note, line 1817). A passage that still carries a live
  rule keeps the rule in the step file and moves only the history.

## Grounding

packages/core/commands/implement-trd.md [ran: wc -c, heading map]: 215,682 bytes, 3,327 lines. Sizes by
section: preamble and usage 4.5 KB (lines 1-56), user input and execution model 5.6 KB (57-146), Step 1
preflight 12 KB (147-333), Step 2 resume 6 KB (334-481), Step 3.1-3.5 parse and delegation 19 KB
(482-809), Step 3.6 derive 16 KB (810-1040), 3.6a environment preflight 9 KB (1041-1176), 3.7 chained
4.5 KB (1177-1247), Step 4 21 KB (1248-1566), Step 5 8 KB (1567-1702), Step 6 state 8 KB (1703-1851),
Step 7 8 KB (1852-1976), Step 8 52 KB (1977-2672), Step 9 33 KB (2673-3116), Step 10, errors,
priority, timeout, compatibility 3 KB (3117-3212), output discipline and autonomy 6.4 KB (3213-3327).
- The three tail-and-head blocks alone total about 16.5 KB, so the core has about 3.5 KB for the step
  index: the execution model and usage text may move to step files or be tightened only where the
  inventory records it. [inferred]
- Not every section is conditional. 2.3 state validation and 2.4 repair run "on every start"; only
  2.1, 2.1a, 2.2 depend on a flag. 3.1b and "Beads mirror files" depend on ensemble.beads. 3.7 depends
  on --chained. 3.6, 3.6a, 8 depend on --no-verify / --chained, but Step 8's intro and Step 9 define
  what a skipped run records: the no-verify and chained paths must still reach that text. [read]
- `$ARGUMENTS` substitution happens only in the command file; line 60 stays in the core. Lines 152 and
  193 mention it in prose inside Step 1. [ran]
packages/core/contracts/ [ran]: 23 .md files, flat; scaffold-project.sh copy_contracts copies *.md
(line 478), packages/full/contracts is a symlink to it, runtime-integrity.test.sh compares it with
.claude/contracts. [read] Check shipped-hashes.json / retired-files handling for new files. [inferred]
Tests that read implement-trd.md content [ran: grep]: packages/core/commands/ implement-trd-*-prose and
-battery, -shipping tests, agent-mention-prose, audit-first-order, no-prd-objectives-prose,
notes-commit-prose, owner-rules-wiring, publish-switch-prose, record-criteria-prose,
records-ref-readers-prose, records-ref-writers-prose (counts 3 writes), verification-not-run-prose,
verify-build-criteria, verify-command-surface (2,700+ lines, many section slices),
waived-defects-close-prose; packages/core/lib/ fix-template, owner-rules.wiring, task-graph;
packages/core/workflows/ rm-shape, implement-phase; test/integration/tests/*.sh may grep it too.
Directory walkers: command-heredocs.test.js, publish-switch-prose, records-ref-writers-prose,
rm-shape.
Citations of its sections from elsewhere [ran: grep]: verify-build.md (§3.6, §3.6a, §3.7, §8.1, §8.1a,
§8.1b, §8.2, §8.3, §9.0a, several as "read that section and follow it"), audit-build.md (§3.7, §4.1a,
§7.2, §9.0a), plan.md, contracts/task-delegation.md, contracts/trd-authoring.md.
packages/core/scripts/check-hook-prose.py, hooks/precompact.js mention the file in comments. [read]
Predecessors [ran: git log origin/main --first-parent]: #284 (2026-12-19, objectives) and #282
(2026-12-13, review judges tests) last changed the command; their prose tests are reused, nothing is
rebuilt.

Hazard: the run that implements this is itself /implement-trd. If this session compacts mid-run, the
old full text is available as `git show c21a99d9:packages/core/commands/implement-trd.md`.

## Open Questions
none
