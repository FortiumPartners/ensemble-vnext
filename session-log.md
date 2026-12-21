
## Compaction checkpoint — 2026-12-21T09:14:03.187Z

**Trigger:** auto
**TRD:** docs/TRD/fix-always-loaded-context.md
**Phase:** 1
**Branch:** feature/27-fix-always-loaded-context

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-27-fix-always-loaded-context/e3f27361-a9bb-4325-8058-cb6533a2cf86.jsonl`

---

## Compaction checkpoint — 2026-12-21T11:18:02.914Z

**Trigger:** auto
**TRD:** docs/TRD/fix-always-loaded-context.md
**Phase:** 2
**Strategy:** tdd
**Branch:** feature/27-fix-always-loaded-context

**In-flight tasks:**
- `ALC-P004` [complete] — Repoint every citation of a moved section to .claude/contracts/command-completion.md, file name only (D2). Search again before editing; this list is from one search. Each command is edited with its .claude/commands/ copy. Run records: amend, implement-trd, plan, sweep, task, refine-verification, verify-build. Artifact links ("Artifact links" and "### Artifact link (see ...)"): audit-build, audit-docs, create-prd, refine-prd, create-trd, refine-trd, implement-trd, plan, verify-build, and packages/core/contracts/design-commands.md with its .claude/contracts/ copy. Path A/B/C and notification: verify-build, task, plan; packages/core/hooks/hooks.manifest.json, then run generate-hooks-artifacts.sh (it rewrites init-project.md and rebase-project.md) and copy both to packages/full/commands/plugin-only/; the code comments in packages/core/lib/fix-plan.js ~199 with its .claude/lib/fix-plan.js mirror and packages/core/lib/fix-plan.test.js ~62. Docs: docs/reference/hooks.md (~111, ~361, ~401), docs/reference/README.md ~169, docs/reference/design.md ~170, docs/guides/stop-hook-notification.md, docs/guides/PROCESS.md, docs/guides/ARCHITECTURE.md. Correct the stale title "Orchestration pattern: the scheduled nudge" to the real heading in implement-trd.md ~3254 and docs/reference/hooks.md ~424. In test/integration/tests/notify-on-complete.test.sh, delete the unused ARTIFACT_CMDS line and correct the Layer 2c header comment (D10). In commands the parallel prompt-size-reduction plan also edits, change the citation and nothing else. Do not edit test/fixtures/rebase-engine/older/
- `ALC-T001` [complete] — Tighten the ceiling test in test/integration/tests/runtime-integrity.test.sh (D7, §3.4) to one three-file total of 12,000 bytes per copy, replacing the 17,000 and 15,000 checks, CLAUDE.md's 16,500 kept; extend the comment block with this change. Change refine-design-prose.test.js's ceiling test to sum the three files. Only if the three-file total exceeds 12,000 because a rule could not be cut without losing meaning (as ALC-P001 or ALC-P002 reported), set the ceiling to the measured total and state the rule and reason in the comment (O1's fallback, §3.2); a single file over its D5 working target while the total fits leaves the ceiling at 12,000. A separate task because the total spans the two parallel trims' output, which neither owns

**Recently completed (last 5):**
- `ALC-P001` — Create packages/core/contracts/command-completion.md (D1, §3.1) from the three step-only sections of command-status.md, headings kept (D2). Cut command-status.md to D3's content with its three pointer lines, aiming at about 5,000 bytes (D5); the artifact pointer line keeps "Never publish a document holding a credential" word for word (D3). Append to docs/rules-history/command-status.md any recipe or rationale not already there, and a "Where each rule went (2026-12)" map of every rule in the 2b58ee6e text (D6). Mirror to .claude/rules/ and .claude/contracts/. Repoint, never delete, every test assertion pinning moved wording (verify-command-surface.test.js artifacts-keys and FIX-005 blocks, records-ref-writers-prose.test.js "command-status.md carries the rule", any notify-on-complete.test.sh assertion on moved text) to the new contract
- `ALC-P002` — Tighten autonomy.md and async-discipline.md in place (D4), aiming at about 7,000 bytes together (D5). Keep word for word: "A step listed in .claude/rules/ship.md is the owner's standing authorization for that act." Change no heading, and report headings changed: none in the return (D4); the cited ones include "## Orchestration pattern", whose section keeps "end the turn", "external waits only" and dispatch-ledger.js --open. Keep what refine-design-prose.test.js asserts. Append rationale not already in docs/rules-history/{autonomy,async-discipline}.md there, plus each file's rule map (D6). Mirror to .claude/rules/
- `ALC-P003` — Rewrite FRAMEWORK_HINT and IN_FLIGHT_HINT in packages/router/hooks/router.py to D9's content: the header line and five bullets, and the in-flight keep-list including "objectives be satisfied with" and "LATER", each kept phrase unwrapped on one line; mirror .claude/hooks/router.py. Add the hint budget test (D8, §3.4) to packages/router/tests/test_router.py: it reads both constants with ast.literal_eval from a router.py path it is given, for packages/router/hooks/router.py and .claude/hooks/router.py, not by import. Update the hint's description in docs/reference/hooks.md §5 ("seven bullets") to the header and five bullets

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-27-fix-always-loaded-context/e3f27361-a9bb-4325-8058-cb6533a2cf86.jsonl`

---

## Compaction checkpoint — 2026-12-21T14:56:14.181Z

**Trigger:** auto
**TRD:** docs/TRD/fix-always-loaded-context.md
**Phase:** 3
**Strategy:** tdd
**Branch:** feature/27-fix-always-loaded-context

