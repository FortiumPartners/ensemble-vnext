# PRD: Optional beads tracking — mirror a TRD into a beads store the way Sunstone does

**Version**: 1.0.2
**Status**: Draft
**Created**: 2026-12-02
**Last Updated**: 2026-12-02
**Author**: @product-manager
**Stakeholders**: the owner (Ensemble maintainer); Forge, as the owner's delegate for routine engineering choices
**Issue**: #140 — roadmap item 14 of the sunstone-metrics plan
**Source**: `docs/plans/sunstone-metrics/roadmap.md` § "14. Optional beads tracking" (verbatim source); design note `docs/plans/sunstone-metrics/formats/formats-beads.md`; session brief `docs/PRD/optional-beads-tracking.brief.md`

---

## Changelog

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0.2 | 2026-12-02 | Two audit questions settled as OWNER-CALLs (taken by Forge in the owner's absence; not yet reviewed by the owner). (1) The R1 contingency's "stop and ask the owner before shipping" step is removed: no source asks for it. If `br` cannot record a separate close time per task, the build ships and each run's readout names the shared-`closed_at` distortion. (2) OQ-13 (list `br` and the Rust toolchain in stack.md) stays open for the owner, with the recommendation to list it; no owner-governed rule file is edited. | Forge (OWNER-CALL) |
| 1.0.1 | 2026-12-02 | `/audit-prd` findings applied. AC-F5.1 now quotes the estimate pattern with its case-insensitive flag. NG12's rationale is corrected: `trd-cli req-status` does read `req-verified:` tokens. The R1 contingency's stop is marked as needing owner confirmation. The §8 lifecycle row says it resolves an ambiguity in the source. AC-F7.4 is added (workstream-status, live, deferred), as is AC-F5.5 (scoping `/create-trd`'s "no timing estimates" rule). F6 gets a stack note, and OQ-13 and CNV-8 are added. Could Not Verify is rewritten. | /audit-prd |
| 1.0.0 | 2026-12-02 | Initial PRD. Settles the open choice the roadmap left to it: the hour estimate is an `(Nh)` suffix at the end of a task's Description cell, not an Est column (§8). | @product-manager |

---

## 1. Product Summary

### 1.1 Problem Statement

The owner has ruled that reporting alignment with Sunstone is critical (roadmap source spec:
*"I would like to allow for beads tracking as an option ... reporting alignment with sunstone is
going to be critical moving forward"*, owner ruling 3, 2026-12-02). Sunstone tracks a TRD's work
as **beads**: issues in a local store managed by the `br` command-line tool (the `beads_rust`
crate). Sunstone's bead metrics — its estimate-versus-actual figures, its per-TRD bead counts and
completion percentage, and its workstream status — read that store. Ensemble writes no beads, so
none of those metrics can be produced for work Ensemble builds.

Two things stand between Ensemble and that store:

- **Our TRD tasks are table rows, not the checklist lines Sunstone parses.** Ensemble's parser
  reads the Master Task List as tables keyed on their header row
  (`packages/core/lib/trd-parser.js:20-23` `TABLE_ROW_RE`, `:244-257` `mapTaskColumns`), and its
  header comment records that Sunstone's checklist task shape was deliberately not ported
  (`trd-parser.js:9-12`). A mirror therefore has to render Sunstone's line form itself.
- **Our TRD tasks carry no hour estimate.** Sunstone's estimate-actual reads an `(Nh)` figure
  from each bead's title (formats-beads.md §4.1, §5). Without one, every task lands in Sunstone's
  `withoutEstimate` count.

### 1.2 Proposed Solution

An optional mode, switched by its own setting `ensemble.beads` (default `false`), that:

1. At the start of an `/implement-trd` build, creates the TRD's whole bead set up front — one
   epic, one bead per phase, one bead per task — with Sunstone's exact titles, types, labels and
   `blocks` edges, using `br` 0.6.0 directly. A second run creates nothing new.
2. As the build runs, moves each task bead to `in_progress` when its implementer starts and
   closes it when the implementer returns; comments each phase bead with the phase gate's result
   in Sunstone's form; closes each phase bead, then the epic.
3. Inside this mode only, makes `/create-trd` and `/plan` write an hour estimate on every task, as
   an `(Nh)` suffix on the task's description, so Sunstone's estimate-actual counts it.

The TRD and `implement.json` stay authoritative. **The beads are a mirror; they never drive the
build.**

### 1.3 Value Proposition

Sunstone's own bead consumers — `lib/estimate-actual.js`, `trd-cli` bead counts and status, and
`workstream-status` — run **unchanged** over a store Ensemble wrote, so Ensemble work appears on
the shared dashboard beside Sunstone work with comparable numbers. With the mode off, nothing about
Ensemble changes.

### 1.4 Solution Architecture

```mermaid
graph LR
    subgraph "Ensemble (authoritative)"
        TRD["docs/TRD/&lt;slug&gt;.md<br/>task table rows<br/>(Nh) suffix only in beads mode"]
        IJ["implement.json<br/>per-task started_at / completed_at<br/>checkpoint coverage"]
        IT["/implement-trd"]
    end
    subgraph "Mirror (only when ensemble.beads = true)"
        SC["Scaffold at build start<br/>br list, br create, br dep add,<br/>br label add, br sync"]
        LC["Lifecycle during build<br/>br update in_progress, br close,<br/>gate comment on phase bead"]
    end
    subgraph "br 0.6.0 store (.beads/)"
        ST[(beads)]
    end
    subgraph "Sunstone consumers, run unchanged"
        EA[estimate-actual.js]
        BC[trd-cli bead counts / status]
        WS[workstream-status]
    end
    TRD --> IT
    IT --> SC
    IT --> LC
    IJ --> LC
    SC --> ST
    LC --> ST
    ST -->|br list --all --limit 0 --json| EA
    ST -->|br list| BC
    ST -->|br list| WS
```

Nothing flows from the store back into the TRD or `implement.json`.

### 1.5 What this builds on (prerequisites, built separately)

Per the session brief, this PRD covers roadmap item 14 only. It depends on three other items of
the same plan, which are built separately and are **referenced, never built here**:

| Prerequisite (roadmap item) | What item 14 reads from it | State in this checkout (2026-12-02) |
|---|---|---|
| Sunstone mode switch and conformance kit (item 4) | the settings backfill pattern beside `ensemble.sunstoneMetrics`, `test/fixtures/sunstone/`, the form-comparison helper, the Apache-2.0 notice | **not built**: `packages/core/lib/sunstone-mode.js` and `test/fixtures/sunstone/` do not exist; the template `ensemble` block (`packages/core/templates/claude-directory/settings.json`) has no `sunstoneMetrics` key |
| Per-task start and end times (item 1) | when each task's implementer starts and returns | **not built**: `implement-state.js` stamps only `completed_at` (`packages/core/lib/implement-state.js:353`), in `recordResult`, after the whole phase returns |
| Phase coverage in the checkpoint (item 2) | the unit and integration coverage for the gate comment | **not built**: no `coverage` field in `implement-state.js` |

---

## 2. User Analysis

### 2.1 Target Users

| User Type | Description | Primary Need |
|-----------|-------------|--------------|
| The owner | Runs Ensemble builds and reports on them alongside Sunstone work | Ensemble's work on the shared dashboard with numbers comparable to Sunstone's |
| Sunstone's metric consumers | `estimate-actual.js`, `trd-cli` status and bead counts, `workstream-status`, read from Sunstone-Partners/ensemble at the pinned commit | A store whose titles, types, labels, edges, statuses and timestamps are what Sunstone's own scaffold would have written |
| A project that does not use beads | Every Ensemble project by default | No change at all: no `br` call, no estimates in its TRDs |

### 2.2 User Personas

**Persona: the owner**
- **Role**: maintainer of Ensemble; reports progress jointly with the Sunstone fork
- **Goals**: turn the mode on, run an ordinary `/implement-trd`, and have Sunstone's bead metrics
  work on the result without editing either framework's consumers
- **Pain Points**: today Ensemble work is invisible to Sunstone's bead metrics
- **Technical Proficiency**: High

### 2.3 User Journey

```mermaid
journey
    title Owner: an Ensemble build reported through Sunstone's bead metrics
    section Set up (once)
      Install br 0.6.0 with the stated cargo command: 3: Owner
      Set ensemble.beads to true: 5: Owner
    section Plan
      /create-trd or /plan writes (Nh) on every task: 4: Owner
    section Build
      /implement-trd creates the epic, phase and task beads up front: 4: Owner
      Tasks move to in_progress and closed as they run: 5: Owner
      Each phase bead gets the gate comment, then closes: 5: Owner
    section Report
      Run Sunstone's estimate-actual and trd-cli over br list: 5: Owner
```

---

## 3. Goals and Non-Goals

### 3.1 Goals

| ID | Goal | Success Metric | Priority |
|----|------|----------------|----------|
| G1 | Sunstone's bead metrics run unchanged on a store Ensemble wrote | Sunstone's `estimate-actual.js` and `trd-cli` bead counts, run unchanged from the pinned commit over `br list --all --limit 0 --json`, report a fixture TRD's four tasks with their estimates and the correct counts (AC-F7.2); `workstream-status`, run unchanged over the same output, consumes it and groups the four tasks (AC-F7.4) | P0 |
| G2 | The mode is optional and off by default; off means no change | With `ensemble.beads` absent or `false`, no `br` call is made and no TRD carries an estimate (AC-F1.3, AC-F5.3) | P0 |
| G3 | Hour estimates exist only inside beads mode | `/create-trd` and `/plan` add an `(Nh)` estimate to every task only when the mode is on (AC-F5.1, AC-F5.3) | P0 |
| G4 | The mirror never costs a build | A failing `br` call during a build is reported and the build goes on (AC-F6.3) | P0 |

### 3.2 Non-Goals (Explicit Scope Exclusions)

| ID | Non-Goal | Rationale |
|----|----------|-----------|
| NG1 | Driving the build from beads: beads as the source of truth, scheduling from the store, or running Sunstone's `ensemble-beads-build` / `ensemble-beads-build-wave` skills here | Roadmap fence: "beads is a mirror of the TRD; the TRD and implement.json stay authoritative" |
| NG2 | Hour estimates on TRD tasks outside beads mode | Roadmap fence, owner's words: "Include adding hour estimates to TRD tasks only as part of this option" |
| NG3 | Any change to what is written when `ensemble.beads` is off | Roadmap fence: both modes are off by default |
| NG4 | Modifying, pushing to or opening anything on Sunstone-Partners/ensemble | Roadmap fence and CLAUDE.md "Baseline Reference": read-only reference |
| NG5 | Building any other sunstone-metrics item (the mode switch and conformance kit, per-task times, phase coverage, telemetry, lifecycle events, traces, agent stats, review runs, cohorts, requirement figures, evals, the end-to-end conformance run) | Session brief: scope is item 14 only; those are built separately and referenced here |
| NG6 | Replacing our own records (`implement.json`, the records ref, Forge stage metrics) with the store | Roadmap fence: the Sunstone form is additional, not a migration |
| NG7 | Any hosted dashboard or metrics service | Roadmap fence: the output is files a shared dashboard reads |
| NG8 | Installing `br` automatically | Roadmap item 14: "check the version and stop with one clear line naming the install command"; installing a tool on the owner's machine is not asked for |
| NG9 | Sunstone's synthesized test beads (`[trd:<slug>:task:<ID>-TEST-S<k>]`, one per test-keyword sub-item) | Not in roadmap item 14's bead list (epic, phases, tasks); our task rows have no sub-item lines for Sunstone's rule to read |
| NG10 | Sunstone's PR-format story beads (`[trd:<slug>:pr:<N>] PR <N>: ...`) | Not in item 14; our TRDs group tasks by Phase, not by PR |
| NG11 | Sunstone's TRD checkbox sync at epic closure (`- [ ]` → `- [x]` and the `docs(TRD): sync checkboxes...` commit) | Not in item 14; our TRDs have no checkbox lines, and the TRD stays authoritative (NG1) |
| NG12 | The `context-read:` comment Sunstone's build wave adds when claiming a task, the `blocked:missing-references` failure comment, epic `req-verified:` tokens, and stale inter-phase edge removal | Not in item 14's lifecycle list. For the `context-read:` and `blocked:` comments, no metric item 14 names reads them (formats-beads.md §1.3, §4.1–§4.3). The epic `req-verified:` tokens are different: `trd-cli req-status` does read them, from a `--comments-json` input (formats-beads.md §4.4). They are still excluded, because requirement status in Sunstone form is roadmap item 12, produced from our own records, and item 15 compares req-status against that line, not against bead comments. Revisit if item 12 or 15 is changed to read requirement status from the bead store |
| NG13 | Propagating a later change of a task's text to its existing bead, or deleting beads for tasks removed from the TRD | Sunstone's own scaffold does neither (formats-beads.md §2, "Idempotency / re-sync"); doing it would diverge from what Sunstone's metrics see |
| NG14 | Setting br's `priority`, `external_ref` or `estimated_minutes` fields | Sunstone's scaffold sets none of them (formats-beads.md §0.3, §5); `estimate-actual.js` ignores `estimated_minutes` (§4.1) |
| NG15 | Sunstone's "flag 8h+ tasks for breakdown" rule from its TRD template | Not asked for; the owner asked only for the estimates |
| NG16 | Installing or integrating `bv` (beads_viewer) | Not in item 14; no metric consumer listed needs it |
| NG17 | Editing the owner-governed rule files (constitution.md, stack.md, verification.md, ship.md, design.md) | Roadmap fence; they change only through the owner's own commands |

---

## 4. Feature Requirements

All features below are P0: each is named in roadmap item 14's brief or its acceptance line.

#### F1: The `ensemble.beads` setting

**Priority**: P0
**Description**: A boolean setting `ensemble.beads`, default `false`, separate from
`ensemble.sunstoneMetrics`, that turns the whole mode on. Source: roadmap item 14 ("its own
setting beside ensemble.sunstoneMetrics"); owner ruling, session brief ("beads tracking is
optional, off by default").

**User Stories**:
- As the owner, I want beads tracking behind its own switch so that projects without `br`
  installed are never affected, and so I can turn it on without turning on the rest of the
  Sunstone output.

**Acceptance Criteria**:
- [ ] AC-F1.1: `ensemble.beads` is present with the value `false` in both template settings files
  (`packages/core/templates/claude-directory/settings.json`, `packages/full/.claude/settings.json`),
  and an owner's value survives a refresh and a rebase — the same backfill rule roadmap item 4
  applies to `ensemble.sunstoneMetrics` beside it.
- [ ] AC-F1.2: The mode's on/off state is read through one place in code, not re-derived per
  command, the way `artifacts.js` is the only reader of `publishArtifacts`.
- [ ] AC-F1.3: With `ensemble.beads` absent or `false`, no `br` process is spawned by any command
  or hook (roadmap item 14 acceptance: "with the mode off, no br call is made").
- [ ] AC-F1.4: `ensemble.beads` works independently of `ensemble.sunstoneMetrics`: beads on with
  Sunstone output off still mirrors (see OQ-6).

**Dependencies**: roadmap item 4 (settings backfill pattern) — not built (§1.5).

#### F2: Up-front scaffold of the bead set at build start

**Priority**: P0
**Description**: When `/implement-trd` starts a build with the mode on, it creates the TRD's whole
bead set before any task runs, exactly as Sunstone's scaffold does (formats-beads.md §1.1, §2, §6).
Created up front, never lazily, because Sunstone's estimate-actual measures created-to-closed
(roadmap OWNER-CALL on item 14).

**User Stories**:
- As the owner, I want the whole bead set created when the build starts so that the
  created-to-closed figures mean the same thing as Sunstone's, queue time included.

**Acceptance Criteria**:
- [ ] AC-F2.1: Existing beads are listed once (`br list --all --limit 0 --json`), and the title
  prefix is the **only** idempotency key: a bead whose prefix already exists is not created again.
- [ ] AC-F2.2: One epic per TRD, type `epic`, titled `[trd:<slug>] Implement TRD: <title>`.
- [ ] AC-F2.3: One bead per phase, type `feature`, titled `[trd:<slug>:phase:<N>] Phase <N>: <name>`.
  A TRD with no Phase heading (the parser's single implicit phase 1, `trd-parser.js:339-346`) gets
  Sunstone's synthesized name, `Phase 1: Implementation` (formats-beads.md §2).
- [ ] AC-F2.4: One bead per task row, type `task`, titled
  `[trd:<slug>:task:<ID>] - [ ] **<ID>**: <description>`, where `<description>` is the task's
  description text ending in its `(Nh)` estimate (F5) — Sunstone's checklist-line form rendered
  from our task-table row.
- [ ] AC-F2.5: `<slug>` is the TRD filename stem, lowercased, non-alphanumerics replaced by `-`,
  trimmed (formats-beads.md §2). Titles are clamped to 480 code points as Sunstone clamps them, with
  `Full title: <text>` prefixed to the description of a clamped bead (formats-beads.md §2).
- [ ] AC-F2.6: `blocks` edges, each added with `br dep add <blocked> <blocker> --type blocks`: each
  phase bead blocks the epic; each task bead blocks its phase bead; each task listed in a task's
  Dependencies cell blocks that task. An existing edge is not an error.
- [ ] AC-F2.7: Every bead (epic, phases, tasks) carries exactly one label, the TRD slug, added with
  `br label add` (Sunstone adds labels after creation, not at create time — formats-beads.md §0.3,
  §1.2).
- [ ] AC-F2.8: Every bead's description carries Sunstone's `## References` block (formats-beads.md
  §2, `lib/bead-refs.js` shape); the phase description ends `Phase <N> of TRD: <title>. Contains <k>
  tasks.`
- [ ] AC-F2.9: The scaffold ends with `br sync --flush-only --json`.
- [ ] AC-F2.10: With the mode on, a fixture TRD of two phases and four tasks produces one epic, two
  phase beads and four task beads with Sunstone's exact titles, types, labels and `blocks` edges;
  running the scaffold a second time creates nothing new (roadmap item 14 acceptance).

**Dependencies**: F1, F5 (estimates in the title), F6 (br present and at 0.6.0).

#### F3: Task lifecycle during the build

**Priority**: P0
**Description**: As each task runs, its bead is claimed and closed at that task's own moments
(roadmap item 14: "br update to in_progress when a task's implementer starts and br close when it
returns (from the per-task start and end times)").

**User Stories**:
- As the owner, I want each task bead's `closed_at` to be when that task finished so that
  estimate-actual's actual time is the task's own, not its phase's.

**Acceptance Criteria**:
- [ ] AC-F3.1: When a task's implementer starts, its bead is moved with
  `br update <id> --status in_progress --json`.
- [ ] AC-F3.2: When the implementer returns successfully, its bead is closed with
  `br close <id> --json` (no `--reason`, as Sunstone's adapter calls it — formats-beads.md §1.3),
  then `br sync --flush-only --json`.
- [ ] AC-F3.3: Two tasks of the same phase that return at different times have different
  `closed_at` values in the store, each later than its own bead's `created_at`. (br stamps
  `closed_at` when `br close` runs, and `estimate-actual.js` reads `closed_at − created_at` —
  formats-beads.md §4.1 — so a close issued after the whole phase returns would give every task in
  the phase the same end time; see R1.)
- [ ] AC-F3.4: A task that fails is not closed; its bead returns to `open`
  (`br update <id> --status open`, Sunstone's failure path, formats-beads.md §1.3).
- [ ] AC-F3.5: Tasks move to `in_progress` and `closed` as the build runs (roadmap item 14
  acceptance). Only the statuses `open`, `in_progress` and `closed` are written (formats-beads.md
  §6: the only statuses Sunstone's metrics use).

**Dependencies**: F2; roadmap item 1, per-task start and end times — not built (§1.5).

#### F4: Phase gate comment, phase closure and epic closure

**Priority**: P0
**Description**: Each phase bead records its gate result in Sunstone's form, then closes; the epic
closes last (roadmap item 14; formats-beads.md §1.4, §1.5).

**Acceptance Criteria**:
- [ ] AC-F4.1: After each phase gate, its phase bead gets one comment
  (`br comments add <phase-id> "<text>" --json`) of the form
  `Quality gate result: <PASS|FAIL> | unit: <X%> | integration: <Y%> | strategy: <s>`, with unit and
  integration taken from the coverage stored on that phase's checkpoint (roadmap item 2).
- [ ] AC-F4.2: A figure Ensemble does not have — coverage the gate did not report, or a strategy —
  is left empty in that position, never filled with an imitated value (owner ruling, session brief:
  "what we cannot produce is left out or empty, never imitated"; see OQ-4).
- [ ] AC-F4.3: A phase whose gate passed is closed (`br close <phase-id> --json`) after its
  comment; a phase whose gate failed keeps its FAIL comment and stays open.
- [ ] AC-F4.4: The epic is closed (`br close <epic-id> --json`, then `br sync --flush-only --json`)
  when `/implement-trd` closes the feature (see OQ-5).
- [ ] AC-F4.5: Each phase bead carries the gate comment after a fixture build (roadmap item 14
  acceptance).

**Dependencies**: F2; roadmap item 2, phase coverage in the checkpoint — not built (§1.5).

#### F5: Hour estimates on TRD tasks, inside beads mode only

**Priority**: P0
**Description**: With the mode on, `/create-trd` and `/plan` give every task an hour estimate so
Sunstone's estimate-actual counts it. **Form, settled here (§8): an `(Nh)` suffix at the end of the
task's Description cell**, e.g. `Add the parser and its tests (3h)`. Source: roadmap item 14 ("an
Est column or an (Nh) suffix, settled in the PRD"); Sunstone's own TRD rule "Each task includes:
description, hour estimate (Nh)" (formats-beads.md §5).

**User Stories**:
- As the owner, I want every task in a beads-mode TRD to carry an estimate so that Sunstone's
  estimate-actual reports a ratio for it instead of counting it under `withoutEstimate`.

**Acceptance Criteria**:
- [ ] AC-F5.1: With the mode on, every task row that `/create-trd` or `/plan` writes ends its
  Description cell with `(<N>h)`, `<N>` a number of hours in the form Sunstone's estimate pattern
  reads (`/\(\s*(?:est(?:imate)?\s*:?\s*)?(\d+(?:\.\d+)?)\s*h\b/i`, case-insensitive, formats-beads.md
  §4.1 — so `(3H)` and `(Est: 3H)` also match). The mirror writes the lower-case form `(<N>h)`.
- [ ] AC-F5.2: The estimate reaches the task bead's title through the description text, with no
  second copy added by the mirror — the title ends in the same `(<N>h)`.
- [ ] AC-F5.3: With the mode off, `/create-trd` and `/plan` write no estimate (roadmap item 14
  acceptance: "TRDs carry no estimates").
- [ ] AC-F5.4: A TRD carrying `(Nh)` suffixes parses exactly as before apart from the suffix
  appearing in each task's `description`; no existing TRD table changes shape.
- [ ] AC-F5.5: The `/create-trd` command already forbids estimates, which conflicts with F5. Line 84
  of `packages/core/commands/create-trd.md` reads "**IMPORTANT**: Execution plans contain NO timing
  estimates or duration predictions.", and its checklist (line 837) reads "No timing estimates in
  execution plan". Both are mirrored at the same lines in `.claude/commands/create-trd.md`. Both
  are reworded so that, in beads mode, a task row's `(<N>h)` estimate fails neither of them. The
  execution plan (phases and work sessions) keeps its rule of no timing or duration predictions in
  both modes, and with the mode off the rule is unchanged. The owner's words decide which
  wins: estimates "only as part of this option" (roadmap fence). That rules them in inside beads
  mode and out everywhere else. `/plan`'s command text has no such rule: a grep of
  `packages/core/commands/plan.md` for `estimate|duration|timing` found nothing, and of all
  `packages/core` files only `create-trd.md` carries "timing estimates".

**Dependencies**: F1.

#### F6: `br` presence, version pin and failure handling

**Priority**: P0
**Description**: `br` is pinned at 0.6.0, the version every Sunstone capture and stub was taken
with (formats-beads.md §0.6, §3). It is not installed on the machine this PRD was written on
(session brief: `which br` → not found). Its install is stated, not performed (NG8).

**Stack note.** With the mode on, `br`, and the Rust toolchain `cargo` needs to build it, become an
optional runtime dependency. `.claude/rules/stack.md` does not list it: its Runtime Dependencies
are Claude Code CLI, Node.js 18+, Git 2.x+ and Python 3.x, with jq and OpenTelemetry under
Optional, and it lists no Rust language. The install route itself is sourced (roadmap OWNER-CALL
on item 14). stack.md is owner-governed (NG17), so this PRD does not edit it. Whether to record
`br` there is the owner's call (OQ-13). With the mode off, the default build is unaffected.

**Acceptance Criteria**:
- [ ] AC-F6.1: With the mode on, before the scaffold, the `br` version is checked. If `br` is
  missing or not 0.6.0, the build stops before any task runs with **one clear line** naming the
  install command, `cargo install beads_rust --version 0.6.0 --locked` (roadmap OWNER-CALL on item
  14; see OQ-1 on why this stop does not contradict AC-F6.3).
- [ ] AC-F6.2: The install command is stated wherever the `ensemble.beads` setting is documented.
- [ ] AC-F6.3: Once the build is under way, a failing `br` call never stops it: the failure is
  reported (one line in the run's readout ISSUES) and the run goes on (roadmap item 14: "br failure
  never stops a build: it is reported and the run goes on").
- [ ] AC-F6.4: The crate version relied on exists. **Verified 2026-12-02** (session brief, crates.io
  API `/api/v1/crates/beads_rust/versions`): `beads_rust` 0.6.0 exists, published 2026-09-12, not
  yanked; newer versions 0.7.0, 0.7.5 and 0.7.6 also exist and are not used.

**Dependencies**: none.

#### F7: Conformance tests against Sunstone's own output and consumers

**Priority**: P0
**Description**: How item 14 is proven (roadmap item 14, "How it will be checked").

**Acceptance Criteria**:
- [ ] AC-F7.1: Jest tests compare the `br` command plan the mirror generates for a fixture TRD
  against the shape of Sunstone's scaffold-plan fixture (`cli-plan_scaffold_plan.json`, from
  Sunstone-Partners/ensemble at commit c9a147fedb5b1ec25a51e6e3b29930bc99f701ac), with no live `br`.
  **That fixture is not among the samples already captured** (`docs/plans/sunstone-metrics/samples/`
  holds no beads material, checked 2026-12-02), so it is copied from a fresh read-only clone at the
  pinned commit, with Sunstone's LICENSE and NOTICE beside it.
- [ ] AC-F7.2 (live, deferred): With `br` 0.6.0 installed, a headless `/implement-trd` on the
  two-phase, four-task fixture TRD in a fixtures slot, followed by Sunstone's `estimate-actual.js` and
  `trd-cli` status run **unchanged** over `br list --all --limit 0 --json`, reports the four tasks
  with their estimates and the correct bead counts (roadmap item 14 acceptance).
- [ ] AC-F7.3: Sunstone's consumers are run from a fresh read-only clone at the pinned commit,
  outside this checkout, never from a modified copy (session brief; roadmap item 15 OWNER-CALL).
- [ ] AC-F7.4 (live, deferred): In the same run as AC-F7.2, Sunstone's `workstream-status`, run
  **unchanged** over the same `br list --all --limit 0 --json` output, consumes it without error and
  groups the fixture TRD's four task beads under its slug with their statuses (roadmap item 14
  brief: workstream-status is among the consumers that must "run unchanged on our store"; its
  ready/blocked split is crude by Sunstone's own design, formats-beads.md §4.3, and is not checked).
  The roadmap's item 14 acceptance line names only estimate-actual and the trd-cli bead counts,
  so this criterion checks a requirement the brief states; it adds no new behaviour.

**Dependencies**: F2–F6; roadmap item 4 (`test/fixtures/sunstone/`, form helper).

---

## 5. Non-Functional Requirements

| ID | Requirement | Source |
|----|-------------|--------|
| NFR-1 | Anything ported from Sunstone — code or definitions, including copied fixtures — keeps Sunstone's Apache-2.0 licence and NOTICE attribution | roadmap source spec ("Apache-2.0 with NOTICE: keep attribution if code or definitions are copied"); session brief |
| NFR-2 | Sunstone-Partners/ensemble is read only: shallow-cloned outside this checkout, never modified, pushed to or opened against | session brief; roadmap fence; CLAUDE.md "Baseline Reference" |
| NFR-3 | The vendored runtime under `.claude/` is kept in step with every `packages/core` change this feature makes | constitution.md, "Vendored Runtime" |

No performance, size or timing figure is required by any source; none is set.

---

## 6. Acceptance Criteria Summary

### Feature Acceptance Criteria

| ID | Feature | Criterion | Verification Method |
|----|---------|-----------|---------------------|
| AC-F1.1 | F1 | `ensemble.beads: false` in both templates; owner value survives refresh and rebase | BATS (scaffold backfill) |
| AC-F1.2 | F1 | Mode read through one place in code | Unit test (Jest) |
| AC-F1.3 | F1 | Mode off → no `br` process spawned | Unit test with a `br` stub that records calls |
| AC-F1.4 | F1 | Beads works with `sunstoneMetrics` off | Unit test |
| AC-F2.1 | F2 | One list call; title prefix is the only idempotency key | Unit test (command plan) |
| AC-F2.2 | F2 | Epic title and type | Unit test vs Sunstone fixture shape |
| AC-F2.3 | F2 | Phase titles and type; implicit phase → `Phase 1: Implementation` | Unit test |
| AC-F2.4 | F2 | Task title in Sunstone's checklist-line form | Unit test |
| AC-F2.5 | F2 | Slug rule; 480-code-point clamp with `Full title:` | Unit test |
| AC-F2.6 | F2 | `blocks` edges phase→epic, task→phase, dependency→task | Unit test |
| AC-F2.7 | F2 | One label = slug on every bead | Unit test |
| AC-F2.8 | F2 | References block; phase description sentence | Unit test |
| AC-F2.9 | F2 | Scaffold ends with `br sync --flush-only` | Unit test |
| AC-F2.10 | F2 | 2-phase, 4-task fixture → 1 + 2 + 4 beads; second run creates none | Unit test (plan); live (deferred) |
| AC-F3.1 | F3 | `in_progress` at implementer start | Live (deferred); unit test of the call |
| AC-F3.2 | F3 | `br close` (no reason) then sync at return | Live (deferred); unit test of the call |
| AC-F3.3 | F3 | Same-phase tasks get distinct `closed_at`, each after `created_at` | Live (deferred) |
| AC-F3.4 | F3 | Failed task → back to `open` | Unit test |
| AC-F3.5 | F3 | Only `open` / `in_progress` / `closed` written | Unit test |
| AC-F4.1 | F4 | Gate comment in Sunstone's form from stored coverage | Unit test |
| AC-F4.2 | F4 | Missing figure left empty, never imitated | Unit test |
| AC-F4.3 | F4 | Passing phase closed after comment; failing phase stays open | Unit test |
| AC-F4.4 | F4 | Epic closed when `/implement-trd` closes the feature | Unit test; live (deferred) |
| AC-F4.5 | F4 | Every phase bead carries the gate comment | Live (deferred) |
| AC-F5.1 | F5 | Mode on → every task's Description ends `(<N>h)` | Prompt surface test (Jest); headless `/plan` in a fixtures slot |
| AC-F5.2 | F5 | Estimate reaches the title once | Unit test |
| AC-F5.3 | F5 | Mode off → no estimates written | Prompt surface test; headless `/plan` |
| AC-F5.4 | F5 | Suffix changes nothing else in parsing | Unit test (trd-parser) |
| AC-F5.5 | F5 | `/create-trd`'s "no timing estimates" rule and checklist line scoped so beads-mode task estimates do not fail them | Prompt surface test (Jest) |
| AC-F6.1 | F6 | Missing or wrong `br` → stop before any task, one line with the install command | Unit test with a stub `br` |
| AC-F6.2 | F6 | Install command stated where the setting is documented | Manual / doc test |
| AC-F6.3 | F6 | Mid-build `br` failure reported, build continues | Unit test with a failing stub |
| AC-F6.4 | F6 | Crate 0.6.0 exists | Done — crates.io probe 2026-12-02 (session brief) |
| AC-F7.1 | F7 | Generated plan matches Sunstone's scaffold-plan fixture shape | Unit test (Jest) |
| AC-F7.2 | F7 | Sunstone's estimate-actual and trd-cli, unchanged, report the four tasks correctly | Live, deferred until `br` 0.6.0 is installed |
| AC-F7.3 | F7 | Consumers run from a fresh clone at the pinned commit | Manual (live check procedure) |
| AC-F7.4 | F7 | Sunstone's `workstream-status`, unchanged, consumes the store and groups the four tasks | Live, deferred until `br` 0.6.0 is installed |

### Non-Functional Acceptance Criteria

| ID | Requirement | Criterion | Verification Method |
|----|-------------|-----------|---------------------|
| AC-N1 | NFR-1 | Every file ported or copied from Sunstone carries its attribution; LICENSE and NOTICE sit beside copied fixtures | Review / file presence test |
| AC-N2 | NFR-2 | No write, push or PR against Sunstone-Partners/ensemble | Review of the run's commands |
| AC-N3 | NFR-3 | Vendored `.claude/` copies byte-identical to their `packages/core` sources | Existing runtime-integrity tests |

---

## 7. Risk Assessment

| ID | Risk | Likelihood | Impact | Mitigation Strategy |
|----|------|------------|--------|---------------------|
| R1 | **Batched lifecycle calls give every task in a phase the same `closed_at`.** The phase workflow has no shell and no clock (`packages/core/workflows/implement-phase.js:19-24`), and `/implement-trd` regains control only after the whole phase returns (`implement-trd.md` §4.4, `recordResult` per task after the phase). A `br close` issued from there stamps one moment for all of them — the same defect roadmap item 1 fixes for `implement.json` — and estimate-actual's actual time would be wrong. | High if built the obvious way | High: the headline metric is wrong for every multi-task phase | AC-F3.3 makes distinct per-task `closed_at` an acceptance criterion. The TRD must place the `br update` / `br close` calls at a point that runs when each task starts and returns (for example the SubagentStart / SubagentStop hooks where `dispatch-ledger.js` already writes rows), or show that `br` accepts an explicit timestamp. See CNV-3, CNV-4. |
| R2 | **The hook cannot tell which task a subagent belongs to.** `dispatch-ledger.js:98-113` records that every agent dispatched inside a workflow has `agent_type` `workflow-subagent`, and that whether the workflow's `opts.label` (`task:MP-001`) reaches a hook "is unknown". | Medium | High: real-time lifecycle calls cannot find their bead | Shared with roadmap item 1, which must match ledger rows to tasks; this feature reuses whatever item 1 establishes. |
| R3 | **No working Rust toolchain on this machine.** `cargo info beads_rust@0.6.0` failed: `rustc -vV` aborts with a dyld "Symbol not found" in the Homebrew Rust 1.93.0 / LLVM 22.1.5 install (session brief, measured 2026-12-02). | Certain, on this machine today | Medium: the live check (AC-F7.2) cannot run until it is repaired | The live check is deferred, as the roadmap already records. Repairing the toolchain (a rustup toolchain or a Homebrew reinstall) is a machine fix, not a product requirement. Unit tests (AC-F7.1) use a stub `br` and need no toolchain. |
| R4 | **The scaffold-plan fixture is not in the captured samples.** `docs/plans/sunstone-metrics/samples/` holds no beads material (checked 2026-12-02), and roadmap item 4 vendors only those samples. | Certain | Low | AC-F7.1 copies `cli-plan_scaffold_plan.json` from a fresh read-only clone at the pinned commit, with attribution. |
| R5 | **An earlier parenthesised hour figure in a description is read instead of the suffix.** Sunstone's estimate pattern takes the first match in the title (formats-beads.md §4.1); a description that already contains something like `(2h)` before the suffix would be misread. | Low | Low | The TRD authoring step writes the estimate only as the final suffix; a unit test can flag a description with more than one match. |

**R1 fallback** (OWNER-CALL 2026-12-02, taken by Forge in the owner's absence; not yet reviewed
by the owner): no stop. If no point in the build can call `br` at each task's own start and
return, and `br` 0.6.0 cannot be given an explicit time, the lifecycle half ships with whatever
close times the build can give, and each run's readout names the distortion: every task in a phase
shares one `closed_at`, so estimate-actual's actual time is wrong for multi-task phases. No source
asks for a stop here; the roadmap's only hard stop for item 14 is the `br` version check at build
start (AC-F6.1). AC-F3.3 (distinct per-task `closed_at`) stays the target the TRD must try to meet.

---

## 8. Decisions and Rejected Alternatives

| Proposal / Challenge | Verdict | Rationale | Revisit when |
|----------------------|---------|-----------|--------------|
| Hour estimate as an **Est column** in the task table | **Rejected** in favour of an `(Nh)` suffix at the end of the Description cell | (1) Sunstone's own form is the suffix on the task line (formats-beads.md §5: "Each task includes: description, hour estimate (Nh)"), and its metrics see the estimate only through the title text (§0.4, §5), so the suffix makes our title text the same thing Sunstone's is, with no rendering step to get wrong. (2) Our parser assigns no role to an unknown column (`trd-parser.js:244-257`), so an Est column would be silently dropped and need a parser change; a suffix flows into `description` already (`trd-parser.js:415-421`, which strips only `**`, `~~` and backticks, `:115-117`). (3) No table changes shape, so every existing tool reading task tables is untouched. | A consumer of ours needs the estimate as a separate number (e.g. a later item stores estimates in `implement.json`), or Sunstone moves its estimate out of the task-line text |
| One switch for Sunstone output and beads together | Rejected (roadmap OWNER-CALL on items 4 and 14) | Beads needs an installed tool and changes the TRD; the Sunstone output needs neither | `br` no longer needs a separate install, or the owner asks for a single Sunstone toggle |
| Create beads lazily, at each task's start | Rejected (roadmap OWNER-CALL on item 14) | Sunstone scaffolds up front and estimate-actual measures created-to-closed; lazy creation gives smaller, non-comparable numbers (formats-beads.md §6) | Sunstone's metric changes to measure from `in_progress` (br gains a `started_at`; formats-beads.md §4.1 notes 0.6.0 has none) |
| Install `br` via Homebrew | Not possible | Homebrew has no `beads_rust` formula (roadmap OWNER-CALL); cargo is the documented route | A `beads_rust` Homebrew formula at 0.6.0 exists |
| Use a newer `br` (0.7.x) | Rejected | 0.6.0 is the version every Sunstone capture and stub was taken with (formats-beads.md §3) | Sunstone re-pins its captures to a newer `br` |
| Reach `br` through a port of Sunstone's toolchain adapter layer (`toolchain-cli.js`, `adapter.yaml`) | Rejected | Metrics see only the store; the adapter adds nothing they read. Consistent with the precedent of not porting Sunstone's whole surface (`docs/PRD/implement-trd-rework.md` NG1) | A second tracker besides beads is wanted |
| Issue lifecycle `br` calls from `/implement-trd` after each phase returns | Rejected. **This resolves an ambiguity in the source and is the PRD's own reasoning, not a roadmap OWNER-CALL** (unlike the rows above). Recorded as an OWNER-CALL for the owner to review | Roadmap item 14 says `br update` "when a task's implementer starts" and `br close` "when it returns (from the per-task start and end times)". That can be read as calls made at those moments, or as calls made later using item 1's recorded stamps. The second reading only gives correct data if `br` accepts an explicit time: br stamps `closed_at` when `br close` runs, and estimate-actual reads `closed_at − created_at` (formats-beads.md §4.1). Without that, every task in a phase gets one shared `closed_at` (R1). So this PRD takes the first reading unless CNV-3 shows `br` takes a timestamp | `br` is shown to accept an explicit close time (CNV-3); the after-the-fact reading then works and is equally valid |
| Drive the build from beads | Rejected (roadmap fence) | The TRD and `implement.json` stay authoritative | Never under this plan: it would require the owner to move authority from the TRD to the store |

### Confirmed grounding — do not re-litigate

- Owner, 2026-12-02: "I would like to allow for beads tracking as an option ... reporting alignment with sunstone is going to be critical moving forward" (roadmap source spec, ruling 3).
- Owner, 2026-12-02: "Include adding hour estimates to TRD tasks only as part of this option" (roadmap fence).
- Owner rulings, 2026-12-02, as recorded in the session brief: beads tracking is optional, off by default; metric output must match Sunstone's form; what we cannot produce is left out or empty, never imitated.
- Sunstone reference is Sunstone-Partners/ensemble at commit c9a147fedb5b1ec25a51e6e3b29930bc99f701ac, read only (session brief).

---

## Open Questions

| ID | Question | What I assumed | Why it matters | If I'm wrong |
|----|----------|----------------|----------------|--------------|
| OQ-1 | Roadmap item 14 says both "check the version and stop with one clear line ... if it is missing or not 0.6.0" and "br failure never stops a build". Which wins when `br` is missing at build start? | Both hold, at different moments: the version check is a preflight that stops the build **before any task runs** (the owner turned the mode on, and a build with no beads would silently give no metrics); once the build is under way, a failing `br` call is reported and the build continues. | Decides whether a missing `br` blocks a build | If the owner meant "never stop": the preflight becomes a warning, and the build runs with no mirror |
| OQ-2 | Who creates the store when the project has no `.beads/` yet? | The mirror runs `br init` with br's own default prefix when no store exists, and reports that it did. Sunstone's samples were made with `br init --prefix <p>` (formats-beads.md §3); no source names a prefix for us. | Without a store the first scaffold fails | If the owner wants a named prefix or wants to create the store by hand: one argument, or the mirror reports and stops |
| OQ-3 | Is the `.beads/` store committed? Sunstone tracks `.beads/issues.jsonl` and stages one TRD's lines with `beads-stage` (formats-beads.md §3) | Ensemble commits nothing under `.beads/`; checkpoint commits do not stage it. Sunstone's consumers read `br list`, which reads the local store (§4), so no metric needs the export committed. | A committed export would land in every feature PR | If the owner wants it shared: a staging step like Sunstone's `beads-stage`, scoped to the TRD's lines |
| OQ-4 | What goes in the gate comment's `strategy` field, and in `unit` / `integration` when the gate reported no coverage? | Each is left empty in its position (`strategy: ` with nothing after it), per the owner's "left out or empty, never imitated" ruling. No library parses these comments (formats-beads.md §1.4), so an empty field breaks no metric. | Avoids inventing a strategy name Ensemble does not have | If a strategy value exists in our TRDs or gate output: the TRD maps it |
| OQ-5 | When does the epic close? Sunstone closes it "after completion verification" (formats-beads.md §1.5) | When `/implement-trd` closes the feature (audit passed, verification satisfied or skipped). A feature closed later by `/audit-build` or `/close-feature` leaves its epic open. | An open epic keeps `inferStatus` at "In Progress" only if open tasks exist, but the epic itself never closes | If the owner wants every closer to close the epic: two more call sites |
| OQ-6 | Does beads mode need `ensemble.sunstoneMetrics` on? | No. They are separate switches (roadmap item 14), and the inputs used here — per-task times and checkpoint coverage — are always captured whatever any setting says (roadmap items 1 and 2). | Decides whether beads alone is a valid configuration | If the owner wants beads to imply Sunstone mode: one check |
| OQ-7 | Does `/amend` (or `/refine-trd`) add an estimate to a task row it adds in beads mode? | No. The source names only `/create-trd` and `/plan`; an amendment row without an estimate is mirrored and counted by Sunstone under `withoutEstimate`, exactly as Sunstone treats an unestimated task. | Amendment rows have no estimate | If the owner wants them estimated: the same rule in `/amend` and `/refine-trd` |
| OQ-8 | Beads mode turned on for a feature whose build has already started | The scaffold runs at every `/implement-trd` start, `--resume` included, and is idempotent, so missing beads are created. A task `implement.json` already records as complete is created and closed in the same run so the counts and completion percentage are right; its actual time is then near zero and not comparable. | Mid-feature switch-on would otherwise leave counts wrong | If the owner prefers clean estimate-actual data: skip already-complete tasks, at the cost of wrong counts |
| OQ-9 | Epic title: our TRD H1s read `# TRD: <name>` (e.g. `docs/TRD/artifact-manifest.md:1`). Does `<title>` include the `TRD:` label? | `<title>` is derived from the H1 by the same rule Sunstone's parser uses on its TRDs; the TRD pins that rule by reading Sunstone's title extraction at the pinned commit. | Otherwise the epic could read `Implement TRD: TRD: <name>` | A cosmetic title difference; no metric keys on the epic's title past its `[trd:<slug>]` prefix |
| OQ-10 | Task title text: the raw Description cell, or the parser's `description` (markup stripped, Task-title column prepended when present, `trd-parser.js:413-421`)? | The parser's `description`, whitespace collapsed. Sunstone's title is "the whole task line with annotations removed" (formats-beads.md §2); both forms end in the `(Nh)` suffix and carry the exact prefix, which is all the metrics read. | Exact title text | If byte-identity of the text after the prefix matters to a consumer: use the raw cell |
| OQ-11 | A Dependencies cell holding a range token (e.g. `DISC-P001..P004`) | No edge is wired for a range; it is reported once. The parser already treats ranges as unexpandable (`trd-parser.js:24-27`). | A missing `blocks` edge | Only `workstream-status` reads edges, and crudely (formats-beads.md §4.3) |
| OQ-12 | How much of Sunstone's task description body (`## Task: <ID>`, `Satisfies:`, `Implementation AC:`, `Dependencies:`) is rendered? | The References block is required (roadmap item 14); the rest is mapped from our columns (Serves → `Satisfies:`, Acceptance Criteria → `Implementation AC:`, Dependencies → `Dependencies:`) as the TRD defines. Metrics read the description only for an estimate when the title has none (formats-beads.md §4.1). | Description fidelity | Low: no metric reads the body |
| OQ-13 | Should `br` 0.6.0 (and a Rust toolchain to install it) be recorded in `stack.md` as an optional runtime dependency? | Not recorded by this feature: stack.md is owner-governed and changes only with the owner's confirmation (NG17); the dependency is stated where `ensemble.beads` is documented (AC-F6.2) and in F6's stack note. | stack.md drives skill selection and is the declared inventory of what the project needs | Open for the owner's later review (OWNER-CALL 2026-12-02: left open, no rule file edited). **Recommendation: list it** — one line under stack.md "Optional" (`br` 0.6.0, installed with `cargo`), added by the owner through their own command |

## Could Not Verify

State after `/audit-prd` on 2026-12-02. All three verifiers reported (source fidelity, grounding,
conformance), and the source, `docs/plans/sunstone-metrics/roadmap.md`, was supplied. No claim
below was resolved by this audit. Each is still open, and the third column says why the audit
could not settle it. The audit read `formats-beads.md` and this repository, but not Sunstone's
source, and it had no `br` binary or working Rust toolchain.

| Claim | How I'd check it | Why this audit did not check it |
|-------|------------------|---------------------------------|
| CNV-1. Every statement about Sunstone's code (title forms, the 480-code-point clamp, slug rule, the estimate pattern and its `/i` flag, `getBeadCounts`, `workstream-status`, References block shape, adapter argv, which comment tokens `trd-cli req-status` reads) is taken from `formats-beads.md`; Sunstone's source was not opened. | Shallow-clone Sunstone-Partners/ensemble at c9a147fe and read the lines formats-beads.md cites (`lib/scaffold-planner.js`, `lib/bead-refs.js`, `lib/estimate-actual.js`, `lib/trd-cli.js`, `lib/workstream-status.js`, `skills/adapter-tracker-beads/adapter.yaml`) | Out of scope: the verifiers checked the PRD against formats-beads.md, not against Sunstone's code, and no clone was made |
| CNV-2. Sunstone's consumers accept task ids that are not `TRD-`-prefixed (ours are `FIX-001`, `AMEND-001`, `<PREFIX>-<CAT><SEQ>`). The title-prefix pattern `task:([^\]]+)` (formats-beads.md §2) suggests yes. | Run `estimate-actual.js` and `trd-cli status` from the pinned clone over a `br list` JSON whose task titles use `FIX-001`-style ids | Needs Sunstone's consumers run from a clone; not done in this audit |
| CNV-3. Whether `br close` (or `br update`) at 0.6.0 accepts an explicit timestamp, which would let lifecycle calls be issued after the fact without distorting `closed_at` (R1, §8 lifecycle row). | `br close --help` with br 0.6.0 installed | `br` is not installed on this machine |
| CNV-4. Whether a SubagentStart / SubagentStop hook can identify the task a workflow-dispatched agent is running (`dispatch-ledger.js:98-113` says this is unknown). | Inspect the `label` / `extra` fields of `dispatch.jsonl` rows from a real `/implement-trd` run after roadmap item 1 lands | Roadmap item 1 is not built, so no such run exists yet |
| CNV-5. The exact output of `br --version` at 0.6.0, which the version check parses. Sunstone's eval stubs print `br 0.6.0 (stub)` (formats-beads.md §3); the real binary's text was not seen. | `br --version` with br 0.6.0 installed | `br` is not installed on this machine |
| CNV-6. `br init` with no `--prefix` succeeds and picks a default prefix (OQ-2). | `br init --help` / a trial `br init` in a scratch directory with br 0.6.0 | `br` is not installed on this machine |
| CNV-7. `cargo install beads_rust --version 0.6.0 --locked` succeeds on a working toolchain (crate existence is verified; the build is not). | Run it on a machine with a working Rust toolchain | This machine's Rust toolchain is broken (R3) |
| CNV-8. Sunstone's `workstream-status` accepts `br list --all --limit 0 --json` output directly, as AC-F7.4 assumes (formats-beads.md §4 says all consumers take `tracker.list` data or a file of it). | Run `trd-cli workstream-status --issues-json <file>` from the pinned clone over a saved `br list` output | Added by this audit with AC-F7.4; needs Sunstone's consumers and `br`, neither available |
