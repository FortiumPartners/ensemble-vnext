
## Compaction checkpoint — 2026-12-22T08:22:19.371Z

**Trigger:** auto
**TRD:** docs/TRD/plan-runs-refine-trd.md
**Phase:** 1
**Strategy:** tdd
**Branch:** feature/29-fix-plan-runs-refine-trd

**In-flight tasks:**
- `REFCH-B001` [debug] — In packages/core/lib/plan-weight.js, recommend refine for every kind at medium with open questions (§3.1); update the truth table in plan-weight.test.js
- `REFCH-B002` [debug] — Rework packages/core/commands/refine-trd.md per §3.2: frontmatter (D1), --source and source resolution (D5), protected requirements (D6), Decided Questions (D4), --chained and its return lines (D7). One task because every edit is in one file. Add refine-trd-chained-prose.test.js beside it
- `REFCH-B003` [debug] — Edit the autonomy.md and command-status.md templates per §3.5; pin the new wording in refine-design-prose.test.js, which already tests this section of autonomy.md

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-Volumes-Builds-worktrees-ensemble-vnext-feature-29-fix-plan-runs-refine-trd/4b01d156-b08d-443d-aeda-05f3c0a5738b.jsonl`

---

## Compaction checkpoint — 2026-12-22T11:50:13.346Z

**Trigger:** auto
**TRD:** docs/TRD/plan-runs-refine-trd.md
**Phase:** 4
**Strategy:** tdd
**Branch:** feature/29-fix-plan-runs-refine-trd

**Recently completed (last 5):**
- `REFCH-B004` — Write packages/core/contracts/plan-refine.md, replace the subsection in packages/core/commands/plan.md, add the fold-back clause and reword the four statements refine makes untrue (§3.3). Add plan-refine-chain-prose.test.js
- `REFCH-B005` — Add the OWNER-CALL entry at the top of DECISIONS in packages/core/contracts/implement-trd-9-completion.md (§3.4). Add implement-trd-owner-calls-prose.test.js
- `REFCH-T001` — Build the live-proof harness (§3.6): move the 14-handler fixture out of plan-medium-weight.sh into a shared file under test/smoke/lib/; add scenarios/plan-refine-chain.sh; add test/smoke/check-plan-refine.js with a Jest test; register the scenario as opt-in with a time budget in run-smoke.sh; make smoke_scaffold_project run the scaffold script of the plugin tree PLUGIN_DIR names; describe the scenario in test/smoke/README.md
- `REFCH-D001` — Bring the docs in line: docs/reference/other-commands.md (/plan at medium), authoring.md (/refine-trd flags, who can start it, chained mode), docs/reference/README.md (chaining commands), docs/guides/ARCHITECTURE.md (who can start a command; one banner per run), docs/guides/QUICK-REFERENCE.md and PROCESS.md where they describe refine; the AMENDED notes of D12; an Unreleased entry in CHANGELOG.md
- `REFCH-T002` — [LIVE] Run the scenario in the fixtures environment: three runs on this branch, three controls on the merge-base plugin (D11), and one direct /refine-trd <trd> --auto --chained --source <record> on a fixture TRD holding a planted contradiction. Write the comparison to .trd-state/plan-runs-refine-trd/evidence/live/REFCH-T002/, list it in the live-evidence manifest, and put the measured result in the CHANGELOG.md entry

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-Volumes-Builds-worktrees-ensemble-vnext-feature-29-fix-plan-runs-refine-trd/4b01d156-b08d-443d-aeda-05f3c0a5738b.jsonl`

---

## Compaction checkpoint — 2026-12-22T14:28:46.257Z

**Trigger:** auto
**TRD:** docs/TRD/plan-runs-refine-trd.md
**Phase:** 4
**Strategy:** tdd
**Branch:** feature/29-fix-plan-runs-refine-trd

**Tasks in retry:**
- `AMEND-004` (retry 1)

**Recently completed (last 5):**
- `AMEND-004` — live runs through /plan (retry)
- `AMEND-001` — audit gap AMEND-001
- `AMEND-002` — audit gap AMEND-002
- `AMEND-003` — audit gap AMEND-003
- `AMEND-006` — two missing live proofs and a CHANGELOG correction

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/james/.claude-seats/fortium/projects/-Volumes-Builds-worktrees-ensemble-vnext-feature-29-fix-plan-runs-refine-trd/4b01d156-b08d-443d-aeda-05f3c0a5738b.jsonl`

---
