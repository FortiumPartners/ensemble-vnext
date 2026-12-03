# Sunstone beads format — what a mirror must write so Sunstone's bead metrics run unchanged

Source: read-only clone of `Sunstone-Partners/ensemble` at `c9a147fe`. All paths below are relative
to that clone. "SB" = the `ensemble-beads-build` skill, "ITT" = `ensemble-implement-trd-tasks`.

## 0. Headline facts (things that differ from what the brief assumed)

1. **Beads are NOT created by `ensemble-beads-build`.** That skill only *drives* an existing bead
   hierarchy (`packages/development/skills/ensemble-beads-build/SKILL.md:10-13`). Creation is ITT's
   Scaffold phase (`packages/development/skills/ensemble-implement-trd-tasks/references/phase-2-scaffold.md:5-12`),
   which executes a pure plan from `trd-cli.js scaffold-plan` → `lib/scaffold-planner.js#buildScaffoldPlan`.
2. **No `--parent`, no "story" type.** Hierarchy is expressed ONLY by title prefixes and `blocks`
   dependency edges. Types are `epic` / `feature` (the per-phase "story") / `task`
   (`lib/scaffold-planner.js:367,398,462,490`).
3. **No `-p`, no `-l`, no `--external-ref` at create time.** The scaffold calls `tracker.create`, which is
   `br create --title … --type … -d … --json` only (`phase-2-scaffold.md:10`;
   `skills/adapter-tracker-beads/adapter.yaml:136-142`). Labels are backfilled afterward with
   `br label add`; priority falls to br's default (2); `externalRef` is not stored in br's
   `external_ref` field (live data: `external_ref: null` on TRD beads) — it is folded into the
   description's `## References` block (`implement-trd-tasks-reference/SKILL.md:77`).
4. **The "(Nh)" estimate is in the title because the title embeds the whole raw task line**,
   checkbox and bold id included: e.g.
   `[trd:trd-2026-6995dc96-configurable-tasks-backend-kata:task:TRD-001] - [ ] **TRD-001** Scratch kata workspace harness, … (3h)`
   (`packages/development/tests/fixtures/implement-trd/cli-plan_scaffold_plan.json:104`). This is a
   parser quirk (`lib/trd-parser.js:697-706` builds `description` from the full line), but it is
   exactly what the metrics see, so a faithful mirror must reproduce it.
5. **There is no on-disk bead↔TRD mapping file.** The mapping is the title prefix
   `[trd:<slug>:task:<TRD-ID>]` (idempotency key and lookup key both), plus the `## References` block in
   the description. `TRD_TO_BEAD_MAP` exists only in the running session (`phase-2-scaffold.md:10`).
6. **No enforced br version pin.** 0.6.0 is the version every live capture and stub was taken with;
   the adapter's health probe is a bare `br --version` with no minimum (`adapter.yaml:41-47`).

## 1. Exact br commands, in order

All calls go through `node packages/development/lib/toolchain-cli.js run <capability> --arg …`, which
resolves the beads adapter and spawns the argv in `adapter.yaml`. The underlying br argv:

### 1.1 Scaffold (ITT phase 2, step 2.1)

Pre-read once (idempotency cache), `phase-2-scaffold.md:9`:
```
br list --all --limit 0 --json            # adapter.yaml:110-111 (tracker.list)
```
Cache keyed by title prefix. Then create, in order `plan.epic`, `plan.stories[]`, `plan.tasks[]`,
`plan.synthesizedTests[]`, skipping any whose prefix is cached (`phase-2-scaffold.md:10`):
```
br create --title "<title>" --type <epic|feature|task> -d "<description>" --json
```
(`adapter.yaml:136-142`; output is a BARE issue object, id at `$.id`, `adapter.yaml:130-135`,
sample `scripts/tests/fixtures/toolchain/adapter-tracker-beads-samples/br-create-plain.sample.json`.)

Then wire every plan edge once (`phase-2-scaffold.md:11`):
```
br dep add <blocked_bead_id> <blocker_bead_id> --type blocks --json      # adapter.yaml:327-333
```
Direction: `issue_id` = the dependent (blocked) bead, `depends_on_id` = blocker
(`evals/checks/ensemble-implement-trd-tasks.js:16-18`). Existing edge = no-op. Also removes stale
inter-phase edges from older scaffolds: `br dep remove <first task of N> <last task of N-1> --json`
(`implement-trd-tasks-reference/SKILL.md:67`).

