# Functional Verification Report: fix-scaffold-relative-plugin-dir

**Source PRD**: docs/TRD/fix-scaffold-relative-plugin-dir.md (## Reproduction)
**Success definition**: .trd-state/fix-scaffold-relative-plugin-dir/success-definition.md
**Outcome**: Satisfied (no full-environment run declared)
**Reason**: All 6 criteria met: relative --plugin-dir scaffolds and refreshes identically to absolute; bad, empty and plugin-less paths exit 1 and leave the target untouched.
**Criteria**: 6 total — 6 met, 0 not met, 0 not verifiable, 0 unbuilt
**Coverage**: 6 of 6 proven — uncovered: none
**Must pass**: 6 of 6 proven
**Next**: close the feature — the command that ran this check closes it when an audit has already passed (its readout says whether it did); otherwise run `/audit-build`

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | Run from the repository root, `scaffold-project.sh --plugin-dir packages/full <fresh target>` (relative path) exits 0 and reports the same Agents, Commands and Hooks counts as the same command given `--plugin-dir "$PWD/packages/full"`, none of them 0 | .trd-state/fix-scaffold-relative-plugin-dir/evidence/fs1-transcript.txt | 1 |
| FS-2 | `scaffold-project.sh --refresh --plugin-dir packages/full <target>` (relative path, run from the repository root) against an already-scaffolded target re-copies the plugin content, leaving the target's `.claude/` with the same agents, commands and hooks as a refresh given the absolute path, rather than reading the relative path against the target | .trd-state/fix-scaffold-relative-plugin-dir/evidence/fs2-transcript.txt | 1 |
| FS-3 | `scaffold-project.sh --plugin-dir /nonexistent <fresh target>` exits non-zero | .trd-state/fix-scaffold-relative-plugin-dir/evidence/fs3-transcript.txt | 1 |
| FS-4 | `scaffold-project.sh --plugin-dir '' <fresh target>` (empty value) exits non-zero | .trd-state/fix-scaffold-relative-plugin-dir/evidence/fs4-transcript.txt | 1 |
| FS-5 | When `--plugin-dir` is rejected (`/nonexistent`, `''`), the target directory is left without a `.claude/` tree; no empty `.claude/hooks/` is created | .trd-state/fix-scaffold-relative-plugin-dir/evidence/fs5-transcript.txt | 1 |
| FS-6 | `scaffold-project.sh --plugin-dir <an existing, readable, empty directory> <fresh target>` exits non-zero rather than reporting `Agents: 0 files` and exiting 0, and leaves no `.claude/` in the target | .trd-state/fix-scaffold-relative-plugin-dir/evidence/fs6-transcript.txt | 1 |

## Not Met

_None._

## Not Verifiable

_None._