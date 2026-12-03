# Functional Verification Report: optional-beads-tracking

**Source PRD**: docs/PRD/optional-beads-tracking.md
**Success definition**: .trd-state/optional-beads-tracking/success-definition.md
**Outcome**: exit-satisfied (no full-environment run declared)
**Reason**: no gaps remain — every criterion is met, not verifiable here, or settled as an evidence gap
**Criteria**: 37 total — 34 met, 1 not met, 2 not verifiable, 0 unbuilt
**Coverage**: 34 of 37 proven — uncovered: FS-18, FS-19, FS-36
**Must pass**: 4 of 4 proven

## Met

| ID | Statement | Artifact | Proven at |
|----|-----------|----------|-----------|
| FS-1 | `ensemble.beads` is present with the value `false` in both template settings files, `packages/core/templates/claude-directory/settings.json` and `packages/full/.claude/settings.json` | .trd-state/optional-beads-tracking/evidence/iter1/fs1-3-34.txt | 1 |
| FS-2 | An owner's value of `ensemble.beads` (e.g. `true`) survives a refresh and a rebase of the vendored runtime, by the same backfill rule `ensemble.sunstoneMetrics` uses | .trd-state/optional-beads-tracking/evidence/fs2-beads-survives-refresh.txt | 1 |
| FS-3 | The mode's on/off state is read through one place in code, not re-derived per command | .trd-state/optional-beads-tracking/evidence/iter1/fs3-34b.txt | 1 |
| FS-4 | With `ensemble.beads` absent, and again with it set to `false`, no `br` process is spawned by any command or hook | .trd-state/optional-beads-tracking/evidence/iter1/fs4-off.txt | 1 |
| FS-5 | With `ensemble.beads` on and `ensemble.sunstoneMetrics` off, the mirror still runs | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-6 | The scaffold lists existing beads exactly once with `br list --all --limit 0 --json`, and treats the title prefix as the only idempotency key: a bead whose prefix already exists is not created again | .trd-state/optional-beads-tracking/evidence/iter1/fs6-13.txt | 1 |
| FS-7 | The scaffold creates one epic per TRD, type `epic`, titled `[trd:<slug>] Implement TRD: <title>` | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-8 | The scaffold creates one bead per phase, type `feature`, titled `[trd:<slug>:phase:<N>] Phase <N>: <name>`; a TRD with no Phase heading gets `Phase 1: Implementation` | .trd-state/optional-beads-tracking/evidence/iter1/fs6-13.txt | 1 |
| FS-9 | The scaffold creates one bead per task row, type `task`, titled `[trd:<slug>:task:<ID>] - [ ] **<ID>**: <description>`, the description ending in the task's `(Nh)` estimate | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-10 | `<slug>` is the TRD filename stem lowercased, non-alphanumerics replaced by `-`, trimmed; a title longer than 480 code points is clamped to 480, and that bead's description is prefixed `Full title: <text>` | .trd-state/optional-beads-tracking/evidence/iter1/fs6-13.txt | 1 |
| FS-11 | The scaffold adds `blocks` edges with `br dep add <blocked> <blocker> --type blocks`: each phase bead blocks the epic, each task bead blocks its phase bead, and each task listed in a task's Dependencies cell blocks that task; an existing edge is not an error | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-12 | Every bead (epic, phases, tasks) carries exactly one label, the TRD slug, added with `br label add` after creation, not at create time | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-13 | Every bead's description carries Sunstone's `## References` block, and each phase description ends `Phase <N> of TRD: <title>. Contains <k> tasks.` | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-14 | The scaffold ends with `br sync --flush-only --json` | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-15 | With the mode on, a fixture TRD of two phases and four tasks produces one epic, two phase beads and four task beads with Sunstone's exact titles, types, labels and `blocks` edges, and running the scaffold a second time creates nothing new | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-16 | When a task's implementer starts, its bead is moved with `br update <id> --status in_progress --json` | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs-beads.txt | iteration 2 (regression pass 1) |
| FS-17 | When the implementer returns successfully, its bead is closed with `br close <id> --json` (no `--reason`), then `br sync --flush-only --json` | .trd-state/optional-beads-tracking/evidence/iter1/fs16-21.txt | 1 |
| FS-20 | A task that fails is not closed; its bead returns to `open` with `br update <id> --status open` | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs-beads.txt | iteration 2 (regression pass 1) |
| FS-21 | Only the statuses `open`, `in_progress` and `closed` are ever written | .trd-state/optional-beads-tracking/evidence/iter1/fs19-21.txt | 1 |
| FS-22 | After each phase gate, its phase bead gets one comment via `br comments add <phase-id> "<text>" --json` of the form `Quality gate result: <PASS\|FAIL> \| unit: <X%> \| integration: <Y%> \| strategy: <s>`, unit and integration taken from the coverage stored on that phase's checkpoint | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs-beads.txt | iteration 2 (regression pass 1) |
| FS-23 | A figure Ensemble does not have — coverage the gate did not report, or a strategy — is left empty in its position in the gate comment, never filled with an imitated value | .trd-state/optional-beads-tracking/evidence/iter1/fs22-33.txt | 1 |
| FS-24 | A phase whose gate passed is closed (`br close <phase-id> --json`) after its comment; a phase whose gate failed keeps its FAIL comment and stays open | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs-beads.txt | iteration 2 (regression pass 1) |
| FS-25 | The epic is closed (`br close <epic-id> --json`, then `br sync --flush-only --json`) when `/implement-trd` closes the feature | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs-beads.txt | iteration 2 (regression pass 1) |
| FS-26 | After a fixture build, each phase bead carries the gate comment | .trd-state/optional-beads-tracking/evidence/iter1/fs22-33.txt | 1 |
| FS-27 | With the mode on, every task row `/create-trd` or `/plan` writes ends its Description cell with `(<N>h)` in lower case, matching Sunstone's estimate pattern `/\\(\\s*(?:est(?:imate)?\\s*:?\\s*)?(\\d+(?:\\.\\d+)?)\\s*h\\b/i` | .trd-state/optional-beads-tracking/evidence/regression-1/pattern-transcript.txt | iteration 2 (regression pass 1) |
| FS-28 | With the mode off, `/create-trd` and `/plan` write no estimate on any task | .trd-state/optional-beads-tracking/evidence/regression-1/pattern-transcript.txt | iteration 2 (regression pass 1) |
| FS-29 | The estimate reaches the task bead's title through the description, once: the title ends in the same `(<N>h)` and the mirror adds no second copy | .trd-state/optional-beads-tracking/evidence/iter1/fs5-15-scaffold.txt | 1 |
| FS-30 | A TRD carrying `(Nh)` suffixes parses exactly as before apart from the suffix appearing in each task's `description`; no existing TRD table changes shape | .trd-state/optional-beads-tracking/evidence/iter1/fs30-35-37.txt | 1 |
| FS-31 | `/create-trd`'s "NO timing estimates" rule (line 84) and its checklist line "No timing estimates in execution plan" (line 837) are reworded, in both `packages/core/commands/create-trd.md` and `.claude/commands/create-trd.md`, so a beads-mode task row's `(<N>h)` fails neither; the execution plan keeps its no-timing rule in both modes, and with the mode off the rule is unchanged | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs31.txt | iteration 2 (regression pass 1) |
| FS-32 | With the mode on, before the scaffold, if `br` is missing or not 0.6.0 the build stops before any task runs, with one clear line naming `cargo install beads_rust --version 0.6.0 --locked` | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs-beads.txt | iteration 2 (regression pass 1) |
| FS-33 | Once the build is under way, a failing `br` call never stops it: the failure is reported as one line in the run's readout ISSUES and the run goes on | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs-beads.txt | iteration 2 (regression pass 1) |
| FS-34 | The install command `cargo install beads_rust --version 0.6.0 --locked` is stated wherever the `ensemble.beads` setting is documented | .trd-state/optional-beads-tracking/evidence/fs34-iter2.txt | 2 |
| FS-35 | Jest tests compare the `br` command plan generated for a fixture TRD against the shape of Sunstone's scaffold-plan fixture `cli-plan_scaffold_plan.json` (copied from the pinned commit with Sunstone's LICENSE and NOTICE beside it), with no live `br`, and pass | .trd-state/optional-beads-tracking/evidence/iter1/fs35-jest.txt | 1 |
| FS-37 | Every file ported or copied from Sunstone carries its Apache-2.0 attribution, and the vendored `.claude/` copies of every `packages/core` file this feature changes are byte-identical to their sources | .trd-state/optional-beads-tracking/evidence/regression-1/regression-fs37.txt | iteration 2 (regression pass 1) |

