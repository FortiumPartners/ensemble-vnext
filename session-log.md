
## Compaction checkpoint — 2026-12-21T21:33:43.564Z

**Trigger:** auto
**TRD:** docs/TRD/pass-briefs-and-contracts-by-path.md
**Phase:** 1
**Strategy:** tdd
**Branch:** feature/40-pass-subagent-briefs-and-contracts-by-path

**In-flight tasks:**
- `BYPATH-B001` [complete] — Add contractText and contractFiles to test/helpers/command-text.js (3.9), with unit tests in test/helpers/command-text.test.js
- `BYPATH-B002` [complete] — Switch every test that reads functional-verification.md or task-delegation.md text to contractText, and every byte-identity check of them to compare each path of contractFiles in both trees. Known readers: contracts/functional-verification.test.js, commands/no-prd-objectives-prose, verify-command-surface, waived-defect-wording, owner-rules-wiring, lib/owner-rules.wiring, lib/fix-template, workflows/rm-shape, workflows/verify-functional (the KS-1/KS-2 test). Re-grep before editing. In contracts/functional-verification.test.js, change the two slices that end at a fixed later heading (line 127, ## The debugger's brief to ## The notes file; line 167, ## S-3 to ## The report shape) to end at the next ##  heading after their start (D9). List every assertion that compares positions of two headings, and confirm each holds under D9's join order
- `BYPATH-B003` [complete] — Write packages/core/lib/workflow-inputs.js (3.5, D12, D20) with packages/core/lib/workflow-inputs.test.js; add the packages/full/lib symlink and the module to scaffold-delivery.test.sh's loaded list; mirror to .claude/lib
- `BYPATH-B004` [complete] — Add --starts to packages/core/scripts/token-usage.js (3.8, D7): starting tokens, peak input tokens and prompt characters per agent type; extend token-usage.test.js's temporary-tree tests
- `BYPATH-B005` [complete] — Run packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19 and commit packages/core/templates/shipped-hashes.json (D18)

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-40-pass-subagent-briefs-and-contracts-by-path/a4afa863-a09d-4fbe-87d7-7850d9d3ace5.jsonl`

---
