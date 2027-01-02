# TRD: fix-publish-opt-in

**Source PRD**: None — change decided by the owner (ruling of 2027-01-01)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | No kind publishes unless the run carries `--publish` or the setting is an object naming that kind `true`; a top-level `false` still wins over a request, and a request still beats a per-kind `false` | brief "Expected: Resolver", 2027-01-01 | yes |
| O2 | Shipped settings and the refresh backfill hold `{}`; a value a project already has is never rewritten | brief "Where: Code and settings", 2027-01-01 | yes |
| O3 | A run whose kind is off, design commands included, ends COMPLETE when its work is done, records the local path with an empty url, and raises no ISSUES line or STUCK about the missing link; kind on with no Artifact tool still ends STUCK | brief "Expected: Not publishing is not a failure", 2027-01-01 | yes |
| O4 | The four design commands that publish accept `--publish`, and `/sync-design` hands it to the `/design-system` it chains | brief "Where: Design commands", 2027-01-01 | yes |
| O5 | A recorded canvas url survives a publishing-off run, and turning the kind on later brings that same canvas up to date, including boards changed while it was off | brief "Where: Design commands" (resumes with the same canvas), 2027-01-01 | |
| O6 | Docs, prompts and the changelog say publishing is off unless asked for, how to ask, and what changes for existing projects | brief "Expected: Docs and prompts", 2027-01-01 | |

## Intended Change

Today `publishDecision` answers `publish: on` for `trd`, `report`, `design` and `design-system` when the
setting is absent, `true` or `{}` [ran 2027-01-01]. After the change it answers off for every kind in those
cases. This command exits 1 today and exits 0 after, against `./packages/core/lib/artifacts.js` and
`./.claude/lib/artifacts.js`:

```bash
node -e 'const a=require("./packages/core/lib/artifacts.js");const K=["trd","report","design","design-system","prd"];const p=(k,settings,requested)=>a.publishDecision(k,{settings,requested}).publish;const ok=K.every(k=>!p(k)&&!p(k,true)&&!p(k,{})&&p(k,true,true)&&p(k,{[k]:true})&&!p(k,false,true))&&!p("trd",{prd:true});process.exit(ok?0:1)'
```

A freshly scaffolded project, and one refreshed from a settings file holding `true`, both answer
`publish: off` for `trd` and `design`; a project holding `{"trd": true}` or `false` keeps its value.
Prose tests assert that a design command with its kind off ends COMPLETE with an empty url recorded, and
that kind on with no Artifact tool ends STUCK. Jest, pytest and the BATS suites pass.

## Decision

- The shipped default lives in the resolver: `PUBLISH_DEFAULTS` no longer turns any kind on, so an existing
  project holding `true` stops publishing without its file being rewritten. The settings template and the
  backfill ship `{}`: `true` would read as "on" while publishing nothing, and `false` would block a run that
  asks to publish.
- Design commands: kind off (or a resolver error, which reads as off with one ISSUES line) finishes on disk
  and ends COMPLETE. Kind on with no Artifact tool stays STUCK.
- The four publishing design commands gain `--publish`, passed to the resolver as the request for both
  `design` and `design-system`.
- Absorbed, gaps the brief does not name, each found by the second-opinion review [BLOCKS O5]. Without them a
  recorded or later-created canvas silently misses work done while publishing was off:
  - Contract section 4's whole-canvas read before a publish is now also compared with the existing
    `design-mirror.js plan --canvas-dir <that read>`: files it marks `repo` are published with this run's
    changes, and `canvas`/`both` files go through section 1's adopt and conflict path first, so a hand edit is
    never overwritten. No library change: a base-only "unpublished" list was rejected because it never looks
    at the canvas.
  - A design first drawn with publishing off has no canvas. `canvas.json` is written on every run, and a
    newly created canvas (or one with no recorded base) gets the whole repository mirror, not only this
    run's boards.
  - `/refine-design <slug> --publish` with no feedback still publishes the pending files; "no change, publish
    nothing" holds only when nothing is pending.
  - The design system: with its kind off, a recorded system url and version stay as they are (never written
    empty), `code_commit` advances and drift clears because the committed built copy is current, and STATE
    says the published system page was not updated. The next publishing `/design-system` run updates it.