Then flush:
```
br sync --flush-only --json                # adapter.yaml:352-353 (tracker.sync)
```

### 1.2 Label backfill (ITT phase 3, before execution)

`node trd-cli.js beads-label --label "<slug>" --match "[trd:<slug>"`
(`ensemble-implement-trd-tasks/references/phase-3-execute.md:8`). Implementation
`lib/beads-label.js:136-155`: `br list --all --limit 0 --json`, keep titles matching `[trd:<slug>`
followed by `]` or `:` (`titleMatches`, :127-134), and for each one lacking the label:
```
br label add <id> -l <slug> --json         # adapter.yaml:345-346, one id per call (beads-label.js:79-93)
```
The label is the TRD slug, NOT the frontmatter Label (`ensemble-implement-trd-tasks/references/phase-1-preflight.md:39`;
`scaffold-planner.js:570-573`). Every bead (epic, stories, tasks) gets exactly one label = slug.

### 1.3 Per-task lifecycle (beads-build-wave → tech-lead Bead-Track)

`skills/ensemble-beads-build-wave/references/phase-2-execute.md:24-25`:
```
br update <id> --status in_progress --json                           # claim (tracker.set-status, adapter.yaml:209-215)
br comments add <id> "context-read: trd=<trd> task=<trd>#<trd-nnn> prd=<prd> reqs=<REQ-…>" --json
  … implement, commit gate (no tracker.close while non-.beads/ paths are dirty) …
br close <id> --json                                                 # tracker.close, NO --reason (adapter.yaml:229-230)
br sync --flush-only --json
```
Failure path: `br comments add <id> "blocked:missing-references <missing>"` then
`br update <id> --status open`. `br update --status closed` is refused by br; closing must be `br close`
(`adapter.yaml:192-208`). Agent prose spells the claim as `br update <BEAD_ID> --status=in_progress`
(`agents/tech-lead-orchestrator.yaml:37-39`). Live store: 160 beads have `close_reason: "done"`, others
carry free-text reasons (agents sometimes close with a reason by hand); metrics never read `close_reason`.

### 1.4 Quality gate comment on the story (phase) bead

Two formats exist, depending on the entry point:

- SB, `references/phase-3-quality-gate.md:23`:
  `Quality gate result: <PASS|FAIL> | unit: <X%> | integration: <Y%> | strategy: <strategy>`
- ITT, `references/phase-4-quality-gate.md:9`:
  `Quality gate result: <PASS|FAIL> | passed: <passed>/<total> | strategy: <strategy>`
- Stacked-PR mode also adds `PR review gate: <result> | report: <reportPath>` (ITT phase-4 :11).

Command: `br comments add <STORY_ID> "<text>" --json` (`adapter.yaml:312-313`). Then on pass:
`br close <STORY_ID> --json`, `br sync --flush-only --json`, then
`trd-cli beads-stage --match "[trd:<slug>"` and a checkpoint commit
`chore(phase <N>): checkpoint (tests pass; unit <X%>, int <Y%>)` (SB phase-3 :25) or
`chore(<pr|phase> <N>): checkpoint (tests pass; passed <p>/<t>)` (ITT phase-4 :10).
Live data shows agents write free-form variants (`Quality gate result: PASS | agent-core 64/64 … | strategy: tdd`).
**No library parses these comments** — they are human/agent evidence only.

### 1.5 Epic closure

After completion verification: `br close <ROOT_EPIC_ID> --json` then `br sync --flush-only --json`, then
TRD checkbox sync `- [ ] **<id>**` → `- [x] **<id>**` for closed beads and commit
`docs(TRD): sync checkboxes to bead closure state` (ITT `phase-5-completion.md:23-26`; SB `phase-4-completion.md:9-19`).
Epic comments may carry `req-verified:REQ-NNN by:TRD-NNN-TEST ac-proven:AC-…` tokens (SB phase-4 :27-30).

## 2. Hierarchy, titles, descriptions (scaffold-planner.js)

