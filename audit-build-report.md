VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this TRD came from /plan on the owner's sunstone-metrics roadmap rulings, item 8, so nothing compared it with what the owner asked for); open Could Not Verify rows: a future Claude Code that renames the transcript fields would turn the figures into nulls with nothing detecting it, and internally retried 429s may be undercounted in rate_limits

# Audit report: per-agent-stats-from-subagent-session-files

- Date: 2026-12-03
- Audited commit: 60eceaa3196be441174e65156ecc5881b607df0d
- TRD: docs/TRD/per-agent-stats-from-subagent-session-files.md
- PRD: none
- Findings: 1 · applied: 2 · rejected: 0 · still unverified: 4 · verifiers reporting: 5/5

AUDIT-BUILD: docs/TRD/per-agent-stats-from-subagent-session-files.md    PRD: none

VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked (this TRD came from /plan on the owner's sunstone-metrics roadmap rulings, item 8, so nothing compared it with what the owner asked for); open Could Not Verify rows: a future Claude Code that renames the transcript fields would turn the figures into nulls with nothing detecting it, and internally retried 429s may be undercounted in rate_limits

Coverage: 5 of 5 verifiers reported. 6 objectives and 4 tasks indexed. The only finding was the no-PRD caveat, so validation against product requirements is UNCHECKED.

FIXED THE CITATION
- The TRD-002 grounding gave the Sunstone attribution range as `pr-review-run-support.js:647-700`. The task row, the delivered header (`packages/core/lib/agent-stats.js:17`) and the vendored file all put the end of `parseAgentStats` at line 716, so the citation now reads 647-716. This is descriptive text only, and no requirement changed.

NO ACTION
- All 6 objectives (O1–O6) and 4 tasks (TRD-001 to TRD-004) are built and tested. I spot-checked that the files exist: `agent-stats.js` plus its test, `model-prices.json`, the pinned-reference helper plus its test, the 8 vendored Sunstone files, the committed `trace-run1.jsonl`, and 5 sample transcripts (one under `workflows/`). The `.claude/lib/` copies are byte-identical, the `packages/full/lib/` symlinks resolve, and `token-usage.js` has `--by agent`, `--root` and `usdEstimate`.

REJECTED THESE FINDINGS
- none

Could Not Verify, rewritten in `/private/tmp/ensemble-vnext-feature-80-per-agent-stats-from-subagent-session-files/docs/TRD/per-agent-stats-from-subagent-session-files.md`:
- Added a row for the missing PRD.
- Kept three rows, each now saying why it is outside a code audit: the Claude Code transcript field names, transient 429s, and the scope of the USD estimate (a stated limit that is also under Non-Goals).