- Pages already on claude.ai are left alone.
- Forge's planning commands read the setting themselves and keep publishing until Forge changes them. That
  repository is not edited here; name it in the pull request.

size: 37 files touched (resolver, scaffold script, 3 settings files, 2 contracts, 5 commands, 2 rule files,
8 vendored copies, 8 docs, 7 test files)

## Non-Goals

- No edit to `.claude/rules/verification.md` or its template (owner-governed).
- No edit to past TRDs or plans beyond one note atop `docs/TRD/publish-artifacts-per-kind.md`.
- No deletion of published pages; no change in the Forge repository; no release or version bump.
- No change to `CLAUDE.md` beyond what the run's own close requires.

## Verification Artifacts

None apply — no UI design, interaction diagram or rendered data is part of this change.

## Verification Environment

**Environment**: local
**Refresh**: nothing — tests and libraries read the working tree
**Cannot be checked there**: a design command's live behaviour in a model session (prose tests stand for it, as the brief asks)

## Open Questions

none

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Resolver defaults every kind off; ship `{}` in the three settings files and the backfill; update their tests | O1, O2 | None | The command in Intended Change exits 0 against both resolver copies; a fresh scaffold and a refresh over `true` answer off for trd and design; `{"trd": true}` and `false` survive a refresh unchanged; `artifacts.test.js`, `scaffold-delivery.test.sh`, `notify-on-complete.test.sh` and `scaffold-project.test.sh` pass |
| FIX-002 | Design contract and design commands: kind off ends COMPLETE, `--publish` added, recorded links kept, work done while off reaches the canvas later; update prose tests | O3, O4, O5 | FIX-001 | Prose tests assert: kind off ends COMPLETE with an empty url and no publish call; kind on with no Artifact tool ends STUCK; the four commands strip `--publish` and pass `--requested` for design and design-system; `/sync-design` passes it to `/design-system`; section 4 runs `design-mirror.js plan` on the fresh read and sends canvas-side changes through the adopt path; a design drawn off writes `canvas.json` and its first publish sends the whole mirror; `/refine-design --publish` with no feedback publishes pending files; an off run never writes an empty system url into the map; `command-size.test.js` and `publish-switch-prose.test.js` pass |
| FIX-003 | Remaining prompts, rules, docs, changelog state the new default | O6 | FIX-001, FIX-002 | No file under `packages/core`, `docs/guides`, `docs/reference` or `.claude/rules` says a kind publishes by default or that a design run with publishing off ends STUCK; docs say a canvas needs both `design` and `design-system` on; CHANGELOG Unreleased names the effect on existing projects and how to turn a kind back on; the whole Jest, pytest and BATS battery passes |
| AMEND-001 | [defect] /refine-design's new path creates a canvas and, through design contract section 1 step 3, must record it in the map's canvases[], but the command still forbids any design-map.json write except brief_items and the Core set. Allow the new canvases[] entry in the must-not-do list and in the 'one map write besides brief_items' sentence, and add a prose test. The file is 5 bytes under its 2217 — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/commands/refine-design.md:143-144 (creates the canvas if publishing is on) against :211 and :316-317 (only brief_items and the Core set may be written); packages/core/contracts/design-commands.md:39-41 (create it and record it in canvases[]); packages/core/lib/design-mirror.js main() throws 'no matching canvas in the design map' when the entry is absent. The .claude/ copies are ident) | amendment — no objective recorded | None | [defect] /refine-design's new path creates a canvas and, through design contract section 1 step 3, must record it in the map's canvases[], but the command still forbids any design-map.json write except brief_items and the Core set. Allow the new canvases[] entry in the must-not-do list and in the 'one map write besides brief_items' sentence, and add a prose test. The file is 5 bytes under its 2217 no longer holds |
| AMEND-002 | [test-gap] Two rules for a design run with its kind off have no test: STATE says a recorded canvas was not updated, and canvas reads and hand-edit adoption stay allowed. Covered by FIX-002, whose grounding requires both; add assertions to the kind-off test in design-commands.test.js. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/design-commands.md:214-215 holds both sentences; packages/core/contracts/design-commands.test.js:195-202 asserts neither. With both sentences deleted from the packages/core and .claude copies in a scratch checkout, Jest over packages/core/contracts, commands and lib still passed (6070 passed, 2 skipped).) | amendment — no objective recorded | None | [test-gap] Two rules for a design run with its kind off have no test: STATE says a recorded canvas was not updated, and canvas reads and hand-edit adoption stay allowed. Covered by FIX-002, whose grounding requires both; add assertions to the kind-off test in design-commands.test.js. no longer holds |
| AMEND-003 | [defect] Design contract section 3's new 'No system page recorded' rule makes the first `/design-system --publish` after an unpublished build skip the canvas install (O5). Step 6 publishes the system page, step 7 installs under section 3 while the map still has no url, and step 8 only then records the url. Make the rule apply only when no system page is recorded AND this run published none, so tha — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/design-commands.md:174-177 (install nothing when design_system has no url; put `/design-system --publish` first in NEXT); packages/core/commands/design-system.md:73 (step 6 publishes), :92-95 (step 7 installs per contract section 3), :96 (step 8 sets design_system.url). packages/core/contracts/design-commands.test.js asserts only the rule's text. Introduced in c1757937. Fou) | O5 | None | [defect] Design contract section 3's new 'No system page recorded' rule makes the first `/design-system --publish` after an unpublished build skip the canvas install (O5). Step 6 publishes the system page, step 7 installs under section 3 while the map still has no url, and step 8 only then records the url. Make the rule apply only when no system page is recorded AND this run published none, so tha no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/lib/artifacts.js`, `.claude/lib/artifacts.js`, `packages/core/templates/claude-directory/settings.json`, `.claude/settings.json`, `packages/full/.claude/settings.json`, `packages/core/scripts/scaffold-project.sh`, `packages/core/lib/artifacts.test.js`, `test/integration/tests/scaffold-delivery.test.sh`, `test/integration/tests/notify-on-complete.test.sh`
- **Reuse:** `publishDecision`'s per-kind object branch and its "off by default for <kind>: pass --publish to publish it" reason, which tests assert verbatim [read]
- **Replaces:** the four `true` entries of `PUBLISH_DEFAULTS` and the "on by default" branch (delete both, and fix the header comment and the comment above the constant); `setdefault("publishArtifacts", True)` becomes `{}` with its comment [read]
- **Follow:** keep `setdefault`, never assignment. `PUBLISH_DEFAULTS` is exported: check for other readers before removing the name. The settings check in `notify-on-complete.test.sh` requires a boolean today and must require a plain object [read]
- **Careful:** the resolver test that expects `publish: on` for a malformed settings file now expects off. `scaffold-project.test.sh` already covers keeping `false` and per-kind objects [read]

