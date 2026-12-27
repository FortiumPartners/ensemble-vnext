# AMEND-003: A re-gate runs a previously crashed suite in full

Feature: docs/TRD/phase-gate-narrow.md (read its Decision section first).

## What to do
A re-gate has no rule for a previous integration or e2e run that crashed or was killed (status fail, no failing test ids). It runs only tests related to later changes and can pass without rerunning the crashed suite. Add 'lastRun failed with no ids: run that suite in full' to the regate rule, with a test. Covered by FIX-002. Evidence: packages/core/contracts/implement-trd-4-phase-loop.md, the `<regate>` battery rule and `<previous_failures>` ('or "none"'); no crashed-run case there, and no such test in packages/core/commands/implement-trd-battery.test.js. Edit packages/core/contracts and copy each edited file byte-identical to .claude/contracts. Keep wording short. Every new test must fail without the change.

## Hazards
Text tests live in packages/core/commands/implement-trd-battery.test.js and implement-trd-sunstone-prose.test.js. Run the full `npx jest` before you finish (size and split guards cover the contract files). Do not commit.
