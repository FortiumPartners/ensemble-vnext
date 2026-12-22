# Completion Verification Report: fix-always-loaded-context

- TRD file: docs/TRD/fix-always-loaded-context.md
- TRD slug: fix-always-loaded-context
- Date: 2026-12-21
- Tracking mode: checkbox

## Task Inventory

| ID | Description | Status | Evidence |
|----|--------------|--------|----------|
| ALC-P001 | Create packages/core/contracts/command-completion.md (D1, §3.1) from the three step-only sections of command-status.md, headings kept (D2). Cut command-status.md to D3's content with its three pointer lines, aiming at about 5,000 bytes (D5); the artifact pointer line keeps "Never publish a document holding a credential" word for word (D3). Append to docs/rules-history/command-status.md any recipe or rationale not already there, and a "Where each rule went (2026-12)" map of every rule in the 2b58ee6e text (D6). Mirror to .claude/rules/ and .claude/contracts/. Repoint, never delete, every test assertion pinning moved wording (verify-command-surface.test.js artifacts-keys and FIX-005 blocks, records-ref-writers-prose.test.js "command-status.md carries the rule", any notify-on-complete.test.sh assertion on moved text) to the new contract | closed | implement.json status → success |
| ALC-P002 | Tighten autonomy.md and async-discipline.md in place (D4), aiming at about 7,000 bytes together (D5). Keep word for word: "A step listed in .claude/rules/ship.md is the owner's standing authorization for that act." Change no heading, and report headings changed: none in the return (D4); the cited ones include "## Orchestration pattern", whose section keeps "end the turn", "external waits only" and dispatch-ledger.js --open. Keep what refine-design-prose.test.js asserts. Append rationale not already in docs/rules-history/{autonomy,async-discipline}.md there, plus each file's rule map (D6). Mirror to .claude/rules/ | closed | implement.json status → success |
| ALC-P003 | Rewrite FRAMEWORK_HINT and IN_FLIGHT_HINT in packages/router/hooks/router.py to D9's content: the header line and five bullets, and the in-flight keep-list including "objectives be satisfied with" and "LATER", each kept phrase unwrapped on one line; mirror .claude/hooks/router.py. Add the hint budget test (D8, §3.4) to packages/router/tests/test_router.py: it reads both constants with ast.literal_eval from a router.py path it is given, for packages/router/hooks/router.py and .claude/hooks/router.py, not by import. Update the hint's description in docs/reference/hooks.md §5 ("seven bullets") to the header and five bullets | closed | implement.json status → success |
| ALC-P004 | Repoint every citation of a moved section to .claude/contracts/command-completion.md, file name only (D2). Search again before editing; this list is from one search. Each command is edited with its .claude/commands/ copy. Run records: amend, implement-trd, plan, sweep, task, refine-verification, verify-build. Artifact links ("Artifact links" and "### Artifact link (see ...)"): audit-build, audit-docs, create-prd, refine-prd, create-trd, refine-trd, implement-trd, plan, verify-build, and packages/core/contracts/design-commands.md with its .claude/contracts/ copy. Path A/B/C and notification: verify-build, task, plan; packages/core/hooks/hooks.manifest.json, then run generate-hooks-artifacts.sh (it rewrites init-project.md and rebase-project.md) and copy both to packages/full/commands/plugin-only/; the code comments in packages/core/lib/fix-plan.js ~199 with its .claude/lib/fix-plan.js mirror and packages/core/lib/fix-plan.test.js ~62. Docs: docs/reference/hooks.md (~111, ~361, ~401), docs/reference/README.md ~169, docs/reference/design.md ~170, docs/guides/stop-hook-notification.md, docs/guides/PROCESS.md, docs/guides/ARCHITECTURE.md. Correct the stale title "Orchestration pattern: the scheduled nudge" to the real heading in implement-trd.md ~3254 and docs/reference/hooks.md ~424. In test/integration/tests/notify-on-complete.test.sh, delete the unused ARTIFACT_CMDS line and correct the Layer 2c header comment (D10). In commands the parallel prompt-size-reduction plan also edits, change the citation and nothing else. Do not edit test/fixtures/rebase-engine/older/ | closed | implement.json status → success |
| ALC-T001 | Tighten the ceiling test in test/integration/tests/runtime-integrity.test.sh (D7, §3.4) to one three-file total of 12,000 bytes per copy, replacing the 17,000 and 15,000 checks, CLAUDE.md's 16,500 kept; extend the comment block with this change. Change refine-design-prose.test.js's ceiling test to sum the three files. Only if the three-file total exceeds 12,000 because a rule could not be cut without losing meaning (as ALC-P001 or ALC-P002 reported), set the ceiling to the measured total and state the rule and reason in the comment (O1's fallback, §3.2); a single file over its D5 working target while the total fits leaves the ceiling at 12,000. A separate task because the total spans the two parallel trims' output, which neither owns | closed | implement.json status → success |
| ALC-T002 | Add the delivery test (D11) to the existing scaffold BATS suite: fresh scaffold into a temp folder has .claude/contracts/command-completion.md and every .claude/... path the three rules and the contract name; an older project with a contracts folder (that scaffold with the contract file removed) refreshed with scaffold-project.sh --refresh has it back and passes the same path check; an older project with no .claude/contracts/ at all, upgraded with scaffold-project.sh --rebase (what /rebase-project runs), has the contract and passes the same path check | closed | implement.json status → success |
| ALC-T003 | Independent review by an agent that did not trim (code-reviewer), run last: check each rule map (D6) against the 2b58ee6e text of the three rules, confirming every rule is present with its meaning intact; compare each allow and block case of discipline-stop.source.md with the trimmed autonomy.md and async-discipline.md. Check O4's per-command clause (D10): read ALC-P004's list of remaining command-status hits and confirm none still cites a moved section, then confirm each command that sends run records or publishes names command-completion.md at that step or carries the instruction itself. Record the verdict and any finding under each map. A finding of a lost or changed rule goes back as a fix to the rule file before this task closes | closed | implement.json status → success |
| AMEND-001 | [defect] O3: The always-loaded rule now says 'a chained run leaves it [notify-complete.sh] to its caller'. The same file calls the /implement-trd that /plan --implement invokes 'the chained run', and that run must fire notify-complete.sh itself. Restore the 2b58ee6e scope, 'a --chained run', in both copies of command-status.md. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: .claude/rules/command-status.md:87 and packages/core/templates/claude-directory/rules/command-status.md:87, against lines 93-94 of the same file and packages/core/commands/plan.md:1410-1413; git show 2b58ee6e:.claude/rules/command-status.md:256-260 limits the skip to /sweep --chained and /verify-build --chained) | closed | implement.json status → success |
| AMEND-002 | [defect] O2: IN_FLIGHT_HINT changed a passive instruction ('let /implement-trd --reconcile pick it up') into an imperative one ('then run /implement-trd --reconcile') on ordinary prompts, against the brief's rule that no meaning changes. Restore the passive form in both router.py copies and stay within the 1,400-byte budget. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/router/hooks/router.py:59-60 and .claude/hooks/router.py (byte-identical); at 2b58ee6e the text read 'and let /implement-trd --reconcile pick it up') | closed | implement.json status → success |
| AMEND-003 | [defect] O5: The appended 'Wording trimmed in 2026-12' sections in docs/rules-history repeat text these files already held. Trim each one to the content that is new. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: docs/rules-history/async-discipline.md 57/586, 76/592, 208/606; docs/rules-history/autonomy.md 210/~310, 247+261/316-328; docs/rules-history/command-status.md 473/478) | closed | implement.json status → success |

