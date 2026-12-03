VERDICT: proceed with these caveats: the owner should confirm that `.beads/` stays untracked and appears as `?? .beads/` in every beads-mode `/ship-build` readout (D19, OQ-T5); the owner should confirm that `br` 0.6.0 is used without being listed in stack.md (PRD OQ-13); 9 claims about `br` and Sunstone could not be checked because `br` is not installed on this machine (see the TRD's ## Could Not Verify).

# Audit report: optional-beads-tracking

- Date: 2026-12-03
- Audited commit: 78af657e
- TRD: docs/TRD/optional-beads-tracking.md
- Source: docs/PRD/optional-beads-tracking.md

AUDIT: docs/TRD/optional-beads-tracking.md    SOURCE: docs/PRD/optional-beads-tracking.md

VERDICT: proceed with these caveats: the owner should confirm that `.beads/` stays untracked and appears as `?? .beads/` in every beads-mode `/ship-build` readout (D19, OQ-T5); the owner should confirm that `br` 0.6.0 is used without being listed in stack.md (PRD OQ-13); 9 claims about `br` and Sunstone could not be checked because `br` is not installed on this machine (see the TRD's ## Could Not Verify).

All 5 of 5 verifiers reported. Source: docs/PRD/optional-beads-tracking.md. The TRD is now v1.0.1 at /private/tmp/ensemble-vnext-feature-140-optional-beads-tracking/docs/TRD/optional-beads-tracking.md and still parses: 9 tasks, 6 phases, BEADS-T002 deferred, no parser warnings.

REDESIGNED — could not be built as written
- The conformance test could never pass (D5, D20, BEADS-B001). Our phase stories have `shippableState: null`, but every story in Sunstone's fixture holds a string. D5 now says the value is always null. The comparison passes `{nullable: ['plan.stories[].shippableState']}` to `compareForm` and allows no other difference. BEADS-B001's acceptance names that option.
- `settle` would have reopened every bead the stop hook had just closed (D13, §3.4). Step 4.4 never saves `implement.json`, so `settle` read stale `in_progress` rows from disk. Now, in beads mode only, Step 4.4 saves first and then runs `settle`. BEADS-B006's acceptance checks the order.
- Phase groups were not handled (D15, D16, §3.1, §3.4). `/implement-trd` runs adjacent phases as one workflow with one gate and one checkpoint. `settle` and `phase` now take the group's phases as a comma list. The catch-up matches a phase to a checkpoint by timestamp, because a checkpoint's `phase` number is ambiguous for a group.
- Feature-directory lookup (D11). The rule is now extracted as an exported `featureDir()` in `hooks/lib/dispatch-ledger.js`, and `ledgerPath()` and `featureOf()` call it. When no feature resolves, the mirror is skipped: `scaffold` prints `noFeature`, nothing is spawned, one line goes to `.trd-state/_beads-log.jsonl`, and the readout gets one ISSUES line.
- `--since` had no value under `--no-verify` (D10). It now comes from a `startedAt` that `scaffold` prints, and `scaffold` runs on every start.

CORRECTED A STALE CLAIM
- §1.1 said the merge of `origin/main` was still to do. The branch already contains it (commit 78af657e). I checked that the files and exports BEADS-P001 names are present.
- D4 and BEADS-B002 no longer edit this repository's `.claude/settings.json`. Item 4 never added its setting there, so "exactly item 4's pattern" was wrong. A Jest check that both templates carry the setting was added, because the BATS case passes even when a template lacks it.
- D18 and BEADS-B005: `/create-trd`'s no-workflow fallback now also passes `BEADS MODE: on`. The vendored `technical-architect.md` is synced with `scaffold-project.sh --refresh`, not `cp`, because it carries a generated skills block. It equals its source apart from that block, so it is not byte-identical.
- D12 now states its timeout budget: each of its two `br` spawns has its own timeout, together under 5 s. It also says that close-at-return is the best the design can offer, not a guarantee, and names the late-close fallback.

CONFIRM THESE ARE WANTED
- D19's side effect is now written into D19 and OQ-T5: `.beads/` stays untracked, and `/ship-build` lists it as an ISSUES line on every beads-mode feature.
- `br` 0.6.0 is used without a stack.md entry. The TRD already defers this to the owner (PRD OQ-13), so the TRD is unchanged.

REJECTED THESE FINDINGS
- AC-F3.5 should be Must pass. The finding said the TRD gives Must pass no meaning, but the rule is defined in packages/core/contracts/trd-authoring.md: failure breaks a main flow or loses data. A criterion's source line does not decide its mark. I added one paragraph under the Objectives table explaining why the lifecycle criteria are left unmarked. AC-F3.5 itself is unchanged.

CAVEAT — 9 claims left unchecked (see the TRD's ## Could Not Verify). All need a real `br` 0.6.0 or a live build: behaviours read from `br`'s source but never run, re-adding an existing dependency edge, the fields in `br list` output, closing a bead that is already closed, the write-lock wait against the 5 s limit, when `.meta.json` is written, the race between `settle` and a close still in flight, Sunstone's three consumers, and `cargo install`. No verifier failed to report.

NEXT
1. Confirm or overrule the two items under CONFIRM THESE ARE WANTED.
2. Then implement:
```
/implement-trd docs/TRD/optional-beads-tracking.md
```
  NO ACTION — Inverting the touches index, B002 and B004 both list the three settings files (`packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`, `.claude/settings.json`) and `packages/core/scripts/rebase-engine.test.sh`, so the two tasks serialize. B004 does state it is split from B003 for size, but no row gives a reason for B002 staying separate from B004. The cost is small: B004 already lists B002 as a dependency and the phase plan places them in different phases, so no parallelism is lost. The other overlap, B003/B004 on `beads.js`, `beads.test.js` and `hooks/lib/dispatch-ledger.js`, is covered by B004's stated split reason and is not reported.
  NO ACTION — Cited Sunstone reference doc formats-beads.md is not in this repository (only named inside the PRD, TRD and docs/plans/sunstone-metrics files). It lives in the Sunstone source at its pinned commit, which this check cannot open. Not checkable here; advisory only.
  NO ACTION — bead-refs.js is a Sunstone source file (the TRD says it was read at the pinned commit). It is not in this project, so the cited line range cannot be resolved here. Advisory only.
  NO ACTION — These cite the Sunstone and beads_rust (br 0.6.0) source at external repositories. None of those files are in this project, so the line ranges cannot be resolved here. The TRD says they were read from a fetched copy, not from this repository. Advisory only.
