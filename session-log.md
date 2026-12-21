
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

## Compaction checkpoint — 2026-12-21T23:24:32.862Z

**Trigger:** auto
**TRD:** docs/TRD/pass-briefs-and-contracts-by-path.md
**Phase:** 3
**Strategy:** tdd
**Branch:** feature/40-pass-subagent-briefs-and-contracts-by-path

**Recently completed (last 5):**
- `BYPATH-B007` — Split packages/core/contracts/task-delegation.md per 3.2 (D2, D15): the orchestrator's half stays and opens with the line 3.2 gives (not the implementer's instruction set; a step pasting this file into a prompt predates contracts by path and must end STUCK naming /rebase-project); the implementer's half moves to a new task-implementer.md with the 3.7 brief check. Add ## Role files (File, Read by) to task-delegation.md naming task-implementer.md. Move fix-template.test.js:265 and rm-shape.test.js SITES to the new file with the same matchers. Add task-implementer.md to runtime-integrity.test.sh's named list. Write the D14 element test. Mirror
- `BYPATH-B009` — implement-phase.js takes briefs (3.4, 3.7, D1, D5, D20): require contractDir, read rec.brief, build the 3.7 prompt, add ROLE_FILES (D12), update the args comment and whenToUse. Move implement-phase.test.js baseArgs to brief plus contractDir. Add the IC-3 and IC-7 harness tests, and the D14 check that ROLE_FILES equals task-delegation.md's ## Role files rows, in implement-phase.test.js. Mirror
- `BYPATH-B010` — Command side, both commands together (D1, D4, D5, D6, D12, D13, D19, D22). /implement-trd step files: 1-preflight (the check after 1.0, with the two STUCK forms of 3.5), 3-delegation §3.5 (write the brief, set rec.brief), 3-derive §3.6 step 2 (the deriver's prompt names .claude/contracts/functional-verification.md and the deriver's role files, .claude/contracts/functional-verification-derive.md and .claude/contracts/functional-verification-evidence.md, never their text; investigation IC-4), 4-phase-loop §4.2 (brief, contractDir) and §4.4 (stale fallback, same two forms), 8-verify §8.1 and §8.3 (paths, rulingsPath: ""). Core implement-trd.md: the Phase Loop line gains , contractDir (D22), and so does the copy implement-trd-split.test.js:378 pins. verify-build.md: step 2 check with the two STUCK forms, step 3 inputs, step 3a derive (core and the deriver's role files, as §3.6), step 4 dispatch block and its "34 fields" lines, the --criteria rulings fold and the fix loop step 0 fold to owner-rulings.md and rulingsPath, and step 0's "so the Judge applies them (D11)" corrected to name Exercise and Debug (OQ-1). Tests: verify-command-surface.test.js 34 to 35 throughout with a negative assertion for 34; verify-build-criteria.test.js 34 to 35 (:71, :77, :79, :120, :123); ship-primitives.test.js:799-812 "into notes" becomes "rulingsPath"; prose tests for IC-4, IC-6 (prose half), IC-8 (prose half) and the two STUCK forms; the D14 check on both derive texts. Before the final commit apply D19. Mirror. One task because verify-command-surface.test.js:276-335 requires both dispatch blocks to carry the same fields, so neither command can change alone
- `BYPATH-D001` — Update docs/reference/verification.md (line 82 "inside stackHints", and the contract sections cited at 150 and 208, to the role files and path fields) and docs/reference/implement-trd.md (briefs on disk under .trd-state/<feature>/briefs/, the preflight workflow check)
- `BYPATH-T001` — [LIVE] Write test/smoke/scenarios/implement-by-path.sh (D16) with the 3.10 assertions, run it in the fixtures environment, and save the transcript, assertion output and --starts JSON under .trd-state/<feature>/evidence/live/BYPATH-T001/, listed in the live manifest. Run the OQ-2 probe (3.10 item 6) and the before run against a worktree of 35444848 (3.10 item 7). Write docs/plans/prompt-size-reduction/pass-briefs-by-path-measurements.md (D17): prompt length before (396,514 and 396,408 characters at 35444848) and after (the inputs-by-path harness with the real files and eight criteria); starting and peak input tokens per agent type, before and after; and which copy a bare Workflow({ name }) ran

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-40-pass-subagent-briefs-and-contracts-by-path/a4afa863-a09d-4fbe-87d7-7850d9d3ace5.jsonl`

---