## Requirement Coverage

| REQ | Priority | Satisfying Task(s) | Status |
|-----|----------|---------------------|--------|
| D1 | - | ALC-P001 | informational only |
| D10 | - | ALC-P004, ALC-T003 | informational only |
| D11 | - | ALC-T002 | informational only |
| D2 | - | ALC-P001, ALC-P004 | informational only |
| D3 | - | ALC-P001 | informational only |
| D4 | - | ALC-P002 | informational only |
| D7 | - | ALC-T001 | informational only |
| D8 | - | ALC-P003 | informational only |
| D9 | - | ALC-P003 | informational only |
| O1 | - | ALC-P001, ALC-P002, ALC-T001 | informational only |
| O2 | - | ALC-P003 | informational only |
| O3 | - | ALC-P001, ALC-P002, ALC-T003 | informational only |
| O4 | - | ALC-P001, ALC-P004, ALC-T002, ALC-T003 | informational only |
| O5 | - | ALC-P001, ALC-P002 | informational only |
| O6 | - | ALC-P003, ALC-T001 | informational only |
| O7 | - | ALC-P002, ALC-P004, ALC-T003 | informational only |
| O8 | - | (none) | NOT PLANNED |

## Gap Summary

Total gaps: 1

### PARSE-FAILURE (0)

### REQ-PRIORITY-UNPARSED (1)
- docs/plan/fix-always-loaded-context.investigation.md: 0 REQ(s), none with a MoSCoW priority (no REQ priority classifiable)

### TASK-OPEN (0)

### TEST-GAP (0)

### REQ-UNSATISFIED (0)

### TEST-SUITE-FAILURE (0)

## Test Suite Result

PASS — `uv run --with pytest pytest -q packages/router/tests && bats test/integration/tests/runtime-integrity.test.sh test/integration/tests/scaffold-delivery.test.sh` — passed

---

**VERDICT: INCOMPLETE (1 gaps found)**
