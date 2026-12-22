# Investigation: split-verify-build-and-audit-build

**Kind**: refactor
**Weight**: medium
**Route**: plan

Source: docs/plans/prompt-size-reduction/roadmap.md, item 2 ("Split verify-build and audit-build").

## Objectives
| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | verify-build.md and audit-build.md are each 20,000 bytes or less (wc -c), and their names are removed from CEILINGS in packages/core/commands/command-size.test.js | your instruction, 2026-12-21 | yes |
| O2 | Every mode and flag of both commands reaches the same instructions as before, including when /implement-trd or /verify-build invokes them chained | your instruction, 2026-12-21 | yes |
| O3 | Step files in packages/core/contracts/ are read at their step and again after a compaction; text only one mode needs (criteria, chained, defer-close, close-deferred, no-fix, the fix loop) is in a file read only in that mode | your instruction, 2026-12-21 | yes |
| O4 | A written inventory accounts for every instruction in the two old files | your instruction, 2026-12-21 | |
| O5 | Where verify-build and /implement-trd's verification step give truly the same instruction, one step file holds it, not two copies | your instruction, 2026-12-21 | |
| O6 | History (rationale for past decisions, retired behaviour) is in docs/rules-history/, not in the commands | your instruction, 2026-12-21 | |
| O7 | No existing test is deleted or weakened; all suites pass; .claude/ matches packages/ | your instruction, 2026-12-21 | yes |

Mark meaning: "yes" marks an objective whose failure would break a main user flow.

## Behaviour Preserved

Tests that pass BEFORE this change (at 35444848):
  npx jest --runInBand          180 suites, 7257 passed, 2 skipped      [ran 2026-12-21]
  pytest packages/router/tests  175 passed                              [ran 2026-12-21]
  SKIP_HEADLESS=true ./packages/core/scripts/check-test-suites.sh
                                688 assertions passed, 3 failed, all in rebase-engine.test.sh  [ran 2026-12-21]

Tests that pass AFTER this change:
  the same three commands, with 0 failures (run BATS under umask 022)

Public surface that must not move:
  both commands' frontmatter (name, description, argument-hint), flags, gates, banners, RETURN lines
  (the "[STATUS: /audit-build] RETURN" and "[STATUS: /verify-build] RETURN" lines callers branch on),
  the Workflow argument names and values passed to audit-build and verify-functional, and the
  state files and report files written.

## Decision

size: about 55 files touched (verify-build.md and audit-build.md in both trees; about 12 new step
files in both trees; about 19 prose tests that read the two commands; one new split test; an
inventory; two rules-history pages; the shipped-hash list; one smoke scenario; reference docs).