### FIX-002
- **Touches:** `packages/core/contracts/design-commands.md`, `packages/core/commands/create-design.md`, `packages/core/commands/design-system.md`, `packages/core/commands/refine-design.md`, `packages/core/commands/sync-design.md`, their `.claude/contracts` and `.claude/commands` copies, `packages/core/contracts/design-commands.test.js`, `packages/core/commands/create-design-prose.test.js`, `packages/core/commands/design-system-prose.test.js`, `packages/core/commands/refine-design-prose.test.js`
- **Reuse:** contract section 1 step 2 is the one place that reads the switch and section 5 the one place that says what off means; commands cite them by number rather than restating [read]
- **Replaces:** section 5's "end STUCK" for a kind that is off and its "the design is the canvas" supersession paragraph (which survives only for kind on with no Artifact tool); the matching STUCK sentences in `create-design.md` (steps 1 and 7) and `design-system.md` (steps 1 and 6) [read]
- **Follow:** flag stripping as each command's "Strip the flags first" line; `argument-hint` gains `[--publish]` (keep the substring `[--sync] [--chained]`, which a test asserts) [read]
- **Careful:** `refine-design.md` is at its byte ceiling (22175, `command-size.test.js`) and `create-design.md` is near the 20000 budget: offset what you add, never raise a ceiling. With the kind off and a canvas recorded: leave the url in `design-map.json`, publish nothing, say in STATE that the canvas was not updated; canvas reads and hand-edit adoption stay allowed. With it on, compare section 4's fresh read with `design-mirror.js plan` before publishing. `plan` throws when the canvas has no `canvas.json` (a canvas just created) and marks differing files `both` when there is no base, so first publish needs its own rule: send the whole mirror. `record` without `--canvas-dir` hashes the whole repository mirror as synced, so never run it after sending only part of the pending files, or in an off run. `create-design.md` step 7 writes `canvas.json` entries only inside its publishing block today; move that out. `ds/` is outside the mirror. `refine-design-prose.test.js` asserts "only the files that changed". Rewrite the old STUCK assertions to cover both cases rather than deleting them. Check `sync-design-chained.test.js` before changing the chained `args` string [read]

