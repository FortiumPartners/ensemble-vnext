# Functional Verification Report: fix-claude-md-growth

**Source PRD**: docs/TRD/fix-claude-md-growth.md § Intended Change
**Success definition**: .trd-state/fix-claude-md-growth/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 8 total — 8 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 8 of 8 proven — uncovered: none
**Must pass**: 7 of 7 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | The TRD authoring contract (`trd-authoring.md`) tells a TRD author both halves of the rule: feature design and decision notes go in `docs/`, and a TRD plans a `CLAUDE.md` change only for a rule or command every session needs. | .trd-state/fix-claude-md-growth/evidence/FS1-trd-authoring.txt | 1 |
| FS-2 | Section 5a of `/plan` (`plan.md`) tells the author the same two halves of the rule, and does not limit them to one TRD weight. | .trd-state/fix-claude-md-growth/evidence/FS2-plan-5a.txt | 1 |
| FS-3 | When the project's `CLAUDE.md` is over 40960 bytes, the rebase script's result carries a `claudeMdWarning` string, on a dry run and on an apply. | .trd-state/fix-claude-md-growth/evidence/FS3-7-rebase-transcript.txt | 1 |
| FS-4 | When `CLAUDE.md` is exactly 40960 bytes, smaller, or absent, the rebase result has no `claudeMdWarning` key at all (not an empty or null one), on a dry run and on an apply. | .trd-state/fix-claude-md-growth/evidence/FS3-7-rebase-transcript.txt | 1 |
| FS-5 | The warning text states the size of the file and points the reader at `/cleanup-project`. | .trd-state/fix-claude-md-growth/evidence/FS3-7-rebase-transcript.txt | 1 |
| FS-6 | `/rebase-project` prints the warning as exactly one ISSUES line when the result carries it, and prints no such line when it does not. | .trd-state/fix-claude-md-growth/evidence/rbbig-final.txt | 1 |
| FS-7 | The warning only informs: with an oversized `CLAUDE.md` the rebase still exits 0 on a dry run and on an apply, the result differs only by the added `claudeMdWarning` key, and the files changed and the version stamp are the same as without the warning. | .trd-state/fix-claude-md-growth/evidence/FS3-7-rebase-transcript.txt | 1 |
| FS-8 | `/update-project` runs the same size check after it writes `CLAUDE.md`, and prints the check's output as one ISSUES line when there is any and nothing when there is none. | .trd-state/fix-claude-md-growth/evidence/upbig-write-final.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._