Slug = TRD filename stem, lowercased, non-alphanumerics → `-`, trimmed (`lib/trd-cli.js:95-123`).
`docs/TRD/foo-bar.md` → `foo-bar`.

| Bead | Title (clamped to 480 code points, `scaffold-planner.js:56-71`) | `--type` | Label | Edges |
|---|---|---|---|---|
| Epic, one per TRD | `[trd:<slug>] Implement TRD: <TRD title>` (:366) | `epic` | slug | each story blocks it |
| Story, one per `### Phase N` (or `### PR N`) | `[trd:<slug>:phase:<N>] Phase <N>: <phase title>` / `[trd:<slug>:pr:<N>] PR <N>: <title>` (:150-152, :397) | `feature` | slug | each task in phase blocks it |
| Task, one per `- [ ] **TRD-…**` line | `[trd:<slug>:task:<TRD-ID>] <task line minus annotations>` (:154-156, :454) | `task` | slug | `[depends: X]` → X blocks it |
| Synth test, per test-keyword sub-item | `[trd:<slug>:task:<TRD-ID>-TEST-S<k>] <sub-item text>` (:481-489) | `task` | slug | parent task blocks it; it blocks story |

Phase heading detection: `### PR N` > `### Phase N` > `### Sprint N` > synthesized single
"Phase 1: Implementation" (`trd-parser.js:73-75, 971-1010`). Task line regex:
`/^(\s*)- \[[ xX]\]\s+\*\*(TRD-[A-Za-z0-9-]+)\*\*\s*[-—–:]?\s*(.*)$/` (`trd-parser.js:67`), only inside
`## Master Task List` (else whole doc, with a warning).

Task title text = the WHOLE task line with `[satisfies …]`, `[verifies …]`, `[depends: …]` removed and
whitespace collapsed + trimmed (`trd-parser.js:697-704`). So
`- [ ] **TRD-001**: Add parser (3h) [satisfies REQ-001]` → title
`[trd:<slug>:task:TRD-001] - [ ] **TRD-001**: Add parser (3h)`. If the line was already `- [x]` at
scaffold time, the title says `- [x]`. If clamped, the description is prefixed `Full title: <text>\n\n`.

Description contents:
- Epic: `## References` block (TRD, PRD, Read-first) + blank line + TRD summary (:370).
- Story: References (+ `Parent Epic: [trd:<slug>]`) + `\n\nPhase <N> of TRD: <title>. Contains <k> tasks.` (+ ` Shippable state: …` in PR format) (:392).
- Task: `## Task: <ID>`, References block, optional `--- PRD Context ---` and `--- TRD Context ---`,
  then `Satisfies:`, `Target File:`, `Actions:` (numbered), `Implementation AC:` (checklist),
  optional `Sub-items…`/`Embedded tests…`, `Dependencies:` (:196-242). Test tasks (`-TEST`): `## Test Task:`,
  `Verifies:`, `PRD ACs Proven:`, `Proof of requirement:`, `Test AC:` (:248-289).
- References block shape (`lib/bead-refs.js:3-21, 58-78`):
  ```
  ## References
  TRD: docs/TRD/foo.md
  TRD Task: docs/TRD/foo.md#trd-001
  PRD: docs/PRD/foo.md
  PRD Requirement: docs/PRD/foo.md#req-001
  PRD ACs: AC-001-1, AC-001-2
  Verifies Task: docs/TRD/foo.md#trd-001
  Parent Epic: [trd:foo]
  Read-first: read the TRD, TRD Task section, PRD and PRD Requirement above before any work on this bead.
  ```
  Title prefix parser: `TITLE_RE = /^\s*\[trd:([^:\]]+)(?::(?:(pr|phase):(\d+)|task:([^\]]+)))?\]/` (`bead-refs.js:145`).

Edge list (`scaffold-planner.js:505-567`), each executed as `br dep add <blocked> <blocker> --type blocks`:
story→epic (`story-blocks-epic`), task→story (`task-blocks-story`), `[depends: X]` (`task-depends`),
parent→synth (`synthtest-depends`), synth→story. Live store confirms: story `br-0l5h` has
`dependencies:[{issue_id:"br-0l5h", depends_on_id:<task>, type:"blocks"}…]`.

