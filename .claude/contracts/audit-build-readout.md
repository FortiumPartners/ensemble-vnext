## Readout


**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session.
Any section may be "none". The command-specific content below fills those sections; it does
not replace them.

A VERDICT line comes first, immediately after the `AUDIT-BUILD:`/`PRD:` header and before any
heading below — about the DELIVERED CODE, not about fixing anything (this command writes no
application code or tests). One of exactly three forms, with every caveat or blocker named
inline, never merely counted:

```
VERDICT: safe to proceed — every requirement is implemented and tested
VERDICT: proceed with these caveats: <named>
VERDICT: do not proceed until <named>
```

The printed VERDICT line is the report's first line, character for character (see "One text,
written once, printed as written", above in `.claude/contracts/audit-build-audit.md`) — the `safe to proceed` form is printed exactly as
shown, em dash included, never re-worded into a sentence of your own.

Every line names the ACTION, not the classification — and, for a gap, WHERE IT GOES NEXT.
This command applies almost none of these findings itself (see "But it DOES close the loop",
above); naming the destination is how the reader knows what still has to happen. Use these
headings, omitting empty ones:

```
AUDIT-BUILD: <trd path>    PRD: <path>

VERDICT: <one of the three forms above>

  TRACEABILITY GAPS — implemented, no test proving it. A covering task exists in the TRD:
    chains to /implement-trd --reconcile. No task covers the requirement: recorded and
    reported here, not closed.
  MISSING IMPLEMENTATION — required, never built. Same split: a covering task exists ->
    chains to /implement-trd --reconcile; no covering task -> reported, not closed.
  MISMATCH — built, but does something other than what was required. The task that produced
    it exists in the TRD, so this always chains to /implement-trd --reconcile.
  UNTESTED-IN-PRACTICE — a test exists but does not prove the requirement
  PLANNED, NOT BUILT YET — a gap whose only covering task is deferred by the TRD. Names the
    task and the TRD's reason. Not a defect; the audit does not build it.
  FIXED THE CITATION — a referenced ID, path, line number or descriptive sentence anywhere in
    the TRD was wrong and was corrected in place (descriptive text only; never what an
    objective, acceptance criterion or task requires). A note, not a defect.
  REJECTED THESE FINDINGS — and the file that refutes each
  NO ACTION — implemented, tested, sourced
```

`--report-only` (parsed above, before any of this) suppresses every `/implement-trd
--reconcile` handoff named in the block above — the findings still print under these
headings, nothing chains. **Say so on the line**: a gap whose chain was suppressed reads
"work for `/implement-trd --reconcile`, not handed off on this run", never "chains to". That
is why `report_only` is passed to the workflow, which drafts the readout.

One screen. If there are 40 clean requirements, print the count as one line, not forty.

**Name the round and the reason.** STATE says which round this was ("round 2 of at most 3") and
why the feature closes or is re-audited (for example "defects found, so one more audit;
re-audits used: 1 of 2", or "only test gaps, fixed and closed"). When `capReached`, STATE says the
feature stays open, ISSUES names each open defect and says its fix was not re-audited, and nothing
says the feature closes with a caveat.

**NEXT.** When `capReached` is true: a line saying the feature stays open and closing it is your
call once you are satisfied, then `/close-feature docs/TRD/<feature>.md` alone in its fenced block;
never `/audit-build`. When `reaudit` is true: `/audit-build <trd>` alone in its fenced block. When the audit closed the feature: first a step saying to ship it, then `/ship-build docs/TRD/<feature>.md` alone in its fenced block (this command never runs it). Then, when a PR is open (`action` `opened` or
`updated`): a line saying to merge the PR once you have reviewed it, naming it by number and URL
(merging stays yours), in words, no command. Closed on a feature branch with no PR: a line saying to open a PR for the branch.
Closed on the default branch: no commit step for the records (they are on the records ref). **Unsynced boards.** After `closed.json` is written, run `node .claude/lib/design-map.js unsynced --all --trd <trd-path>` (JSON `[{ design, id, trd }]`). For each design it lists, add one numbered step per design. Where `.claude/rules/ship.md` lists `sync-design`, that step is a line naming that design's boards and saying they sync after the merge, naming no `/sync-design` and carrying no fenced block. Otherwise it is a line naming that design's boards and saying to check them against the build with `/sync-design` now, or once the PR has merged, then `/sync-design <slug> --trd <trd-path>` alone in its fenced block. With none, say nothing about syncing. A failing check is one ISSUES line, never STUCK. It is named, never chained: this command never runs `/sync-design` (a separate command, the owner's call). On `do not proceed` with nothing chained: the design work the
readout names.

---

