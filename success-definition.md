# Functional Success Definition: fix-scaffold-relative-plugin-dir

**Source**: .trd-state/fix-scaffold-relative-plugin-dir/derive-source.md §Reproduction
**Source kind**: reproduction
**Derived**: 2026-12-08T09:13:11.517Z
**Criteria**: 6

| ID | Functional statement | Cites | Evidence that would prove it | Derivation | Tier 1 | Parts | Must pass |
|----|----------------------|-------|------------------------------|------------|--------|-------|-----------|
| FS-1 | Run from the repository root, `scaffold-project.sh --plugin-dir packages/full <fresh target>` (relative path) exits 0 and reports the same Agents, Commands and Hooks counts as the same command given `--plugin-dir "$PWD/packages/full"`, none of them 0 | §Steps (the relative command); §Expected "The same counts as `--plugin-dir "$PWD/packages/full"`"; §Actual "exit 0, `Agents: 0 files`, `Commands: 0 files`, `Hooks: 0 files/dirs`" | CLI transcript of both runs (absolute into one fresh `mktemp -d` target, relative into another), each with its exit code and its `Agents:` / `Commands:` / `Hooks:` lines; plus `diff -r` of the two installed `.claude/` trees showing no difference | [read] | locator | | O1 |
| FS-2 | `scaffold-project.sh --refresh --plugin-dir packages/full <target>` (relative path, run from the repository root) against an already-scaffolded target re-copies the plugin content, leaving the target's `.claude/` with the same agents, commands and hooks as a refresh given the absolute path, rather than reading the relative path against the target | §Root cause "`scaffold_project` and `refresh_project` `cd` into the target before copying, so a relative `$PLUGIN_DIR` is read against the target"; domain-derived: the source names `refresh_project` as carrying the same defect as the scaffold path whose expected outcome §Expected states, so the refresh path must meet the same expectation or the defect survives in it | CLI transcript of a relative-path `--refresh` and an absolute-path `--refresh` on two scaffolded targets, each with its exit code and file counts of `.claude/agents`, `.claude/commands`, `.claude/hooks` after the refresh; plus `diff -r` of the two refreshed `.claude/` trees | domain-derived | locator | | O1 |
| FS-3 | `scaffold-project.sh --plugin-dir /nonexistent <fresh target>` exits non-zero | §Actual "`--plugin-dir /nonexistent` ... also exit 0"; §Expected "a bad path exits non-zero" | CLI transcript showing the command, its stderr/stdout and its exit code | [read] | locator | | O2 |
| FS-4 | `scaffold-project.sh --plugin-dir '' <fresh target>` (empty value) exits non-zero | §Actual "`--plugin-dir ''` also exit 0"; §Expected "a bad path exits non-zero" | CLI transcript showing the command, its output and its exit code | [read] | locator | | O2 |
| FS-5 | When `--plugin-dir` is rejected (`/nonexistent`, `''`), the target directory is left without a `.claude/` tree; no empty `.claude/hooks/` is created | §Actual "exit 0 with an empty `.claude/hooks/`"; domain-derived: the reproduction records the empty `.claude/hooks/` left in the target as part of the faulty outcome, so a rejection that still leaves it behind reproduces that symptom | Transcript of each rejected run followed by `ls -la <target>` (and `find <target>`) showing no `.claude` entry | domain-derived | locator | | O2 |
| FS-6 | `scaffold-project.sh --plugin-dir <an existing, readable, empty directory> <fresh target>` exits non-zero rather than reporting `Agents: 0 files` and exiting 0, and leaves no `.claude/` in the target | §Actual "exit 0, `Agents: 0 files`, `Commands: 0 files`, `Hooks: 0 files/dirs`"; §Expected "a bad path exits non-zero"; domain-derived: the reported defect is a scaffold that silently installs nothing and reports success; a directory that exists but holds no plugin produces exactly that outcome, so it is a bad path in the sense §Expected means | CLI transcript with the command, its output and exit code, followed by `ls -la <target>` | domain-derived | locator | | O2 |

**Not derived, and why.** Must-pass objective O2 also asks that the rejection *name the
option* in its message. The source says only that a bad path "exits non-zero"; nothing in
it states what the error should say, so no criterion checks the message text. That part of
O2 is left for the TRD's own tests, not this definition. O1's "on `--refresh`" is covered
by FS-2, which rests on the source's root-cause line rather than on an explicit expected
outcome for refresh, and is labelled domain-derived accordingly.

**How to exercise.** All six are CLI criteria (stack hint row "CLI"): invoke
`bash packages/core/scripts/scaffold-project.sh` from the repository root as the
reproduction does, against fresh `mktemp -d` targets (the `local` environment in
`verification.md` §1), and capture stdout, stderr and the exit code into one transcript
file per criterion. A locator should be a literal line seen in that transcript, for example
the printed `exit=` value or a `Agents: <n> files` line.