Priority: plan carries `DEFAULT_PRIORITY = 2` (:52) but it is never passed; br's default is 2
(`.beads/config.yaml`: `default_priority: 2`).

Idempotency / re-sync: re-running scaffold re-lists, skips any plan entry whose title prefix already
exists, re-adds edges (existing = no-op), re-runs label backfill (labels only missing ones).
Resume = an open epic titled `[trd:<slug>]` exists (`implement-trd-tasks-reference/SKILL.md:63-66`).
There is no update of title/description for existing beads (a changed TRD task text does not propagate),
and no deletion of beads for tasks removed from the TRD.

## 3. br itself and the store

- `br` = **beads_rust** (`github.com/Dicklesworthstone/beads_rust`), `bv` = beads_viewer
  (`AGENTS.md:33`; `README.md:49`; `docs/guides/user-guide.md:165`). Note
  `skills/adapter-tracker-beads/SKILL.md:17-18` and `.beads/README.md` wrongly link `steveyegge/beads` (the Go `bd`).
- Install (only documented method): **`cargo install beads_rust beads_viewer` (or use nix/homebrew)** —
  `docs/comparison-other-frameworks.md:270`. Older TRD preflight text: "Install from
  https://github.com/Dicklesworthstone/beads_rust" (`docs/TRD/implement-trd-beads-br-bv-migration.md:27`).
- Version: **0.6.0, documented not enforced.** Cited at `adapter.yaml:52,87,130,180,193,321`;
  `scripts/tests/fixtures/toolchain/adapter-tracker-beads-samples/README.md:14-30`;
  `adapter-tracker-beads/SKILL.md:101` ("currently pinned `br` (0.6.0)");
  `evals/checks/ensemble-implement-trd-tasks.js:19`; eval stubs `evals/skills/*/fixture/bin/br` print
  `br 0.6.0 (stub)`. bv v0.25.2/v0.26.0 (`adapter.yaml:355,367`). No CI workflow installs br.
- Store: `.beads/beads.db` (SQLite, gitignored by `.beads/.gitignore` `*.db`) is the database;
  `.beads/issues.jsonl` is the JSONL export (`.beads/metadata.json`:
  `{"database":"beads.db","jsonl_export":"issues.jsonl"}`; `docs/guides/beads-tracked-export.md:3-5`).
  br auto-flushes the export after each mutation and on `br sync --flush-only`. Workspace created with
  `br init --prefix <p>` (samples README:24-26). Live ids use prefix `br-` (e.g. `br-0duq`).
  The clone also contains `.beads/dolt/`, `dolt-server.*`, `.local_version 1.0.4`, an upstream-bd README —
  remnants of the Go `bd`; Sunstone's code never reads them.
- The beads-tracked-export guide says "This repo ignores [issues.jsonl]" (:4-5) but it is in fact tracked
  in the clone (`git ls-files .beads`). `trd-cli beads-stage --match "[trd:<slug>"` stages only one TRD's
  lines when the export is tracked.

### 3.1 Record shapes

`.beads/issues.jsonl` line (1054 lines in the clone; keys observed across records):
`id, title, description, status, priority, issue_type, labels, created_at, created_by, updated_at,
closed_at, close_reason, dependencies[{issue_id,depends_on_id,type,created_at,created_by,metadata,thread_id}],
comments[{id,issue_id,author,text,created_at}], external_ref, estimated_minutes, source_repo,
source_repo_path, compaction_level, original_size`. Timestamps ISO-8601 UTC with µs
(`2026-10-21T15:22:16.107920Z`). Statuses seen: closed, open, deferred, in_review, tombstone.

`br list --all --limit 0 --json` → `{issues:[…], total, limit, offset, has_more}`; each item has
`dependency_count` / `dependent_count` **instead of a `dependencies` array**, and no comments
(`adapter-tracker-beads-samples/br-list.sample.json`). `br show <id> --json` → array of one, with
`labels`, `comments`, `closed_at`, `close_reason` (`br-show-closed.sample.json`).

Minimal fixture example: `evals/skills/ensemble-implement-bead/fixture/.beads/issues.jsonl`:
`{"id":"gt-4k2","title":"greet with hello instead of hi","status":"open","issue_type":"task","priority":2,"labels":[]}`.