## Not Met

| ID | Statement | Kind | Tier 1 | Reason | Blocker | Attempts |
|----|-----------|------|--------|--------|---------|----------|
| FS-19 | If per-task close times cannot be given and every task in a phase shares one `closed_at`, the run's readout names that distortion | evidence gap | fail | Exerciser cited no artifact (tier 1 no-artifact). Its reason and regression-fs-beads.txt show the precondition did not arise: per-task closes give distinct closed_at (bd-4 13:32:24.148Z, bd-5 13:32:24.469Z). Evidence gap, not a defect. |  | iter 1: met; iter 2: evidence-missing (no artifact cited) |

## Causes

| Cause | Representative | Members | Status |
|-------|----------------|---------|--------|
| install-cmd-absent-from-command-docs | FS-34 | 1 (FS-34) | closed at iteration 2 |

## Not Verifiable

| ID | Statement | Kind | Reason |
|----|-----------|------|--------|
| FS-18 | Two tasks of the same phase that return at different times have different `closed_at` values in the store, each later than its own bead's `created_at` | not checkable here | Needs real br 0.6.0, not installed here and not listed in verification.md section 4; stub run shows distinct closed_at but cannot prove the real store. |
| FS-36 | With `br` 0.6.0 installed, after a headless `/implement-trd` on the two-phase, four-task fixture TRD, Sunstone's `estimate-actual.js` and `trd-cli` status, run unchanged from a fresh clone at the pinned commit over `br list --all --limit 0 --json`, report the four tasks with their estimates and the correct bead counts; Sunstone's `workstream-status`, run unchanged over the same output, consumes it without error and groups the four task beads under the slug with their statuses | not checkable here | Needs real br 0.6.0 (not installed, not in verification.md section 4), a headless /implement-trd build and a pinned Sunstone clone; none available here. |

