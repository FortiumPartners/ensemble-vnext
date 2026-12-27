# AMEND-002: Let the close step reuse the completion-step recheck across the docs-only commits made in between

Feature: docs/TRD/phase-gate-narrow.md (read its Decision section first).

## What to do
The close step cannot reuse the §9.0 recheck as the TRD says. Reuse requires changedSinceRun to be [], but §9.0 commits the docs/ reports (and possibly the verification notes) after the recheck. Make the reuse condition tolerate those commits, or otherwise keep the recheck reusable. Evidence: packages/core/contracts/implement-trd-9-completion.md:20-34; packages/core/contracts/audit-build-4-close.md:17-19; packages/core/lib/test-baseline.js treeId excludes only .trd-state; docs/TRD/phase-gate-narrow.md FIX-003 Careful (1) 'the close step reuses it'. Edit packages/core/contracts and copy each edited file byte-identical to .claude/contracts. Keep wording short. Every new test must fail without the change.

## Hazards
Text tests live in packages/core/commands/implement-trd-battery.test.js and implement-trd-sunstone-prose.test.js. Run the full `npx jest` before you finish (size and split guards cover the contract files). Do not commit.