## 4. Metric consumers and the fields they read

All consumers read either `br list --all --limit 0 --json` output (via `tracker.list`) or a JSON file
of it; they accept a bare array or `{issues:[…]}`. **None read `.beads/issues.jsonl` directly** except
`beads-stage.js` (export staging) and the plan-eval check (`evals/checks/…:14-18`). SB forbids
scheduling from JSONL (`ensemble-beads-build/SKILL.md:38`).

### 4.1 `lib/estimate-actual.js` (used by `/ensemble:retro`, `skills/ensemble-retro/SKILL.md:37-46`)
- Input: `node lib/estimate-actual.js --issues-json <file>` (:12, :82-91); retro writes
  `tracker.list` output to the file.
- Estimate: `ESTIMATE_RE = /\(\s*(?:est(?:imate)?\s*:?\s*)?(\d+(?:\.\d+)?)\s*h\b/i` (:18), searched in
  `title` then `description` (:20-26). Matches `(3h)`, `(Est: 3h)`, `(estimate 2.5h)`. Ignores br's
  `estimated_minutes` field.
- Actual: only `status === 'closed'`; `(Date.parse(closed_at) - Date.parse(created_at)) / 3600000`;
  excluded if NaN or end ≤ start (:28-34). (Comment: br 0.6.0 has no `started_at`, :7-8.)
- Output (:47-75):
  `{ beads:[{id, estimateH, actualH (2dp), ratio (actual/estimate, 2dp)}], summary:{count, medianRatio, p90Ratio, withoutEstimate} }`;
  percentiles are nearest-rank (:37-41). Closed beads with no/zero estimate → `withoutEstimate++`.
- Note: it uses ALL closed beads with an estimate (epic and story titles have none, so effectively tasks).
  Retro narrows to beads with `closed_at` inside the release range.

### 4.2 `lib/trd-cli.js` registry: `list` / `status`
- `getBeadCounts(slug)` (:925-962): runs `tracker.list` (br list), unwraps array/`.issues`/`.items`,
  filters `title.includes("[trd:<slug>:")` — i.e. stories + tasks + synth tests, **epic excluded** —
  returns `{total, open, in_progress, closed}` by exact `status` string. Any failure → all zeros.
  `deferred`/`in_review` count toward total but no bucket.
- `inferStatus` (:896-906): frontmatter `status` if valid (Draft/In Progress/Approved/Completed/Deprecated),
  else "In Progress" if any open/in_progress bead, else "Draft".
- `runStatus` (:1053-1108): `completion_pct = round1(closed/total*100)` or null when total 0;
  `staleness_days = floor((now - TRD file mtime)/1 day)` (:969-976) — **file mtime, not bead data**;
  returns `bead_counts`. `runList` (:983-1046) returns per-TRD `total_beads/open_beads/in_progress_beads/closed_beads`.
  Slug for both = filename-derived (`deriveSlug`).

### 4.3 `lib/workstream-status.js` (ITT `--status`, `implement-trd-tasks-reference/reference/workstream-scaffold.md:4`)
- Input: `trd-cli workstream-status --issues-json <file> [--workstream <slug>]`, file = tracker.list data.
- Groups by slug from `/\[trd:([^:\]]+)/` (:14-17); counts only titles containing `:task:` (:34).
- Status: closed / in_progress / else open (:37-40).
- **ready vs blocked**: non-closed with `issue.dependencies.length > 0` → blocked, else ready (:41-43).
  It does NOT check whether the blockers are closed, and `br list --json` items have no
  `dependencies` array (only `dependency_count`), so fed from `br list` every non-closed task reads
  "ready"; fed from `issues.jsonl` every task with any edge (all `[depends:]` tasks) reads "blocked".
  Mirror implication: nothing extra to write; just be aware the number is crude.
- Also looks for a `[release-train:<slug>]` bead (:21-23) — only created in combined-workstream mode.

### 4.4 `trd-cli req-status` (`requirement-status` skill; ITT completion)
- `beadStatusFromIssuesJson` (:1366-1388): regex `\[trd:<slug>:task:([^\]]+)\]` on titles → task id → `status`;
  bead status overrides the TRD checkbox per task.