predecessor: split-implement-trd-core-and-steps (pull request #287, merged 2026-12-21, 35444848)
already provides: test/helpers/command-text.js (reads a core plus the files named in its
"## Step files" table), packages/core/commands/command-size.test.js (the budget and ceiling list),
the flat step-file layout in packages/core/contracts/, delivery of contracts by scaffold --refresh,
and the core rules for reading step files. REUSE all of these; write no second helper or size test.

1. Follow the predecessor's layout exactly: a "## Step files" table (Sections | File | Read when),
   files named verify-build-<n>-<name>.md and audit-build-<n>-<name>.md, each an unbroken range of
   the old file moved verbatim where possible, so the inventory stays mechanical. Keep its core
   reading rules (open only with the Read tool, one file at a time, when the step starts; re-read
   after a compaction; unreadable file is STUCK). A live run of the predecessor showed sessions
   loading step files with shell cat, ahead of their step, until the core said otherwise.
2. Each core says how to find the current step after a compaction from what is on disk
   (verify-build: verification-state.json; audit-build: audit-rounds.jsonl, the report, implement.json).
3. Sharing: verify-build already shares by CITATION ("Identical to /implement-trd §8.1a, read that
   section and follow it"), and those citations stay and must resolve. A paragraph-level comparison
   found no identical paragraph; a line-level one found 14 long lines (about 1.7 KB), chiefly the
   "A red proof is re-run, never started over" passage and Workflow argument comments. Share a step
   file only for a block identical in words AND in the conditions around it; otherwise keep both and
   say why in the inventory. Do not reword either command to make text match.
4. $ARGUMENTS is substituted only in the command file, so argument parsing stays in each core.
5. The split is moves only: no change to any step, flag, gate, banner or default.
6. The related feature "Pass subagent briefs and contracts by path" has not merged; keep the
   verify-functional arguments as they are today.
7. The fix-always-loaded-context plan has not merged; keep today's citations.
8. absorbed: packages/core/scripts/shipped-hashes list lacks release v4.17.19, so two tests in
   rebase-engine.test.sh fail on a full clone; run
   "generate-shipped-hashes.sh --append v4.17.19"  [BLOCKS] - "all suites pass" cannot be met without it.
   not absorbed: the third failure there is the test assuming umask 022 (this user has 002); it passes
   at 022 - an environment matter.
9. Proof by a live run: the roadmap's check is one headless fixture run of /audit-build whose
   transcript shows each step file read at its step (a [LIVE] task, a smoke scenario under
   test/smoke/scenarios/, evidence under .trd-state/<feature>/evidence/live/).

Rejected: rewriting the text to be shorter instead of moving it (changes behaviour and breaks the
inventory); a second test helper or a per-command size test (the predecessor's are generic).

## Grounding

- packages/core/commands/verify-build.md (77,496 bytes) [ran wc]: largest sections: Readout 9.3 KB,
  step 4 Dispatch 8.8 KB, step 3a derive 8.5 KB, the fix loop 12.3 KB, step 5 Report 5.3 KB,
  --criteria 4.0 KB, step 3c 3.3 KB, --chained 2.7 KB, --fix/--no-fix/--resume 3.0 KB. [ran]
- packages/core/commands/audit-build.md (49,160 bytes) [ran wc]: "After the workflow returns" 16.5 KB,
  Readout 5.3 KB, caller-only modes (--chained --defer-close, --chained --close-deferred) 6.4 KB,
  Execution 2.9 KB; rationale sections near the top (what it replaces, the measured case, how
  traceability decides, the frontmatter comment on model invocation) are candidates for history
  only where they instruct nothing. [ran/read]
- .claude/commands/ and .claude/contracts/ are byte-identical mirrors, held by
  test/integration/tests/runtime-integrity.test.sh (which names audit-build.md). [read]
- Prose tests that read the two command files raw, to be switched to commandText (same assertions,
  same or wider text): packages/core/commands/{audit-first-order, verify-command-surface,
  verify-build-run-limit-prose, verify-build-criteria, no-prd-objectives-prose, records-ref-readers-prose,
  records-ref-writers-prose, notes-commit-prose, publish-switch-prose, waived-defects-close-prose,
  sync-design-prose, owner-rules-wiring, verification-not-run-prose, record-criteria-prose}.test.js,
  packages/core/contracts/{ship-primitives, rerun-scope}.test.js,
  packages/core/lib/{functional-verification, owner-rules.wiring}.test.js. [ran grep]
  Some slice text between two headings and check byte identity of the command; byte identity must
  cover every path commandFiles returns, in both trees.
- packages/core/commands/implement-trd-split.test.js: the predecessor's guards (index matches files,
  both trees identical, section citations resolve, expected "Read when" per file, core keeps the
  every-step rules). Extend or parameterize for the two new commands. [read]
- Citations INTO these commands from elsewhere (implement-trd step files, close-feature.md,
  contracts, lib comments, smoke scenarios) must still resolve after the move; a citation of
  "verify-build step 3" or "audit-build step 4" must be findable through the index. [inferred]
- docs/plans/prompt-size-reduction/implement-trd-inventory.md: the inventory format to follow. [read]

## Open Questions
none
