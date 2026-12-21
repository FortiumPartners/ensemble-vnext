# TRD: Shrink what Ensemble loads into every session and every prompt

**Version**: 1.2.0
**Status**: Draft
**Created**: 2026-12-21
**Last Updated**: 2026-12-21
**Author**: @technical-architect
**Source PRD**: `docs/plan/fix-always-loaded-context.investigation.md` (investigation, route plan, weight medium), which takes `docs/plans/fix-always-loaded-context/brief.md` as binding input. No supersession marker in either.
**Task ID Prefix**: ALC (always-loaded context)

---

## Changelog

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-21 | Initial TRD creation | @technical-architect |
| 1.1.0 | 2026-12-21 | Review findings: the hint keeps a one-line header and five bullets with nothing dropped, and the in-flight text keeps the relevance test (D9, OQ-7 closed); the credential sentence stays in `command-status.md` (D3); no per-command pointer test (D10); ALC-P002 changes no heading; ALC-P004 lists every file it edits and accounts for every remaining `command-status` hit; mutation checks run on a copy of the tree, Phase 1 and 2 tasks run only targeted tests, ALC-T003 runs last | @technical-architect |
| 1.2.0 | 2026-12-21 | Audit findings: the notification pointer line covers every command's `notify-complete.sh` call on its final turn, not only long-running commands (D3); a single file over its working target no longer moves the ceiling, only a three-file total that cannot fit (§3.2, ALC-T001); ALC-T003 now checks ALC-P004's hit list and every record-sending or publishing command (D10, TR2, serves O4); the delivery test runs the path check after refresh too and adds a `/rebase-project` (`--rebase`) case for a project with no contracts folder, so O4's "older project" is no longer narrowed (D11, ALC-T002, TR1, NG8, OQ-6); `.claude/`-only path scope stated (NG9); Could Not Verify re-checked | @technical-architect |

## Objectives

Copied from the investigation (O1-O7, with its must-pass marks); O8 is the constitution's quality gate.

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | The three always-loaded rule files (`command-status.md`, `autonomy.md`, `async-discipline.md`) total at most 12,000 bytes, in both the template copies (`packages/core/templates/claude-directory/rules/`) and the vendored copies (`.claude/rules/`). If a rule would otherwise be lost, the rule is kept and the budget is raised, with the reason stated beside the raised figure. Today: 31,731 bytes (14,820 + 9,143 + 7,768), measured 2026-12-21 at 2b58ee6e and re-measured for this TRD | investigation O1; brief, Expected 1 and Constraints ("no rule is deleted" outranks a size target) | |
| O2 | `FRAMEWORK_HINT` is at most 900 bytes, and `FRAMEWORK_HINT` plus `IN_FLIGHT_HINT` at most 1,400 bytes (UTF-8). The hint still names `/plan`, `/sweep`, `/amend`, `/task`, `/ship-build` and the new-feature pipeline, points at `.claude/rules/`, and keeps a short form of "say it plainly"; the in-flight text still says an issue in the current feature's path is an amendment, not a new plan. Today: 3,744 and 743 bytes (re-measured for this TRD) | investigation O2; brief, Expected 2 and Constraints | |
| O3 | No rule changes meaning and none is dropped. A table lists every rule in the three old files and where it now lives (kept, or moved to which file), and a reviewer who did not do the trimming checks it against commit 2b58ee6e | investigation O3; brief, Constraints and How to check | yes |
| O4 | Rules needed only at one step of a command (sending run records, publishing artifacts, notification setup) live in a shipped contract file. The always-loaded rule keeps a one-line obligation and a pointer. Every command that sends run records or publishes still names the new file at that step, or carries the instruction itself. A freshly scaffolded project and a refreshed older one both have the new file and every path the rules point at | investigation O4; brief, Expected 3 and How to check | yes |
| O5 | History, measurements and recipes live in `docs/rules-history/<rule>.md`, linked from each rule, without duplicating what is already there | investigation O5; brief, Expected 4 | |
| O6 | A size test fails when the three rules or the hint pass their budgets, checking template and vendored copies both | investigation O6; brief, Expected 5 and How to check | |
| O7 | Nothing else breaks: `discipline-stop.source.md` and `discipline-stop.prompt.md` are unchanged; the sentence `ship-sequencer.js` reads ("A step listed in `.claude/rules/ship.md` is the owner's standing authorization for that act.") is kept word for word in `autonomy.md`; template and vendored copies stay byte-identical; `npx jest`, `pytest packages/router/tests`, the BATS suites, `check-test-suites.sh`, `lint-command-structure.js` and `generate-hooks-artifacts.sh --check` pass | investigation O7; brief, Constraints and How to check | yes |
| O8 | Tests pass, at unit coverage of at least 60% and integration at least 50% where applicable | `constitution.md` Quality Gates | |

## 1. Overview

### 1.1 Technical Summary

Three rule files are loaded into every session and every subagent, and the router hook appends an orientation hint of about 4.5 KB to every prompt that is not a slash command. An earlier change (FIX-004 of `docs/TRD/context-model-hygiene.md`) already moved most history into `docs/rules-history/`; what remains is mostly real rules, about 7 KB of which a command needs only at one step (sending run records, publishing an artifact, firing a completion notification).

The plan has three parts:

1. **Move the step-only rules out of `command-status.md`** into a new shipped contract, `packages/core/contracts/command-completion.md` (copied to `.claude/contracts/` by the existing `copy_contracts`). The moved sections keep their headings, so every citation needs only its file name changed. `command-status.md` keeps a one-line obligation and pointer for each.
2. **Tighten all three rules in place**: shorter wording, recipes and remaining rationale moved to `docs/rules-history/` only where not already there, each rule's old-to-new location recorded in a map that an independent reviewer checks against 2b58ee6e.
3. **Cut the router hint** to a one-line header and five short bullets, and hold all budgets with tests: the existing ceiling test in `runtime-integrity.test.sh` is tightened (not duplicated) and the hint's budget goes in `test_router.py`.

### 1.2 Key Technical Decisions