- `--comments-json` (`[{beadId, comments:[text…]}]`): a closed test bead counts only with a
  `verdict:passed` comment; `ac-proven:` / `req-verified:` tokens are read
  (`skills/ensemble-requirement-status/SKILL.md:36-37`, trd-cli :1390-1399).

### 4.5 Other beads-* helpers (not metrics)
`beads-label.js` (label backfill), `beads-stage.js` (stage one TRD's JSONL lines), `beads-scope.js`
(scope/subtree resolution), `bead-refs.js` (References block, title prefix), `beads-findings.js`/
`tracker-findings.js` (PR-review findings beads keyed by `external_ref`, unrelated to TRDs).

## 5. TRD hour estimates in Sunstone

- Template rule: "Each task includes: description, hour estimate (Nh), [satisfies REQ-NNN] …"
  (`skills/ensemble-create-trd/references/phase-3-task-breakdown-and-planning.md:10`); "flag 8h+ tasks
  for breakdown" (same file, Step 3.3).
- Real line: `- [ ] **TRD-001** Scratch kata workspace harness, … (3h) [satisfies REQ-016] [satisfies REQ-012]`
  (`docs/TRD/TRD-2026-6995dc96-configurable-tasks-backend-kata.md:293`). Test task:
  `- [ ] **TRD-001-TEST** Verify … (2h) [verifies TRD-001] [satisfies REQ-016] [depends: TRD-001]` (:302).
- Parser: `hourEstimate` from `/\((\d+(?:\.\d+)?)h\)/i` on the task line (`trd-parser.js:710-713`), kept in
  the description/title text ("Keep it — it is part of the human-readable task text", :705-706).
  `hourEstimate` itself is not used by the scaffold; the estimate reaches beads only through the title text.
- Some older live beads use `(Est: 3h)` with `estimated_minutes: 180` set too — estimate-actual still
  reads the title.

## 6. What a vNext mirror must emit to be metric-identical

Per TRD `docs/TRD/<file>.md`, slug = `slugify(basename without .md)`:

```bash
br list --all --limit 0 --json                              # cache existing titles (idempotency)
# epic
br create --title "[trd:<slug>] Implement TRD: <title>" --type epic -d "<References block>\n\n<summary>" --json
# one per "### Phase N: <name>"
br create --title "[trd:<slug>:phase:<N>] Phase <N>: <name>" --type feature \
  -d "<References + Parent Epic>\n\nPhase <N> of TRD: <title>. Contains <k> tasks." --json
# one per "- [ ] **TRD-NNN**: … (Nh) [satisfies …]" line
br create --title "[trd:<slug>:task:TRD-NNN] - [ ] **TRD-NNN**: … (Nh)" --type task -d "## Task: TRD-NNN\n<References>…" --json
br dep add <epic> <story> --type blocks --json              # each story
br dep add <story> <task> --type blocks --json              # each task in that phase
br dep add <task> <dep-task> --type blocks --json           # each [depends: X] (or vNext's own dependency syntax)
br label add <id> -l <slug> --json                          # every bead above
br sync --flush-only --json
# lifecycle
br update <task> --status in_progress --json                # at task start → created_at stays scaffold time
br close <task> --json                                       # at task done  → closed_at
br comments add <story> "Quality gate result: PASS | unit: 87% | integration: 62% | strategy: tdd" --json
br close <story> --json ; br close <epic> --json ; br sync --flush-only --json
```

Fidelity notes for planning:
- **Actual time = closed_at − created_at**, and created_at is set at *scaffold* time. Sunstone scaffolds
  the whole TRD up front, so its "actual" includes queue time; mirroring at scaffold time reproduces
  that bias exactly. Creating beads lazily (at task start) would make numbers smaller and not comparable.
- vNext TRD task lines must carry `(Nh)` (or `(Est: Nh)`) for estimate-actual to count them; otherwise
  they land in `withoutEstimate`.
- vNext's task line separator `**TRD-001**:` is accepted by Sunstone's regex (`[-—–:]?`) and preserved in
  the title.
- Keep `[trd:<slug>:` prefixes exact: every consumer keys on them (getBeadCounts, workstream-status,
  req-status, beads-label, beads-stage, resume detection).
- Statuses used by metrics: only `open`, `in_progress`, `closed`.
