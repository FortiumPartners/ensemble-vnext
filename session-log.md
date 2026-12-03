
## Compaction checkpoint — 2026-12-03T13:03:52.830Z

**Trigger:** auto
**PRD:** docs/PRD/optional-beads-tracking.md
**TRD:** docs/TRD/optional-beads-tracking.md
**Phase:** 7
**Strategy:** tdd
**Branch:** feature/140-optional-beads-tracking

**Tasks in retry:**
- `BEADS-B005` (retry 1)

**Recently completed (last 5):**
- `BEADS-B003` — Write packages/core/lib/beads.js: beadsEnabled(root); the br runner and failure log (D10); the version gate (D9); the id map read/write (D11: extract and export featureDir(projectRoot) from ledgerPath() in hooks/lib/dispatch-ledger.js, make ledgerPath() and run-trace-writer.js featureOf() call it, and handle the no-feature case); and the CLI verbs enabled, scaffold (D8, including br init, label backfill, the D16 catch-up and startedAt) and failures. Mirror to .claude/lib/, symlink from packages/full/lib/.
- `BEADS-B004` — Add the lifecycle verbs claim, settle, phase and close-epic to beads.js (D13–D15, D17). Extract gateLine({passed, coverage, strategy, missing}) from sunstone-reqs.js qualityGate (which keeps passing 'n/a'). Move labelFromMeta from hooks/dispatch-ledger.js into hooks/lib/dispatch-ledger.js, export it and use it from both hooks. Write packages/core/hooks/beads-lifecycle.js (D12), register it in hooks.manifest.json on SubagentStop with the 5 s timeout of its siblings and a description that states the install command, and run generate-hooks-artifacts.sh so the three settings files and both command hook lists pick it up. Add its row to docs/reference/hooks.md, with a short ensemble.beads section there stating the install command. Split from BEADS-B003 for size: scaffold and lifecycle are separately verifiable. Mirror every file to .claude/, symlink new ones from packages/full/.
- `BEADS-B005` — Estimates in beads mode only (D18): add the §3.5 section to packages/core/contracts/trd-authoring.md; make packages/core/workflows/create-trd.js append BEADS MODE: on to the author prompt only when args.beads === true; in packages/core/commands/create-trd.md, resolve and pass beads to the Workflow call and reword line 84 and the line-837 checklist item so they govern the execution plan and name the beads-mode task-row exception; in packages/core/commands/plan.md, pass beads to 5b's Workflow(create-trd) and add the conditional rule beside 5a's Master Task List template; add the beads-mode sentence to create-trd.md's Fallback. paragraph; reword packages/full/agents-lib/technical-architect.md lines 162 and 186 the same way. Keep .claude/ copies in step; bring .claude/agents/technical-architect.md in step with scaffold-project.sh --refresh, not cp (D18).
- `BEADS-B006` — Edit packages/core/commands/implement-trd.md per §3.4: new Step 3.1b (scaffold, versionError → STUCK before dispatch, noFeature → one ISSUES line, keep startedAt), the Step 3.5 claim line, Step 4.4's beads-mode save() then settle and FAIL comment over the group's phases, Step 5.1 .beads exclusion, Step 5.2 PASS comment and close, Step 9 epic close, and the readout's ISSUES lines; state that every one of these is skipped when beads.js reports enabled: false. Document beads.json and beads-log.jsonl beside the State File Schema. Keep .claude/commands/implement-trd.md in step.
- `BEADS-T001` — [LIVE] Headless /plan in a fixtures slot (verification.md "fixtures"), twice: once with ensemble.beads: true and once with it false, on the same small change request. Record both written TRDs and the slot settings as evidence under .trd-state/<feature>/evidence/live/BEADS-T001/ and list them in live-manifest.jsonl. Needs no br.

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude/projects/-private-tmp-ensemble-vnext-feature-140-optional-beads-tracking/585e7d3f-4357-43dd-9654-c8d716fcd266.jsonl`

---