| ID | Decision | Choice | Serves Objective | Rationale | Alternatives Considered |
|----|----------|--------|------------------|-----------|------------------------|
| D1 | Where step-only rules go | A new shipped contract, `packages/core/contracts/command-completion.md`, mirrored to `.claude/contracts/command-completion.md`. It holds the three sections now in `command-status.md`: "Notification on completion" (Paths A, B, C), "Run records go to the records ref" and "Artifact links" | O4, O1 | Inherited from the investigation (OQ-2, owner's call, default taken): projects using Ensemble have no `docs/rules-history/`, but `copy_contracts` (`scaffold-project.sh:478`) copies every `contracts/*.md` on install and refresh, so no scaffold change is needed. Named `command-completion` rather than the investigation's suggested `command-records` because all three sections are things a command does on its final turn, and two of the three are not records (the investigation left the name to the author) | `docs/rules-history/` (rejected: absent in adopting projects, so the rule would vanish there). Three separate contracts, one per section (rejected: three files where one step reads all three; revisit if one section grows past the others' combined size). Keep them in `command-status.md` and only shorten wording (rejected: about 7 KB of the 19.7 KB cut has to come from here) |
| D2 | How citations survive the move | The moved sections keep their exact headings ("Run records go to the records ref", "Artifact links", "Path A", "Path B", "Path C", "Notification on completion") inside the new contract. Each citation is repointed by changing only the file it names | O4, O7 | The brief's constraint caps edits to the commands the parallel `prompt-size-reduction` plan also edits at "the citations"; changing only a file name is the smallest such edit and keeps a later merge trivial | Rename the headings while moving them (rejected: doubles every citation edit and every pinned test edit for no gain) |
| D3 | What stays in `command-status.md` | The three banners (including the DISPATCHED "no fallback wake-up" rule), the four-section readout with "Write for someone who was not in the session" (heading kept: `CLAUDE.md` and `CLAUDE.md.template` cite it), the PHASE banner, Enforcement with the chaining exception, and three one-line obligations, each pointing at D1's file: records go to the records ref and never into a commit; documents are published through the artifacts resolver, and this line keeps word for word "Never publish a document holding a credential"; every command runs `.claude/hooks/notify-complete.sh` on its COMMAND COMPLETE or STUCK turn (that call also records that no command is active, which the Stop judge reads; a chained run leaves it to its caller), and long-running commands also send a push notification. The notification line must not narrow Path B to long-running commands: Path B applies to every command, and `autonomy.md` Enforcement relies on it | O1, O3, O4 | These apply on every turn of every command; the one-line obligations keep the duty visible to a session that never opens the contract. The credential sentence stays always-loaded because `/audit-prd` and `/audit-trd` publish and do not otherwise carry it | Move the readout to the contract too (rejected: every command ends with one, so it is not step-only). Leave the credential rule only in the contract (rejected: `/audit-prd` and `/audit-trd` publish without citing the artifact rule, so they would never read it) |
| D4 | How `autonomy.md` and `async-discipline.md` shrink | Rewritten in place, more tightly. No heading changes, so no citation of these two files needs repointing (ALC-P002 reports `headings changed: none`); the cited ones include "Orchestration pattern" (cited by `implement-trd.md`, `docs/reference/hooks.md` and pinned by `verify-command-surface.test.js`). The ship.md authorization sentence is kept byte for byte. Rationale, measurements and narrative not already in `docs/rules-history/<rule>.md` are appended there | O1, O3, O5, O7 | Inherits context-model-hygiene's decision "rules stay in their files, not merged". The Stop judge (`discipline-stop`) enforces these rules from its own prompt, so tightening the wording does not touch it | Merge the two discipline files (rejected in context-model-hygiene for the same reason: renames paths ~20 files cite; revisit only if a future cut cannot otherwise fit). Move parts of them to a contract too (rejected: none of their rules is step-only; they apply on every turn) |
| D5 | Splitting the 12,000-byte budget between two parallel trims | Working targets, not enforced gates: `command-status.md` about 5,000 bytes, `autonomy.md` + `async-discipline.md` about 7,000 together. Only O1's combined 12,000 is enforced (by ALC-T001) | O1 | Lets ALC-P001 and ALC-P002 run in parallel without negotiating; the split follows what each file keeps after D1 moves ~7 KB out of `command-status.md` | A single trimming task over all three files (rejected: it serialises the largest pieces of work for no verification gain; revisit if the first pass shows one side far under target and the other far over) |
| D6 | Where the old-to-new rule map lives | A closing section "Where each rule went (2026-12)" in each of `docs/rules-history/command-status.md`, `autonomy.md` and `async-discipline.md`: one row per rule in the 2b58ee6e text, naming its new file and section. The reviewer's verdict is recorded under it | O3 | Each trimming task writes only its own rules' history files, so the two trims never touch the same file; the map sits beside the history it explains, in a folder this repository keeps | One shared map file (rejected: both parallel trims would edit it, which serialises them). The map in this TRD (rejected: the TRD is the plan, not the as-built record) |
| D7 | How the rule budget is enforced | Tighten the existing test "the rule files' and CLAUDE.md's byte ceilings hold, in both copies" in `test/integration/tests/runtime-integrity.test.sh`: one `combined` total over all three rule files per copy, ceiling 12,000 (or the raised figure with its reason in the comment, per O1), replacing the two-file 17,000 and the `command-status.md` 15,000 checks. The CLAUDE.md 16,500 check stays. The variable keeps the `$combined" -gt <N>` shape, and `refine-design-prose.test.js` (which reads that ceiling by regex) is changed to sum all three files | O1, O6 | The investigation: "tighten the existing ceiling test, do not add a rival". Keeping the regex-readable shape leaves the cross-file reading working | A new dedicated size test (rejected by the investigation). Per-file ceilings in addition (rejected: O1 states a total; per-file figures would be invented thresholds; revisit if one file regrows while the total still fits) |
| D8 | How the hint budget is enforced | A test in `packages/router/tests/test_router.py` measuring the UTF-8 bytes of the unformatted constants: `FRAMEWORK_HINT` at most 900, `FRAMEWORK_HINT + IN_FLIGHT_HINT` at most 1,400. It checks both `packages/router/hooks/router.py` and the vendored `.claude/hooks/router.py` (`packages/full/hooks/router.py` is a symlink to the first), reading the two constants from the file at each path with `ast.literal_eval` on their assignments, not by import. Both paths resolve from the test file's own location | O2, O6 | The brief measured the raw constants (3,744 and 743); measuring the same way keeps the before/after comparable. The investigation placed the hint budget in this file. Reading by path measures both copies in one process, and lets a check that pads a constant run against a copy of the tree | Measure the hook's emitted `additionalContext` (rejected: it includes the marker line and a feature name of any length, so the budget would depend on the input). Import `router` and read its attributes (rejected: `test_router.py` already imports `router` from `packages/router/hooks`, so the vendored copy cannot also be imported under that name) |
| D9 | What the cut hint keeps | `FRAMEWORK_HINT` opens with the header `ENSEMBLE - orient first; skip for chat and trivial turns:` and has five short bullets: FLOW (`/plan`, `/sweep`, `/amend`, `/task`, `/ship-build`, and `/create-prd -> /create-trd -> /implement-trd` with `/audit-build` and `/close-feature` in that order), SKILLS + SUBAGENTS, GOVERNANCE (`.claude/rules/`), SAY IT PLAINLY, and DECIDE AND CLOSE, worded: "DECIDE AND CLOSE. Make obvious low-risk calls yourself; ask only for what only the user has. End with concrete next steps, or say there are none." A draft with this content measured 893 bytes, and 1,241 with the in-flight text; FLOW is trimmed further so the base hint has margin under 900. `IN_FLIGHT_HINT` keeps "IN FLIGHT: {feature}", "AMENDMENT", "not a new /plan", `/amend`, `--reconcile`, "objectives be satisfied with" and "LATER", each kept phrase unwrapped on one line | O2 | These are the strings the brief requires and the strings `test_router.py` (including `TestInFlightCarveOut`, which must pass unedited) and `runtime-integrity.test.sh` (every `/name` in the hint must be a command file) already assert; they are substring checks, so a wrapped phrase fails them. No old bullet's guidance is dropped: the header carries PROPORTION, and DECIDE AND CLOSE carries CLOSE THE TURN and DECIDE, DON'T DEFER. That matters because the hint reaches only prompts that are not slash commands, where no command's rules apply. Keeping `/audit-build` and `/close-feature` costs about 30 bytes and keeps the assertion at `test_router.py` ~1450 unchanged rather than repointed | Drop PROPORTION, CLOSE THE TURN and DECIDE, DON'T DEFER and rely on the rule files that state them (rejected: those files govern workflow commands, and the hint serves turns that are not commands; the compressed forms fit). Drop `/audit-build` and `/close-feature` and repoint that test (rejected: the brief forbids deleting an assertion, and the bytes are small). Keep all seven bullets abbreviated (rejected: seven headings alone cost a large share of 900 bytes) |
| D10 | How "every command that sends records or publishes names the new file" is held | No per-command pointer test, new or extended. ALC-P004's return lists every remaining `command-status` hit with what happened to it, and ALC-T003's independent review checks that list and checks that each command that sends run records or publishes names `command-completion.md` at that step or carries the instruction itself (O4). In `notify-on-complete.test.sh`, ALC-P004 deletes the unused `ARTIFACT_CMDS` line and corrects the Layer 2c header comment, which still describes per-command pointer tests and names `command-status.md` as the convention's home; the layer now tests shipped settings (`publishArtifacts`, `openPullRequest`, the Stop-hook block cap) | O4 | Commit d5156364 deleted the per-command pointer tests on purpose: a prompt is edited deliberately, so a test asserting that a sentence exists in it reports a decision as a regression. `ARTIFACT_CMDS` is what that deletion left behind | Extend the L2c block and `records-ref-writers-prose.test.js` with a per-command assertion (rejected: re-adds what d5156364 deleted on purpose). A new discovery-based test (rejected for the same reason) |
| D11 | How "it ships" is proven | An integration test in the existing scaffold BATS suite: scaffold into a temp folder and assert `.claude/contracts/command-completion.md` exists and every `.claude/...` path named in the three rules and the new contract exists; then remove that contract from the scaffold (an older project that has `.claude/contracts/` but not this file), run `scaffold-project.sh --refresh`, and assert it is back and the same path check passes; then remove the whole `.claude/contracts/` folder (an older project from before contracts existed), run `scaffold-project.sh --rebase` (what `/rebase-project` runs), and assert the contract arrives and the same path check passes. Paths under `packages/` and `docs/rules-history/` name the framework repository, not the adopting project, and are not checked (NG9) | O4 | Crosses the seam between the contract (ALC-P001), the rule pointers (ALC-P001, ALC-P002) and the scaffold's copy step, which no single task owns. Runs locally with no model session. Both upgrade paths are covered: `--refresh` (the SessionStart `runtime-refresh.sh` hook) adds a missing contract file only when the folder exists, while the `--rebase` engine adds every shipped file the target lacks and creates its parent folder (`scaffold-project.sh` ~2838, ~2903) | Scaffolding from the 2b58ee6e plugin to get a genuinely older project (rejected: needs a second checkout for the same observable fact, a contracts folder without this file) |

### 1.3 Technology Stack

| Layer | Technology | Purpose | Notes |
|-------|------------|---------|-------|
| Rules and contracts | Markdown | The always-loaded rules and the new on-demand contract | `stack.md`: prompts are Markdown |
| Router hook | Python 3.x | `FRAMEWORK_HINT`, `IN_FLIGHT_HINT` constants | `stack.md` |
| Tests | Jest ^29, pytest ^7, BATS ^1.9 | Size budgets, pinned wording, scaffold delivery | `stack.md` |

### 1.4 Integration Points

| System | Type | Direction | Notes |
|--------|------|-----------|-------|
| `discipline-stop` Stop judge | Prompt-type hook | In (reads nothing from the rule files at run time) | Must stay unchanged (O7) |
| `ship-sequencer.js` | Library reading `autonomy.md` | In | Searches for the authorization sentence word for word (O7) |
| `scaffold-project.sh` `copy_contracts` | Shell | Out to adopting projects | Delivers the new contract unchanged on install and refresh |

## 2. System Architecture

Where each part of today's always-loaded text ends up:

```mermaid
graph LR
    subgraph Today
        CS[command-status.md 14,820 B]
        AU[autonomy.md 9,143 B]
        AD[async-discipline.md 7,768 B]
        FH[FRAMEWORK_HINT 3,744 B + IN_FLIGHT_HINT 743 B]
    end
    CS -- banners, readout, PHASE, Enforcement, 3 one-line pointers --> CS2[command-status.md]
    CS -- Notification on completion, Run records, Artifact links --> CC[contracts/command-completion.md, read at that step]
    CS -- recipes, rationale not already there --> RH[docs/rules-history/rule.md + rule map]
    AU -- rules, tightened --> AU2[autonomy.md]
    AD -- rules, tightened --> AD2[async-discipline.md]
    AU -- rationale not already there --> RH
    AD -- rationale not already there --> RH
    FH -- header and 5 short bullets --> FH2[hint at most 900 B, with in-flight at most 1,400 B]
    CS2 --> T1[runtime-integrity ceiling: 3 files at most 12,000 B]
    AU2 --> T1
    AD2 --> T1
    FH2 --> T2[test_router.py budget]
```

## 3. Technical Specifications

### 3.1 The on-demand contract (`command-completion.md`)

**Purpose**: Hold the rules a command needs only on its final steps, read when it reaches them.

**Behavior**:
- Opens with one line stating when it is read: before the first write to `.trd-state/<feature>/`, before any publish call, and on the turn that emits `COMMAND COMPLETE`/`COMMAND STUCK`.
- Carries, under their existing headings, the full content of "Notification on completion" (Paths A, B, C), "Run records go to the records ref" and "Artifact links" as of 2b58ee6e. Wording may be tightened; meaning may not change (O3). The strings existing tests pin move with it (for example "the one lib helper, `node .claude/lib/artifacts.js record|get|read`", "no command writes the JSON by hand", "`{path, url, updated_at, command}`", "`\"version\": 2`", "one key per verification-check skill", `record-ref.js ensure` and the write command), and the tests are repointed to this file.
- Recipes (webhook, Slack, tmux examples) go to `docs/rules-history/command-status.md` if not already there.

### 3.2 The always-loaded rules

**Behavior**:
- `command-status.md`: D3's content. Each pointer line names `.claude/contracts/command-completion.md` and the section heading; the artifact pointer line keeps "Never publish a document holding a credential" word for word, on one line.
- `autonomy.md`, `async-discipline.md`: D4.
- Each rule ends with one line pointing at `FortiumPartners/ensemble-vnext`, `docs/rules-history/<rule>.md` (the form already used today).
- Template and vendored copies are byte-identical.

**Error Handling**:
- A file over its working target (D5) is reported with the reason, and changes nothing else: D5's figures are not gates, and the ceiling stays 12,000 while the three-file total fits.
- Only when the three-file total exceeds 12,000 because a rule cannot be cut further without losing meaning: keep the rule, and ALC-T001 sets the ceiling to the measured total with that rule and reason in the test comment (O1's fallback). The ceiling is never set below 12,000.

### 3.3 The router hint

**Interface**: unchanged. `FRAMEWORK_HINT` and `IN_FLIGHT_HINT` remain module-level strings in `packages/router/hooks/router.py`; `IN_FLIGHT_HINT` keeps its `{feature}` placeholder; `should_skip` does not change.

**Behavior**: D9's content: the header line and five bullets in `FRAMEWORK_HINT`, and the in-flight keep-list in `IN_FLIGHT_HINT` with each kept phrase unwrapped on one line. Every `/name` in `FRAMEWORK_HINT` remains an existing command file (asserted by `runtime-integrity.test.sh`). `TestInFlightCarveOut` in `test_router.py` passes unedited.

### 3.4 Size tests

- **Rules** (D7): per copy directory, `combined = bytes(command-status.md) + bytes(autonomy.md) + bytes(async-discipline.md)`; fail with a message naming the directory, the total and the ceiling when `combined` exceeds 12,000 (or the raised figure).
- **Hint** (D8): for each of the two `router.py` files (`packages/router/hooks/` and `.claude/hooks/`, resolved from the test file's location), read `FRAMEWORK_HINT` and `IN_FLIGHT_HINT` from that path with `ast.literal_eval` on their assignments, not by import, and fail when `FRAMEWORK_HINT` exceeds 900 bytes or `FRAMEWORK_HINT + IN_FLIGHT_HINT` exceeds 1,400 bytes, naming the file and the measured size.

## 4. Master Task List

### 4.1 Task ID Convention

`ALC-[CATEGORY][SEQ]`: P = plugin content (rules, contracts, router hint), T = testing. Sibling /plan TRDs use `FIX-`; this TRD uses `ALC-` so its IDs do not collide with theirs in the run records.

No task is `[LIVE]`: nothing here needs a model session or a running service.

### 4.2 Phase 1: Move and trim

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| ALC-P001 | Create `packages/core/contracts/command-completion.md` (D1, §3.1) from the three step-only sections of `command-status.md`, headings kept (D2). Cut `command-status.md` to D3's content with its three pointer lines, aiming at about 5,000 bytes (D5); the artifact pointer line keeps "Never publish a document holding a credential" word for word (D3). Append to `docs/rules-history/command-status.md` any recipe or rationale not already there, and a "Where each rule went (2026-12)" map of every rule in the 2b58ee6e text (D6). Mirror to `.claude/rules/` and `.claude/contracts/`. Repoint, never delete, every test assertion pinning moved wording (`verify-command-surface.test.js` artifacts-keys and FIX-005 blocks, `records-ref-writers-prose.test.js` "command-status.md carries the rule", any `notify-on-complete.test.sh` assertion on moved text) to the new contract | O4, D1, D2, D3, O3, O5 | `jest` | None | The contract exists in both places, byte-identical; `command-status.md` is byte-identical in both copies and carries the three pointer lines, the notification one naming `notify-complete.sh` for every command's final turn, not only long-running commands (D3); `grep -F "Never publish a document holding a credential"` finds the sentence in both copies of `command-status.md`; the "Write for someone who was not in the session" heading, the DISPATCHED no-fallback rule and the three sweep-chain exception strings remain (`grep -F`); the map lists every 2b58ee6e rule with a destination; `wc -c` of `command-status.md` reported in the return. Targeted tests only (§5.1): `npx jest packages/core/commands/verify-command-surface.test.js packages/core/commands/records-ref-writers-prose.test.js packages/core/commands/publish-switch-prose.test.js` passes |
| ALC-P002 | Tighten `autonomy.md` and `async-discipline.md` in place (D4), aiming at about 7,000 bytes together (D5). Keep word for word: "A step listed in `.claude/rules/ship.md` is the owner's standing authorization for that act." Change no heading, and report `headings changed: none` in the return (D4); the cited ones include "## Orchestration pattern", whose section keeps "end the turn", "external waits only" and `dispatch-ledger.js --open`. Keep what `refine-design-prose.test.js` asserts. Append rationale not already in `docs/rules-history/{autonomy,async-discipline}.md` there, plus each file's rule map (D6). Mirror to `.claude/rules/` | O1, O3, O5, O7, D4 | `jest` | None | Both files byte-identical across copies; the authorization sentence found by `grep -F`; `headings changed: none` in the return, checked by comparing the `#` lines of each file with `git show 2b58ee6e:.claude/rules/<file>`; both maps complete against 2b58ee6e; combined `wc -c` reported; `git diff` shows no change to `discipline-stop.source.md` or `discipline-stop.prompt.md`. Targeted tests only (§5.1): `npx jest packages/core/commands/refine-design-prose.test.js packages/core/commands/verify-command-surface.test.js packages/core/lib/ship-sequencer.test.js` passes |
| ALC-P003 | Rewrite `FRAMEWORK_HINT` and `IN_FLIGHT_HINT` in `packages/router/hooks/router.py` to D9's content: the header line and five bullets, and the in-flight keep-list including "objectives be satisfied with" and "LATER", each kept phrase unwrapped on one line; mirror `.claude/hooks/router.py`. Add the hint budget test (D8, §3.4) to `packages/router/tests/test_router.py`: it reads both constants with `ast.literal_eval` from a `router.py` path it is given, for `packages/router/hooks/router.py` and `.claude/hooks/router.py`, not by import. Update the hint's description in `docs/reference/hooks.md` §5 ("seven bullets") to the header and five bullets | O2, O6, D8, D9 | `pytest` | None | `FRAMEWORK_HINT` at most 900 bytes and with `IN_FLIGHT_HINT` at most 1,400 (sizes in the return); `TestInFlightCarveOut` passes unedited; the budget test passes, and fails when either constant is padded past its budget in either `router.py`, checked on a copy of the tree (§5.1), never in place; the two `router.py` files are byte-identical. Targeted tests only (§5.1): `pytest packages/router/tests` passes |

### 4.3 Phase 2: Citations and the rule budget

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| ALC-P004 | Repoint every citation of a moved section to `.claude/contracts/command-completion.md`, file name only (D2). Search again before editing; this list is from one search. Each command is edited with its `.claude/commands/` copy. Run records: `amend`, `implement-trd`, `plan`, `sweep`, `task`, `refine-verification`, `verify-build`. Artifact links ("Artifact links" and "### Artifact link (see ...)"): `audit-build`, `audit-docs`, `create-prd`, `refine-prd`, `create-trd`, `refine-trd`, `implement-trd`, `plan`, `verify-build`, and `packages/core/contracts/design-commands.md` with its `.claude/contracts/` copy. Path A/B/C and notification: `verify-build`, `task`, `plan`; `packages/core/hooks/hooks.manifest.json`, then run `generate-hooks-artifacts.sh` (it rewrites `init-project.md` and `rebase-project.md`) and copy both to `packages/full/commands/plugin-only/`; the code comments in `packages/core/lib/fix-plan.js` ~199 with its `.claude/lib/fix-plan.js` mirror and `packages/core/lib/fix-plan.test.js` ~62. Docs: `docs/reference/hooks.md` (~111, ~361, ~401), `docs/reference/README.md` ~169, `docs/reference/design.md` ~170, `docs/guides/stop-hook-notification.md`, `docs/guides/PROCESS.md`, `docs/guides/ARCHITECTURE.md`. Correct the stale title "Orchestration pattern: the scheduled nudge" to the real heading in `implement-trd.md` ~3254 and `docs/reference/hooks.md` ~424. In `test/integration/tests/notify-on-complete.test.sh`, delete the unused `ARTIFACT_CMDS` line and correct the Layer 2c header comment (D10). In commands the parallel `prompt-size-reduction` plan also edits, change the citation and nothing else. Do not edit `test/fixtures/rebase-engine/older/` | O4, D2, D10, O7 | `jest` | ALC-P001, ALC-P003 (`docs/reference/hooks.md` is touched by both) | The return carries the output of `rg -n "command-status" packages .claude docs/guides docs/reference test/integration`, each remaining hit listed as "stays (banner, readout or Enforcement)" or repointed; a hit that cites no section at all (a file list, a history note, a test fixture, the `shipped-hashes.json` key under NG5) is listed as stays with that reason, and no hit cites a moved section. `test/fixtures/rebase-engine/older/` unchanged. Command, contract and lib mirrors byte-identical, `packages/full/commands/plugin-only/` included. Targeted checks only (§5.1): `npx jest packages/core/commands/verify-command-surface.test.js packages/core/commands/publish-switch-prose.test.js packages/core/commands/records-ref-writers-prose.test.js packages/core/commands/init-project.test.js packages/core/lib/fix-plan.test.js`, `generate-hooks-artifacts.sh --check`, and `lint-command-structure.js` over commands, contracts and both rule folders pass. Any temporary change is made on a copy of the tree (§5.1) |
| ALC-T001 | Tighten the ceiling test in `test/integration/tests/runtime-integrity.test.sh` (D7, §3.4) to one three-file total of 12,000 bytes per copy, replacing the 17,000 and 15,000 checks, CLAUDE.md's 16,500 kept; extend the comment block with this change. Change `refine-design-prose.test.js`'s ceiling test to sum the three files. Only if the three-file total exceeds 12,000 because a rule could not be cut without losing meaning (as ALC-P001 or ALC-P002 reported), set the ceiling to the measured total and state the rule and reason in the comment (O1's fallback, §3.2); a single file over its D5 working target while the total fits leaves the ceiling at 12,000. A separate task because the total spans the two parallel trims' output, which neither owns | O1, O6, D7 | `jest` | ALC-P001, ALC-P002 | Passes on the finished tree; fails with the ceiling message when any one of the three rule files is padded until the total passes the ceiling, in either copy, checked on a copy of the tree (§5.1), never in place; `refine-design-prose.test.js` passes and reads the new ceiling. Targeted tests only (§5.1): `bats -f "byte ceilings" test/integration/tests/runtime-integrity.test.sh` and `npx jest packages/core/commands/refine-design-prose.test.js` pass |

### 4.4 Phase 3: Delivery and independent review

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| ALC-T002 | Add the delivery test (D11) to the existing scaffold BATS suite: fresh scaffold into a temp folder has `.claude/contracts/command-completion.md` and every `.claude/...` path the three rules and the contract name; an older project with a contracts folder (that scaffold with the contract file removed) refreshed with `scaffold-project.sh --refresh` has it back and passes the same path check; an older project with no `.claude/contracts/` at all, upgraded with `scaffold-project.sh --rebase` (what `/rebase-project` runs), has the contract and passes the same path check | O4, D11 | | ALC-P001, ALC-P002 | The test passes (`bats test/integration/tests/scaffold-delivery.test.sh`), with the path check run on the fresh, refreshed and rebased trees, and fails when `command-completion.md` is absent from `packages/core/contracts/`, checked on a copy of the tree (§5.1), never in place; `check-test-suites.sh` passes |
| ALC-T003 | Independent review by an agent that did not trim (code-reviewer), run last: check each rule map (D6) against the 2b58ee6e text of the three rules, confirming every rule is present with its meaning intact; compare each allow and block case of `discipline-stop.source.md` with the trimmed `autonomy.md` and `async-discipline.md`. Check O4's per-command clause (D10): read ALC-P004's list of remaining `command-status` hits and confirm none still cites a moved section, then confirm each command that sends run records or publishes names `command-completion.md` at that step or carries the instruction itself. Record the verdict and any finding under each map. A finding of a lost or changed rule goes back as a fix to the rule file before this task closes | O3, O4, O7, D10 | | ALC-P001, ALC-P002, ALC-P004, ALC-T002 | Each `docs/rules-history/<rule>.md` map carries a reviewer verdict naming 2b58ee6e; no rule recorded as lost or changed in meaning; the `docs/rules-history/command-status.md` verdict names every command that sends run records or publishes, each with the line that cites `command-completion.md` or carries the instruction, and no `command-status` hit in ALC-P004's list cites a moved section; `git diff 2b58ee6e -- packages/core/hooks/prompts/discipline-stop.source.md` and the generated `discipline-stop.prompt.md` are empty. The full battery passes: `npx jest`, `pytest packages/router/tests`, the BATS suites, `check-test-suites.sh`, `lint-command-structure.js`, `generate-hooks-artifacts.sh --check` |
| AMEND-001 | [defect] O3: The always-loaded rule now says 'a chained run leaves it [notify-complete.sh] to its caller'. The same file calls the /implement-trd that /plan --implement invokes 'the chained run', and that run must fire notify-complete.sh itself. Restore the 2b58ee6e scope, 'a `--chained` run', in both copies of command-status.md. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: .claude/rules/command-status.md:87 and packages/core/templates/claude-directory/rules/command-status.md:87, against lines 93-94 of the same file and packages/core/commands/plan.md:1410-1413; git show 2b58ee6e:.claude/rules/command-status.md:256-260 limits the skip to /sweep --chained and /verify-build --chained) | amendment — no objective recorded |  | None | [defect] O3: The always-loaded rule now says 'a chained run leaves it [notify-complete.sh] to its caller'. The same file calls the /implement-trd that /plan --implement invokes 'the chained run', and that run must fire notify-complete.sh itself. Restore the 2b58ee6e scope, 'a `--chained` run', in both copies of command-status.md. no longer holds |
| AMEND-002 | [defect] O2: IN_FLIGHT_HINT changed a passive instruction ('let /implement-trd --reconcile pick it up') into an imperative one ('then run /implement-trd --reconcile') on ordinary prompts, against the brief's rule that no meaning changes. Restore the passive form in both router.py copies and stay within the 1,400-byte budget. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/router/hooks/router.py:59-60 and .claude/hooks/router.py (byte-identical); at 2b58ee6e the text read 'and let `/implement-trd --reconcile` pick it up') | amendment — no objective recorded |  | None | [defect] O2: IN_FLIGHT_HINT changed a passive instruction ('let /implement-trd --reconcile pick it up') into an imperative one ('then run /implement-trd --reconcile') on ordinary prompts, against the brief's rule that no meaning changes. Restore the passive form in both router.py copies and stay within the 1,400-byte budget. no longer holds |
| AMEND-003 | [defect] O5: The appended 'Wording trimmed in 2026-12' sections in docs/rules-history repeat text these files already held. Trim each one to the content that is new. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: docs/rules-history/async-discipline.md 57/586, 76/592, 208/606; docs/rules-history/autonomy.md 210/~310, 247+261/316-328; docs/rules-history/command-status.md 473/478) | amendment — no objective recorded |  | None | [defect] O5: The appended 'Wording trimmed in 2026-12' sections in docs/rules-history repeat text these files already held. Trim each one to the content that is new. no longer holds |

## 5. Execution Plan

### 5.1 Phase Overview

| Phase | Focus | Prerequisites | Parallelizable Sessions |
|-------|-------|---------------|------------------------|
| 1 | Move and trim (each task ships its own test repoints) | None | ALC-P001, ALC-P002, ALC-P003 in parallel (no shared file) |
| 2 | Citations and the rule budget | Phase 1 | ALC-P004 and ALC-T001 in parallel |
| 3 | Delivery test and independent review | Phase 2 | ALC-T002, then ALC-T003 (it depends on ALC-T002 and runs last) |

**Tasks in one phase share one working tree.** So:

- Every check that proves a test fails when a file is padded or removed (ALC-P003, ALC-T001, ALC-T002, and any temporary change in ALC-P004) is made on a copy of the tree, `rsync -a --exclude node_modules <repo>/ <tmp>/`, and runs the copy's test. Never in place.
- Phase 1 and Phase 2 tasks run only the targeted tests named in their rows. `runtime-integrity.test.sh`, `notify-on-complete.test.sh` and the full `npx jest` belong to the phase gate.
- ALC-T002 needs only ALC-P001 and ALC-P002 but sits in Phase 3; ALC-T003 depends on it and runs last, so the full battery runs on a finished tree.

### 5.2 Parallelization Map

```mermaid
gantt
    title Execution Plan (no time scale - dependency order only)
    dateFormat X
    axisFormat %s
    section Phase 1
    ALC-P001 command-status and contract: p1, 0, 1
    ALC-P002 autonomy and async-discipline: p2, 0, 1
    ALC-P003 router hint: p3, 0, 1
    section Phase 2
    ALC-P004 citations: p4, after p1 p3, 1
    ALC-T001 rule budget test: t1, after p1 p2, 1
    section Phase 3
    ALC-T002 delivery test: t2, after p4 t1, 1
    ALC-T003 independent review: t3, after t2, 1
```

ALC-T002's bar starts after Phase 2 because of its phase, not because it depends on ALC-P004 or ALC-T001.

### 5.3 Critical Path

ALC-P001 (or ALC-P002) -> ALC-P004 -> ALC-T002 -> ALC-T003. ALC-T002 waits for the Phase 2 gate by its phase, not by a dependency; ALC-T003 waits for ALC-T002 by dependency.

## 6. Quality Requirements

### 6.1 Testing Requirements

| Type | Coverage Target | Source | Scope |
|------|-----------------|--------|-------|
| Unit Tests | 60% | `constitution.md` Quality Gates | Changed code: the router constants and the tests themselves; the rest is prose, covered by the pinned-wording and size tests |
| Integration Tests | 50% when applicable | `constitution.md` Quality Gates | The scaffold delivery test (ALC-T002) |

No end-to-end `[LIVE]` task: this change is prose, a hook constant and tests, and has no exercisable service path. Its observable effect (fewer bytes loaded) is measured by the size tests.

### 6.2 Code Quality Standards

`lint-command-structure.js` over `packages/core/commands/*.md`, `packages/core/contracts/*.md` and both rule folders, as the CI job "Structure and generated-artifact drift" runs it (O7).

### 6.3 Security Requirements

None. The change touches no credential, personal data or external input. The moved "Artifact links" rule that forbids publishing a document holding a credential moves intact (O3), and its sentence "Never publish a document holding a credential" also stays word for word in `command-status.md`'s artifact pointer line (D3), because `/audit-prd` and `/audit-trd` publish without carrying it.

### 6.4 Performance Requirements

Omitted: the byte budgets are O1 and O2; no latency or throughput figure was asked for.

## 7. Risk Assessment

### 7.1 Risks Imported from the Investigation

| ID | Risk | Technical Mitigation |
|----|------|---------------------|
| OQ-3 | 12,000 bytes may not be reachable with every rule kept | D5 working targets surface the gap per trim; O1's fallback: keep the rule, raise the ceiling in ALC-T001 with the reason |
| Brief | The parallel `prompt-size-reduction` plan edits `implement-trd`, `verify-build`, `create-trd`, `audit-build` and `create-prd` | D2: citation edits only, file name only; whichever merges second repoints again |

### 7.2 Technical Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|----|------|------------|--------|------------|
| TR1 | A project scaffolded before contracts existed (before 2026-08-14) has no `.claude/contracts/`. `refresh_skips_absent` (`scaffold-project.sh:349`) makes `--refresh`, which the SessionStart `runtime-refresh.sh` hook runs, skip contracts there, so until the project is upgraded the new pointer names a missing file | Low | Med | `/rebase-project` runs `--rebase`, whose engine adds every shipped file the target lacks and creates its parent folder (`scaffold-project.sh` ~2838, ~2903), so the upgrade command delivers the contract; ALC-T002 tests that path (D11). Changing `--refresh` itself is NG8 |
| TR2 | A citation outside the investigation's search list keeps naming `command-status.md` for a moved section | Med | Med | ALC-P004 searches again and its return accounts for every remaining `command-status` hit (D10); ALC-T003's review checks that list and every record-sending or publishing command (D10) |

## 8. Non-Goals (Scope Boundaries)

| ID | Non-Goal | Rationale |
|----|----------|-----------|
| NG1 | Editing `constitution.md`, `stack.md` or `verification.md` | Brief, Out of scope: owner-governed |
| NG2 | Editing other rule files, command files or agent descriptions beyond repointing a citation | Brief, Out of scope and the parallel-plan constraint |
| NG3 | Changing `discipline-stop.source.md` / `discipline-stop.prompt.md` | Brief: expected unchanged; if a change proved necessary it would need re-scoring with `test/discipline-corpus/replay/`, which this plan does not include |
| NG4 | Changing `should_skip` | Brief, Where: it decides when the hint is left out and does not need to change |
| NG5 | Updating `packages/core/templates/shipped-hashes.json` | Investigation: appended at release time, not by this change |
| NG6 | Changing CLAUDE.md or its 16,500-byte ceiling | Investigation: that ceiling stays; CLAUDE.md's "Write for someone who was not in the session" citation stays valid because D3 keeps the heading |
| NG7 | Splitting command files to shrink them | Brief: the `prompt-size-reduction` plan's job |
| NG8 | Making `--refresh` create a missing `.claude/contracts/` | `--refresh` is documented as "replace what is PRESENT; never create, never delete" (`scaffold-project.sh` ~332); O4's older project without the folder gets the contract through `/rebase-project` (`--rebase`), which ALC-T002 tests. See TR1 and OQ-6 |
| NG9 | Checking, in an adopting project, paths the rules name under `packages/` or `docs/rules-history/` | Those name the framework repository (the rules cite history as `FortiumPartners/ensemble-vnext`, `docs/rules-history/<rule>.md`), and the investigation records that `docs/rules-history/` does not exist in adopting projects. The delivery test checks the `.claude/` paths, which are what an adopting project receives |

## Verification Artifacts

None apply — this change has no UI design, no interaction diagram and renders no data; it edits rule and contract prose, a hook constant and tests.

## Verification Environment

**Environment**: local
**Refresh**: none declared (tests and libraries read the working tree)
**Cannot be checked there**: failures that occur only on the GitHub Actions runner (`verification.md` §5); how a live session in an adopting project behaves with the shorter rules, which no task here measures

## 9. Task Grounding

### ALC-P001
- **Touches:** `packages/core/contracts/command-completion.md` (new), `.claude/contracts/command-completion.md` (new), `command-status.md` in `packages/core/templates/claude-directory/rules/` and `.claude/rules/`, `docs/rules-history/command-status.md`, `packages/core/commands/verify-command-surface.test.js`, `packages/core/commands/records-ref-writers-prose.test.js`. `notify-on-complete.test.sh` and `runtime-integrity.test.sh` assert nothing that moves, so they need no edit [read]
- **Reuse:** `copy_contracts()` in `packages/core/scripts/scaffold-project.sh` (~478) already ships every `contracts/*.md`; no scaffold edit [read]. The mirror test in `runtime-integrity.test.sh` already pairs `('packages/core/contracts', '.claude/contracts')` (~234); add no new mirror test [read]. `docs/rules-history/command-status.md` already has Path B recipes (webhook, signal file, tmux, Slack, ~262-290) and the older Artifact links subsections; append only what is missing. It has no "Run records" heading [ran]
- **Replaces:** delete from both `command-status.md` copies the sections `## Notification on completion` (2,788 bytes), `## Run records go to the records ref` (1,452) and `## Artifact links` (2,797) [ran]
- **Follow:** a top-level contract like the other `packages/core/contracts/*.md`, mirrored byte for byte [read]
- **Careful:**
  - Size: the file without the three moved sections is still 7,784 bytes before the pointer lines, so about 5,000 needs roughly 3,000 more cut from the banners, readout and Enforcement [ran]
  - Pins that STAY: `runtime-integrity.test.sh` (~595) uses line-based `grep -F` for `/plan --implement\` on a sweep list`, `/sweep --chained`, `/verify-build --chained`, so do not wrap inside those strings. `verify-command-surface.test.js` ~1205 pins the NEXT phrases; ~2329 slices `### 1. DISPATCHED` to `### 2. RESUMED` and pins the no-fallback wording [read]
  - Pins that MOVE: `verify-command-surface.test.js` ~464-503 (check-skill keys, artifacts helper, "no command writes the JSON by hand", entry shape, `"version": 2`, the publishing-off sentence) and `records-ref-writers-prose.test.js` ~105 (`record-ref.js write`, `record-ref.js ensure`). Point their path maps at both contract copies [read]
  - The new contract is scanned by `publish-switch-prose.test.js`: the `Artifact({ file_path` call must sit in the same `##`/`###` section as `artifacts.js publish`, `artifacts.js record` and `--url ""`; never write `publishArtifacts: false` or `publishArtifacts is false` [read]
  - It is also scanned by the records-ref `BAD_GIT` matcher: keep a backtick between `git add`/`git commit` and `.trd-state/` [read]. CI runs `lint-command-structure.js` over contracts [read]
  - Credential rule: `audit-prd.md` ~149 and `audit-trd.md` ~137 publish but carry no credential rule and do not cite the artifact rule. Keep "Never publish a document holding a credential" word for word, on one line, in the artifact pointer line (D3) [ran]
  - Collisions: ALC-T003 writes into the same history file afterwards and may fix the rule

### ALC-P002
- **Touches:** `autonomy.md` and `async-discipline.md` in `packages/core/templates/claude-directory/rules/` and `.claude/rules/`, `docs/rules-history/autonomy.md`, `docs/rules-history/async-discipline.md`. No test file should need an edit [inferred]
- **Reuse:** both history files already hold the pre-September rule text with its headings (19,362 and 36,327 bytes); check before appending [ran]
- **Replaces:** only the longer wording and rationale; no file, function or test becomes unreachable [inferred]
- **Careful:**
  - `AUTHORIZATION_SENTENCE` in `packages/core/lib/ship-sequencer.js` (~108). `hasSentence()` collapses whitespace, but keep the sentence on one line so `grep -F` finds it [read]
  - `refine-design-prose.test.js` ~111-124 pins `/refine-design` with `--auto`, `design-setup`, `verification-setup`; ~127 sums these two files [read]
  - `verify-command-surface.test.js` ~828 requires `openPullRequest` in `autonomy.md`. ~2337 slices `async-discipline.md` from `## Orchestration pattern` to END OF FILE: it requires "end the turn", "external waits only", `dispatch-ledger.js --open`, and forbids "re-schedule" and a bold "schedule a wake" anywhere after that heading; no `stop: true` in the file [read]
  - `notify-on-complete.test.sh` Layer 2b is an empty heading: d5156364 deleted its tests, so nothing there pins these files [read]
  - More than "Orchestration pattern" is cited: `## Override` (`docs/reference/hooks.md` ~81, ~328), `## Enforcement` of autonomy (~320), and the FOUR cases BY NUMBER ("case 1" `create-design.md` ~86, "case 2" `plan.md` ~113 and `implement-trd.md` ~209, "case 3" `rebase-project.md` ~182), "Judgment B" (`ship-setup` and `verification-setup` SKILL.md). Keep headings and numbering [read]
  - Size: 16,911 bytes today against a 7,000 working target, a 59% cut [ran]
  - Collisions: ALC-T003 may edit all four files afterwards

### ALC-P003
- **Touches:** `packages/router/hooks/router.py`, `.claude/hooks/router.py`, `packages/router/tests/test_router.py`, `docs/reference/hooks.md` (§5, ~170). `packages/full/hooks/router.py` is a symlink; leave it [ran]
- **Reuse:** `hint = FRAMEWORK_HINT + (IN_FLIGHT_HINT.format(feature=in_flight) ...)` in `main()` and `should_skip()` stay as they are [read]. The hooks mirror is already checked by `runtime-integrity.test.sh` PAIRS [read]
- **Replaces:** the separate PROPORTION, CLOSE THE TURN and DECIDE, DON'T DEFER bullets (their guidance moves into the header and DECIDE AND CLOSE, D9), the `ENSEMBLE — orient before answering:` header and the long FLOW text; in `hooks.md` the whole "seven bullets" paragraph, including its mention of `/refine-verification` and `/verify-build` [read]
- **Careful:**
  - Today: 3,744 and 743 bytes, the latter including its two leading newlines and `{feature}` [ran]. With the base hint at 900, the in-flight text has 500. A draft of D9's content measured 893 and 1,241 (review, 2026-12-21); trim FLOW for margin
  - Keep the literal `FRAMEWORK_HINT = """..."""` form: `runtime-integrity.test.sh` ("every command the router banner names") regex-parses it [read]
  - `test_router.py` pins: "subagents", "skill", ".claude/rules" (~1007); "IN FLIGHT: {feature}", "AMENDMENT", "not a new /plan", "--reconcile" (~1186); **"objectives be satisfied with" and "LATER"** (`test_carve_out_carries_the_relevance_test`, ~1224), which D9's keep-list includes; "IN FLIGHT" absent from the base hint (~1233); first `/audit-build` before first `/close-feature`, `/task`, `/ship-build` (~1456). These are raw substring checks, so a line wrap inside a phrase fails them [read]
  - `IN_FLIGHT_HINT` goes through `.format()`: no other braces [read]
  - The hint is injected only on NON-slash prompts (`should_skip`), so a rule scoped to "every workflow command" does not stand in for a dropped bullet; this is why D9 keeps all three in compressed form [read]
  - The budget test reads the constants by path with `ast.literal_eval`, because `test_router.py` already does `sys.path.insert(0, HOOKS_DIR)` and `from router import ...` (~24-27), so the vendored copy cannot also be imported as `router`. Resolve both paths from the test file's location, so a run inside a copy of the tree measures the copy [read]
  - Collision: ALC-P004 also edits `docs/reference/hooks.md` (§2 row 5 and §7), after this task

### ALC-P004
- **Touches:** each command also in `.claude/commands/` [ran]:
  - Run records: `amend.md` ~206, `implement-trd.md` ~1652, `plan.md` ~1394, `sweep.md` ~165, `task.md` ~203, `refine-verification.md` ~355, `verify-build.md` ~999 and ~729 ("records-ref rule in `command-status.md`", no heading named)
  - Artifact links: `audit-build.md` ~443, `audit-docs.md` ~142, `create-prd.md` ~841, `refine-prd.md` ~250, `create-trd.md` ~1272, `refine-trd.md` ~284, `implement-trd.md` ~2993, `plan.md` ~1381, `verify-build.md` ~972, `packages/core/contracts/design-commands.md` ~213 and ~206 (the "failure is never fatal" rule, which moves) plus its `.claude/contracts` copy
  - Path A/B/C and notification: `verify-build.md` ~961, `task.md` ~255, `plan.md` ~1410, `packages/core/hooks/hooks.manifest.json` ~156, `docs/reference/hooks.md` ~111, ~361 and ~401, `docs/reference/README.md` ~169 (cites `command-status.md` for the readout, artifact link and notification together), `docs/guides/stop-hook-notification.md` ~18, `docs/guides/PROCESS.md` ~635, `docs/guides/ARCHITECTURE.md` ~256 (table row lists artifact links and notifications under `command-status.md`)
  - Generated: `init-project.md` ~598 and `rebase-project.md` ~266, plus both copies in `packages/full/commands/plugin-only/`
  - Artifact failure rule for design commands: `docs/reference/design.md` ~170 (it overrides `command-status.md`'s "a failed link is never fatal") [ran]
  - Code comments: `packages/core/lib/fix-plan.js` ~199 and its `.claude/lib/fix-plan.js` mirror; `packages/core/lib/fix-plan.test.js` ~62 ("command-status.md Path B") [ran]
  - Tests: `test/integration/tests/notify-on-complete.test.sh` (the `ARTIFACT_CMDS` line and the Layer 2c header comment only)
- **Reuse:** the "Path B" text in `init-project.md`/`rebase-project.md` is generated from the manifest `description`: edit the manifest and run `generate-hooks-artifacts.sh`, never the block by hand [read]. Check the grep against the publisher list in `publish-switch-prose.test.js` (`sites`) and the records-writer roster in `records-ref-writers-prose.test.js` (`TOUCHED`/`WRITE_COUNTS`), so no command that publishes or writes records is missed [read]
- **Replaces:** `ARTIFACT_CMDS` in `notify-on-complete.test.sh` (~628) is declared and never used; delete it. The Layer 2c header comment (~620-626) still says the layer tests per-command pointers and names `command-status.md` as the convention's home; its tests now cover shipped settings only (`publishArtifacts`, `openPullRequest`, the Stop-hook block cap), so say that [ran]. The stale title "Orchestration pattern: the scheduled nudge" in `implement-trd.md` ~3254 and `hooks.md` ~424 names a heading that does not exist [ran]
- **Careful:**
  - The generator writes `packages/core/commands` and `.claude/commands` only. Copy the result to `plugin-only/` by hand or `init-project.test.js` and `runtime-integrity.test.sh` fail [read]
  - Change only the parenthetical in `### Artifact link (see ...)` and `### 9.0a Artifact link`: `verify-command-surface.test.js` (~458, ~1892, ~2061, ~2072) splits on those headings [read]
  - Do not add or remove any `record-ref.js write` occurrence: `WRITE_COUNTS` pins exact numbers [read]
  - Several citations wrap across lines (`task.md` "Path" / "A", `verify-build.md` ~961, `amend.md` ~206), and some name no heading, so a heading grep alone under-reports [ran]
  - There is no per-command pointer assertion, and D10 adds none: commit d5156364 deleted them on purpose [ran]. `close-feature.md` and `ship-build.md` write records but cite no records rule; they carry the instruction themselves, which O4 allows [ran]
  - The parallel `prompt-size-reduction` plan edits `implement-trd`, `verify-build`, `create-trd`, `audit-build`, `create-prd`: citation edits only
  - `fix-plan.js` ~199 cites `command-status.md` for two things: nothing may follow COMMAND COMPLETE (the banner, which stays) and exactly-once notification (Path B, which moves). Name the contract for the second and keep the first. `fix-plan.test.js` ~42 is banner-only and stays [read]
  - `test/fixtures/rebase-engine/older/commands/plan.md` names `command-status.md`; it is a frozen older project the rebase tests read. Do not edit it [ran]
  - Collision: `docs/reference/hooks.md` with ALC-P003, ordered by the dependency

### ALC-T001
- **Touches:** `test/integration/tests/runtime-integrity.test.sh`, `packages/core/commands/refine-design-prose.test.js` [read]
- **Reuse:** the existing `@test "the rule files' and CLAUDE.md's byte ceilings hold, in both copies"` (about line 603). Its `for dir in ".claude/rules" ".../templates/claude-directory/rules"` loop already covers both copies; add no new test or file [read]
- **Replaces:** in that test, the `combined -gt 17000` check, the whole `status_bytes` / `-gt 15000` check and their two error messages; in its comment, the lines giving `<= 17000` / `<= 15000` and the command-status.md ceiling history (12500 -> 15000), which would describe a ceiling that no longer exists. Keep the CLAUDE.md `claude_md_bytes -gt 16500` check and its history [read]. In `refine-design-prose.test.js`, replace the title `'the two rule files fit the 17000-byte ceiling or the ceiling is raised with a reason'` and the two-file sum [read]
- **Follow:** the comment block's "It went X -> Y for <change>" form [read]
- **Careful:**
  - `refine-design-prose.test.js` reads the ceiling with `sh.match(/\$combined" -gt (\d+)/)`, so keep the variable name `combined` and the `[ "$combined" -gt N ]` shape, with a literal number. Its `size()` helper reads `.claude/rules` only [read]
  - No other test or doc states these ceilings (searched `test`, `packages`, `CLAUDE.md` for 17000 / 15000) [ran]
  - Today the three files total 31,731 bytes (14,820 + 9,143 + 7,768), so the new ceiling fails until ALC-P001 and ALC-P002 land [ran]
  - Baseline before this work: `runtime-integrity.test.sh` and `refine-design-prose` pass [ran]
  - The same file's sweep-chain test pins three strings in `command-status.md`, and its parity tests fail when only one copy of a rule is edited [read]. So the padding check trips parity too; confirm the failure is the ceiling message
  - ALC-P004 runs in the same phase and the same working tree. Make the padding check on a copy of the tree (`rsync -a --exclude node_modules`) and run the copy's ceiling test, never in place (§5.1). `REPO_ROOT` is derived from the test file's location (~42), so the copy measures itself [read]

### ALC-T002
- **Touches:** `test/integration/tests/scaffold-delivery.test.sh`. This is the suite D11 means: its `setup_file` runs the real scaffold with `packages/full` into `$TREE`. `packages/core/scripts/scaffold-project.test.sh` also scaffolds, but per test [read]
- **Reuse:** `$TREE`, `$SCAFFOLD`, `$PLUGIN_DIR` from `setup_file` [read]. No scaffold change: `copy_contracts()` in `scaffold-project.sh` copies every `contracts/*.md`, and under `--refresh` logs `Added contract: <name>` for a missing one [read]. For the no-folder case, `--rebase` renders the plugin into a temp tree and its engine copies every rendered file the target lacks (`scaffold-project.sh` ~2838, `cats[cat]["added"]`), creating the parent folder (`write_file`, ~2903); `contracts` is one of its ten categories [read]. It needs no git repository (the git steps warn and skip) [read]
- **Follow:** `@test "refresh keeps an owner's openPullRequest and backfills never when absent"` (own `mktemp -d`, `git init`, scaffold, mutate, `--refresh`, `rm -rf`); `every payload directory is actually populated` for collecting all misses before failing [read]; `packages/core/scripts/rebase-engine.test.sh` (`_make_target`, `_res` over the `REBASE_RESULT` line) for driving `--rebase` and reading its result [read]
- **Careful:**
  - `$TREE` is shared by every test in the file; build the older-project case in its own temp tree [read]
  - `refresh_skips_absent` skips contracts only when the `.claude/contracts` directory is absent, so remove the one file and leave the directory [read]
  - Read the paths from the delivered files in the scaffolded tree. Strip trailing periods, and fail if the extracted list is empty or lacks `contracts/command-completion.md`, or the loop passes vacuously [inferred]
  - Today the three rules name 7 `.claude/` paths (dispatch-ledger.js, notify-complete.sh, artifacts.js, record-ref.js, async-discipline.md, ship.md, settings.json) and all exist in a fresh scaffold [ran]
  - `packages/full/contracts` is a symlink to `../core/contracts`, so the "absent from packages/core/contracts" mutation does reach the scaffold [ran]. Make it on a copy of the tree (`rsync -a --exclude node_modules`, which keeps that relative symlink pointing inside the copy) and run the copy's suite, never in place (§5.1); `REPO_ROOT` comes from the test file's location (~21) [inferred]
  - Run one path check (a helper) on all three trees: fresh, refreshed and rebased. The refreshed tree is a separate temp scaffold with only `command-completion.md` removed; the rebased tree is another with the whole `.claude/contracts/` removed [inferred]
  - That a fresh scaffold with its contracts folder removed rebases without a conflict or refusal is unproven; read `REBASE_RESULT` and fail on an `error` [inferred]
  - A negated `! cmd` does not fail a bats test unless it is the last line [read, comment in runtime-integrity.test.sh]

### ALC-T003
- **Touches:** `docs/rules-history/command-status.md`, `docs/rules-history/autonomy.md`, `docs/rules-history/async-discipline.md` (verdict under each map). Only on a finding: the rule file or `command-completion.md` plus its mirror, or a command citation plus its `.claude/commands/` copy [read]
- **Reuse:** `git show 2b58ee6e:.claude/rules/<rule>.md` for the old text; the working tree differs from 2b58ee6e only under `docs/plans/` in tracked files, so the rules have not moved yet [ran]. The existing test `discipline prompt files match what build-judge-prompts.js generates` already proves the generated prompt matches its source [read]
- **Follow:** the battery as CI runs it (`.github/workflows/ci.yml`) [read]:
  - `npx jest`
  - `pytest packages/router/tests`
  - `./packages/core/scripts/check-test-suites.sh` (runs every `*.test.sh` outside `test/evals/`; uses `mapfile`, and bash 5.3 is on PATH here [ran])
  - `node packages/core/scripts/lint-command-structure.js packages/core/commands/*.md packages/core/contracts/*.md .claude/rules/*.md packages/core/templates/claude-directory/rules/*.md`
  - `./packages/core/scripts/generate-hooks-artifacts.sh --check`
- **Careful:**
  - The judge's allow and block cases are the "Case A" and "Case B" sections of `packages/core/hooks/prompts/discipline-stop.source.md`. It reads nothing from the rule files, and its Case B list is narrower than autonomy.md's (for example it always allows asking before push, merge or deploy). Check for contradiction, not for identical lists [read]
  - A fix that restores a lost rule must go into both copies, and can push the total past the ceiling ALC-T001 set; re-run `runtime-integrity.test.sh` and `refine-design-prose` afterwards, and raise the ceiling with its reason if needed [inferred]
  - ALC-P001 writes only `docs/rules-history/command-status.md`, and ALC-P002 only `autonomy.md` and `async-discipline.md` there (D6); this task appends a verdict to each after both, ordered by its dependencies
  - O4's per-command clause (D10) has no test, so this review is its only independent check. Start from ALC-P004's hit list, then find the commands that send run records or publish: `grep -ln "record-ref.js write\|artifacts.js publish\|Artifact(" packages/core/commands/*.md` lists 17 today (amend, audit-build, audit-docs, audit-prd, audit-trd, close-feature, create-prd, create-trd, implement-trd, plan, refine-prd, refine-trd, refine-verification, ship-build, sweep, task, verify-build) [ran]. Citations can wrap across lines, so read each step, not only the grep hit. `close-feature.md` and `ship-build.md` carry the instruction themselves, which O4 allows; `audit-prd.md` and `audit-trd.md` publish without citing the artifact rule and rely on D3's always-loaded credential line [ran, from ALC-P001/ALC-P004 grounding]
  - A citation fix found here edits a command and its `.claude/commands/` copy, citation only (NG2)
  - This task depends on ALC-T002 and runs last, so the full battery runs with the delivery test in place; ALC-T002's mutation check ran on a copy of the tree, so no source file is missing

### AMEND-001

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-002

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-003

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Open Questions

| ID | Question | What I assumed | Why it matters | If I'm wrong |
|----|----------|----------------|----------------|--------------|
| OQ-1 | Exact budgets (owner-only) | 12,000 / 900 / 1,400 bytes, as the investigation's default | They set every trim target | Re-set the ceilings in ALC-T001 and ALC-P003's test |
| OQ-2 | Where step-only rules live (owner-only) | A shipped contract (D1), as the investigation's default | Adopting projects must have the file | Move the contract and repoint |
| OQ-3 | Is 12,000 bytes reachable with every rule kept? | Unproven; the fallback raises the ceiling with a stated reason | Decides whether O1 ends at 12,000 or above | Nothing breaks; the raised figure and reason are recorded |
| OQ-4 | Contract name | `command-completion.md` (investigation suggested `command-records.md`, author's choice) | Cited by ~20 files | A rename is a mechanical repoint |
| OQ-5 | Does "fails when any one of the three rules passes its budget" mean per-file budgets? | No: O1 states one total, so the test enforces the total only; padding any one file past the total fails it. D5's per-file figures are targets | Per-file gates would be invented thresholds | Add per-file ceilings in ALC-T001 |
| OQ-6 | Should refreshing a project with no `.claude/contracts/` create it? | No (NG8): `--refresh` never creates a folder. O4's "older project" is not narrowed: one with the folder gets the file from `--refresh`, one without it gets it from `/rebase-project` (`--rebase`), and ALC-T002 tests both | Until it runs `/rebase-project`, a project from before 2026-08-14 has a dangling pointer, as it already does for every other contract | A separate change to `copy_contracts` |
| OQ-7 | Which hint bullets to drop | Closed: none is dropped. PROPORTION folds into the header; CLOSE THE TURN and DECIDE, DON'T DEFER merge into DECIDE AND CLOSE (D9) | The brief lists what must stay, not what may go | Nothing to restore |
| OQ-8 | Hint measured on raw constants or on emitted context? | Raw constants (D8), matching the brief's measurement | Changes the measured size by the marker line and feature name | Re-base the test on `additionalContext` |

## Could Not Verify

State after the delivered-code audit of 2026-12-21 (/audit-build; five of five verifiers reported, against `docs/plan/fix-always-loaded-context.investigation.md`). The three rows the plan carried were checked on the delivered tree and are resolved, so they are removed:

- The trims reached the target: the three rules total 12,000 bytes in each copy (`command-status.md` 4,638, `autonomy.md` 4,259, `async-discipline.md` 3,103; template and vendored byte-identical), and the step-only text moved to `command-completion.md` (7,445 bytes). O1's fallback was not needed.
- No citation of a moved section still names `command-status.md` (`rg` across `packages`, `.claude`, `docs/guides`, `docs/reference`, `test/integration` for the moved headings beside `command-status` finds none), matching ALC-T003's recorded verdict.
- A project with no `.claude/contracts/` upgraded with `--rebase` gets the contract and every path the rules name: `test/integration/tests/scaffold-delivery.test.sh` test 7 passes (18 of 18 in that suite).

What this audit found wrong is reported in its readout, not here.

| Claim | How I'd check it | Why this audit did not check it |
|-------|------------------|---------------------------------|
| A live session in an adopting project behaves the same with the shorter rules and hint (banners, notify call, no mid-command pause, no unbacked async claim) | Headless fixture sessions (`verification.md` §1 `fixtures`) running a command end to end, and a `test/discipline-corpus/replay/` run | Out of scope: the project's verification level is unit-only, no task here is `[LIVE]`, and §Verification Environment names it as not checked; this audit read text and ran unit-level tests only |
| The suites pass on the GitHub Actions runner | The CI run on the pushed branch | Not reproducible from this machine (`verification.md` §5); the phase checkpoints record the local battery green |
