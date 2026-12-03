# Functional Verification Report: per-agent-stats-from-subagent-session-files

**Source PRD**: docs/TRD/per-agent-stats-from-subagent-session-files.md § Intended Change
**Success definition**: .trd-state/per-agent-stats-from-subagent-session-files/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 19 total — 19 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 19 of 19 proven — uncovered: none
**Must pass**: 18 of 18 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | With `ensemble.sunstoneMetrics` on, a run trace built from a dispatch ledger whose `task` and `subagent` agents each have a stop row ends every such span with `attrs` whose keys appear in exactly this order: `state`, `last_message_ts`, `tool_calls`, `turns`, `retries`, `rate_limits`, `effort`, `model`, with a `<figure>_reason` key placed directly after a figure only when that figure is `null` | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-1-keyorder.txt | 1 |
| FS-2 | On every agent span that has an end, `state` is `"arrived"`, no `reason` key is present, and the span's `status` is `"ok"` | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-2-agent-ends.txt | 1 |
| FS-3 | Root, phase, gate and human-wait spans in the same trace still end with `attrs: {}`; no figure is stamped on them | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-3-nonagent-ends.txt | 1 |
| FS-4 | With `ensemble.sunstoneMetrics` off, no run trace is written at all, as before this change | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-4-setting-off.txt | 1 |
| FS-5 | `turns` counts distinct `message.id` among real assistant lines, and `tool_calls` counts distinct `tool_use` block ids, so one API message written as several assistant lines counts once: a transcript shaped like the measured one (23 assistant lines, 15 distinct `message.id`s, 14 `tool_use` ids) yields `turns: 15` and `tool_calls: 14` | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-5-figures.txt | 1 |
| FS-6 | API error lines (`isApiErrorMessage: true`, `message.model: "<synthetic>"`) are not counted as turns or tool calls and never supply `model` or `effort`; `rate_limits` counts distinct `uuid` among error lines with `apiErrorStatus` 429 only, so 403 and status-less `invalid_request` errors are not counted | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-6-figures.txt | 1 |
| FS-7 | `model` is the `message.model` and `effort` the top-level `effort` of the last real assistant line, i.e. what the API call ran with, not the `pickedEffortModel` requested in the sibling `agent-<id>.meta.json` | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-7-figures.txt | 1 |
| FS-8 | `retries` is always `null` with `retries_reason` exactly `Claude Code records no retry count for a subagent` | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-8-retries.txt | 1 |
| FS-9 | When the transcript at `agent_transcript_path` cannot be read, `tool_calls`, `turns`, `rate_limits`, `effort` and `model` are each `null` with reason `the subagent transcript could not be read`; when the stop row has no transcript path, each is `null` with reason `the dispatch ledger recorded no transcript path for this agent`; in neither case is a figure written as `0` | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-9-unreadable-and-nopath.txt | 1 |
| FS-10 | A readable transcript with no real assistant line gives `effort` and `model` as `null` with reason `the subagent made no completed API call` | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-10-no-real-line.txt | 1 |
| FS-11 | When the last real line has no `effort` (or no `message.model`), that figure is `null` with reason `the subagent transcript records no effort for its turns` (or `... records no model for its turns`); when the recorded value fails Sunstone's pattern, it is `null` with reason `the effort recorded in the transcript is not a short name Sunstone accepts` (or the `model` equivalent) | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-11-effort-model-fields.txt | 1 |
| FS-12 | Only transcript lines timestamped at or before the paired stop row's `ts` are counted: lines a resumed agent wrote after that stop row change none of the figures | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-12-after-stop.txt | 1 |
| FS-13 | `last_message_ts` is the `timestamp` of the last assistant line (real or error) at or before the stop row's `ts`, written as ISO-8601 with milliseconds, and is the stop row's own `ts` when no such line exists; it is never later than the span's end | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-13-last-message-ts.txt | 1 |
| FS-14 | Sunstone's own `parseAgentStats` (`pr-review-run-support.js` at c9a147fe) accepts every figures payload this change writes, covering all-measured agents and every `null`-with-reason case in FS-8 to FS-11, and returns each unchanged, key for key and in the same order | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-14-parseAgentStats.txt | 1 |
| FS-15 | `node packages/core/scripts/token-usage.js` includes in its totals the tokens recorded in subagent transcripts, both `<session>/subagents/agent-*.jsonl` and workflow agents' `<session>/subagents/workflows/<wf>/agent-*.jsonl`, alongside the top-level session transcripts it already read | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-15-token-usage-default.txt | 1 |
| FS-16 | A message split across several assistant lines that repeat the same `message.id` and `usage` contributes its tokens once to `token-usage.js` totals, not once per line | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-16-dedupe.txt | 1 |
| FS-17 | `token-usage.js --by agent` groups its token totals by agent instead of by project, model and day, and tokens from the top-level session transcripts form their own group, separate from every subagent group | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-17-by-agent.txt | 1 |
| FS-18 | Each group `token-usage.js` prints carries a USD figure computed from `packages/core/lib/model-prices.json`, and that figure is labelled as an estimate wherever it appears | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-18-usd-estimate.txt | 1 |
| FS-19 | Every row of `packages/core/lib/model-prices.json` records the URL its price was read from and the date it was read | .trd-state/per-agent-stats-from-subagent-session-files/evidence/fs/FS-19-price-rows.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._

