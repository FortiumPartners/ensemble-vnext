# TRD: Optional beads tracking — mirror a TRD into a beads store the way Sunstone does

**Version**: 1.0.1
**Status**: Draft
**Created**: 2026-12-03
**Last Updated**: 2026-12-03
**Author**: @technical-architect
**Source PRD**: [docs/PRD/optional-beads-tracking.md](../PRD/optional-beads-tracking.md) (v1.0.2, no supersession marker)
**Task ID Prefix**: BEADS

---

## Changelog

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0.1 | 2026-12-03 | `/audit-trd` findings applied. D5, D20 and BEADS-B001's acceptance name the `nullable` option `compareForm` needs for a phase-format story's `shippableState: null`. D13 and §3.4 save `implement.json` before `settle` reads it. D11 extracts the feature-directory rule as `featureDir()` and says what happens when no feature resolves. D15, D16, §3.1 and §3.4 handle a phase GROUP (one gate, several phase beads). D10 takes `--since` from the scaffold's own `startedAt`, so `--no-verify` runs have one. D4 and BEADS-B002 drop this repository's `.claude/settings.json` (item 4 never touched it) and add a template-settings Jest check. D18 and BEADS-B005 cover `/create-trd`'s no-workflow fallback and the vendored agent's generated skills block. D12 states its spawn-timeout budget. D19 and OQ-T5 name the untracked `.beads/` that `/ship-build` will list. The Objectives table states how Must pass was marked. Could Not Verify rewritten. | /audit-trd |
| 1.0.0 | 2026-12-03 | Initial TRD. Planned against `origin/main` at `767c59f7`, which already carries the three prerequisites the PRD lists as "not built" (per-task times #240, phase coverage #241, the Sunstone switch and conformance kit #243) plus the Sunstone quality-gate line (#247). Settles the PRD's CNV-3, CNV-4, CNV-5, CNV-6 and OQ-9 by reading `br` 0.6.0's published source and Sunstone's source at the pinned commit (see Could Not Verify for what was read, not run). | @technical-architect |

---

## Objectives

Every PRD acceptance criterion is stated in full, with its PRD id. Wording is the PRD's except
where a bracketed note says otherwise.

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| AC-F1.1 | `ensemble.beads` is present with the value `false` in both template settings files (`packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`), and an owner's value survives a refresh and a rebase — the same backfill rule roadmap item 4 applies to `ensemble.sunstoneMetrics` beside it. | PRD F1 | |
| AC-F1.2 | The mode's on/off state is read through one place in code, not re-derived per command, the way `artifacts.js` is the only reader of `publishArtifacts`. | PRD F1 | |
| AC-F1.3 | With `ensemble.beads` absent or `false`, no `br` process is spawned by any command or hook. | PRD F1; roadmap item 14 acceptance | yes |
| AC-F1.4 | `ensemble.beads` works independently of `ensemble.sunstoneMetrics`: beads on with Sunstone output off still mirrors. | PRD F1, OQ-6 | |
| AC-F2.1 | Existing beads are listed once (`br list --all --limit 0 --json`), and the title prefix is the only idempotency key: a bead whose prefix already exists is not created again. | PRD F2 | |
| AC-F2.2 | One epic per TRD, type `epic`, titled `[trd:<slug>] Implement TRD: <title>`. | PRD F2 | |
| AC-F2.3 | One bead per phase, type `feature`, titled `[trd:<slug>:phase:<N>] Phase <N>: <name>`. A TRD with no Phase heading (the parser's single implicit phase 1) gets Sunstone's synthesized name, `Phase 1: Implementation`. | PRD F2 | |
| AC-F2.4 | One bead per task row, type `task`, titled `[trd:<slug>:task:<ID>] - [ ] **<ID>**: <description>`, where `<description>` is the task's description text ending in its `(Nh)` estimate — Sunstone's checklist-line form rendered from our task-table row. | PRD F2 | |
| AC-F2.5 | `<slug>` is the TRD filename stem, lowercased, non-alphanumerics replaced by `-`, trimmed. Titles are clamped to 480 code points as Sunstone clamps them, with `Full title: <text>` prefixed to the description of a clamped bead. [Read as task beads only, which is what Sunstone does; see OQ-T1.] | PRD F2 | |
| AC-F2.6 | `blocks` edges, each added with `br dep add <blocked> <blocker> --type blocks`: each phase bead blocks the epic; each task bead blocks its phase bead; each task listed in a task's Dependencies cell blocks that task. An existing edge is not an error. | PRD F2 | |
| AC-F2.7 | Every bead (epic, phases, tasks) carries exactly one label, the TRD slug, added with `br label add` (after creation, not at create time). | PRD F2 | |
| AC-F2.8 | Every bead's description carries Sunstone's `## References` block; the phase description ends `Phase <N> of TRD: <title>. Contains <k> tasks.` | PRD F2 | |
| AC-F2.9 | The scaffold ends with `br sync --flush-only --json`. | PRD F2 | |
| AC-F2.10 | With the mode on, a fixture TRD of two phases and four tasks produces one epic, two phase beads and four task beads with Sunstone's exact titles, types, labels and `blocks` edges; running the scaffold a second time creates nothing new. | PRD F2; roadmap item 14 acceptance | yes |
| AC-F3.1 | When a task's implementer starts, its bead is moved with `br update <id> --status in_progress --json`. | PRD F3 | |
| AC-F3.2 | When the implementer returns successfully, its bead is closed with `br close <id> --json` (no `--reason`), then `br sync --flush-only --json`. | PRD F3 | |
| AC-F3.3 | Two tasks of the same phase that return at different times have different `closed_at` values in the store, each later than its own bead's `created_at`. | PRD F3, R1 | |
| AC-F3.4 | A task that fails is not closed; its bead returns to `open` (`br update <id> --status open`, Sunstone's failure path). | PRD F3 | |
| AC-F3.5 | Tasks move to `in_progress` and `closed` as the build runs. Only the statuses `open`, `in_progress` and `closed` are written. | PRD F3; roadmap item 14 acceptance | |
| AC-F4.1 | After each phase gate, its phase bead gets one comment (`br comments add <phase-id> "<text>" --json`) of the form `Quality gate result: <PASS\|FAIL> \| unit: <X%> \| integration: <Y%> \| strategy: <s>`, with unit and integration taken from the coverage stored on that phase's checkpoint. | PRD F4 | |
| AC-F4.2 | A figure Ensemble does not have — coverage the gate did not report, or a strategy — is left empty in that position, never filled with an imitated value. | PRD F4; owner ruling (session brief) | |
| AC-F4.3 | A phase whose gate passed is closed (`br close <phase-id> --json`) after its comment; a phase whose gate failed keeps its FAIL comment and stays open. | PRD F4 | |
| AC-F4.4 | The epic is closed (`br close <epic-id> --json`, then `br sync --flush-only --json`) when `/implement-trd` closes the feature. | PRD F4, OQ-5 | |
| AC-F4.5 | Each phase bead carries the gate comment after a fixture build. | PRD F4; roadmap item 14 acceptance | |
| AC-F5.1 | With the mode on, every task row that `/create-trd` or `/plan` writes ends its Description cell with `(<N>h)`, `<N>` a number of hours in the form Sunstone's estimate pattern reads (`/\(\s*(?:est(?:imate)?\s*:?\s*)?(\d+(?:\.\d+)?)\s*h\b/i`). The mirror writes the lower-case form `(<N>h)`. | PRD F5 | |
| AC-F5.2 | The estimate reaches the task bead's title through the description text, with no second copy added by the mirror — the title ends in the same `(<N>h)`. | PRD F5 | |
| AC-F5.3 | With the mode off, `/create-trd` and `/plan` write no estimate. | PRD F5; roadmap item 14 acceptance | yes |
| AC-F5.4 | A TRD carrying `(Nh)` suffixes parses exactly as before apart from the suffix appearing in each task's `description`; no existing TRD table changes shape. | PRD F5 | |
| AC-F5.5 | `/create-trd`'s "no timing estimates" rule (`create-trd.md:84`) and checklist line (`:837`), and their vendored copies, are reworded so that, in beads mode, a task row's `(<N>h)` estimate fails neither of them; the execution plan keeps its rule of no timing or duration predictions in both modes, and with the mode off the rule is unchanged. [This TRD also scopes the same rule in the TRD author's agent definition; see D18 and OQ-T6.] | PRD F5 | |
| AC-F6.1 | With the mode on, before the scaffold, the `br` version is checked. If `br` is missing or not 0.6.0, the build stops before any task runs with one clear line naming the install command, `cargo install beads_rust --version 0.6.0 --locked`. | PRD F6, OQ-1; roadmap OWNER-CALL on item 14 | |
| AC-F6.2 | The install command is stated wherever the `ensemble.beads` setting is documented. | PRD F6 | |
| AC-F6.3 | Once the build is under way, a failing `br` call never stops it: the failure is reported (one line in the run's readout ISSUES) and the run goes on. | PRD F6; roadmap item 14 | yes |
| AC-F6.4 | The crate version relied on exists: `beads_rust` 0.6.0 exists, published 2026-09-12, not yanked. [Already met: crates.io probe 2026-12-02, session brief; the crate was downloaded from crates.io again 2026-12-03 for this TRD.] | PRD F6 | |
| AC-F7.1 | Jest tests compare the `br` command plan the mirror generates for a fixture TRD against the shape of Sunstone's scaffold-plan fixture (`cli-plan_scaffold_plan.json`, from Sunstone-Partners/ensemble at commit c9a147fedb5b1ec25a51e6e3b29930bc99f701ac), with no live `br`. The fixture is copied from a fresh read-only clone at the pinned commit, with Sunstone's LICENSE and NOTICE beside it. | PRD F7; roadmap item 14 "How it will be checked" | |
| AC-F7.2 | With `br` 0.6.0 installed, a headless `/implement-trd` on the two-phase, four-task fixture TRD in a fixtures slot, followed by Sunstone's `estimate-actual.js` and `trd-cli` status run unchanged over `br list --all --limit 0 --json`, reports the four tasks with their estimates and the correct bead counts. (Live, deferred until `br` 0.6.0 is installed.) | PRD F7; roadmap item 14 acceptance | |
| AC-F7.3 | Sunstone's consumers are run from a fresh read-only clone at the pinned commit, outside this checkout, never from a modified copy. | PRD F7 | |
| AC-F7.4 | In the same run as AC-F7.2, Sunstone's `workstream-status`, run unchanged over the same `br list --all --limit 0 --json` output, consumes it without error and groups the fixture TRD's four task beads under its slug with their statuses (its ready/blocked split is not checked). (Live, deferred.) | PRD F7 | |
| AC-N1 | Every file ported or copied from Sunstone carries its attribution; LICENSE and NOTICE sit beside copied fixtures. | PRD NFR-1 | |
| AC-N2 | No write, push or PR against Sunstone-Partners/ensemble. | PRD NFR-2 | |
| AC-N3 | Vendored `.claude/` copies are byte-identical to their `packages/core` sources. | PRD NFR-3; constitution.md "Vendored Runtime" | |
| O-OQ3 | Ensemble commits nothing under `.beads/`; checkpoint commits do not stage it. | PRD OQ-3 (the PRD's stated assumption, open to the owner) | |
| O-R1 | Where a task bead cannot be closed at its own task's return, it is closed later and the run's readout names the distortion (that task's `closed_at` is later than its real finish). | PRD R1 fallback (OWNER-CALL 2026-12-02) | |
| O-COV-U | Unit test coverage at or above 60% for the code this feature adds. | constitution.md Quality Gates | |
| O-COV-I | Integration test coverage at or above 50%, where integration tests apply. | constitution.md Quality Gates | |

**How Must pass was marked.** By the rule in `.claude/contracts/trd-authoring.md` (failure
breaks a main flow, loses or corrupts data, or spends wrongly), not by which source line a
criterion comes from. Marked: the two mode-off guarantees (AC-F1.3, AC-F5.3: with the mode off
nothing may change, NG3), the scaffold itself (AC-F2.10: without it there is no store), and
"a `br` failure never stops the build" (AC-F6.3: a mirror must not break the build it mirrors).
Left blank: the lifecycle criteria (AC-F3.1–AC-F3.5, AC-F4.x). If one of them fails, the build
and the store stay intact and a metric is degraded; this is the situation the late-close
fallback (O-R1) and the readout already report. AC-F3.5 shares the roadmap's acceptance line
with the marked criteria, but the source of a criterion does not decide its mark. Its
"only three statuses" half is unit-tested in BEADS-B004.

---

## 1. Overview

### 1.1 Technical Summary

**Start from `origin/main`, not from this branch as it stands.** The branch was cut before
roadmap items 1, 2, 4 and 12 merged. At `origin/main` `767c59f7` they are all present:
`implement-state.markDispatched` and ledger-measured `started_at`/`completed_at` (item 1,
#240); `checkpoints[].coverage {unit, integration, reason}` and `normalizeCoverage` (item 2,
#241); `packages/core/lib/sunstone-mode.js`, `test/fixtures/sunstone/` with LICENSE, NOTICE and
README, the root `NOTICE`, and `test/helpers/sunstone-form.js` (item 4, #243); and
`sunstone-reqs.js` with Sunstone's `deriveSlug` and the `Quality gate result:` line (item 12,
#247). Every path this TRD cites is as it stands at that commit. The first task merges it in.
**Update at audit (v1.0.1):** the merge has already happened. Commit `78af657e` merged
`origin/main` (`767c59f7`) into this branch, and the TRD is committed (`557385a9`). Checked:
`git merge-base --is-ancestor 767c59f7 HEAD` succeeds, the four files BEADS-P001 names exist, and
the four exports it names are functions. BEADS-P001's acceptance therefore already holds; it
stays in the plan as a cheap check.

The mirror is three new pieces and a set of edits to commands that already exist:

- **`packages/core/lib/beads-plan.js`** — pure (no filesystem, no process). Turns the parsed TRD
  into a plan in Sunstone's own `scaffold-plan` shape (`{ok, slug, plan: {label, epic, stories,
  tasks, synthesizedTests, deps, warnings}}`), with Sunstone's title, clamp, References-block and
  summary rules ported and attributed.
- **`packages/core/lib/beads.js`** — the only reader of `ensemble.beads`, the only place `br` is
  spawned, and a CLI whose every verb prints one JSON line and spawns nothing when the mode is
  off. Verbs: `enabled`, `scaffold`, `claim`, `settle`, `phase`, `close-epic`, `failures`.
- **`packages/core/hooks/beads-lifecycle.js`** — a `SubagentStop` hook that closes a task's bead
  the moment that task's implementer returns.

The lifecycle design is driven by two measurements. First, `br` 0.6.0's `close` takes no
timestamp (its arguments are ids, reason, transition comment, force, session, attribution and
policy flags; `src/cli/commands/close.rs` `CloseArgs`), so a close issued after the phase
returns would stamp one `closed_at` on every task (the PRD's R1). The close must happen at each
task's own return, and the only process that runs then is a `SubagentStop` hook. Second, the
task label a hook needs (`task:<ID>`) is not in either hook payload; item 1 found it in the
subagent's sibling `.meta.json`. Measured for this TRD: in 31 of 31 task agents in the
sibling worktrees' ledgers, that file was created 17 to 226 ms **after** the `SubagentStart` row
was written. So a start hook cannot know which task is starting, but a stop hook can. The close
therefore runs in a stop hook (deterministic, metric-bearing), and the claim (`in_progress`,
which no metric times: `br` 0.6.0 has no `started_at`, formats-beads.md §4.1) is the
implementer's own first action, as in Sunstone.

### 1.2 Key Technical Decisions

| ID | Decision | Choice | Serves Objective | Rationale | Alternatives Considered |
|----|----------|--------|------------------|-----------|------------------------|
| D1 | Base | Merge `origin/main` (at or after `767c59f7`) into the feature branch before any other task; build on items 1, 2, 4 and 12 as they are there. Merge, not rebase, so no force-push. | AC-F3.3, AC-F4.1, AC-F1.1, AC-F7.1 | The per-task times, stored coverage, settings backfill pattern, fixture folder, form helper and slug function this feature consumes exist only on `origin/main`. | Rebase the branch (rejected: rewrites pushed history for no gain). Re-implement the prerequisites here (rejected: PRD NG5 forbids it, and they are built). |
| D2 | Module layout | Three files: `beads-plan.js` (pure port, Apache-2.0 header), `beads.js` (setting, `br` runner, CLI, lifecycle), hook `beads-lifecycle.js`. Each mirrored to `.claude/` and symlinked from `packages/full/` the way item 4 placed `sunstone-mode.js`. | AC-F1.2, AC-N1, AC-N3 | The port boundary is where the attribution header goes, and the pure planner is what AC-F7.1 tests without a `br`. | Fold into `sunstone-mode.js` (rejected: that module gates writes under `.ensemble/` on the other switch; AC-F1.4 keeps the switches apart). Port Sunstone's whole `scaffold-planner.js` (rejected: most of it parses Sunstone's checklist TRD shape, which `trd-parser.js` deliberately did not port; the PRD's §8 adapter row rejects porting Sunstone's surface). Revisit if a second tracker is wanted. |
| D3 | The switch | `beadsEnabled(root)` in `beads.js` is true only for a literal `true` at `ensemble.beads` in `<root>/.claude/settings.json` (the `sunstoneEnabled` rule). It never reads `sunstoneMetrics`. Every CLI verb checks it first and prints `{"enabled":false}` without spawning anything when off; the hook exits before any other work when off. | AC-F1.2, AC-F1.3, AC-F1.4 | One reader; a string `"true"` from a hand edit is not permission. The verb-level check is the pattern `sunstone-reqs.js gate` already uses. | Read the setting in each command's prose (rejected by AC-F1.2). Reuse `readSunstoneSetting` with a key argument (rejected: couples the two switches' readers, which AC-F1.4 keeps separate). |
| D4 | Setting default and backfill | `"beads": false` in both template settings files (`packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`); `ensemble.setdefault("beads", False)` in `stamp_ensemble_version()` of `scaffold-project.sh`, beside `sunstoneMetrics`. This repository's own `.claude/settings.json` is not edited: item 4 did not add `sunstoneMetrics` there either, and it is a stamped runtime copy that the next `--refresh` backfills. A Jest template-settings check proves the templates carry the key, because a fresh-scaffold BATS case passes whether or not they do (`stamp_ensemble_version` backfills it). | AC-F1.1 | Item 4's pattern, which already has a BATS case and a template-settings `test.each` (`sunstone-mode.test.js`) to copy. | A separate settings file for beads (rejected: the roadmap names the key `ensemble.beads`). |
| D5 | Plan shape | `beads-plan.js` `buildPlan()` returns Sunstone's `scaffold-plan` JSON: same top-level keys and order, same per-entry keys and order (epic: `titlePrefix, title, type, labels, priority, description, externalRef`; story adds `phaseN` first and `shippableState` last; task: `id, phaseN, titlePrefix, title, type, labels, priority, description, externalRef, isTest, dependsOn`), `priority` 2 (carried, never passed to `br`), `synthesizedTests: []`, deps as `{type, blockerId, blockedId}` with types `story-blocks-epic`, `task-blocks-story`, `task-depends`. A story's `shippableState` is always present and `null`, because ours are phase-format stories (Sunstone `scaffold-planner.js`: `phase.shippableState \|\| null`). The fixture's six stories are all PR-format with string values, so the conformance comparison passes `{nullable: ['plan.stories[].shippableState']}` to `compareForm`; this is the only allowed difference. Without it, `null` reports `type null where fixture has string`, and leaving the key out reports `key order differs` (both run during grounding). | AC-F7.1, AC-F2.2, AC-F2.3, AC-F2.4, AC-F2.6 | Matching the plan's form lets AC-F7.1 compare it with Sunstone's own fixture using item 4's strict form helper, and makes the plan readable by anyone who knows Sunstone's. | A bare argv list (rejected: nothing in Sunstone to compare it with). |
| D6 | Titles | Slug = `deriveSlug(trdPath)` reused from `sunstone-reqs.js` (already Sunstone's rule). Epic text `Implement TRD: <title>`, `<title>` = the first H1's text trimmed (Sunstone `extractTitle`, read at the pinned commit: `# TRD: Foo` gives `Implement TRD: TRD: Foo`). Phase text `Phase <N>: <parser phase name>`; the parser's implicit phase gives `Phase 1: Implementation`. Task text `- [ ] **<ID>**: <parser description, whitespace collapsed>`. Sunstone's `clampTitle` ported verbatim (480 code points, word-boundary cut, `…`); a clamped **task** gets `Full title: <text>\n\n` before its description. | AC-F2.2–AC-F2.5, AC-F5.2 | Reproduces what Sunstone's scaffold would write; the estimate travels in the description text, so it reaches the title once with no extra step. | Strip the `TRD:` label from the H1 (rejected: diverges from Sunstone's rule; no metric reads past the `[trd:<slug>]` prefix, PRD OQ-9). Raw Description cell instead of the parser's `description` (rejected per PRD OQ-10's assumption). |
| D7 | Descriptions | Port Sunstone's `buildReferencesBlock` and `extractSummary`. Epic: References (TRD, PRD) + blank line + summary. Phase: References with `Parent Epic: [trd:<slug>]` + `\n\nPhase <N> of TRD: <title>. Contains <k> tasks.` Task: `## Task: <ID>`, References (TRD, `TRD Task: <trd>#<id lowercased>`, PRD, `PRD ACs:` from the task's Serves ids that begin `AC-`, Parent Epic, Read-first), then `Satisfies: <Serves>`, `Target File: <grounding Touches>`, `Actions:` (empty), `Implementation AC:` with the Acceptance Criteria cell as one `- [ ]` item, `Dependencies: <ids>`. PRD path = the TRD's `**Source PRD**` header when that file exists. `PRD Requirement:` lines are omitted (our Serves ids are not Sunstone `REQ-` ids). | AC-F2.8, AC-F4.2 | Sunstone's section order with our columns mapped in (PRD OQ-12); a field we have nothing for stays empty rather than imitated. | Render only the References block (rejected: loses `Satisfies:`/`Dependencies:` that a reader of the bead expects; no cost). |
| D8 | Scaffold execution | `beads.js scaffold --trd <trd> --state-dir .trd-state/<feature>`: version check (D9); `br init` (no prefix) when `.beads/` is absent, reported; one `br list --all --limit 0 --json`; `br create --title … --type … -d … --json` for each plan entry whose `titlePrefix` is not already a title prefix in the list, in order epic, phases, tasks; one `br dep add <blocked> <blocker> --type blocks --json` per plan edge (a refusal saying the edge exists counts as done); `br label add <id> -l <slug> --json` for each bead lacking the label; catch-up (D16); `br sync --flush-only --json`; write the id map (D11). Dependency tokens that are ranges or name no task in the TRD wire no edge and add one plan warning each. | AC-F2.1, AC-F2.6, AC-F2.7, AC-F2.9, AC-F2.10, AC-F3.5 | The order and argv are Sunstone's (formats-beads.md §1.1–§1.2, §6), confirmed against `br` 0.6.0's argument definitions. `br init` without a prefix derives one from the directory name (`src/cli/commands/init.rs:178-180`), settling PRD CNV-6 by reading. | Create beads lazily at task start (rejected by roadmap OWNER-CALL: estimate-actual measures created-to-closed). Labels at create time (rejected: Sunstone adds them after, AC-F2.7). |
| D9 | Version gate | `br --version` must print `br 0.6.0` (clap's standard `<name> <version>`; `Cargo.toml` `version = "0.6.0"`). Missing binary or any other version: `scaffold` prints `{"enabled":true,"versionError":"<line>"}` and spawns nothing else; `/implement-trd` ends `COMMAND STUCK` with that line before Step 4 dispatches anything. The line: ``beads mode is on but br <is not installed \| is <version>, not 0.6.0>; install it with: cargo install beads_rust --version 0.6.0 --locked``. | AC-F6.1 | The roadmap's one hard stop for item 14 (PRD OQ-1: a preflight before any task, distinct from mid-build failures). | A warning and a build with no mirror (rejected per PRD OQ-1's assumption; revisit if the owner meant "never stop"). |
| D10 | `br` runner and failure reporting | One function spawns `br` with `spawnSync('br', argv, {cwd: root, encoding: 'utf8', timeout})` (array arguments only), never throws, and on a non-zero exit, spawn error or timeout appends one JSON line `{ts, verb, task, argv0, args, exit, error}` (error text truncated) to `.trd-state/<feature>/beads-log.jsonl` and returns the failure. Every verb exits 0. `beads.js failures --since <ISO>` prints `{count, lines}`; `/implement-trd` turns a non-zero count into one ISSUES line naming the log. `<ISO>` is the `startedAt` that this run's `scaffold` printed (the time `scaffold` began). `scaffold` runs at Step 3.1b on every start, `--no-verify` and `--resume` included. `state.run_started_at` is not used, because only Step 3.6 sets it and `--no-verify` skips that step. | AC-F6.3, O-R1 | A mirror failure is information, never a stop (G4). One log is the single source for both the hook (which has no readout) and the command. | Throw and let the command catch (rejected: the hook has no caller to catch). Report through `implement.json` (rejected: hooks writing the state file race the command; the ledger precedent is an append-only side file). |
| D11 | Bead-id map | `.trd-state/<feature>/beads.json` = `{"version":1,"slug","epic","phases":{"<N>":"<id>"},"tasks":{"<ID>":"<id>"}}`, rebuilt from the list plus creates on every scaffold and written atomically (temp file + rename). Read by the hook and the lifecycle verbs. The feature directory is found by the `current.json` rule that `ledgerPath()` applies inline today (basename of `trd`, `.md` stripped, `.`, `..`, `/` and `\` rejected). That rule is extracted into an exported `featureDir(projectRoot)` in `hooks/lib/dispatch-ledger.js`, which returns the directory or `null`; `ledgerPath()` and `run-trace-writer.js` `featureOf()` call it, and `dirname(ledgerPath())` is never used, since in the shared case it gives `.trd-state/` itself. **No resolvable feature** (`current.json` absent or all-null, or naming a directory other than `scaffold`'s `--state-dir`): the mirror is skipped. `scaffold` prints `{"enabled":true,"ok":false,"noFeature":true,"startedAt":…}` and spawns no `br`. The hook and the other verbs exit without spawning. Each appends one line to the shared `.trd-state/_beads-log.jsonl` (the `_dispatch.jsonl` precedent), and `/implement-trd` turns `noFeature` into one ISSUES line ("beads mirror skipped: `.trd-state/current.json` names no feature"). Step 1.3a writes the pointer before Step 3 in a normal run, so this is the degraded case and it is reported. | AC-F3.1, AC-F3.2, AC-F4.1, AC-F4.4 | A stop hook must find a bead id without listing the whole store on every subagent stop. `.trd-state/*` is already ignored and its files travel on the records ref. | `br list` per hook call (rejected: a full-store list per stop). Look the bead up by title with `br search` (rejected: same cost, and title search is not the idempotency key). |
| D12 | Close at the task's own return | `beads-lifecycle.js` on `SubagentStop`: mode off → exit. Read the label with `labelFromMeta(agent_transcript_path)` (moved from `hooks/dispatch-ledger.js` into `hooks/lib/dispatch-ledger.js` and exported, so both hooks share one capped reader). Label `task:<ID>` with an id in the map → `br close <id> --json`, then `br sync --flush-only --json`. Any other label, or none → exit. Always exits 0 and prints `{"continue": true}`. Registered through `hooks.manifest.json` with the 5 s timeout its sibling `SubagentStop` hooks carry. The two spawns share that budget. Each `spawnSync` gets its own timeout, and the two together stay under the manifest's 5 s, so a slow `br` loses its own call rather than the hook being killed in the middle of one. A close lost to `br`'s write lock in a wide wave (TR1; `br`'s default lock wait is unverified, see Could Not Verify) is made late by `settle` (D13) and named in the readout. Close-at-return is the best this design can offer, not a guarantee. | AC-F3.2, AC-F3.3, AC-F3.5 | The stop hook is the one process that runs at each task's own return, and `br close` takes no time argument, so this is the only way to meet AC-F3.3 (resolves PRD R1, CNV-3, CNV-4; the PRD's §8 first reading stands). | `br close` from `/implement-trd` after the phase (rejected: one shared `closed_at`, R1). The implementer closing its own bead (rejected: the metric-bearing call would depend on a model remembering it; item 1's OWNER-CALL takes times from measured hooks). Fold into `dispatch-ledger.js` (rejected: that hook's job is the ledger and it has its own kill switch; one concern per hook keeps both testable). Revisit when `br` accepts an explicit close time. |
| D13 | Failed tasks and missed closes | The stop hook cannot see whether a task succeeded, so it closes every task agent's bead. After Step 4.4's `recordResult` loop and its `cycle_position` writes, in beads mode only, `/implement-trd` first saves `implement.json` (`implement-state.save()`). Step 4.4 has no save of its own today (the first one after it is in Step 5.2), so without this `settle` would read the `in_progress` rows `markDispatched` wrote and reopen every bead the hook had just closed. With the mode off, Step 4.4 is unchanged (NG3). Then `beads.js settle --phase <N>[,<N>…] --state <implement.json>` (every phase of the group, D15) reads each of those phases' tasks' recorded state from the saved file: not `success` → `br update <id> --status open --json` (clears `closed_at`, `src/cli/commands/update.rs:1822-1824`); `success` but bead not closed (a hook that failed, timed out, or found no label) → `br close` now, logged as a late close. | AC-F3.4, O-R1, AC-F6.3 | Branches on the state `recordResult` wrote, as Step 4.4 already requires; the late close is the PRD's R1 fallback, named in the readout. Failed tasks are rare (zero in 279 measured, `process.md`), so the optimistic close is almost always final. | Parse the agent's `last_assistant_message` for its status (rejected: schema-forced workflow returns are not guaranteed to appear there). |
| D14 | Claim by the implementer | In beads mode only, Step 3.5 appends one line to each task's delegation prompt: run `node .claude/lib/beads.js claim --task <ID>` as your first action (`br update <id> --status in_progress --json`). Mode off: no line. | AC-F3.1, AC-F3.5, AC-F1.3 | The implementer is the one process that knows it is starting this task (the start hook cannot, measured above). Sunstone's own agents claim the same way. A skipped claim costs no metric: the bead goes open→closed. | `SubagentStart` hook (rejected: label not knowable at start, 31/31). Claim every task at Step 4.1 dispatch (rejected: `br` refuses to claim a bead with an open blocker, `update.rs:1266-1272`, so same-phase dependants fail, and later waves would read in-progress early). A detached poller from the start hook (rejected: races the stop-side close on short tasks). Revisit when a `SubagentStart` payload carries the label. |
| D15 | Phase gate comment and close | `beads.js phase --phase <N>[,<N>…] --result PASS\|FAIL --coverage '<json>' --strategy <s>`: for each listed phase, one `br comments add <phase-id> "<line>" --json`; on PASS, then `br close <phase-id> --json` for each; one sync at the end. **Phase groups.** `/implement-trd` runs a phase GROUP (Step 4.0, for example `[1,2]`) as one workflow with one gate and one checkpoint. `settle` and `phase` therefore take the group's phase numbers as one comma list, and every phase bead in the group gets the same line from that one gate. Phase beads are closed in ascending order, after their own tasks (a `br` refusal names the blocker and is logged). PASS/FAIL is Ensemble's own gate result: PASS when Step 4.4 proceeds to the Step 5 checkpoint, FAIL when it takes the retry or STUCK branch. Coverage is the checkpoint's stored `coverage` on PASS and the workflow's `gate.coverage` (normalised with `normalizeCoverage`) on FAIL. Strategy is `implement.json`'s `strategy` (Step 1.4 always resolves one, `tdd` by default). The text comes from a `gateLine({passed, coverage, strategy, missing})` function extracted from `sunstone-reqs.js` `qualityGate`; beads passes `missing: ''` so a null figure renders `unit: ` with nothing after it, while `qualityGate` keeps passing `'n/a'` and its output is unchanged. | AC-F4.1, AC-F4.2, AC-F4.3, AC-F4.5 | The PRD says the comment carries "the phase gate's result". One owner for the line's format. PRD OQ-4's fallback for the strategy (left empty) no longer applies: a strategy now exists. | Use `qualityGate`'s own PASS/FAIL (coverage against the constitution floors, Sunstone's rule) (rejected for now: Ensemble's gate does not enforce floors, so a bead could stay open on a phase the build accepted; see OQ-T2; revisit if the owner wants the bead and the checkpoint's `quality_gate` line to agree when both switches are on). |
| D16 | Catch-up at every scaffold | After creates and edges: each task `implement.json` records as `success` whose bead is not `closed` is closed (in dependency order, blockers first, since `br` refuses to close a bead with an open blocker); each phase whose tasks are all `success` and that is covered by a checkpoint, and whose bead is not closed, gets its gate comment from that checkpoint and is closed. A checkpoint covers a phase when it is the earliest checkpoint record whose `timestamp` is later than the latest `completed_at` of that phase's tasks. A record's `phase` number is not used, because one checkpoint stands for a whole phase group (Step 4.0) and the command does not say which phase number a group's record carries. Where a task's `completed_at` is `null` (item 1 leaves it null when the ledger row is missing), that task's `dispatched_at` stands in for it. Runs on every `/implement-trd` start, `--resume` and `--chained` included. | AC-F2.10, AC-F6.3, O-R1 | Makes counts and completion right when the mode is turned on mid-feature (PRD OQ-8, extended from tasks to phases because `getBeadCounts` counts phase beads too), and repairs a close a failed call lost. Those closes are late and are logged as such. | Skip already-complete work (rejected per PRD OQ-8: wrong counts). |
| D17 | Epic close | Step 9, after the held-back close (`/audit-build --close-deferred`) succeeds: `beads.js close-epic` → `br close <epic> --json`, then sync. Not run under `--chained`, and not by `/audit-build` or `/close-feature` on their own. | AC-F4.4 | PRD OQ-5's assumption. | Close from every closer (rejected for now: two more call sites nobody asked for; revisit per OQ-5). |
| D18 | Estimates at authoring time | The rule lives in `.claude/contracts/trd-authoring.md` (the author's only instruction set): when the author's prompt carries `BEADS MODE: on`, end every Master Task List Description cell with ` (<N>h)` — one estimate, last, lower-case `h`, no earlier parenthesised hour figure in the cell; otherwise write none. `workflows/create-trd.js` adds that line only when `args.beads === true`. `/create-trd` and `/plan` (5b) pass `beads` from `node .claude/lib/beads.js enabled`; `/plan`'s 5a light template, which the main agent fills itself, carries the same conditional rule. `create-trd.md`'s `**Fallback.**` paragraph (no workflow available, the stages run directly) gains one sentence: in beads mode, add `BEADS MODE: on` to the author's prompt. Without it, a TRD written by that path would carry no estimates. `create-trd.md:84` and `:837`, and `packages/full/agents-lib/technical-architect.md:162` and `:186`, are scoped to the execution plan, with the beads-mode task-row exception stated. The vendored `.claude/agents/technical-architect.md` is brought in step with `scaffold-project.sh --refresh` (`copy_agents`), never with `cp`. That file carries a generated `ENSEMBLE:SKILLS` block that `cp` would delete, so it equals its source apart from that block and is not byte-identical. | AC-F5.1, AC-F5.3, AC-F5.5, PRD R5 | The author never reads `create-trd.md`, so a rule placed only there would not reach it; the agent definition the author runs as also forbids estimates and would contradict the contract if left alone. | Add estimates after authoring with a script (rejected: the estimate is a judgement, not derivable). An Est column (rejected by PRD §8). |
| D19 | `.beads/` out of commits | In beads mode, Step 5.1's checkpoint stage becomes `git add -A -- . ':(exclude).trd-state' ':(exclude).beads'`. Mode off: unchanged. | O-OQ3, AC-F1.3 | `br init`'s own `.beads/.gitignore` ignores only the database files (`init.rs:236-300`), so without this the checkpoint would commit `issues.jsonl`, contrary to the PRD's OQ-3 assumption. Applying it only in beads mode keeps mode-off behaviour identical (NG3). **Side effect, for the owner to confirm (OQ-T5):** `.beads/` then stays untracked for the life of the feature. `/ship-build`'s readout lists every `git status --porcelain` change outside the state directory as an ISSUES line, so every beads-mode feature will show `?? .beads/` there. | Add `.beads/` to the framework gitignore (rejected: changes every project, including mode-off ones, NG3). |
| D20 | Conformance test | Copy `packages/development/tests/fixtures/implement-trd/cli-plan_scaffold_plan.json` verbatim from a read-only clone at `c9a147fe` to `test/fixtures/sunstone/beads/`, add its capture recipe to `test/fixtures/sunstone/README.md`, and test `buildPlan()`'s output for a two-phase, four-task fixture TRD (`test/fixtures/beads/two-phase-four-task.md`, every task carrying `(Nh)`) against the fixture's `json` (the file is a `{exitCode, json}` wrapper) with `compareForm` from `test/helpers/sunstone-form.js` and the one `nullable` path D5 names, plus Sunstone's `TITLE_RE` on every title. | AC-F7.1, AC-N1, AC-N2 | Reuses item 4's fixture folder, licence files and form helper; the fixture is evidence and is not edited. | Hand-written expected JSON (rejected: tests our reading of Sunstone, not Sunstone). |

### 1.3 Technology Stack

| Layer | Technology | Purpose | Notes |
|-------|------------|---------|-------|
| Library and hook | Node.js 18+ (CommonJS) | `beads-plan.js`, `beads.js`, `beads-lifecycle.js` | stack.md |
| Commands and contract | Markdown prompts | `/implement-trd`, `/create-trd`, `/plan`, the authoring contract, the author agent | constitution.md Principle 3 |
| Tests | Jest ^29.7.0, BATS ^1.9.0 | Unit, prompt-surface and backfill tests | stack.md |
| Bead store | `br` (crate `beads_rust`) 0.6.0 | The store Sunstone's metrics read | Optional; needed only with the mode on. Not listed in stack.md (owner's call, PRD OQ-13) |

### 1.4 Integration Points

| System | Type | Direction | Notes |
|--------|------|-----------|-------|
| `br` 0.6.0 | CLI subprocess, JSON output | Out | Spawned only by `beads.js`, only with the mode on |
| Claude Code `SubagentStop` payload and the subagent's sibling `.meta.json` | Hook input, file read | In | `.meta.json` `description` carries the workflow label (item 1); its format is Claude Code's, not ours |
| `implement.json` | File read | In | Task states, `strategy`, `checkpoints[].coverage` |
| Sunstone consumers (`estimate-actual.js`, `trd-cli`, `workstream-status`) | CLI over `br list` JSON | Read-only, verification only | Run from a fresh clone at `c9a147fe` (AC-F7.3) |

---

## 2. System Architecture

### 2.1 Architecture Overview

The PRD's §1.4 diagram holds. What this TRD adds is where each lifecycle call runs:

```mermaid
sequenceDiagram
    participant IT as /implement-trd
    participant BJ as beads.js
    participant WF as implement-phase workflow
    participant IM as task implementer
    participant HK as beads-lifecycle.js (SubagentStop)
    participant BR as br 0.6.0

    IT->>BJ: scaffold (Step 3.1b)
    BJ->>BR: --version, list, create, dep add, label add, catch-up closes, sync
    BJ-->>IT: {created, failures} or {versionError} -> STUCK
    IT->>WF: Workflow(implement-phase) per phase group
    WF->>IM: task prompt (+ claim line in beads mode)
    IM->>BJ: claim --task ID
    BJ->>BR: update ID --status in_progress
    IM-->>WF: result
    Note over HK: fires as each implementer returns
    HK->>BR: close ID, sync
    WF-->>IT: tasks + gate (+ coverage)
    IT->>BJ: save implement.json, then settle --phase <group> (Step 4.4)
    BJ->>BR: update --status open (failed) / late close (missed)
    IT->>BJ: phase --result PASS|FAIL (Step 4.4 / 5.2)
    BJ->>BR: comments add; close phase on PASS; sync
    IT->>BJ: close-epic (Step 9, after the feature closes)
    BJ->>BR: close epic, sync
```

### 2.2 Component Architecture

#### 2.2.1 `beads-plan.js`
**Responsibility**: TRD → Sunstone-shaped plan, and plan + existing beads → ordered operations.
**Interfaces**: `buildPlan`, `operations`, ported helpers (§3.2).
**Dependencies**: `trd-parser.js` output (passed in), `sunstone-reqs.js` `deriveSlug`.

#### 2.2.2 `beads.js`
**Responsibility**: the switch, the `br` runner, the failure log, the id map, and the CLI.
**Interfaces**: CLI verbs (§3.1); exports for the hook.
**Dependencies**: `beads-plan.js`, `trd-parser.js`, `implement-state.js` (`load`, `normalizeCoverage`), `sunstone-reqs.js` (`gateLine`), `hooks/lib/dispatch-ledger.js` (feature-dir rule).

#### 2.2.3 `beads-lifecycle.js`
**Responsibility**: close a task's bead when its implementer returns.
**Interfaces**: Claude Code `SubagentStop` command hook.
**Dependencies**: `beads.js`, `hooks/lib/dispatch-ledger.js` (`labelFromMeta`, after D12's move).

### 2.3 Data Flow

Nothing flows from the store back into the TRD or `implement.json` (PRD NG1).

### 2.4 State Management

Two new run-record files under `.trd-state/<feature>/`: `beads.json` (D11) and
`beads-log.jsonl` (D10). Both are covered by the existing `.trd-state/*` ignore and travel with
the feature's records-ref write; neither is ever `git add`ed.

---

## 3. Technical Specifications

### 3.1 `beads.js` CLI

**Purpose**: the single entry point commands, prompts and the hook use.

**Interface** (every verb prints exactly one JSON line and exits 0; usage errors exit 2):

```text
beads.js enabled [--root R]
  -> {"enabled": true|false}                                   (also prints "beads: on|off (...)" with --text)
beads.js scaffold --trd <trd> --state-dir <dir> [--root R]
  -> {"enabled":false}
   | {"enabled":true,"versionError":"<one line>","startedAt":"<ISO>"}
   | {"enabled":true,"ok":false,"noFeature":true,"startedAt":"<ISO>"}        (D11)
   | {"enabled":true,"ok":bool,"slug","initialised":bool,"startedAt":"<ISO>",
      "created":{"epic":n,"phases":n,"tasks":n},"lateCloses":[ids],"warnings":[...],"failures":n}
beads.js claim --task <ID> [--root R]                 -> {"enabled",...,"ok"}
beads.js settle --phase <N>[,<N>...] --state <implement.json>  -> {"enabled",...,"reopened":[ids],"lateCloses":[ids],"failures":n}
beads.js phase --phase <N>[,<N>...] --result PASS|FAIL --coverage '<json>' --strategy <s>
                                                      -> {"enabled",...,"line","closed":bool,"failures":n}
beads.js close-epic                                   -> {"enabled",...,"closed":bool,"failures":n}
beads.js failures --since <ISO>                       -> {"enabled",...,"count":n,"log":"<path>"}
```

**Behavior**:
- Mode off: every verb prints `{"enabled":false}` and spawns no process (AC-F1.3).
- `claim`, `settle`, `phase`, `close-epic` and the hook find the id map through
  `featureDir(root)` (D11); a missing map or id is a logged failure, not an error exit. No
  resolvable feature: nothing is spawned and one line goes to `.trd-state/_beads-log.jsonl`.
- `--phase` takes every phase of the group the workflow ran (D15), as one comma list.
- Every `br` call is `--json`; `create` output is a bare issue object whose id is `$.id`.

**Error Handling**:
- `br` missing or wrong version at `scaffold`: `versionError`, nothing else spawned (D9).
- Any other `br` failure: one log line (D10); the verb continues with what it can still do and
  reports `failures`.
- A refusal to close because of an open blocker (for example a deferred task's open bead, OQ-T3)
  is logged with `br`'s own message, which names the blockers.

### 3.2 `beads-plan.js`

**Purpose**: pure translation; testable with no `br`.

**Interface**:

```typescript
buildPlan(input: {
  parsed: ReturnType<typeof parseTrd>,   // trd-parser.js output (tasks, phases, grounding)
  markdown: string,                      // the TRD text, for the H1 title and summary
  trdPath: string,                       // repo-relative, forward slashes
  prdPath: string | null,                // from the TRD's **Source PRD** header, when the file exists
}): { ok: true, slug: string, plan: {
  label: string, epic: Epic, stories: Story[], tasks: Task[],
  synthesizedTests: [], deps: { type: string, blockerId: string, blockedId: string }[],
  warnings: string[] } }

operations(plan, existing: Map<titlePrefix, { id: string, status: string, labels: string[] }>):
  { creates: Entry[], edges: { blockedPrefix: string, blockerPrefix: string }[], labelPrefixes: string[] }

// Ported from Sunstone (Apache-2.0, c9a147fe), attributed in the file header and root NOTICE:
clampTitle(prefix: string, text: string, max = 480): string           // scaffold-planner.js:56-71
buildReferencesBlock(a: RefArgs): string                               // bead-refs.js:58-78
extractTitle(lines: string[]): string                                  // trd-parser.js:249-255
extractSummary(lines: string[]): string                                // trd-parser.js:261-
```

**Behavior**:
- Phases come from `parsed.phases` in ascending order; a null phase name with an implicit
  phase gives `Implementation`; a null name on an explicit heading renders `Phase <N>` with no
  colon (OQ-T8).
- Edges: `story-blocks-epic` per phase; `task-blocks-story` per task; `task-depends` per
  dependency id that names a task in this TRD. Ranges (`A-P001..P004`) and unknown ids add a
  warning and no edge.
- A task description with more than one match of Sunstone's estimate pattern adds a warning
  naming the task (PRD R5).

### 3.3 `beads-lifecycle.js` (hook)

**Purpose**: per-task close at the task's own return (D12).

**Behavior**: mode off → print `{"continue":true}`, exit 0. Otherwise: project root by the
existing `resolveProjectRoot`; label from `labelFromMeta(payload.agent_transcript_path)` (capped
read, `.jsonl` sibling only, never throws); only `task:<ID>`; id from the map; `br close <id>
--json` then `br sync --flush-only --json` through `beads.js`'s runner. Never blocks a session.

**Error Handling**: every failure is a log line (D10). Parallel stops in one wave rely on `br`'s
own write lock (`src/main.rs` `write_lock_timeout`); a hook killed at its manifest timeout loses
its close, which `settle` makes late and reports (D13).

### 3.4 `/implement-trd` integration (prose changes, `packages/core/commands/implement-trd.md`)

| Where | What is added (beads mode only unless stated) |
|---|---|
| New Step 3.1b, after Step 3.1 parses | `node .claude/lib/beads.js scaffold --trd <trd> --state-dir .trd-state/<feature>`. Keep its `startedAt` for the readout (D10). `versionError` → `COMMAND STUCK` with that line as Reason, before Step 3.6 dispatches anything. `noFeature` → one ISSUES line and no further beads call this run (D11). `failures > 0` → carried to the readout. Off → nothing else in this table applies. |
| Step 3.5 (delegation prompt) | One line per task prompt: run `node .claude/lib/beads.js claim --task <ID>` first (D14). |
| Step 4.4, after the `recordResult` loop | First `implement-state.save()` (beads mode only; Step 4.4 has no save today and `settle` reads the file, D13). Then `beads.js settle --phase <group's phases> --state .trd-state/<feature>/implement.json`; on the retry or STUCK branch, `beads.js phase --phase <group's phases> --result FAIL --coverage '<gate.coverage>' --strategy <strategy>`. |
| Step 5.1 | Pathspec gains `':(exclude).beads'` (D19). |
| Step 5.2, after `checkpoint()` and `save()` | `beads.js phase --phase <group's phases> --result PASS --coverage '<stored coverage>' --strategy <strategy>`. |
| Step 9, after the held-back close succeeds | `beads.js close-epic` (not under `--chained`). |
| Readout ISSUES | `beads.js failures --since <scaffold's startedAt>`; a non-zero count is one line: "<n> beads calls failed; the build went on (see `.trd-state/<feature>/beads-log.jsonl`)". Late closes from `scaffold`/`settle` are one line naming the tasks whose `closed_at` is later than their real finish (O-R1). |

### 3.5 Hour estimates at authoring time

**Contract text** (new short section in `trd-authoring.md`, placed with the Master Task List
rules): *"Hour estimates, beads mode only. When your prompt carries `BEADS MODE: on`, end every
task's Description cell with one estimate, ` (<N>h)`: `<N>` hours as a whole or decimal number,
lower-case `h`, last in the cell, and no other parenthesised hour figure earlier in it. Without
that line, write no estimate anywhere. The execution plan never carries timing or duration in
either mode."*

**Workflow**: `create-trd.js` reads `a.beads`; when `=== true` it appends `BEADS MODE: on` to the
author prompt beside the existing `DESIGN SOURCE` splice. Anything else adds nothing.

**Commands**: `/create-trd` resolves `beads` with `node .claude/lib/beads.js enabled` before its
`Workflow` call and passes it; `/plan` does the same for 5b and, for 5a, states the rule beside the
Master Task List of its light-TRD template.

---

## 4. Master Task List

### 4.1 Task ID Convention

`BEADS-<CATEGORY><SEQ>`: `P` plugin/infrastructure, `B` backend (library, hook, command
prose), `T` testing, `D` documentation. No task carries an hour estimate: this repository's
`ensemble.beads` is not on.

### 4.2 Phase 1: Branch up to date

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BEADS-P001 | Merge `origin/main` (at or after `767c59f7`) into `feature/140-optional-beads-tracking` with a merge commit; resolve nothing by dropping this branch's PRD files. | D1 | | None | `git merge-base --is-ancestor 767c59f7 HEAD` succeeds; `packages/core/lib/sunstone-mode.js`, `test/fixtures/sunstone/LICENSE`, `test/helpers/sunstone-form.js` exist; `implement-state.js` exports `markDispatched` and `normalizeCoverage`; `sunstone-reqs.js` exports `deriveSlug` and `qualityGate`; `docs/PRD/optional-beads-tracking.md` and this TRD are still present; `npx jest` shows no failure that `origin/main` does not also show. |

### 4.3 Phase 2: Planner and setting

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BEADS-B001 | Write `packages/core/lib/beads-plan.js` (pure): `buildPlan`, `operations`, and the ported `clampTitle`, `buildReferencesBlock`, `extractTitle`, `extractSummary`, with an Apache-2.0 header naming each Sunstone source file and line range; reuse `deriveSlug` from `sunstone-reqs.js`. Add the fixture TRD `test/fixtures/beads/two-phase-four-task.md` (two phases, four tasks, one dependency inside a phase and one across phases, every Description ending `(Nh)`), copy `cli-plan_scaffold_plan.json` verbatim from a read-only clone at `c9a147fe` to `test/fixtures/sunstone/beads/`, add its recipe to `test/fixtures/sunstone/README.md`, and add `beads-plan.js` to the root `NOTICE`'s list of ported code. Mirror to `.claude/lib/`, symlink from `packages/full/lib/`. | D2, D5, D6, D7, D20, AC-F2.2, AC-F2.3, AC-F2.4, AC-F2.5, AC-F2.6, AC-F2.8, AC-F5.2, AC-F5.4, AC-F7.1, AC-N1, AC-N2, AC-N3 | `jest` | BEADS-P001 | `beads-plan.test.js`: the fixture TRD gives 1 epic, 2 stories, 4 tasks with the exact titles of AC-F2.2–F2.4 (`Implement TRD: <H1 text>`), labels `[slug]`, types `epic`/`feature`/`task`, deps `story-blocks-epic` ×2, `task-blocks-story` ×4 and one `task-depends` per dependency; `compareForm(output, fixture.json, {nullable: ['plan.stories[].shippableState']})` reports no problems, and every story's `shippableState` is `null`; every title matches Sunstone's `TITLE_RE`; each task title ends in the same `(Nh)` as its description, once; a description longer than the clamp gives a 480-code-point title ending `…` and a `Full title: ` description prefix; a TRD with no Phase heading gives `Phase 1: Implementation`; a range dependency and an unknown id each give one warning and no edge; a description with two hour figures gives a warning. A `trd-parser.test.js` case shows a TRD with `(Nh)` suffixes parses to the same tasks, phases and fields as the same TRD without them, apart from `description`. The vendored fixture is byte-identical to the clone's file; `.claude/lib/beads-plan.js` is identical to its source. |
| BEADS-B002 | Add `"beads": false` to `ensemble` in `packages/core/templates/claude-directory/settings.json` and `packages/full/.claude/settings.json` (not this repository's `.claude/settings.json`, D4), and `ensemble.setdefault("beads", False)` beside `sunstoneMetrics` in `stamp_ensemble_version()` of `packages/core/scripts/scaffold-project.sh`. | D4, AC-F1.1 | `jest` | BEADS-P001 | A Jest template-settings check, modelled on the `describe('template settings')` `test.each` in `sunstone-mode.test.js`: both template files carry `ensemble.beads === false`. A BATS case in `scaffold-project.test.sh`, modelled on the `sunstoneMetrics` case: a fresh scaffold stamps `False`; an owner's `True` survives `--refresh`; a removed key comes back as `False`; the existing `sunstoneMetrics` case still passes. |

### 4.4 Phase 3: The `br` executor

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BEADS-B003 | Write `packages/core/lib/beads.js`: `beadsEnabled(root)`; the `br` runner and failure log (D10); the version gate (D9); the id map read/write (D11: extract and export `featureDir(projectRoot)` from `ledgerPath()` in `hooks/lib/dispatch-ledger.js`, make `ledgerPath()` and `run-trace-writer.js` `featureOf()` call it, and handle the no-feature case); and the CLI verbs `enabled`, `scaffold` (D8, including `br init`, label backfill, the D16 catch-up and `startedAt`) and `failures`. Mirror to `.claude/lib/`, symlink from `packages/full/lib/`. | D3, D8, D9, D10, D11, D16, AC-F1.2, AC-F1.3, AC-F1.4, AC-F2.1, AC-F2.6, AC-F2.7, AC-F2.9, AC-F2.10, AC-F6.1, AC-F6.3, AC-N3 | `jest` | BEADS-B001 | `beads.test.js`, with a stub `br` on `PATH` that records each argv and answers from a small in-memory store: mode absent or `false` → every verb prints `{"enabled":false}` and the stub records nothing; `sunstoneMetrics: true` with `beads` absent records nothing, and `beads: true` with `sunstoneMetrics` absent mirrors; `scaffold` on the fixture TRD issues exactly one `list --all --limit 0 --json`, 7 `create`s, the plan's `dep add … --type blocks` calls, 7 `label add <id> -l <slug>` calls and ends with `sync --flush-only --json`; a second `scaffold` issues no `create` and no `label add`; a stub reporting `br 0.7.6`, or no `br` on `PATH`, gives `versionError` containing `cargo install beads_rust --version 0.6.0 --locked` and no other spawn; a stub that fails `create` for one task logs one line to `beads-log.jsonl`, finishes the rest and exits 0; with `implement.json` marking two tasks `success` and phase 1 checkpointed, `scaffold` closes those two task beads before phase 1's bead and comments then closes phase 1; `beads.json` maps every created id; with `current.json` absent or all-null, `scaffold` prints `noFeature`, the stub records nothing and one line lands in `.trd-state/_beads-log.jsonl`; every `scaffold` output carries `startedAt`; `featureDir` has its own case in `dispatch-ledger.test.js` and the existing `ledgerPath` cases pass unchanged; with phases 1 and 2 covered by one checkpoint whose `phase` is 2, the catch-up comments and closes both. `.claude/lib/beads.js` is identical to its source. |

### 4.5 Phase 4: Lifecycle and estimates

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BEADS-B004 | Add the lifecycle verbs `claim`, `settle`, `phase` and `close-epic` to `beads.js` (D13–D15, D17). Extract `gateLine({passed, coverage, strategy, missing})` from `sunstone-reqs.js` `qualityGate` (which keeps passing `'n/a'`). Move `labelFromMeta` from `hooks/dispatch-ledger.js` into `hooks/lib/dispatch-ledger.js`, export it and use it from both hooks. Write `packages/core/hooks/beads-lifecycle.js` (D12), register it in `hooks.manifest.json` on `SubagentStop` with the 5 s timeout of its siblings and a description that states the install command, and run `generate-hooks-artifacts.sh` so the three settings files and both command hook lists pick it up. Add its row to `docs/reference/hooks.md`, with a short `ensemble.beads` section there stating the install command. Split from BEADS-B003 for size: scaffold and lifecycle are separately verifiable. Mirror every file to `.claude/`, symlink new ones from `packages/full/`. | D10, D12, D13, D14, D15, D17, AC-F3.1, AC-F3.2, AC-F3.3, AC-F3.4, AC-F3.5, AC-F4.1, AC-F4.2, AC-F4.3, AC-F4.4, AC-F6.2, AC-F6.3, O-R1, AC-N3 | `jest` | BEADS-B003, BEADS-B002 | Jest, stub `br` as in BEADS-B003, temp project with a scaffolded map: two `SubagentStop` payloads whose `.meta.json` say `task:A` and `task:B`, run at different moments, each produce `close <id> --json` then `sync --flush-only --json` for their own bead only (the cross-seam check from scaffold map to hook); a `gate:verify-app` label, no label, or an unknown task produce no spawn; mode off produces no spawn and `{"continue":true}`; `settle` reopens a task recorded `failed` with `update <id> --status open --json` and late-closes a `success` task the stub shows `open`, reporting it in `lateCloses`; `settle --phase 1,2` and `phase --phase 1,2` act on both phases' beads; `phase --result PASS` with coverage `{unit: 87.5, integration: null}` comments `Quality gate result: PASS \| unit: 87.5% \| integration:  \| strategy: tdd` then closes; `--result FAIL` comments and does not close; `qualityGate`'s existing tests pass unchanged; `close-epic` closes then syncs; no status other than `open`, `in_progress`, `closed` appears in any argv; `dispatch-ledger.test.js` still passes with `labelFromMeta` moved. `npx jest` green; vendored copies identical; `generate-hooks-artifacts.sh --check` (or its equivalent test) reports no drift. |
| BEADS-B005 | Estimates in beads mode only (D18): add the §3.5 section to `packages/core/contracts/trd-authoring.md`; make `packages/core/workflows/create-trd.js` append `BEADS MODE: on` to the author prompt only when `args.beads === true`; in `packages/core/commands/create-trd.md`, resolve and pass `beads` to the `Workflow` call and reword line 84 and the line-837 checklist item so they govern the execution plan and name the beads-mode task-row exception; in `packages/core/commands/plan.md`, pass `beads` to 5b's `Workflow(create-trd)` and add the conditional rule beside 5a's Master Task List template; add the beads-mode sentence to `create-trd.md`'s `**Fallback.**` paragraph; reword `packages/full/agents-lib/technical-architect.md` lines 162 and 186 the same way. Keep `.claude/` copies in step; bring `.claude/agents/technical-architect.md` in step with `scaffold-project.sh --refresh`, not `cp` (D18). | D18, AC-F5.1, AC-F5.3, AC-F5.5, AC-N3 | `jest` | BEADS-B003 | Prompt-surface Jest tests: the contract states the rule and its `BEADS MODE: on` condition; `create-trd.js` run through the workflow test harness with `beads: true` puts `BEADS MODE: on` in the author prompt and with `beads` absent or `false` does not; `create-trd.md` and `plan.md` call `beads.js enabled` and pass `beads`; `create-trd.md`'s two lines and the agent's two lines still forbid timing in the execution plan and no longer forbid a beads-mode task estimate; with the mode off, no text instructs an estimate; the `**Fallback.**` paragraph names `BEADS MODE: on`. The contract, workflow and two command copies are byte-identical to their sources; `.claude/agents/technical-architect.md` equals its source apart from the generated `ENSEMBLE:SKILLS` block (still present), and `agent-validation.test.js` passes. |

### 4.6 Phase 5: Wire into `/implement-trd`

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BEADS-B006 | Edit `packages/core/commands/implement-trd.md` per §3.4: new Step 3.1b (scaffold, `versionError` → STUCK before dispatch, `noFeature` → one ISSUES line, keep `startedAt`), the Step 3.5 claim line, Step 4.4's beads-mode `save()` then `settle` and FAIL comment over the group's phases, Step 5.1 `.beads` exclusion, Step 5.2 PASS comment and close, Step 9 epic close, and the readout's ISSUES lines; state that every one of these is skipped when `beads.js` reports `enabled: false`. Document `beads.json` and `beads-log.jsonl` beside the State File Schema. Keep `.claude/commands/implement-trd.md` in step. | D9, D13, D14, D15, D17, D19, AC-F3.1, AC-F3.4, AC-F4.1, AC-F4.3, AC-F4.4, AC-F6.1, AC-F6.3, O-OQ3, O-R1, AC-N3 | `jest` | BEADS-B004 | A prompt-surface Jest test (`implement-trd-beads-prose.test.js`, modelled on `implement-trd-sunstone-prose.test.js`): Step 3.1b calls `beads.js scaffold` and ends STUCK on `versionError` before Step 3.6; Step 3.5 adds the claim line only in beads mode; Step 4.4 saves `implement.json` before `settle` in beads mode, and `settle` and the FAIL `phase` call name the group's phases; Step 5.1 carries `':(exclude).beads'` only in beads mode; Step 5.2 calls `phase --result PASS` after `save`; Step 9 calls `close-epic` after the held-back close and not under `--chained`; the readout names `beads-log.jsonl` and takes `--since` from the scaffold's `startedAt`; the prose says no `br` call is made with the mode off. Vendored copy identical. |

### 4.7 Phase 6: End-to-end

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| BEADS-T001 | [LIVE] Headless `/plan` in a fixtures slot (verification.md "fixtures"), twice: once with `ensemble.beads: true` and once with it `false`, on the same small change request. Record both written TRDs and the slot settings as evidence under `.trd-state/<feature>/evidence/live/BEADS-T001/` and list them in `live-manifest.jsonl`. Needs no `br`. | AC-F5.1, AC-F5.3 | | BEADS-B005 | With the mode on, every Master Task List Description cell in the written TRD ends with `(<N>h)` matching Sunstone's estimate pattern, once; with it off, no cell carries an hour figure. Both TRDs and the settings used are in the evidence manifest. |
| BEADS-T002 | [LIVE] With `br` 0.6.0 installed: scaffold a fixtures slot, set `ensemble.beads: true`, copy in `test/fixtures/beads/two-phase-four-task.md`, run a headless `/implement-trd` on it, then run it a second time; save `br list --all --limit 0 --json` and `br show` for every bead. From a fresh read-only clone of Sunstone at `c9a147fe` outside this checkout, run `estimate-actual.js --issues-json`, `trd-cli status`, and `trd-cli workstream-status --issues-json` over the saved list, unchanged. Record every output and the clone's commit under `.trd-state/<feature>/evidence/live/BEADS-T002/`. Cannot run on a machine without `br` 0.6.0 and a working Rust toolchain (PRD R3: this machine has neither as of 2026-12-02); defer it until one has them. | AC-F2.10, AC-F3.1, AC-F3.2, AC-F3.3, AC-F3.5, AC-F4.4, AC-F4.5, AC-F7.2, AC-F7.3, AC-F7.4, AC-N2 | | BEADS-B006, BEADS-T001 | The store holds 1 epic, 2 phase beads, 4 task beads with the AC-F2.2–F2.4 titles, slug labels and `blocks` edges, and the second run created none; the two same-phase tasks have different `closed_at`, each after its `created_at`; every phase bead carries the `Quality gate result:` comment and is closed; the epic is closed; `estimate-actual.js` lists the four tasks with their estimates and `withoutEstimate` counts no task; `trd-cli status` reports the bead counts the store holds; `workstream-status` exits 0 and groups the four task beads under the slug; the clone's `git status` is clean after the run. |
| AMEND-001 | [test-gap] No test checks that the .claude/ copies of BEADS-B005's files (create-trd.md, plan.md, trd-authoring.md, create-trd.js) are byte-identical to their packages/core sources, as B005's acceptance requires — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/commands/create-trd-beads-prose.test.js has no equality check; test/integration/tests/runtime-integrity.test.sh:63 lists another TRD's files only; cmp confirmed identical 2026-12-03) | amendment — no objective recorded |  | None | [test-gap] No test checks that the .claude/ copies of BEADS-B005's files (create-trd.md, plan.md, trd-authoring.md, create-trd.js) are byte-identical to their packages/core sources, as B005's acceptance requires no longer holds |

---

## Deferred by design

| Task ID | Why it cannot run now |
|---------|-----------------------|
| BEADS-T002 | [LIVE] needs br 0.6.0 installed and a working Rust toolchain; neither exists on this machine as of 2026-12-02 (PRD R3). Run it on a machine that has them. |

## 5. Execution Plan

### 5.1 Phase Overview

| Phase | Focus | Prerequisites | Parallelizable Sessions |
|-------|-------|---------------|------------------------|
| 1 | Branch up to `origin/main` | None | 1A alone |
| 2 | Planner and setting (each ships its tests) | Phase 1 | 2A, 2B in parallel (no shared file) |
| 3 | `br` executor (ships its tests) | BEADS-B001 | 3A alone |
| 4 | Lifecycle and estimates (each ships its tests) | Phase 3 | 4A, 4B in parallel (no shared file) |
| 5 | `/implement-trd` wiring | BEADS-B004 | 5A alone |
| 6 | `[LIVE]` end-to-end | BEADS-B005 (T001); BEADS-B006 (T002) | T001 can run before Phase 5 finishes; T002 is deferred until `br` 0.6.0 is installed |

Unit tests are in each task's acceptance criteria. The one cross-seam check that no single
library owns (scaffold map → hook → close) sits in BEADS-B004, which owns the hook and depends on
the map's writer. The only end-to-end paths are the two `[LIVE]` tasks.

### 5.2 Session Details

#### Phase 1: Branch up to date

**Session 1A: Merge origin/main**
- Tasks: BEADS-P001
- Agent: @backend-implementer

#### Phase 2: Planner and setting

**Session 2A: Plan builder**
- Tasks: BEADS-B001
- Agent: @backend-implementer
- Can parallelize with: Session 2B

**Session 2B: Setting and backfill**
- Tasks: BEADS-B002
- Agent: @backend-implementer
- Can parallelize with: Session 2A

#### Phase 3: The `br` executor

**Session 3A: beads.js scaffold**
- Tasks: BEADS-B003
- Agent: @backend-implementer

#### Phase 4: Lifecycle and estimates

**Session 4A: Lifecycle verbs and hook**
- Tasks: BEADS-B004
- Agent: @backend-implementer
- Can parallelize with: Session 4B

**Session 4B: Authoring estimates**
- Tasks: BEADS-B005
- Agent: @agent-implementer
- Can parallelize with: Session 4A

#### Phase 5: Wire into /implement-trd

**Session 5A: implement-trd prose**
- Tasks: BEADS-B006
- Agent: @agent-implementer

#### Phase 6: End-to-end

**Session 6A: Live checks**
- Tasks: BEADS-T001, BEADS-T002
- Agent: @verify-app

### 5.3 Parallelization Map

```mermaid
gantt
    title Execution Plan (no time scale - dependency order only)
    dateFormat X
    axisFormat %s

    section Phase 1
    P001 merge origin/main: p1, 0, 1

    section Phase 2
    B001 plan builder: b1, after p1, 1
    B002 setting and backfill: b2, after p1, 1

    section Phase 3
    B003 beads.js scaffold: b3, after b1, 1

    section Phase 4
    B004 lifecycle and hook: b4, after b3 b2, 1
    B005 authoring estimates: b5, after b3, 1

    section Phase 5
    B006 implement-trd wiring: b6, after b4, 1

    section Phase 6
    T001 live plan estimates: t1, after b5, 1
    T002 live br run (deferred): t2, after b6 t1, 1
```

### 5.4 Critical Path

BEADS-P001 → BEADS-B001 → BEADS-B003 → BEADS-B004 → BEADS-B006 → BEADS-T002.

### 5.5 Offload Recommendations

| Task | Recommended Agent | Rationale |
|------|-------------------|-----------|
| BEADS-B005, BEADS-B006 | @agent-implementer | Prompt, contract and command-prose changes |
| BEADS-T001, BEADS-T002 | @verify-app | Headless sessions in fixtures slots and evidence capture |

---

## 6. Quality Requirements

### 6.1 Testing Requirements

| Type | Coverage Target | Source | Scope |
|------|-----------------|--------|-------|
| Unit Tests | 60% | `constitution.md` Quality Gates | `beads-plan.js`, `beads.js`, `beads-lifecycle.js`, the `gateLine` extraction |
| Integration Tests | 50% | `constitution.md` Quality Gates | Where applicable: the stub-`br` cross-seam case in BEADS-B004 and the BATS backfill case |

`verification_level` is `unit-only` (constitution.md); BEADS-T001 and BEADS-T002 are `[LIVE]`
and override it for themselves only.

### 6.2 Code Quality Standards

- Vendored `.claude/` copies byte-identical to their `packages/core` sources (AC-N3).
- Ported code carries the Apache-2.0 header naming its Sunstone source files and the root
  `NOTICE` lists it (AC-N1), following `sunstone-mode.js`.

### 6.3 Security Requirements

- `br` is spawned only with `spawnSync` and an argument array, never a shell string; titles and
  descriptions come from TRD text. Source: CLAUDE.md "Command Injection Prevention".
- The hook reads a path that arrives in a payload; it reads only the `.jsonl` sibling
  `.meta.json`, capped, through the existing `labelFromMeta`. Domain-derived: a hook payload is
  external input to a process that runs on every subagent stop.
- The id map and log paths are derived through `ledgerPath()`'s `current.json` rule, which
  already rejects a `trd` value that could steer a write outside `.trd-state/`. Source:
  CLAUDE.md "Path Traversal Prevention".
- The failure log stores `br`'s error text truncated and never the hook payload's
  `last_assistant_message`. Domain-derived: the same disclosure boundary the dispatch ledger
  draws (`dispatch-ledger.js` `KNOWN`).

---

## 7. Risk Assessment

### 7.1 Risks Imported from PRD

| PRD Risk ID | Risk | Technical Mitigation |
|-------------|------|---------------------|
| R1 | Batched lifecycle calls give every task in a phase the same `closed_at` | Resolved by design: `br` 0.6.0 takes no close time (read), so the close runs in a `SubagentStop` hook at each task's return (D12). Closes that still happen late are named in the readout (D13, O-R1), per the PRD's OWNER-CALL fallback. |
| R2 | The hook cannot tell which task a subagent belongs to | Resolved on `origin/main` by item 1: the stop side reads `task:<ID>` from the subagent's `.meta.json`. The start side still cannot (measured 31/31), which is why the claim is the implementer's (D14). |
| R3 | No working Rust toolchain on this machine | BEADS-T002 is deferred until a machine has `br` 0.6.0; every other task uses a stub `br`. |
| R4 | The scaffold-plan fixture is not in the captured samples | BEADS-B001 copies it verbatim from a read-only clone at the pinned commit into item 4's licensed fixture folder (D20). |
| R5 | An earlier parenthesised hour figure is read instead of the suffix | The contract rule forbids it (D18) and the plan builder warns on a description with two matches (§3.2). |

### 7.2 Technical Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|----|------|------------|--------|------------|
| TR1 | A parallel wave's stop hooks contend for `br`'s write lock; a hook killed at its 5 s manifest timeout loses its close | Medium for wide waves | Medium: that task's `closed_at` comes from `settle`, late | `settle` (D13) closes it right after the phase and the readout names it (O-R1). |
| TR2 | Claude Code stops writing the `.meta.json` sibling, or changes its `description` field | Low | High: every close becomes late | Detected, not silent: `settle` reports every task as a late close; item 1's times degrade to `null` in the same case. |
| TR3 | A deferred-by-design `[LIVE]` task's bead stays open, so `br` refuses to close its phase and the epic | High whenever a TRD defers a task | Low: counts stay truthful; closes are refused and reported | The refusal is logged with `br`'s message naming the blocker; see OQ-T3. |

### 7.3 Contingency Plans

**TR2 Contingency**: if every close in a run is late, the readout says so; the next step is to
re-measure where the label lives in the current Claude Code release and update
`labelFromMeta`, which both item 1 and this feature depend on.

---

## 8. Non-Goals (Scope Boundaries)

The following are explicitly out of scope per the PRD. Implementation agents MUST reject
requests that fall into these categories.

| PRD ID | Non-Goal | Rationale |
|--------|----------|-----------|
| NG1 | Driving the build from beads: beads as the source of truth, scheduling from the store, or running Sunstone's `ensemble-beads-build` / `ensemble-beads-build-wave` skills here | Roadmap fence: beads mirror the TRD; the TRD and `implement.json` stay authoritative |
| NG2 | Hour estimates on TRD tasks outside beads mode | Roadmap fence, owner's words |
| NG3 | Any change to what is written when `ensemble.beads` is off | Roadmap fence |
| NG4 | Modifying, pushing to or opening anything on Sunstone-Partners/ensemble | Roadmap fence; CLAUDE.md "Baseline Reference" |
| NG5 | Building any other sunstone-metrics item | Session brief: item 14 only (items 1, 2, 4 and 12 are consumed as merged, not built) |
| NG6 | Replacing our own records with the store | Roadmap fence |
| NG7 | Any hosted dashboard or metrics service | Roadmap fence |
| NG8 | Installing `br` automatically | Roadmap item 14: check and stop with the install command |
| NG9 | Sunstone's synthesized test beads (`[trd:<slug>:task:<ID>-TEST-S<k>]`) | Not in item 14; `synthesizedTests` is always `[]` |
| NG10 | Sunstone's PR-format story beads | Not in item 14; our TRDs group by Phase |
| NG11 | Sunstone's TRD checkbox sync at epic closure | Not in item 14; our TRDs have no checkbox lines |
| NG12 | The `context-read:` and `blocked:missing-references` comments, epic `req-verified:` tokens, and stale inter-phase edge removal | Not in item 14's lifecycle list; requirement status is item 12's, from our own records |
| NG13 | Propagating a task's changed text to its existing bead, or deleting beads for removed tasks | Sunstone's scaffold does neither |
| NG14 | Setting `br`'s `priority`, `external_ref` or `estimated_minutes` fields | Sunstone sets none of them |
| NG15 | Sunstone's "flag 8h+ tasks for breakdown" rule | Not asked for |
| NG16 | Installing or integrating `bv` (beads_viewer) | Not in item 14 |
| NG17 | Editing the owner-governed rule files (constitution.md, stack.md, verification.md, ship.md, design.md) | Roadmap fence (PRD OQ-13 stays the owner's) |

## Verification Artifacts

None apply — this feature has no screens: no UI design, no screen-to-screen journey (the PRD's
§2.3 journey is a sequence of commands the owner runs, not screens), and nothing that renders
data on a screen. It is a library, a hook and command-prose change verified by Jest, BATS and two
headless `[LIVE]` runs.

## Verification Environment

**Environment**: local (Jest and BATS against the working tree, with a stub `br`); fixtures (BEADS-T001's headless `/plan`, and BEADS-T002's headless `/implement-trd` once `br` 0.6.0 is installed)
**Refresh**: local — nothing; fixtures — `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: a real `br` 0.6.0 store and Sunstone's consumers run over it (AC-F2.10's live half, AC-F3.1–AC-F3.3, AC-F4.4, AC-F4.5, AC-F7.2, AC-F7.4): `br` is not installed on this machine and its Rust toolchain is broken (PRD R3, session brief 2026-12-02)

---

## 9. Task Grounding

### BEADS-P001
- **Touches:** none authored by hand; the merge brings in `origin/main` as git history only, and every other task builds on what it lands.
- **Reuse:** nothing to write. Every export the acceptance names exists at `origin/main` (767c59f7). [read, via `git cat-file -e` / `git show origin/main:...`] `module.exports` of `packages/core/lib/implement-state.js` lists `markDispatched` and `normalizeCoverage`; `module.exports` of `packages/core/lib/sunstone-reqs.js` lists `deriveSlug` and `qualityGate`; `packages/core/lib/sunstone-mode.js`, `test/fixtures/sunstone/LICENSE`, `test/fixtures/sunstone/NOTICE`, `test/helpers/sunstone-form.js` and the root `NOTICE` exist. None of them exists on this branch today [ran `ls`: `packages/core/lib` has 0 sunstone files, `test/` has no `helpers` directory, `NOTICE` absent].
- **Replaces:** nothing is made unreachable. The merge does edit files the later tasks also edit: [read, `git diff --stat HEAD...origin/main`] `.claude/settings.json` (+22), `packages/core/templates/claude-directory/settings.json` and `packages/full/.claude/settings.json` (+25 each), `packages/core/scripts/scaffold-project.sh` (+3) and `scaffold-project.test.sh` (+25). BEADS-B002 must be written against the merged versions, never the branch's current ones.
- **Follow:** D1: a merge commit, not a rebase (D1: a rebase would rewrite pushed history, so no force-push). Give the commit message the attribution trailer the session carries.
- **Careful:** (0) [ran] `git merge-tree --write-tree HEAD origin/main` printed a tree id (0592549e) and no conflict lines; `git log HEAD..origin/main` is 14 commits, merge-base is 9959cb7a, and `git diff --name-status HEAD...origin/main` is 159 added and 41 modified files, none of them a beads file, the PRD or this TRD. So there is nothing to resolve and "do not drop this branch's PRD files" is a guard, not a live conflict. (1) `docs/TRD/optional-beads-tracking.md` is untracked on this branch [ran `git status`]. A merge leaves an untracked file alone, so the "TRD still present" check passes, but the merge commit does not contain it; do not `git clean`, and do not stage it inside this task. (2) This worktree has no `node_modules` [ran `ls -d node_modules`: absent], so the acceptance line `npx jest` needs `npm ci` first. "No failure that `origin/main` also shows" needs a baseline: run the same suites at `origin/main` (a scratch worktree) and diff the failing names; the history of this repo records environment-only failures in a battery run (commit 9e15ef98 "battery green except 6 environment-only failures") [read, `git log`], so an empty failure list is not the expectation. (3) Collides with every task by construction: it is the only task that changes the tree under all of them, which is why BEADS-B001 and BEADS-B002 depend on it and nothing runs beside it.

### BEADS-B001
- **Touches:** `packages/core/lib/beads-plan.js`, `packages/core/lib/beads-plan.test.js`, `test/fixtures/beads/two-phase-four-task.md`, `test/fixtures/sunstone/beads/cli-plan_scaffold_plan.json`, `test/fixtures/sunstone/README.md`, `NOTICE`, `packages/core/lib/trd-parser.test.js`, `.claude/lib/beads-plan.js`, `packages/full/lib/beads-plan.js`. (New: the first four and the last two; edited: the README, `NOTICE`, `trd-parser.test.js`. All of these exist as paths on `origin/main` except the new ones, and none exists on this branch until BEADS-P001 lands.)
- **Reuse:** (a) `deriveSlug(trdPath)` in `packages/core/lib/sunstone-reqs.js` (`function deriveSlug`, ~line 65; exported) wraps `slugify` (exported too): do not write a third slug function. [read] (b) `parseTrd(markdown, {path})` in `packages/core/lib/trd-parser.js` already yields everything the plan needs: `tasks[]` with `id`, `description` (the Description cell with `**`, `~~` and backticks stripped; a trailing `(Nh)` stays in it), `serves`, `dependencies` (ID-shaped tokens, a range such as `A-P001..P004` is ONE token and unknown ids only warn), `acceptance`, `phase` (the field is `phase`, not `phaseN`), `deferred`; `phases` is an object `{N: name|null}`; `grounding[id].touches` is an array of backticked path-like spans only. [read] (c) For the "implicit phase" case reuse the rule already written in `phaseTitle(inputs, name)` in `sunstone-reqs.js` (~line 315): the parser gives `phases[1] = null` both for a TRD with no Phase heading and for an explicit `### Phase 1` with no name, so the only signal is a `parsed.warnings` entry that starts with `No "Phase <n>" heading found` (`NO_PHASE_WARNING`, ~line 45). Neither `phaseTitle` nor the constant is exported; export them from `sunstone-reqs.js` (or copy the one-line test) rather than re-scanning the markdown. [read] (d) `sourcePrdRef(markdown)` in `sunstone-reqs.js` (~line 161, unexported) is the existing reader of the `**Source PRD**:` header that D7 describes; whoever computes `prdPath` (the caller of `buildPlan`, BEADS-B003) should export and reuse it. `loadInputs` is exported but throws when `implement.json` is missing, so it cannot serve `scaffold` on a first run. [read] (e) `compareForm`/`expectSameForm` in `test/helpers/sunstone-form.js` for the conformance test. [read]
- **Replaces:** nothing. This is a new module with no predecessor in this repo. [ran] `grep -rn "beads" packages .claude` at `origin/main` finds only the format notes in `sunstone-reqs.js` comments and `docs/plans/sunstone-metrics/`, no code.
- **Follow:** the header and layout of `packages/core/lib/sunstone-mode.js` (Apache-2.0 block, "Copyright 2026 Sunstone Partners", "reproduces behaviour of these Sunstone files at commit c9a147fe, and they were modified here", one file per line with the function in brackets). Vendoring: `.claude/lib/<name>.js` is a regular byte copy and `packages/full/lib/<name>.js` is a symlink `../../core/lib/<name>.js` (`sunstone-mode.js` is the model; `copy_libs` in `scaffold-project.sh` globs `*.js`, so no list needs editing). The three assertions at the end of `sunstone-mode.test.js` (full copy equals source, `.claude` copy equals source, `readlinkSync` equals `../../core/lib/...`) are the pattern for AC-N3. [read]
- **Careful:** (1) **Fixture shape.** [ran, fetched from the pinned commit via `gh api`, read only] `packages/development/tests/fixtures/implement-trd/cli-plan_scaffold_plan.json` exists at c9a147fe: 976,156 bytes, git blob 1bb54ef5866c9b281937db21db69879066768f42, sha256 44812d77511918b421f7258d23a21c9785da3b4ef25479fb23add53d9085bc4a, pretty (2-space) JSON with a trailing newline. It is a WRAPPER `{"exitCode":0,"json":{ok,slug,plan}}`, not the plan itself. Comparing the plan to it needs the plan wrapped the same way, or both sides reduced to `json` and re-serialised pretty plus `"\n"`. [ran] `compareForm(plan, wrapper)` reports `missing keys [exitCode,json]`. Key orders match D5 exactly: epic `titlePrefix,title,type,labels,priority,description,externalRef`; story `phaseN,...,externalRef,shippableState`; task `id,phaseN,titlePrefix,...,externalRef,isTest,dependsOn`; deps `type,blockerId,blockedId`; plan `label,epic,stories,tasks,synthesizedTests,deps,warnings`. (2) **`shippableState` is `null` for a phase-format story** (`phase.shippableState || null` in Sunstone `scaffold-planner.js` ~line 388; the parser sets it null unless the TRD uses `### PR N`), while all six stories in the fixture are PR-format and carry strings. [ran] `compareForm` on a plan whose stories have `shippableState: null` fails with `type null where fixture has string`, and on a plan that omits the key fails with `key order differs`; passing `{nullable: ['plan.stories[].shippableState']}` makes it ok (the path is `json.plan.stories[].shippableState` if the wrapper is compared). The fixture's story titles use `:pr:N` and `PR N:`; ours use `:phase:N`, which `compareForm` does not look at (it compares types, key order and ISO/duration forms only), so only the null case needs handling. (3) The new file will be picked up by `test/helpers/sunstone-form.test.js`, which walks all of `test/fixtures/sunstone/` for `*.json`/`*.jsonl`, so it is compared against itself and mutated by the "trailing newline removed or added" test with no change needed; keep it OUT of that file's `SKIP` list and out of the README's "Not outputs" list (it is an output of Sunstone code). (4) `TITLE_RE` is not importable: Sunstone `bead-refs.js` declares it (~line 145) but `module.exports` omits it (exports `buildReferencesBlock, parseReferencesBlock, parseTitlePrefix, kindFromTitle, kindFromRefs, splitAnchor, UNRESOLVED_SUFFIX`). Copy the literal `/^\s*\[trd:([^:\]]+)(?::(?:(pr|phase):(\d+)|task:([^\]]+)))?\]/` into the test (attributed), or port `parseTitlePrefix`. (5) Ported symbols to attribute, with the anchor to grep at c9a147fe: `clampTitle` and `MAX_TITLE_CHARS` (`scaffold-planner.js`, ~lines 56-70; Sunstone counts code points with `Array.from`), `epicPrefix`/`storyPrefix`/`taskPrefix` (~lines 146-156), `buildImplTaskDescription` (~lines 196-242, the source of D7's task-description section order), `buildReferencesBlock` with `toPosix`, `READ_FIRST_TEXT` (`bead-refs.js`, ~lines 25-78), `extractTitle` and `extractSummary` (`trd-parser.js`, ~lines 249-283). The line ranges in §3.2 drift by a few lines; name the function in the header. (6) The H1 of our TRDs is followed by `**Version**:` lines, which `extractSummary` does not skip (it skips only `Based on PRD:`, `PRD:`, blockquotes and rules), so an epic summary will read `**Version**: 1.0.0`; harmless to every metric (no consumer reads the body), but the test should not assert prose for it. (7) Parser `Touches` only keeps backticked path-like tokens, so `Target File:` built from `grounding[id].touches` is a list of paths, never prose. (8) Do not import `beads.js` or anything that spawns: the module requires `sunstone-reqs.js` for `deriveSlug`, which pulls in `fs` and `child_process` at load; it is pure when called, but [inferred] BEADS-B003's `beads.js` requires this module and the lifecycle hook requires `beads.js`, so it would load on every subagent stop; keep this module's own top-level free of work. (9) Other tasks that name the same files: none of BEADS-B002 to BEADS-T002 writes `beads-plan.js`, `NOTICE`, the fixtures README or `trd-parser.test.js`; BEADS-B003 reads `beads-plan.js` (so it waits, as declared); BEADS-B004 edits `sunstone-reqs.js`, which this task only reads.

### BEADS-B002
- **Touches:** `packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`, `packages/core/scripts/scaffold-project.sh`, `packages/core/lib/sunstone-mode.test.js` (or a new beads template-settings test beside it), `packages/core/scripts/scaffold-project.test.sh`, `packages/core/scripts/rebase-engine.test.sh`. (The last is not named in the task row; see Careful.)
- **Reuse:** the item-4 pattern for `sunstoneMetrics`, all at `origin/main`: in `stamp_ensemble_version()` of `scaffold-project.sh` the line `ensemble.setdefault("sunstoneMetrics", False)` (~line 1804) with its comment block above it; the BATS case `@test "sunstoneMetrics: scaffold stamps false; an owner's true survives --refresh; an absent key gains false"` in `scaffold-project.test.sh` (~line 3038); the rebase case `@test "sunstoneMetrics: absent before a rebase reads false after; an owner's true survives"` in `rebase-engine.test.sh` (~line 704, uses `_make_target`, `_edit`, `_rebase`, `_sget`); and the `describe('template settings')` `test.each` over the two template files in `packages/core/lib/sunstone-mode.test.js` (~line 26). `--stamp-version` (the rebase path) and `--refresh` and the first scaffold all call the same `stamp_ensemble_version`, so one `setdefault` covers all three. [read]
- **Replaces:** nothing.
- **Follow:** the two template files are byte-identical regular files, not symlinks (same git blob 7cb10a34 at `origin/main`), and `sunstoneMetrics` is the LAST key of their `ensemble` object, so adding `"beads": false` means adding a comma to that line; keep them identical. [read]
- **Careful:** (1) **The repository's own `.claude/settings.json` does not carry `sunstoneMetrics` at `origin/main`** [read: its `ensemble` block has `publishArtifacts`, `openPullRequest: "auto"`, `records`, `version: "4.17.7"`, `refreshed_at`, `rebased_at`, `previous_version` and no `sunstoneMetrics` or `verificationRunLimit`]; item 4 added the key to the two templates and to `scaffold-project.sh` only. So "exactly item 4's pattern" does not cover this file, and AC-F1.1 names only the two templates. It is a stamped runtime copy; a `--refresh` of this repo would add the key anyway. Adding it by hand is harmless but is a third edit nobody asked for in AC-F1.1. [Resolved in v1.0.1: D4 and the task row no longer edit it.] (2) The same three settings files are also rewritten by `packages/core/scripts/generate-hooks-artifacts.sh` (it replaces only the `hooks` key; `SETTINGS_TEMPLATE` lists the template, `.claude/settings.json` and `packages/full/.claude/settings.json`), which BEADS-B004 runs; that file-level overlap is why BEADS-B004 is declared after this task. (3) A fresh-scaffold BATS case passes even if a template lacks the key, because `stamp_ensemble_version` backfills it; so only a Jest `template settings` check proves AC-F1.1's "present with the value false in both template settings files". [Resolved in v1.0.1: the acceptance now has that check.] (4) The merge in BEADS-P001 changes all of these files (+22/+25/+25 lines), so edit after it. (5) No other task writes `scaffold-project.sh`, its test or `rebase-engine.test.sh`.

### BEADS-B003
- **Touches:** `packages/core/lib/beads.js` (new), `packages/core/lib/beads.test.js` (new), `packages/core/hooks/lib/dispatch-ledger.js` and its vendored copy `.claude/hooks/lib/dispatch-ledger.js` (to expose the feature-directory rule, see Careful), `packages/core/hooks/dispatch-ledger.test.js` (a case for whatever is exported), `.claude/lib/beads.js` (copy), `packages/full/lib/beads.js` (symlink to `../../core/lib/beads.js`). All paths as at `origin/main` 767c59f7; none of `beads*.js` exists there or on this branch [read: `git archive 767c59f7`, no `beads` file under `packages/core/lib`].
- **Reuse:**
  - `deriveSlug(trdPath)` in `packages/core/lib/sunstone-reqs.js` (exported; lowercases, `[^a-z0-9]+` to `-`, trims) [read]. Do not re-slugify.
  - `parseTrd(markdown, {path})` in `packages/core/lib/trd-parser.js` returns `{tasks, phases, grounding, deferred, warnings, ...}`; a task is `{id, description, serves, skills, dependencies, acceptance, phase, live}` and `phases` is a plain object `{N: name|null}` [read: `tasks.push({ id, description, ...` in `parseMasterTaskList`]. `scaffold` calls it, then `buildPlan` from B001.
  - `implementState.load(file)` and `implementState.normalizeCoverage(raw)` in `packages/core/lib/implement-state.js` (`module.exports` lists both) [read]. `load` falls back to the records ref on ENOENT; `normalizeCoverage` returns `{unit, integration, reason}` with nulls for a bad figure.
  - `buildGraph(tasks, grounding)` in `packages/core/lib/task-graph.js` returns `waves` (Kahn levels, blockers first) [read: `const waves = []`, "Every task in waves[i] has all blockers in waves[0..i-1]"]. Use it for the D16 "close in dependency order, blockers first" instead of writing a second topological sort. It also adds file-ownership edges, so pass `grounding = {}` to get declared dependencies only.
  - Atomic write: copy the per-writer temp-name form of `save()` in `implement-state.js`: `` `${filePath}.tmp.${process.pid}.${Date.now()}` `` then `renameSync` [read]. That name also matches `TMP_FILE_RE = /\.tmp\.\d+\.\d+$/` in `record-ref.js`, so a leftover temp file is skipped when records are written to the ref [read]. `sunstone-mode.js` `writeAtomic` is NOT reusable: its `gate()` refuses anything outside `<root>/.ensemble/` and checks `sunstoneMetrics` [read].
  - Append-only log line pattern: `appendEvent` in `hooks/lib/dispatch-ledger.js` (one `appendFileSync` per line, under `MAX_LINE_BYTES` 2048 so concurrent O_APPEND writes from parallel hook processes do not interleave, `rotateIfLarge`) [read]. `beads-log.jsonl` is written by many hook processes at once, so keep each line under that bound.
  - Settings read: mirror `readSunstoneSetting` / `sunstoneEnabled` in `sunstone-mode.js` (literal `=== true` only) [read]; do not call it with a key argument (D3).
  - `br` runner: `spawnSync(cmd, args, {...})` with an argument array is the house form (`record-files.js` `run`, `custody.js`) [read]. `record-files.js` `run` has no `timeout` option, so write the runner here rather than reuse it.
  - Lazy cross-tree require, already done twice: `require('../hooks/lib/dispatch-ledger')` inside `implement-state.js` `ledgerTimes` and `run-trace-writer.js` `featureOf` [read].
- **Replaces:** nothing is made unreachable; the verbs are new. One refactor is implied: once the feature-directory rule is extracted from `ledgerPath()`, `ledgerPath` must call the extracted function, and `run-trace-writer.js` `featureOf(root)` (which re-derives the same thing as `path.basename(path.dirname(ledgerPath(root)))` when the base name is `dispatch.jsonl`) can call it too [read]. Delete no tests; add one for the extracted function.
- **Follow:**
  - `packages/core/lib/sunstone-mode.js` bottom (`require.main === module`, `--root`, usage exit 2) and `sunstone-reqs.js` `VERBS` / `main` (one JSON line on stdout, `{enabled:false}` when off, `usageError` exit 2) for CLI shape [read]. Note `sunstone-mode.js enabled` prints text (`sunstoneMetrics: on`), `beads.js enabled` is specified to print JSON; implement-trd.md has no existing caller of `sunstone-mode.js enabled` to copy (only `sunstone-reqs.js gate` at the Step 5 checkpoint, line 1451) [read].
  - Test shape: a stub `br` executable on `PATH` that records argv has no precedent I found in `packages/core` tests [inferred from a grep for `PATH` stubbing, not exhaustive]; `dispatch-ledger.test.js` `makeProject()` is the temp-project fixture to copy [read].
- **Careful:**
  - **The shared rule is not an export yet.** B003 says to share "`ledgerPath()`'s `current.json` rule ... by exporting it there". `ledgerPath` is already exported and returns the dispatch FILE path (`<stateDir>/<feature>/dispatch.jsonl`, or `<stateDir>/_dispatch.jsonl` when `current.json` is absent or its `trd` is unusable); the feature-name rule (basename, strip `.md`, reject `.`, `..`, `/`, `\`) is inline inside it [read: `function ledgerPath`]. Extract it (for example `featureDir(projectRoot)` returning the directory or null), do not call `dirname(ledgerPath())`: in the shared case that gives `.trd-state/` itself.
  - **Two ways to find the feature directory.** `scaffold` receives `--state-dir`, but the CLI spec gives `claim`, `phase`, `close-epic` and the hook no such flag (`settle` has `--state <implement.json>`, which implies its directory). They must find `beads.json` by the `current.json` rule. `implement-trd.md` §1.3a records that three real runs left `current.json` all-null, and `--shipping` skips the write entirely [read: `### 1.3a Write the feature pointer`, `--shipping` bullet]. In that state the ledger writes `_dispatch.jsonl`, the hook finds no map, and every close becomes a late close. Decide and state where `beads.json` goes when no feature is resolvable (log a failure and skip is consistent with AC-F6.3).
  - **Label backfill and `settle` need the store's current state.** D8 adds a label to "each bead lacking the label" and D13/D16 close a bead "not closed"; both assume one `br list --all --limit 0 --json` entry carries `labels` and `status`. The TRD records that call as the idempotency read but never verifies those two fields appear in `br` 0.6.0's list JSON; see the finding. The stub in the test must model whatever the real shape is.
  - D16 catch-up and D13 late closes call `br close` on a bead whose blockers must already be closed; close in `waves` order and, for a phase, only after all its task beads.
  - `ensemble.beads` is read in one place only (AC-F1.2); keep `require('./sunstone-reqs')`, `./trd-parser`, `./implement-state` lazy inside the verbs that need them, so `beads-lifecycle.js` (B004, 5 s timeout, runs on every SubagentStop) pays only for `fs` and `path` when the mode is off.
  - **Collisions with other tasks.** BEADS-B004 edits `packages/core/lib/beads.js`, `packages/core/hooks/lib/dispatch-ledger.js` and their `.claude/` copies, so it serializes after this task (declared edge B004 -> B003, which is real). No other task names these files.
  - Verified, not assumed: `.trd-state/*` is gitignored (`.gitignore`: `.trd-state/*`) and `record-ref.js` `selectFolder` ships everything in a feature folder except `dispatch.jsonl`, `implement.lock`, `findings/` and temp files, so `beads.json` and `beads-log.jsonl` DO ride the records ref [read]. `beads-log.jsonl` has no size cap in the TRD; `dispatch.jsonl` rotates at 1 MB, and `MAX_FILE_BYTES`/`file-count-cap` skips are reported by the ref writer (`skipped`).

### BEADS-B004
- **Touches:** `packages/core/lib/beads.js` (add `claim`, `settle`, `phase`, `close-epic`), `packages/core/lib/beads.test.js`, `packages/core/lib/sunstone-reqs.js` (extract `gateLine`, add to `module.exports`) and `.claude/lib/sunstone-reqs.js`, `packages/core/hooks/lib/dispatch-ledger.js` and `.claude/hooks/lib/dispatch-ledger.js` (add and export `labelFromMeta`), `packages/core/hooks/dispatch-ledger.js` and `.claude/hooks/dispatch-ledger.js` (delete the local `labelFromMeta` and `MAX_META_BYTES`, import from lib), `packages/core/hooks/beads-lifecycle.js` (new, executable, shebang `#!/usr/bin/env node`) with `beads-lifecycle.test.js`, `.claude/hooks/beads-lifecycle.js`, `packages/full/hooks/beads-lifecycle.js` (symlink made by the generator), `packages/core/hooks/hooks.manifest.json`, the three settings files the generator rewrites (`packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`, `.claude/settings.json`), `docs/reference/hooks.md` (§2 table row, a new `ensemble.beads` section, §11 files table rows for `beads.json` and `beads-log.jsonl`), and the files `generate-hooks-artifacts.sh` regenerates beyond those: `packages/core/commands/init-project.md`, `packages/core/commands/rebase-project.md`, `.claude/commands/init-project.md`, `.claude/commands/rebase-project.md`, `packages/full/commands/plugin-only/init-project.md`, `packages/full/commands/plugin-only/rebase-project.md` [read: the generator's `INIT_PROJECT_*`, `REBASE_PROJECT_*`, `PLUGIN_ONLY_DIR` variables], and `packages/core/scripts/rebase-engine.test.sh` (see Careful: two hardcoded counts).
- **Reuse:**
  - `qualityGate` in `sunstone-reqs.js` (`const fmt = (v) => (v === null ? 'n/a' : `${v}%`)` and the `Quality gate result: ${PASS|FAIL} | unit: .. | integration: .. | strategy: ..` template) is the thing `gateLine` is extracted from; keep `qualityGate`'s tests (`sunstone-reqs.test.js`) unchanged [read]. `implementState.normalizeCoverage` is called inside `qualityGate`; `gateLine` takes already-normalised coverage or normalises itself, because the `phase` verb receives raw `--coverage '<json>'`.
  - `labelFromMeta(transcriptPath)` as it stands in `packages/core/hooks/dispatch-ledger.js` (`.jsonl` suffix only, `MAX_META_BYTES = 4096` capped read, `description` sliced to 200, never throws) [read]. Move it verbatim.
  - Hook skeleton: `packages/core/hooks/dispatch-ledger.js` (`emit()` printing `{"continue": true}`, `main(hookData)` exported for tests, stdin loop in `require.main === module`, `resolveProjectRoot` from `./lib/resolve-project-root`) [read]. `usage-telemetry.js` is the precedent for a hook gated by a settings key [read: header of `packages/core/hooks/usage-telemetry.js`, requires `../lib/sunstone-mode`].
  - Hook test harness: `packages/core/hooks/dispatch-ledger.test.js` builds a temp project (`makeProject`), writes `agent-<id>.jsonl` plus `agent-<id>.meta.json`, and calls `hook.main(withRoot({...STOP_ALPHA, agent_transcript_path}, root))` [read: `describe('label from .meta.json')`]. Copy that for the two-payload cross-seam case.
  - Manifest entry shape: the existing `dispatch-ledger.js` / `SubagentStop` entry (`file, event, matcher "", order, timeout 5, registration "command", shippable true, description`) [read]. Existing SubagentStop orders are 1 (`status.js`) and 3 (`dispatch-ledger.js`); use 2 or 4.
  - Task states for `settle`: `state.tasks[ID].status` (`pending|in_progress|success|failed|blocked`) and `.phase`; `state.checkpoints[]` entries `{phase, commit, review, coverage:{unit,integration,reason}, timestamp}`; `state.strategy` [read: `### State File Schema` in `implement-trd.md` and `checkpoint()` in `implement-state.js`]. For a phase with more than one checkpoint record (a retried phase), take the last one.
  - Workflow label: `implement-phase.js` labels task agents `` `task:${id}` `` and the gate agent `gate:verify-app`; `gate.coverage` is always an object (nulls plus `reason` when the gate did not report) [read: `const opts = { label: `task:${id}``, `const gateCoverage`].
- **Replaces:**
  - The local `labelFromMeta` and `MAX_META_BYTES` in `packages/core/hooks/dispatch-ledger.js` (and `.claude/hooks/dispatch-ledger.js`) become dead once the hook imports the lib copy. Delete them; `dispatch-ledger.test.js` exercises the label through `hook.main`, so it keeps working [read].
  - The inline `fmt` and the template string inside `qualityGate` are replaced by a `gateLine` call. Do not leave the template in two places.
- **Follow:** `.claude/rules` conventions for hooks: never block, always exit 0, kill switch read at call time not import time (`isDisabled()` in `dispatch-ledger.js`, comment "A kill switch latched at import is one that cannot be exercised by a test") [read]. The hook's mode-off exit is that same posture.
- **Careful:**
  - **Hook registration changes more than the TRD names.** Adding a hook registration changes the registration counts: `packages/core/scripts/rebase-engine.test.sh` lines 758 and 761 hardcode `plugin: 12 registrations, 1 prompt; merged: 11 registrations, 1 prompt` and `merged: 12 registrations, 0 prompt`, and the generated tables in `init-project.md` and `rebase-project.md` say `11 files, 12 event registrations` (core, `.claude/commands`, `packages/full/commands/plugin-only`, six files) plus `init-project.md:902` `11 hook scripts (12 event registrations)` [read]. The last hook added (usage telemetry, #246, `git show --stat 35e0a420`) changed exactly these files and bumped the `rebase-engine.test.sh` numbers by one. A new hook file also makes the count 12 files / 13 registrations. B004 says "both command hook lists"; it is six files.
  - **Settings files collide with BEADS-B002.** B002 adds `"beads": false` to the same three settings files the generator rewrites here; that is why B004 depends on B002 (a file collision, not something B004 consumes). Run the generator after B002's edit, never before.
  - **Hook cost.** It fires on every SubagentStop in every project that has the hook installed, within the 5 s manifest timeout, and spawns `br close` then `br sync` (two spawns). Give each `spawnSync` a timeout well under 5 s combined, and exit before requiring anything heavy when the mode is off (see B003 Careful on lazy requires).
  - **Parallel start of a later wave.** The claim (`br update --status in_progress`) is refused when a blocker is still open (D14, read in the crate per the TRD). A dependant that starts right after its blocker's SubagentStop races that blocker's hook close; I could not measure that gap. A refused claim is only a logged failure, so correctness holds, but expect `failures` counts in dependent waves [inferred].
  - **Resume and reconcile.** The hook closes every task agent's bead at stop, including a re-dispatch of a task whose bead was already closed (`--resume`, `--reconcile`); whether `br close` on a closed bead is an error or a no-op is unverified here, and an error would count as a failure in the readout [inferred, not run].
  - **Label source.** The ledger hook takes a label from the payload first (`hookData.label || agent_name || name || description`) and only then from `.meta.json`; the new hook reads only the meta file (D12). Probed payloads carry none of those keys [read: header of `lib/dispatch-ledger.js`], so they agree today.
  - `gateLine` defaults: `qualityGate` turns a blank strategy into `tdd` before formatting. If that default moves into `gateLine`, the beads comment will print `strategy: tdd` for an `implement.json` that lacks `strategy`, which AC-F4.2 says should be left empty. Keep the default in `qualityGate` and pass beads' `strategy` through untouched, or state the choice.
  - AC "dispatch-ledger.test.js still passes": the existing tests call `hook.main` and `lib.*`; none imports `labelFromMeta` by name (`grep labelFromMeta` finds only the hook, twice) [ran].
  - Not on this task: `implement-trd.md` edits (BEADS-B006). B004 and B005 share no file [read: compared both Touches sets], so the "parallel sessions 4A/4B" claim holds.

### BEADS-B005
- **Touches:** `packages/core/contracts/trd-authoring.md` and `.claude/contracts/trd-authoring.md` (byte-identical today [ran: `diff`]; `packages/full/contracts` is a symlink to `../core/contracts`, so no third copy), `packages/core/workflows/create-trd.js` and `.claude/workflows/create-trd.js` (`packages/full/workflows` is a symlink [read: `ls -la packages/full`]), `packages/core/workflows/create-trd.test.js`, `packages/core/commands/create-trd.md` and `.claude/commands/create-trd.md` (identical [ran]), `packages/core/commands/plan.md` and `.claude/commands/plan.md` (identical [ran]), `packages/full/agents-lib/technical-architect.md`, the vendored `.claude/agents/technical-architect.md` (NOT identical, see Careful), one new prose test beside `packages/core/commands/create-trd-design-prose.test.js`.
- **Reuse:**
  - The `DESIGN` splice in `create-trd.js` (`const DESIGN = a.design && Array.isArray(...) ? `\nDESIGN SOURCE: ...` : ''`, spliced into `SOURCES`) is the exact pattern for `BEADS MODE: on` ("a design is plain optional input, spliced in only when set: without args.design the prompt is unchanged") [read]. `SOURCES` reaches both the Author and the Ground stage prompts, so a BEADS line placed there also reaches the grounding agents; put it in the author prompt only (the `You are the technical-architect authoring...` template near `label: 'author:technical-architect'`) if grounding must not see it.
  - Test pattern: `create-trd.test.js` already asserts `expect(call(agent, 'author:technical-architect').prompt).not.toContain('DESIGN SOURCE')` (lines near 632 and 637) and uses `runWorkflow`, `makeAgentStub` from `./test-harness`; add the `beads` cases beside them [read].
  - Prose test pattern: `packages/core/commands/create-trd-design-prose.test.js`, `plan-design-prose.test.js` [read: file names; not opened].
  - The contract placement: `trd-authoring.md` has `### Section 5: Master Task List` (line 297) and the template `## 4. Master Task List` (line 302) [read]; the new section sits there. The author reads only this file (`MANDATE` in `create-trd.js`: "Read .claude/contracts/trd-authoring.md first ... Do NOT read .claude/commands/create-trd.md") [read], which is why the rule must live in the contract.
  - `beads.js enabled` (B003) as the single resolver; do not read `ensemble.beads` in prose.
- **Replaces:** nothing is deleted; four unscoped sentences are reworded, none removed: `create-trd.md:84` ("**IMPORTANT**: Execution plans contain NO timing estimates or duration predictions.") [read], `create-trd.md:837` ("- [ ] No timing estimates in execution plan") [read], `technical-architect.md:162` ("Include NO timing estimates - plans show dependency order only") and `:186` ("No timing estimates in execution plan (dependency order only)") [read]. Lines 84, 837 and 186 already say "execution plan"; line 162 does not, and is the one that would contradict the contract in beads mode. `spec-planner.md:150,228` carry the same rule but spec-planner is not referenced by `create-trd.md`, `plan.md` or `create-trd.js` (0 matches each) [ran: `grep -c`], so leaving it is correct (OQ-T6).
- **Follow:** `packages/core/commands/plan.md` Step 5b (`#### Author and ground: Workflow(create-trd)`, args block `prd, trd, feature, design, project, grounding_dir`) and `create-trd.md` `## Execution: the workflow is the orchestrator` (same args block) are the two `Workflow({ name: "create-trd", args: {...} })` call sites; add `beads: true|false` to both with a comment in the style of the `design:` line ("only with --design") [read]. `plan.md` 5a's light-TRD template ends at `## Master Task List` / `## Task Grounding` inside one fenced block [read: lines ~726-760].
- **Careful:**
  - **The vendored agent copy cannot be byte-identical.** `diff packages/full/agents-lib/technical-architect.md .claude/agents/technical-architect.md` shows the vendored file carries an extra generated `ENSEMBLE:SKILLS:BEGIN ... END` block ("generated by scaffold-project.sh; edits are overwritten") [ran]. "Keep `.claude/` copies in step" must be done by re-running the scaffold refresh for that agent (`copy_agents`, `normhash` strips the preload), not by `cp`, which would delete the block. The acceptance line "Vendored copies identical" is true for the contract, workflow and two commands only. `packages/core/agents/agent-validation.test.js` reads `packages/full/agents-lib/*.md` (`AGENTS_DIR`) and must still pass [read].
  - **The no-workflow fallback.** `create-trd.md` has a `**Fallback.**` paragraph (`If the workflow is unavailable, run the stages below directly`) [read]; only `create-trd.js` appends `BEADS MODE: on`. The fallback author prompt would get no beads line unless the command prose says to add it. One sentence in the fallback paragraph covers it.
  - **Other task-row writers.** `/amend` and `/refine-trd` also write Master Task List rows; the PRD's AC-F5.1 names only `/create-trd` and `/plan`, so those rows get no estimate (and `estimate-actual`'s `withoutEstimate` would count them). Out of scope as written; named so the audit does not read it as a miss.
  - `create-trd.js` line ~751 ("This is NOT a timing estimate -- never predict minutes or hours; judge the text, not a clock") belongs to the sizing-stage prompt about splitting long tasks. It forbids that stage from predicting time, which is still right in beads mode; leave it.
  - Collisions: no other task names these files; BEADS-B004 (parallel) touches `.claude/commands/init-project.md` and `rebase-project.md` through the generator, which this task does not touch [read]. BEADS-T001 consumes the output, hence its edge.
  - The mode must be resolved once and passed as a boolean: `args.beads === true` only (D18). `readArgs(args)` in `create-trd.js` accepts a JSON string or an object [read: `const a = readArgs(args)`], so a stringified `"true"` must not enable it.

### BEADS-B006
- **Touches:** `packages/core/commands/implement-trd.md`, `.claude/commands/implement-trd.md`, `packages/core/commands/implement-trd-beads-prose.test.js` (new) — [read] the `.claude/` file is byte-identical to the source today (`cmp` equal) and `packages/full/commands/core` is a directory symlink to `../../core/commands`, so there is no third copy. All anchors below are the text at `origin/main` (`implement-trd.md`, 3123 lines), which BEADS-P001 merges in; this branch's file is 3072 lines until then, so anchor on the headings and quoted literals, not line numbers.
- **Reuse:**
  - [read] The "Sunstone quality gate (only with `ensemble.sunstoneMetrics` on)" paragraph at the top of `### 5.1 Git Checkpoint — product code only` and the "Sunstone completion reports (only with `ensemble.sunstoneMetrics` on, not under `--chained`)" paragraph in `### 9.0 Final push` are the shape to copy: call the lib, read one JSON line, a failed call is "one ISSUES line and never blocks". Do not restate `br` argv in the command; the verbs in `.claude/lib/beads.js` (BEADS-B003/B004) own it.
  - [read] Step 3.5 appends per-task XML elements after the contract's placeholders (`<check_battery>`, `<live_evidence>`, `<discovered>`). The claim line should be one more appended element in that style, not a rewrite of the contract (`packages/core/contracts/task-delegation.md` is not a touched file).
  - [read] `packages/core/commands/implement-trd-sunstone-prose.test.js` is the test to model: it slices the command by heading (`raw.slice(raw.indexOf('### 5.1 Git Checkpoint'), raw.indexOf('### 5.2'))`, `### 5.2 Update State` to `### 5.3`, `### 9.0 Final push` to `**The held-back close.**`), collapses whitespace, and ends with a byte-identity check of the `.claude/` copy.
- **Replaces:** nothing becomes unreachable; this is additive prose. In particular the mode-off line `git add -A -- . ':(exclude).trd-state'` in 5.1 must stay as written for mode off (`records-ref-writers-prose.test.js` asserts its shape, and the sunstone prose test asserts the `git commit -m "chore(phase {N}): checkpoint (...)"` line). [read]
- **Follow:** the two Sunstone paragraphs above for gating and the "report, never STUCK" rule; Step 3.7's `[STATUS: /implement-trd] RETURN → STUCK: <reason>` form for a STUCK reached under `--chained`.
- **Careful:**
  - [read] Existing tests slice this file by heading text, so do not rename or renumber `### 5.1`, `### 5.2`, `### 9.0`, or move `**The held-back close.**`. Put the epic close after the `closed; PR <opened|updated|skipped|failed>: …` branch, outside `audit-first-order.test.js`'s Step 9 slice expectations (`closed; PR`, `stale: the TRD changed since the audit`, `nothing to close`, `STUCK: close refused:`). Run every `implement-trd*.test.js`, `audit-first-order.test.js`, `records-ref-writers-prose.test.js` and `run-limit-reference-docs.test.js` after the edit.
  - [read] Step 4.4 never saves after the `recordResult` loop; the first `implement-state.save()` after it is the one in `### 5.2 Update State`. `beads.js settle --state <implement.json>` reads the file from disk, which at that point still holds the rows `markDispatched` wrote at Step 4.1 (`in_progress`). Read that way, `settle` would reopen every task the hook just closed. The prose must say the `recordResult` results and `cycle_position` are saved before `settle` runs. See finding BEADS-B006 (persist-before-settle).
  - [read] `/implement-trd` batches adjacent phases into one `Workflow`, one gate and one checkpoint (`### 4.0 Dispatch by PHASE GROUP`); `### 4.2` passes `phase: N` and `### 5.2` calls `checkpoint(state, Number(process.argv[2]), …)`. The command text never says which `N` a group's checkpoint carries. `settle --phase <N>`, `phase --phase <N>` and D16's "each phase with a checkpoint" are all single-phase, so a group needs one `settle`/`phase` call per phase bead, with the one checkpoint's coverage, and the prose has to say so. See finding BEADS-B006 (phase groups).
  - [read] "Failures since the run start" has no defined source: `state.run_started_at` is set only in `### 3.6` step 1's mutation, and 3.6 is skipped entirely by `--no-verify`. State where `--since` comes from (for example a timestamp taken at Step 3.1b) in the prose. See finding BEADS-B006 (`--since`).
  - [read] Step 3.1b runs on every start: fresh (no `implement.json` yet; Step 3.6 creates it, so the catch-up has nothing to read), `--resume`, `--reconcile`, and the nested `--reconcile --chained` fix run that `/audit-build` starts (`Step 7.3` and the lock note in 1.5). `--reconcile` reopens tasks in `implement.json` but their beads stay closed; only the claim line reopens them when they are re-dispatched, and the hook recloses. The `--resume --verify` path skips 3.6 through Step 7 but not Step 3.1; say whether 3.1b runs there. A `versionError` STUCK under `--chained` ends with the RETURN line, no banner, and `### 9.1`'s records write still runs first.
  - [read] Retry branch of 4.4 re-dispatches the whole phase through 4.1, including tasks that already succeeded and whose beads are closed. [inferred] the claim line then reopens them and the hook recloses, moving `closed_at` to the retry's finish; each failed attempt also gets its own FAIL comment on the phase bead.
  - [read] D19's `':(exclude).beads'` keeps `.beads/` out of the checkpoint commit, but `.beads/` stays untracked (`br init`'s own ignore covers only the database files, per the TRD). `/ship-build`'s readout lists every `git status --porcelain` change outside the state directory as an ISSUES line, and Step 1.3.3 asks for a clean working directory on the next start. [inferred] both will see `?? .beads/` in every beads-mode feature.
  - [inferred] The claim and the stop hook's close are separate processes. If the workflow returns before the last stop hook finishes, `settle` can see an open bead for a task whose close is in flight and report a false late close. Not established either way; BEADS-T002 would show it.
  - [read] `docs/reference/implement-trd.md` carries step tables (§5.1 "`git add -A`, then `git commit …`", §9 push) that describe the command; it is not in the TRD's file list. Leave it to `/audit-docs` unless the owner wants it edited here.
  - Collisions: no other task in this TRD touches `implement-trd.md`. BEADS-B004 (`docs/reference/hooks.md`, manifest) and BEADS-B005 (`create-trd.md`, `plan.md`) are disjoint, so B006 can share a wave with B005 once its own dependency is met.

### BEADS-T001
- **Touches:** no source file. Writes under `.trd-state/optional-beads-tracking/evidence/live/BEADS-T001/` (the two written TRDs and the two slot `settings.json` copies), a slot at `.trd-state/optional-beads-tracking/evidence/live/work/slot-<n>` (per `verification.md` §1a), and appends to `.trd-state/optional-beads-tracking/evidence/live-manifest.jsonl`. Greenfield: there is nothing to modify. [read]
- **Reuse:**
  - [read] `test/smoke/lib/project.sh` `smoke_scaffold_project <dir>` (runs `scaffold-project.sh --plugin-dir packages/full --force`, then writes minimal `constitution.md` and `stack.md`) and `smoke_claude <prompt> <secs> <project_dir> <session_file>` (the `--setting-sources project` headless call). Do not hand-roll the `claude` invocation.
  - [read] `node .claude/lib/live-evidence.js record --state-dir .trd-state/optional-beads-tracking --task BEADS-T001 --artifact <path> --covers <comma-separated existing source files> --shows "<one line>" --environment fixtures`. It appends to `<stateDir>/evidence/live-manifest.jsonl` (`manifestPath` in `packages/core/lib/live-evidence.js`) and rejects an empty `--covers` or a covered path that does not exist. The TRD's bare "list them in `live-manifest.jsonl`" means this call, not a hand-written line.
  - [inferred] To check "every Description cell ends with `(<N>h)`" use `parseTrd` on each written TRD and Sunstone's estimate pattern as ported in BEADS-B001's `beads-plan.js`, not by eye.
- **Replaces:** none.
- **Follow:** the fixtures-slot recipe in `verification.md` §1a (create with `scaffold-project.sh --plugin-dir packages/full <slot>`, accept the folder-trust prompt once in tmux, `rm -rf` the slot afterwards). [read]
- **Careful:**
  - [read] `/plan` sizes the request first. `trivial` and `small` take `### 5a. Light TRD`, which the main agent fills from the template (`| Task ID | Description | Serves | Dependencies | Acceptance Criteria |`); only `medium` takes 5b's `Workflow(create-trd)`, the path D18 edits `create-trd.js` for. A "small change request" therefore proves the 5a conditional rule and does not exercise `args.beads` reaching the author prompt. See finding BEADS-T001 (path coverage).
  - [read] `/plan` without `--implement` stops after writing the TRD; do not pass `--implement` (it would start a build). `/plan` Step 1.1 can reject an over-large request and Step 3 can route to a PRD, so pick a request that is plainly one small change in code the slot actually contains (a bare scaffold has none).
  - [read] Step 3.5's `<check_battery>` and `task-delegation.md` ("When a check fails") tell an implementer never to start `claude` sessions. This task's deliverable is two headless `claude` sessions. See finding BEADS-T001 (conflicts with the check-battery rule).
  - [read] `ensemble.beads` is set by editing the slot's own `.claude/settings.json`; `beads.js enabled` is the only `br`-free verb `/plan` calls, so the task needs no `br`, as the TRD says.
  - [read] BEADS-T001 and BEADS-T002 both append to the same `live-manifest.jsonl` (see T002's block); name that if they are ever run in one wave.

### BEADS-T002
- **Touches:** no source file. Writes under `.trd-state/optional-beads-tracking/evidence/live/BEADS-T002/` (saved `br list --all --limit 0 --json`, `br show` per bead, each Sunstone consumer's output, the clone's commit and `git status`), a slot under `.trd-state/optional-beads-tracking/evidence/live/work/slot-<n>` holding `docs/TRD/two-phase-four-task.md` copied from `test/fixtures/beads/` (BEADS-B001), and appends to `.trd-state/optional-beads-tracking/evidence/live-manifest.jsonl`. A read-only clone of Sunstone at `c9a147fe` outside this checkout; nothing written to it (AC-N2). Greenfield. [read]
- **Reuse:** the slot and `live-evidence.js record` recipe given for BEADS-T001; the fixture TRD from BEADS-B001 verbatim (do not write a second one); Sunstone's `estimate-actual.js`, `trd-cli` and `workstream-status` unchanged from the fresh clone (AC-F7.3) — [not read] I did not open those files; the TRD's own Could Not Verify says the same.
- **Replaces:** none.
- **Follow:** `verification.md` §1a for the slot lifecycle; §2 for refresh. [read]
- **Careful:**
  - [read] No `## Deferred by design` section exists in the TRD, and `parseDeferred` in `trd-parser.js` reads only that section (`findSection(lines, 'Deferred by design', …)`); `trd-authoring.md` says "Only tasks under `## Deferred by design` are set aside by `/implement-trd`; a `[LIVE]` task is dispatched like any other". Wording in the task row ("defer it until one has them") is not read by anything. Without the section `/implement-trd` dispatches this task on a machine with no `br` and no Rust toolchain. See finding BEADS-T002 (deferral).
  - [read] The feature closes, and Step 9 reaches `close-epic`, only when `audit.return` is `passed, close deferred` and either verification is `satisfied` and fresh or `--no-verify` was set. The fixture has no PRD: Step 3.6 then records `not run: no success definition derivable`, which Step 9 says "close[s] nothing". The row's "the epic is closed" criterion needs `--no-verify` (or a PRD) in the headless run. `--no-verify` also skips the step that sets `state.run_started_at` (see B006). See finding BEADS-T002 (epic close).
  - [read] A second plain `/implement-trd` on a closed feature stops at Step 1.2's closed-feature guard ("`<feature>` was closed on `<date>`", Next: "delete `.trd-state/<feature>/closed.json` to reopen") before Step 3.1b, so "run it a second time" never reaches the scaffold. Either delete `closed.json` between runs (the guard's own stated way out) or call `beads.js scaffold` directly for the idempotency check. See finding BEADS-T002 (second run).
  - [read] `/implement-trd` needs a git repository on a branch that resolves the TRD (Step 1.2 branch-derived rule, or pass the TRD path), and Step 1.3 wants a clean working tree; `.beads/` will be untracked after the first run (see B006). The row names none of this.
  - [read] Hook registration lives in `.claude/settings.json`. `scaffold-project.sh --refresh` copies hook files (`copy_hooks`) but never merges registrations (the settings merge, `plan_settings`, belongs to `--rebase`; `copy_template` for settings runs on a fresh scaffold only). Use a freshly scaffolded slot after BEADS-B004, not a refreshed older one, or every close becomes a late `settle` close and the "different `closed_at`" criterion fails for the wrong reason. `verification.md` §2 names `--refresh` as the fixtures refresh. See finding BEADS-T002 (hook registration).
  - [read] Both [LIVE] tasks hit the Step 3.5 `<check_battery>` rule against starting `claude` sessions; see T001's note.
  - [read] Shares `live-manifest.jsonl` with BEADS-T001; if the T001→T002 edge is dropped (see finding), list that file in both `Touches` so the graph still serializes them.

### AMEND-001

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Open Questions

PRD OQ-1, OQ-2, OQ-5, OQ-6, OQ-7, OQ-10, OQ-11 and OQ-13 are carried with the PRD's own
assumptions. PRD OQ-3, OQ-4, OQ-8 and OQ-9 are settled or changed by D19, D15, D16 and D6. The
questions below are decisions this TRD made that no source settled.

| ID | Question | What I assumed | Why it matters | If I'm wrong |
|----|----------|----------------|----------------|--------------|
| OQ-T1 | AC-F2.5 says `Full title:` goes on "a clamped bead". Sunstone adds it to clamped **task** beads only (`scaffold-planner.js:465`); epic and phase titles are clamped without it. | Sunstone's behaviour: task beads only. | The owner's ruling is that output matches Sunstone's form. | Two more lines in `buildPlan` to prefix epic and phase descriptions too. |
| OQ-T2 | Which PASS/FAIL goes in the gate comment: Ensemble's phase gate result, or item 12's `qualityGate` rule (coverage against the constitution floors)? | Ensemble's gate result (D15), which is what the PRD names. With both switches on, a checkpoint's `quality_gate` line can then say FAIL where the bead says PASS. | Two Sunstone-form outputs could disagree about one phase. | Use `qualityGate`'s `passed`; a phase the build accepted but floors fail would then stay open and block the epic's close. |
| OQ-T3 | Deferred-by-design tasks are task rows. Do they get beads? | Yes (AC-F2.4 says one bead per task row): their open beads keep the counts truthful, but `br` refuses to close their phase and the epic, and each refusal is reported. | Phase and epic beads of a TRD with deferred work never close until that work runs. | Skip deferred tasks in the plan (counts then omit them), or leave out their `task-blocks-story` edge (diverges from Sunstone's edge shape). |
| OQ-T4 | The claim (`in_progress`) is run by the implementer, a model, not by a hook. | Acceptable: no metric times `in_progress` (`br` 0.6.0 has no `started_at`), and a skipped claim leaves the bead open until its close. | AC-F3.1 is met only as reliably as implementers follow the line. | If a later Claude Code release puts the label in the `SubagentStart` payload, move the claim into the hook (D14's revisit condition). |
| OQ-T5 | The PRD's OQ-3 assumed checkpoints do not stage `.beads/`; today they would (`git add -A`, and `br init`'s own ignore file leaves `issues.jsonl` tracked). | Exclude `.beads` from the checkpoint pathspec in beads mode only (D19). | Without it every beads-mode feature PR carries the store's export. With it, `.beads/` stays untracked and `/ship-build`'s readout shows `?? .beads/` as one ISSUES line for every beads-mode feature (`ship-build.md`, "every uncommitted change outside the state directory"). | If the owner wants the export shared, a staging step scoped to the TRD's lines replaces the exclusion. If the owner wants it neither committed nor listed, it can be added to the project's own `.gitignore` when `scaffold` runs `br init`. That edit is not made here, because it changes a file the owner did not ask to change. |
| OQ-T6 | AC-F5.5 names only `create-trd.md`. The TRD author also runs as `technical-architect`, whose definition (`packages/full/agents-lib/technical-architect.md:162,186`) forbids timing estimates. | Scope those two lines the same way (D18). `spec-planner.md` carries the same rule but is not on the `/create-trd` or `/plan` authoring path, so it is left alone. | Left alone, the author gets contradictory instructions in beads mode. | Revert the agent edit; estimates may then be dropped by the author. |
| OQ-T7 | The catch-up (D16) also comments and closes phases already checkpointed, not only tasks (PRD OQ-8 names tasks). | Phases too, because `trd-cli`'s bead counts include phase beads. | Without it, a mid-feature switch-on leaves done phases open. | Tasks only, with phase counts wrong until the next phase gate. |
| OQ-T8 | A `### Phase <N>` heading with no name. | Title `[trd:<slug>:phase:<N>] Phase <N>` with no colon. Sunstone's parser never produces this case (its heading pattern requires a name). | Cosmetic; no metric reads past the prefix. | Render `Phase <N>: ` with an empty name. |
| OQ-T9 | `PRD Requirement:` lines in the References block need Sunstone `REQ-` ids, which our Serves column does not carry. | Omit them; list Serves ids that begin `AC-` under `PRD ACs:` (D7). | Description fidelity only; no metric reads the body. | Map objective ids to PRD anchors if a consumer turns out to need them. |

## Could Not Verify

Rewritten by `/audit-build` (2026-12-03), replacing `/audit-trd`'s v1.0.1 version. All five
verifiers reported and the PRD was supplied, so nothing is here because a verifier failed.
This audit checked the delivered code and its tests against this TRD and the PRD. Every test
that touches `br` runs against the project's own stub (`test/helpers/br-stub.js`), which
models what D8 says `br` 0.6.0 does. So the build is confirmed to do what this TRD says, and
none of the rows below was checked: each needs a real `br` 0.6.0 or Sunstone's consumers,
and this machine has neither (`which br` prints nothing; PRD R3). Most of them are what the
deferred live run, BEADS-T002, exists to settle. Gaps this audit did find are reported in
its readout, not here.

| Claim | Why this audit did not check it | How I'd check it |
|-------|----------------------------------|------------------|
| `br` 0.6.0 behaviours this design leans on were **read** in the crate source (downloaded from crates.io 2026-12-03, `beads_rust-0.6.0.crate`), not run: `close` takes no time argument; `update --status open` on a closed bead clears `closed_at` (`update.rs:1822-1824`); claiming a bead with an open blocker is refused (`update.rs:1266-1272`); closing a bead with an open `blocks` blocker is refused without `--force` (`close.rs:1088-1110`); `--version` prints `br 0.6.0`; `init` with no prefix derives one from the directory name; writers wait on a write lock. The stub encodes these as fact. | Out of scope: `br` is not installed here, and the tests run only the stub. | Run each with `br` 0.6.0 installed (BEADS-T002's machine) |
| That `br dep add` on an edge that already exists is a no-op or a recognisable refusal (formats-beads.md §1.1 says no-op; the stub refuses a repeat; the source path was not read). | Out of scope: no `br` here. | `br dep add` twice on the same pair with `br` 0.6.0 |
| That `br list --all --limit 0 --json` entries carry `labels` and `status`, which D8's label backfill and D13/D16's "not closed" test both read. The stub's own header calls this an assumption nobody has run. | Out of scope: no `br` here. | One `br list` on a store with a labelled, closed bead |
| Whether `br close` on an already-closed bead is a no-op or an error (a `--resume` or retry re-dispatch closes it again, BEADS-B004 grounding). | Out of scope: no `br` here. | `br close` twice on one bead |
| `br`'s default write-lock wait versus the hook's 5 s timeout in a wide parallel wave (TR1). D12 states the spawn budget and the late-close fallback, but the number itself is unknown. | Out of scope: no `br` here, and `config::lock_timeout_from_layer` was not read. | Read `config::lock_timeout_from_layer`'s default, or time parallel closes with `br` installed |
| The `.meta.json` is created after the `SubagentStart` hook row in every case: measured 31 of 31 (17 to 226 ms later) in the sibling worktrees' ledgers on 2026-12-03; whether Claude Code writes it only after the start hook returns was not established. The lifecycle hook's tests feed it hand-made payloads and `.meta.json` files. | Out of scope: needs instrumentation of a live session. | Instrument a `SubagentStart` hook that polls for the file and logs when it appears |
| Whether `settle` can see a task's bead still open while its stop-hook close is in flight (the workflow returning before the last hook finishes), which would report a false late close. | Out of scope: live timing, not reachable without `br` and a headless build. | BEADS-T002's run, comparing `lateCloses` with the hook's log lines |
| Sunstone source read at `c9a147fe` (shallow, read-only fetch into a scratch directory): `extractTitle`, `extractSummary`, `clampTitle`, `buildReferencesBlock`, the `Full title:` rule and the scaffold-plan fixture's key order. Not read: `estimate-actual.js`, `trd-cli.js` counts and status, `workstream-status.js`, so the PRD's CNV-1 (for those files), CNV-2 (consumers accept ids not prefixed `TRD-`) and CNV-8 (`workstream-status` reads `br list` output) remain open. | Out of scope: this audit did not fetch Sunstone or run its consumers. | BEADS-T002 runs those consumers over a real store |
| CNV-7 from the PRD: `cargo install beads_rust --version 0.6.0 --locked` succeeds on a working toolchain. | Out of scope: this machine's Rust toolchain is broken (PRD R3). | Run it on a machine with a working Rust toolchain |