**Recently completed (last 5):**
- `ALC-P003` — Rewrite FRAMEWORK_HINT and IN_FLIGHT_HINT in packages/router/hooks/router.py to D9's content: the header line and five bullets, and the in-flight keep-list including "objectives be satisfied with" and "LATER", each kept phrase unwrapped on one line; mirror .claude/hooks/router.py. Add the hint budget test (D8, §3.4) to packages/router/tests/test_router.py: it reads both constants with ast.literal_eval from a router.py path it is given, for packages/router/hooks/router.py and .claude/hooks/router.py, not by import. Update the hint's description in docs/reference/hooks.md §5 ("seven bullets") to the header and five bullets
- `ALC-P004` — Repoint every citation of a moved section to .claude/contracts/command-completion.md, file name only (D2). Search again before editing; this list is from one search. Each command is edited with its .claude/commands/ copy. Run records: amend, implement-trd, plan, sweep, task, refine-verification, verify-build. Artifact links ("Artifact links" and "### Artifact link (see ...)"): audit-build, audit-docs, create-prd, refine-prd, create-trd, refine-trd, implement-trd, plan, verify-build, and packages/core/contracts/design-commands.md with its .claude/contracts/ copy. Path A/B/C and notification: verify-build, task, plan; packages/core/hooks/hooks.manifest.json, then run generate-hooks-artifacts.sh (it rewrites init-project.md and rebase-project.md) and copy both to packages/full/commands/plugin-only/; the code comments in packages/core/lib/fix-plan.js ~199 with its .claude/lib/fix-plan.js mirror and packages/core/lib/fix-plan.test.js ~62. Docs: docs/reference/hooks.md (~111, ~361, ~401), docs/reference/README.md ~169, docs/reference/design.md ~170, docs/guides/stop-hook-notification.md, docs/guides/PROCESS.md, docs/guides/ARCHITECTURE.md. Correct the stale title "Orchestration pattern: the scheduled nudge" to the real heading in implement-trd.md ~3254 and docs/reference/hooks.md ~424. In test/integration/tests/notify-on-complete.test.sh, delete the unused ARTIFACT_CMDS line and correct the Layer 2c header comment (D10). In commands the parallel prompt-size-reduction plan also edits, change the citation and nothing else. Do not edit test/fixtures/rebase-engine/older/
- `ALC-T001` — Tighten the ceiling test in test/integration/tests/runtime-integrity.test.sh (D7, §3.4) to one three-file total of 12,000 bytes per copy, replacing the 17,000 and 15,000 checks, CLAUDE.md's 16,500 kept; extend the comment block with this change. Change refine-design-prose.test.js's ceiling test to sum the three files. Only if the three-file total exceeds 12,000 because a rule could not be cut without losing meaning (as ALC-P001 or ALC-P002 reported), set the ceiling to the measured total and state the rule and reason in the comment (O1's fallback, §3.2); a single file over its D5 working target while the total fits leaves the ceiling at 12,000. A separate task because the total spans the two parallel trims' output, which neither owns
- `ALC-T002` — Add the delivery test (D11) to the existing scaffold BATS suite: fresh scaffold into a temp folder has .claude/contracts/command-completion.md and every .claude/... path the three rules and the contract name; an older project with a contracts folder (that scaffold with the contract file removed) refreshed with scaffold-project.sh --refresh has it back and passes the same path check; an older project with no .claude/contracts/ at all, upgraded with scaffold-project.sh --rebase (what /rebase-project runs), has the contract and passes the same path check
- `ALC-T003` — Independent review by an agent that did not trim (code-reviewer), run last: check each rule map (D6) against the 2b58ee6e text of the three rules, confirming every rule is present with its meaning intact; compare each allow and block case of discipline-stop.source.md with the trimmed autonomy.md and async-discipline.md. Check O4's per-command clause (D10): read ALC-P004's list of remaining command-status hits and confirm none still cites a moved section, then confirm each command that sends run records or publishes names command-completion.md at that step or carries the instruction itself. Record the verdict and any finding under each map. A finding of a lost or changed rule goes back as a fix to the rule file before this task closes

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-27-fix-always-loaded-context/e3f27361-a9bb-4325-8058-cb6533a2cf86.jsonl`

---

## Compaction checkpoint — 2026-12-21T17:41:23.774Z

**Trigger:** auto
**TRD:** docs/TRD/fix-always-loaded-context.md
**Phase:** 3
**Strategy:** tdd
**Branch:** feature/27-fix-always-loaded-context

**Recently completed (last 5):**
- `ALC-T002` — Add the delivery test (D11) to the existing scaffold BATS suite: fresh scaffold into a temp folder has .claude/contracts/command-completion.md and every .claude/... path the three rules and the contract name; an older project with a contracts folder (that scaffold with the contract file removed) refreshed with scaffold-project.sh --refresh has it back and passes the same path check; an older project with no .claude/contracts/ at all, upgraded with scaffold-project.sh --rebase (what /rebase-project runs), has the contract and passes the same path check
- `ALC-T003` — Independent review by an agent that did not trim (code-reviewer), run last: check each rule map (D6) against the 2b58ee6e text of the three rules, confirming every rule is present with its meaning intact; compare each allow and block case of discipline-stop.source.md with the trimmed autonomy.md and async-discipline.md. Check O4's per-command clause (D10): read ALC-P004's list of remaining command-status hits and confirm none still cites a moved section, then confirm each command that sends run records or publishes names command-completion.md at that step or carries the instruction itself. Record the verdict and any finding under each map. A finding of a lost or changed rule goes back as a fix to the rule file before this task closes
- `AMEND-001` — AMEND-001
- `AMEND-002` — AMEND-002
- `AMEND-003` — AMEND-003

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-private-tmp-ensemble-vnext-feature-27-fix-always-loaded-context/e3f27361-a9bb-4325-8058-cb6533a2cf86.jsonl`

---
