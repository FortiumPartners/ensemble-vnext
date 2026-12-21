# Investigation: fix-always-loaded-context

**Kind**: change
**Weight**: medium
**Route**: plan

Source brief: `docs/plans/fix-always-loaded-context/brief.md` (2026-12-21). The brief's detail
(measurements, citation list, test list, constraints, "How to check") is binding input; this
record restates the decisions and adds what was re-checked against the code.

## Objectives
| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | The three rule files (command-status, autonomy, async-discipline) total at most 12,000 bytes in both template and vendored copies (or a raised budget with the reason stated beside it, if a rule would otherwise be lost) | brief, Expected 1 and Constraints | |
| O2 | FRAMEWORK_HINT is at most 900 bytes, and with IN_FLIGHT_HINT at most 1,400; the hint still names /plan, /sweep, /amend, /task, /ship-build, the new-feature pipeline, .claude/rules/, and a short "say it plainly"; the in-flight text still says an issue in the feature's path is an amendment | brief, Expected 2 and Constraints | |
| O3 | No rule changes meaning and none is dropped; a table lists every rule in the three old files and where it now lives, and a reviewer other than the trimmer checks it against commit 2b58ee6e | brief, Constraints and How to check | yes |
| O4 | Rules needed only at one step (run records, artifact publishing, notification setup) live in a shipped contract file; the rule keeps a one-line obligation and pointer; every command that sends run records or publishes still names the new file at that step or carries the instruction; a fresh scaffold and a refresh of an older project both have it and every path the rules point at | brief, Expected 3 and How to check | yes |
| O5 | History, measurements and recipes are in docs/rules-history/<rule>.md, linked from each rule, without duplicating what is there already | brief, Expected 4 | |
| O6 | A size test fails when any one of the three rules or the hint passes its budget, template and vendored copies both | brief, Expected 5 | |
| O7 | Nothing else breaks: discipline-stop.source.md and discipline-stop.prompt.md unchanged, the authorization sentence ship-sequencer reads is kept word for word, template/vendored copies stay byte-identical, npx jest, pytest, the BATS suites, check-test-suites.sh, lint-command-structure.js and generate-hooks-artifacts.sh --check pass | brief, Constraints and How to check | yes |

## Intended Change

Size of the three rules today: 31,731 bytes (command-status.md 14,820, autonomy.md 9,143,
async-discipline.md 7,768); FRAMEWORK_HINT 3,744 and IN_FLIGHT_HINT 743 bytes. Targets: O1 and O2.
Moving history alone cannot reach the target (FIX-004 of context-model-hygiene already did that),
so the step-only rules move to a new contract file and the rest is tightened.

## Decision

- size: about 35 files touched (3 rules and 3 templates, new contract in two places, 3
  rules-history files, router.py twice, 6 or so test files, docs/reference/hooks.md, about 12
  command citations in two copies each).
- Step-only rules go to a new shipped contract, `packages/core/contracts/command-records.md`
  (name may be chosen by the author), copied to `.claude/contracts/`. Not docs/rules-history/:
  that folder does not exist in adopting projects (owner's call, default taken, 2026-12-21).
- Budgets 12,000 / 900 / 1,400 bytes (owner's call, default taken, 2026-12-21). "No rule is
  deleted" outranks a size target.
- Tighten the existing ceiling test in runtime-integrity.test.sh; do not add a rival. The hint's
  budget goes in packages/router/tests/test_router.py.
- Command edits are limited to citations (the parallel prompt-size-reduction plan edits the same
  commands).

## Grounding

- Rules: `packages/core/templates/claude-directory/rules/{command-status,autonomy,async-discipline}.md`
  and byte-identical `.claude/rules/` copies. command-status.md sections: banners, readout,
  PHASE banner, "Notification on completion" (Paths A/B/C), "Run records go to the records ref",
  "Artifact links", Enforcement. [ran]
- Sentence read by code (`packages/core/lib/ship-sequencer.js`, keep word for word): "A step
  listed in `.claude/rules/ship.md` is the owner's standing authorization for that act." [read]
- Hint: `packages/router/hooks/router.py` lines 55 (IN_FLIGHT_HINT) and 69 (FRAMEWORK_HINT);
  `.claude/hooks/router.py` is a byte-identical copy, packages/full/hooks/router.py a link.
  should_skip does not change. [read]
- Size test: `test/integration/tests/runtime-integrity.test.sh` ~line 603 (17000 combined,
  15000 status, CLAUDE.md 16500, which stays); `packages/core/commands/refine-design-prose.test.js`
  ~line 127 reads the combined ceiling from that script by regex `$combined" -gt (\d+)`, so change
  together. The banner test ~line 531 parses FRAMEWORK_HINT from router.py and requires every
  /name in it to be a command file. [ran]
- Pinned wording: verify-command-surface.test.js (464-500 artifacts keys/helper/shape, 1205
  NEXT wording, 2318-2365 DISPATCHED and "## Orchestration pattern" section), records-ref-writers-prose.test.js
  ~105 (write command and `record-ref.js ensure` in command-status.md), refine-design-prose.test.js
  ~109, runtime-integrity.test.sh 591, notify-on-complete.test.sh (command-status.md rule,
  autonomy and artifact-link layers), test_router.py ~1005, ~1180, ~1450. Where a rule moves,
  repoint the assertion; never delete it. [ran]
- Citations of section headings: "Run records go to the records ref" in sweep.md, plan.md,
  verify-build.md, task.md, implement-trd.md; "Artifact links" in audit-build.md, audit-docs.md
  and contracts/design-commands.md; the rule file named for artifacts in create-prd, refine-prd,
  create-trd, refine-trd, plan, verify-build; Path A/B in verify-build.md, plan.md, task.md and
  docs/reference/hooks.md; "Orchestration pattern" in implement-trd.md and hooks.md; "Write for
  someone who was not in the session" in CLAUDE.md (keep that heading). Each command exists in
  packages/core/commands/ and a byte-identical .claude/commands/ copy. Search again before
  moving a section. [ran]
- Delivery: `copy_contracts` (`packages/core/scripts/scaffold-project.sh:478`) copies every
  contracts/*.md on install and refresh, so a new contract needs no scaffold edit. Rebase
  replaces a framework rule that matches a shipped version (templates/shipped-hashes.json is
  appended at release time, not by this change). [read]
- History: `docs/rules-history/{command-status,autonomy,async-discipline}.md` already hold the
  pre-September text; check before adding. [ran]
- `docs/reference/hooks.md` ~line 170 says the hint has seven bullets; update. [read]

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Exact budgets | 12,000 / 900 / 1,400 bytes | owner-only |
| OQ-2 | Where step-only rules live | a shipped contract file, not docs/rules-history/ | owner-only |
| OQ-3 | Is 12,000 bytes reachable with every rule kept | unproven; if not, keep the rule and raise the budget with the reason | |