### FIX-003
- **Touches:** `packages/core/contracts/command-completion.md`, `packages/core/commands/task.md`, their `.claude` copies, `packages/core/templates/claude-directory/rules/command-status.md`, `.claude/rules/command-status.md`, `docs/guides/ARCHITECTURE.md`, `docs/guides/INSTALL.md`, `docs/guides/CONCEPTS.md`, `docs/guides/PROCESS.md`, `docs/reference/design.md`, `docs/rules-history/command-status.md`, `docs/TRD/publish-artifacts-per-kind.md`, `CHANGELOG.md`
- **Reuse:** the existing `[Unreleased]` section of `CHANGELOG.md` [read]
- **Replaces:** every sentence saying TRDs, reports or design rounds publish by default, including INSTALL's "the design commands end STUCK" [read]
- **Follow:** one line in `command-status.md` (it loads every session); a dated entry in rules-history rather than rewriting it [read]
- **Careful:** check the publish rows of `docs/reference/{authoring,implement-trd,other-commands,verification}.md` and the `--publish` descriptions in the other commands, changing only what is now misleading. `test/helpers/step-boundary-baseline.json` quotes `implement-trd.md`; change it only if that text changes [read]

### AMEND-001

- **Touches:** `packages/core/commands/refine-design.md`, `.claude/commands/refine-design.md`, `packages/core/commands/refine-design-prose.test.js`
- **Careful:** `.claude/` copies stay byte-identical; `refine-design.md` is at most 22175 bytes (`command-size.test.js`)

### AMEND-002

- **Touches:** `packages/core/contracts/design-commands.test.js`
- **Careful:** `.claude/` copies stay byte-identical; `refine-design.md` is at most 22175 bytes (`command-size.test.js`)

### AMEND-003

- **Touches:** `packages/core/contracts/design-commands.md`, `.claude/contracts/design-commands.md`, `packages/core/contracts/design-commands.test.js`
- **Careful:** `.claude/` copies stay byte-identical

## Could Not Verify

As of the third delivered-code audit, 2027-01-02, at commit 7dc31329:

- This re-audit checked only the previous round's defect (AMEND-003) and the files changed since c1757937.
  Every other requirement rests on the two earlier audits. Out of scope for this round.
- No design command was run in a live model session, with publishing off or on. That a design run with its kind
  off ends COMPLETE (O3), that `--publish` turns publishing on (O4), and that a canvas catches up later (O5)
  rest on prose tests. Out of scope for this audit, which reads code and tests; the brief asks for prose tests.
- Forge's planning commands were not read; the claim that they ignore the resolver is the brief's. Out of scope:
  they live in another repository, which this change does not edit.
- No PRD exists for this change, so the delivered work was checked against this TRD only. Whether the TRD
  itself left out or added anything was not checked by this audit.
- The whole BATS suite last passed before the phase 1 checkpoint (d2e2db74) and has not been run since. The
  only files that are not Markdown or Jest tests changed since then are three BATS files, and this audit re-ran all
  three at 7dc31329: `scaffold-project.test.sh` (174 tests), `notify-on-complete.test.sh` and
  `scaffold-delivery.test.sh` (62 together) pass. Other BATS files that read the changed Markdown were not re-run.