## Regression pass

After the loop exited, the criteria whose covered files changed (or whose coverage was unknown) were re-checked against the finished build.

### Round 1 (iteration 2)

Scope: targeted — re-checked 12: covers-changed 11, no-covers 1

| ID | Why re-checked | Changed files |
|----|----------------|---------------|
| FS-16 | covers-changed | .claude/commands/create-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd.md |
| FS-19 | no-covers |  |
| FS-20 | covers-changed | .claude/commands/create-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd.md |
| FS-22 | covers-changed | .claude/commands/create-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd.md |
| FS-24 | covers-changed | .claude/commands/create-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd.md |
| FS-25 | covers-changed | .claude/commands/create-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd.md |
| FS-27 | covers-changed | .claude/commands/create-trd.md, packages/core/commands/create-trd.md |
| FS-28 | covers-changed | .claude/commands/create-trd.md, packages/core/commands/create-trd.md |
| FS-31 | covers-changed | .claude/commands/create-trd.md, packages/core/commands/create-trd.md |
| FS-32 | covers-changed | .claude/commands/create-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd.md |
| FS-33 | covers-changed | .claude/commands/create-trd.md, .claude/commands/implement-trd.md, packages/core/commands/implement-trd.md |
| FS-37 | covers-changed | .claude/commands/create-trd.md, .claude/commands/implement-trd.md, packages/core/commands/create-trd.md, packages/core/commands/implement-trd.md |

Caught: _none._

Not re-walked (covered files unchanged): FS-1, FS-2, FS-3, FS-4, FS-5, FS-6, FS-7, FS-8, FS-9, FS-10, FS-11, FS-12, FS-13, FS-14, FS-15, FS-17, FS-21, FS-23, FS-26, FS-29, FS-30, FS-34, FS-35

Changed files no criterion covers: _none._

Captures the pass could not make (recorded, not retried):

| ID | Statement | Reason |
|----|-----------|--------|
| FS-19 | If per-task close times cannot be given and every task in a phase shares one `closed_at`, the run's readout names that distortion | Exerciser cited no artifact (tier 1 no-artifact). Its reason and regression-fs-beads.txt show the precondition did not arise: per-task closes give distinct closed_at (bd-4 13:32:24.148Z, bd-5 13:32:24.469Z). Evidence gap, not a defect. |

