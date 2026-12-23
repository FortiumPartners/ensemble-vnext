# TRD: /plan runs /refine-trd before it builds

**Version**: 1.0.1
**Status**: Draft
**Created**: 2026-12-22
**Last Updated**: 2026-12-22
**Author**: @technical-architect
**Source PRD**: [docs/plan/plan-runs-refine-trd.investigation.md](../plan/plan-runs-refine-trd.investigation.md) (a `/plan` investigation record; there is no PRD)
**Kind**: change
**Task ID Prefix**: REFCH

---

## Changelog

| Version | Date | Changes | Author |
|---------|------|---------|--------|
| 1.0.0 | 2026-12-22 | Initial TRD creation | @technical-architect |
| 1.0.1 | 2026-12-22 | `/audit-trd`: `plan.md` sentences that refine makes untrue are named in D2, §3.3 and REFCH-B004; `refineTrdRecommended` stated as reported only; wrong parser reason in D4 corrected; `--publish` passed on to the chained refine; control runs scaffold with their own plugin's script; the phase-gate check in O7 reads what `implement.json` holds; three dependencies that carried nothing dropped; two claims confirmed and removed from Could Not Verify | @technical-architect |

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | With the implement flag, at medium weight, when open questions still stand in the TRD after audit-trd, /plan runs /refine-trd unattended (auto and chained flags) and chains /implement-trd only after it, for every kind (defect, change, refactor). Without the implement flag /plan keeps naming /refine-trd in NEXT. | investigation O1 (owner brief, 2026-12-21) | yes |
| O2 | /refine-trd accepts the /plan investigation record as the source of a PRD-less TRD: Provenance and Omission are judged against that record plus changelog rulings, the readout names it as SOURCE, and a requirement the record sources is never struck. | investigation O2 (owner brief; owner ruling 2026-12-22) | yes |
| O3 | /refine-trd has a chained mode: no banner, no notify-complete.sh, one return line (complete, or STUCK with the reason) plus its OWNER-CALL decisions, and it still records its artifact. | investigation O3 (owner brief) | |
| O4 | When refine returns STUCK in chained mode, /plan builds nothing and ends COMMAND STUCK naming the contradiction. | investigation O4 (owner brief, default taken) | yes |
| O5 | The final readout of a chained build leads DECISIONS with refine's OWNER-CALL decisions, each named in words with its id. | investigation O5 (owner brief) | |
| O6 | autonomy.md (template and vendored copy) names the auto flag as the non-interactive mode of /refine-prd and /refine-trd and says a chained run ends on its caller's banner. | investigation O6 (owner brief) | |
| O7 | Live proof in the fixtures environment: at least 3 runs of /plan with the implement flag show refine before the build, questions closed, no sourced requirement struck, the build still passing gate and audit, OWNER-CALLs leading the readout; added wall time and tokens reported against the same change without refine. The change must be better in at least one of quality, time or tokens and worse in none. | investigation O7 (owner brief; owner rulings 2026-12-21) | |

An OWNER-CALL is a question that was the owner's to answer and that `/refine-trd --auto` decided
in their absence, with its reasoning recorded so they can overturn it.

## Intended Change

**Before** (from the investigation, checked 2026-12-22 on this branch): at medium weight `/plan`
writes and audits a TRD, then, for `kind: change` only, names `/refine-trd` in NEXT and never runs
it. With `--implement` the build starts over any questions still open.
`packages/core/commands/refine-trd.md` mentions neither a chained mode nor the investigation
record, and only the owner can start it.

**After**, each checkable:

1. `verification()` in `plan-weight.js` reports `refineTrdRecommended: true` for any kind at
   medium when `openQuestionCount > 0`.
2. `/plan --implement` calls
   `Skill({skill:"refine-trd", args:"docs/TRD/<slug>.md --auto --chained --source docs/plan/<slug>.investigation.md"})`
   after `audit-trd` and before anything that reads the final TRD: the grounding report, Step 6a
   (lock the objectives) and Step 7 (the hand-off). `--publish` is appended when the `/plan` run
   carried it.
3. `grep -c "non-interactive"` on the `autonomy.md` template prints 0 (was 1); `grep -c "never
   invoked"` on `plan.md` prints 0 (was 1); `grep -c` for `chained` and for `investigation.md` on
   `refine-trd.md` each print more than 0 (both were 0).
4. New prose tests pin 1 to 3 and the ordering. They fail before the change and pass after.
5. The full battery (Jest, BATS, pytest) stays green.

---

## 1. Overview

### 1.1 Technical Summary

`/plan` gains one step between its audit and its hand-off. It counts the open questions with
`trd-parser.js`. At zero nothing changes. Above zero it reads one new contract file,
`.claude/contracts/plan-refine.md`, which either names `/refine-trd` in NEXT (no `--implement`) or
runs it unattended and confirms, by counting again, that nothing is left open. `/refine-trd` gains
`--chained` and `--source`, and records what it closed in a table inside the TRD.
`/implement-trd`'s final readout reads that table, so the decisions taken on the owner's behalf are
the first thing they see. Almost all of this is prompt text; the only library change is one
condition in `plan-weight.js`, in a value `/plan` no longer reads (§3.1).

### 1.2 Key Technical Decisions

| ID | Decision | Choice | Serves Objective | Rationale | Alternatives Considered |
|----|----------|--------|------------------|-----------|------------------------|
| D1 | How `/plan` reaches `/refine-trd` | `Skill()` with `--auto --chained --source`, plus `--publish` when the `/plan` run carried it (as `/plan` already does for its other chained calls that publish; without it refine would resolve publishing off and clear the stored link). Remove `disable-model-invocation: true` from `refine-trd.md` and move its guard (against being picked up by accident) into the description, which opens on where the command sits in the pipeline, not on how a user phrases the task | O1, O3 | The flag exists to refuse exactly this call. The same remedy was used for the audits and `/refine-verification` in 4.13.7. `docs/TRD/plan-weight-router.md` D5 says stages are reached through a workflow and never `Skill()`, because a chained command prints its own banner; `--chained` removes that reason, and `/refine-trd` has no workflow script | `/plan` following `refine-trd.md` inline: a second way to run one command. A new workflow script: no need. Revisit if live runs show the new description being picked up by accident |
| D2 | Where the `/plan` side lives | A new contract, `packages/core/contracts/plan-refine.md`, read only when questions stand. `plan.md` keeps a short count-and-pointer that replaces the "named, never invoked" subsection, plus one clause in the sweep fold-back, and rewords the sentences that running refine after the audit makes untrue (listed in §3.3) | O1, O4 | `plan.md` is 80,416 bytes against a held ceiling of 80,418 (`command-size.test.js`), whose stated remedy is moving text out. Deleting the old subsection frees 795 bytes; a trial wording of everything that replaces it took about 500 | Raising the ceiling: the test forbids it without a recorded reason. Revisit when `plan.md` is split into a core and step files |
| D3 | How open questions are counted | By code: `node .claude/lib/trd-parser.js <trd>`, field `openQuestionCount`, both to decide and to confirm afterwards. A "Malformed Open Questions row" warning, or a count that cannot be read, is treated as not zero. Zero means all of: count 0, no malformed warning, and the `Open Questions` section absent, empty or reading `none` (questions written as bullets, or in a table with no ID column, count 0 with no warning) | O1, O4 | The CLI already prints both fields. The parser skips a malformed row, so the bare count could say 0 with a question standing | The model counting by eye: not repeatable. A new library function: the CLI already answers. Revisit if question rows gain an in-place "closed" state |
| D4 | How refine closes a question | It writes the answer into the task or criterion affected, removes the row from the open-questions table, and adds a row to a level-2 `Decided Questions` section placed directly before the open-questions section: ID, Question, Decision, Reasoning, Verdict (`answered`, `default` or `OWNER-CALL`). Both modes use it; an interactive answer is `answered`, citing the owner and the date | O1, O5 | Removing the row is what makes the second count mean something. The table is saved with the TRD, so it survives a compaction and reaches the final readout. The heading must not contain the words "Open Questions", because `findSection` takes the last heading that does. It must stay level 2: a level-3 or deeper heading under the open-questions section has its rows counted as open, while a level-2 table is not counted on either side (all three run through the parser). Placing it before is reading order only | Marking rows decided in place, as some older TRDs do: the count never falls. Passing the decisions only in the reply: lost on compaction. Revisit if a consumer needs them as parsed data; then add a parser field |
| D5 | What counts as the source | `--source <path>` when given; otherwise the file the TRD's `Source PRD` header names, when it exists; otherwise `docs/plan/<trd basename>.investigation.md`, when it exists. The changelog rulings are always added, as today. A `--source` path that does not exist is STUCK. When none resolves, behaviour is as today | O2 | `create-trd` writes the record's path into the header, so a hand-run refine works without the flag, while `/plan` names the file and leaves nothing to inference | `--source` only: a hand-run refine would still judge the TRD against nothing. Revisit if TRDs gain another kind of source |
| D6 | Requirements that may not be touched | (a) Nothing the source carries is struck or lowered. (b) When the TRD or its source record carries `**Source spec**:`, the named spec section is also source: the Objectives table is never edited and no task serving one of its criteria is struck. An open question about such a criterion closes with the criterion as written, recorded as an OWNER-CALL | O2 | On the spec path the header reaches the TRD only at Step 6a, after refine, so the rule must also look at the record. Criteria folded back from a sweep are in the spec but not in the record, so judging against the record alone would strike them. `trd-authoring.md` "Locked scope" already forbids editing them | Skipping refine on the spec path: leaves the questions O1 wants closed. Revisit if Step 6a moves ahead of the audit |
| D7 | Shape of the chained return | OWNER-CALL lines, then one `[STATUS: /refine-trd] RETURN → ...` line, printed as reply text. `--chained` implies `--auto`. The artifact section runs unchanged. No banner, readout or `notify-complete.sh` | O3 | Same shape as `audit-build-chained.md`. `Skill()` runs in the caller's session, so no tool result carries the line; it exists only if printed. `notify-complete.sh` would switch off the autonomy judge mid-run | A result file on disk: another record to clean up, when the TRD already carries the decisions. Revisit if live runs show the line being dropped. **AMENDED 2026-12-22:** they did. The lines stay in refine's instructions but nothing depends on them |
| D8 | When `/plan` refuses to build | Any of: refine returns STUCK; refine ends with no return line; the second count is not zero. `/plan` then ends `COMMAND STUCK` through its existing ending (record the TRD, write the records ref, readout, banner, `notify-complete.sh` with `stuck`). Refine runs at most once per audit and is never retried | O4 | The two extra cases are the same fact, "refine did not finish", seen from disk. No retry, because a contradiction needs a person | Building anyway with the questions listed: contradicts O4. Revisit if non-contradiction STUCKs turn out to be common. **AMENDED 2026-12-22 (AMEND-005):** the only trigger is the second count not being zero, so a chained refine that is STUCK leaves the contradiction standing as an open-question row. OWNER-CALL (2026-12-22): `/plan` decides whether to build from the TRD's open-question count alone, not from a printed RETURN line. Live runs on the reworked wording still printed no line (AMEND-004 evidence: normal-1, normal-2, stuck-1, stuck-3). |
| D9 | Where the final readout gets the OWNER-CALLs | `implement-trd-9-completion.md` DECISIONS opens with one line per `OWNER-CALL` row of the TRD's `Decided Questions` table, on any build of such a TRD. When `/plan` itself ends the run after a refine, its own DECISIONS opens the same way | O5 | `/plan` chains `/implement-trd` as its last act and prints nothing after it, so that readout is the only one the owner sees. Reading the TRD covers more than the chained case and needs no flag | A flag carrying the decisions through `/implement-trd`'s arguments: long text in an argument string. Revisit if owners find repeats noisy on re-runs |
| D10 | Rule-file edits | Edit `autonomy.md` and `command-status.md` in place, keeping the three discipline rule files within 12,000 bytes by trimming words in the same paragraphs | O6, O3 | They total 11,999 bytes, and both `runtime-integrity.test.sh` and `refine-design-prose.test.js` enforce 12,000. A straightforward wording measured 16 bytes over, so a trim is needed | Raising the ceiling: these files load in every session. Stating the rule only in a contract: O6 names `autonomy.md`. Revisit only with the owner |
| D11 | How the live proof is run | One opt-in smoke scenario, reusing the 14-handler fixture of `plan-medium-weight.sh` through a shared helper, plus a small transcript checker with unit tests. Three runs on this branch and three controls on the merge-base plugin, same fixture and prompt; each project is scaffolded by the script inside the plugin tree it tests, because the script takes the rule files from its own tree. A run whose TRD had no open question after the audit does not exercise the change: it is recorded and replaced | O7 | O7 asks for at least 3 runs and a comparison with the same change without refine. Equal arms allow comparing ranges, as release 4.17.20 did. Refine's own share is also read from the transcript, because run-to-run spread may hide it | One control: cannot tell a cost from spread. Reading transcripts by eye: not repeatable. Revisit the run count if the ranges are too wide to read |
| D12 | Record the reversal of an earlier decision | Add an inline AMENDED note to `docs/PRD/plan-weight-router.md` D5 and AC-F6.3 and to `docs/TRD/plan-weight-router.md` AC-F6.3, pointing here | O1 | Those rows say refine is "recommended only". Left alone they contradict the code, and inline AMENDED is this repository's convention | Rewriting the rows: loses the history. Revisit never; this is a record |

### 1.3 Technology Stack

| Layer | Technology | Purpose | Notes |
|-------|------------|---------|-------|
| Prompts | Markdown | `plan.md`, `refine-trd.md`, contracts, rules | `stack.md` |
| Library | JavaScript, Node 18+ | `plan-weight.js`; `trd-parser.js` unchanged | `stack.md` |
| Tests | Jest, BATS | Prose and library tests; mirror and byte-ceiling checks | `stack.md` |
| Live proof | Bash, headless `claude --print` | Smoke scenario | `verification.md` row `fixtures` |

### 1.4 Integration Points

| System | Type | Direction | Notes |
|--------|------|-----------|-------|
| `/implement-trd` | `Skill()` from Step 7 | Out | Arguments unchanged; it now builds a TRD with no open questions |
| `audit-trd` workflow | `Workflow()` | In | Runs before refine; refine's edits are not audited again (TR2) |
| `spec-scope.js` | CLI | Out | Step 6a runs after refine, so a refine edit to a locked objective is overwritten or reported by `check` |

---

## 2. System Architecture

### 2.1 Architecture Overview

The new part is the block between the audit and the grounding report.

```mermaid
flowchart TD
    A["audit-trd"] --> C{"trd-parser.js:<br/>questions still open?"}
    C -->|"none"| G["Grounding report, Step 6a, Step 7"]
    C -->|"some, no --implement"| N["NEXT names /refine-trd"] --> G
    C -->|"some, --implement"| R["/refine-trd --auto --chained --source record"]
    R --> Q{"recount is zero?"}
    Q -->|"yes"| G
    Q -->|"no"| S["COMMAND STUCK: /plan<br/>nothing built"]
    G -->|"--implement"| I["/implement-trd: readout leads with OWNER-CALLs"]
```

### 2.2 Component Architecture

#### 2.2.1 `plan-refine.md` (new contract)
**Responsibility**: the whole procedure for a medium TRD with questions still open.
**Interfaces**: read from `plan.md` §5b and from Step 7a's fold-back.
**Dependencies**: `trd-parser.js` CLI, `/refine-trd --chained`.

#### 2.2.2 `/refine-trd`
**Responsibility**: close the questions, run the challenge pass, update the TRD.
**Interfaces**: `--auto`, `--chained`, `--source`, `--publish`; the RETURN line; the `Decided Questions` table.

#### 2.2.3 `/implement-trd` Step 9 readout
**Responsibility**: put OWNER-CALL rows first in DECISIONS.

### 2.4 State Management

No new state file. The decisions live in the TRD. `/plan` writes `.trd-state/current.json` only when
work begins, so a STUCK run leaves it alone.

---

## 3. Technical Specifications

### 3.1 `plan-weight.js`

`refineTrdRecommended` becomes `weight === 'medium' && openQuestionCount > 0`, for every kind. The
name and the signature stay. In the pinned 18-row truth table exactly two rows flip to true:
defect/medium/1 and refactor/medium/1.

This value does not drive `/plan`. Its one reader is the `node -e` call that §3.3 deletes; from then
on `/plan` decides on the count itself (D3), because a malformed row can make the count 0 while a
question stands. The field is corrected and kept, read by its unit test only, because the
investigation asks for it ("Intended Change" item 1) and the old value would be wrong.

### 3.2 `/refine-trd`

**Arguments**: `[path-to-trd] [--auto] [--chained] [--source <path>] [--publish] [feedback]`. Flags,
and the value of `--source`, are stripped before the rest is read as feedback.

**Behavior**:
- `--chained` is for callers only and implies `--auto`. It runs both passes (answering and
  challenge). Rejected: skipping the challenge pass in the chain because `audit-trd` just ran the
  same checks. The source protections of O2 are stated for refine's own checks, and the owner asked
  for `/refine-trd` in the chain, not part of it; revisit if the live proof shows the repeat costs
  time or tokens with no gain.
- Source resolution follows D5. Phase 1's Provenance and Omission checks and Phase 1b's definition
  of the source use the resolved file plus the changelog rulings; the readout's `SOURCE:` line names it.
- D6(a) binds the command, not the owner: an owner's answer in interactive mode is a ruling, so
  "drop O3" is applied and cited in the changelog. D6(b), the spec lock, holds in both modes.
- Questions close as D4 describes. An emptied open-questions section reads `none`. A TRD that
  already has a `Decided Questions` table gets rows appended.
- With `--chained` the command prints these lines as reply text, then continues the caller's next
  step in the same turn (the pattern in `audit-build-chained.md`); they never end the turn:

```
OWNER-CALL <what was decided, in plain words> (<id>): <decision>. Why: <reason>
[STATUS: /refine-trd] RETURN → complete, <n> questions closed, <k> OWNER-CALL
```

or

```
[STATUS: /refine-trd] RETURN → STUCK: <the contradiction in plain words, with both ids>
```

- The artifact section (ask the resolver, publish if on, always record) runs before those lines.
- Without `--chained`, the banner, readout and notify behaviour is unchanged.

**Error Handling**:
- Two parts of the TRD contradict each other: STUCK, as the non-interactive mode already does.
- `--source` names a missing file: STUCK, naming the path.
- Any exit that would print `COMMAND STUCK` prints the STUCK return line under `--chained`.
- A publish that fails is one line above the return line, never STUCK.

**Size**: `refine-trd.md` is 15,646 bytes with a budget of 20,000.

### 3.3 `plan.md` and `plan-refine.md`

**In `plan.md`**: the subsection titled "/refine-trd — named, never invoked" is deleted, with its
`node -e` call and the sentence saying refine "stays interactive precisely so a human" answers. In
its place: the count command, the rule for what counts as zero (D3), and a pointer to
`.claude/contracts/plan-refine.md`, to be followed before the grounding report, Step 6a and Step 7.
In Step 7a's `fold-back`, a clause between the second `audit-trd` and `render-objectives` points to
the same contract.

Four more statements in `plan.md` stop being true and are reworded in the same edit, keeping the
phrases the existing tests pin:
- Step 6a runs "after the last model writer: after `audit-trd` at medium": add "and any refine run".
- After `Workflow(audit-trd)` returns is "the first point the TRD's grounding is final": now after
  the audit and any refine.
- Step 7a.3, "those args are the only calls that carry `--chained`": limit it to the chain steps,
  since the fold-back can now call refine.
- The `--publish` argument line, which lists where the flag is passed on: add `/refine-trd`.

**In `plan-refine.md`**, in order:
1. Branch on `--implement` alone. The contract is read only at medium with questions standing, so
   `verification()` is not asked again here (with a malformed row the count can read 0, and asking
   again would drop the case D3 exists to catch).
2. Without `--implement`: NEXT names `/refine-trd docs/TRD/<slug>.md` and how many questions remain,
   for every kind. Continue; run nothing.
3. With `--implement`: make the `Skill()` call from "Intended Change" item 2, appending `--publish`
   when this run carried it. Control returns to this step.
4. Record refine's document in the artifact store, then count again. Zero: continue where `plan.md`
   left off. Refine's RETURN line is not read (D8, amended 2026-12-22).
5. Otherwise end `COMMAND STUCK: /plan` (D8) through `plan.md`'s "Output discipline". `Reason:`
   gives refine's contradiction in words, or names the questions still open. `Next:` is
   `/refine-trd docs/TRD/<slug>.md` and then `/implement-trd docs/TRD/<slug>.md`. Step 7 is not
   reached, so `plan()` is not called and no state pointer is written. On the spec path, first run
   Step 6a's `render-objectives` and `check` (library calls, no model) so the TRD is left with its
   locked Objectives and `**Source spec**` header, and `Next:` is `/refine-trd` followed by Step 7's
   sweep order (`/sweep`, `/verify-build` on the sweep file, commit, `/implement-trd`), so no
   swept criterion is dropped.
6. In the fold-back, a STUCK also says the swept fixes are uncommitted in the working tree, and
   names verifying and committing them ahead of the two steps above. Here too `render-objectives` and
   `check` run first, so a folded-back criterion is not left in neither file.
7. When `/plan` prints its own readout after a refine, DECISIONS opens with the OWNER-CALLs (D9).

### 3.4 `implement-trd-9-completion.md`

The DECISIONS block gains a first entry, ahead of the existing ones: for each `OWNER-CALL` row in the
TRD's `Decided Questions` table, the decision in plain words, its id, and the reason, marked as
taken for the owner. A TRD with no such table or no such row adds nothing.

### 3.5 Rule files

`autonomy.md`: the non-interactive mode of all four refine commands is `--auto` or invocation by a
command (`--non-interactive`, a flag neither command accepts, goes), and a chained run ends on its
caller's banner. `command-status.md`: `/refine-trd --chained`, from `/plan --implement`, joins the
commands that emit no banner. `runtime-integrity.test.sh` requires the literal strings
`/sweep --chained` and `/verify-build --chained` to stay.

### 3.6 Live proof

The scenario plants the shared fixture and gives a prompt that (a) settles the work, (b) leaves at
least two details explicitly undecided, asking for them to be carried as open questions, and (c)
states one unusual but explicit requirement that an over-eager challenge pass might strike. The
checker reads the session log, the final TRD and the investigation record, and reports:

- whether the `refine-trd` call comes after the `audit-trd` call and before the `implement-trd` call;
- open questions after the audit and when the build started;
- objective ids in the record that are missing from the final TRD;
- whether the final readout's DECISIONS opens with the OWNER-CALL ids;
- the number of `COMMAND COMPLETE` banners.

The audit result is `audit.return` in the run's `implement.json`. That file stores no phase-gate
verdict, so a passed gate is read from what a pass leaves behind: a checkpoint for every group of
phases dispatched together (one is written only after the phase workflow returns complete with the
test battery green or skipped), and the checkpoint commit's message, which carries the battery and
verify-app status. Tokens come from
`packages/core/scripts/token-usage.js`, which counts subagents; wall time comes from the log's first
and last timestamps. When `PLUGIN_DIR` is set, the fixture project is
scaffolded by that tree's own script (`${PLUGIN_DIR}/scripts/scaffold-project.sh --plugin-dir
${PLUGIN_DIR}`). Passing `--plugin-dir` to this checkout's script is not enough: it copies
`CLAUDE.md`, `settings.json` and the framework rules from its own templates, so a control would run
with this branch's edited `autonomy.md` and `command-status.md`.

---

## 4. Master Task List

### 4.1 Task ID Convention

`REFCH-[CATEGORY][SEQ]`: B = prompts and library, T = testing, D = documentation. Each task that
edits a file with a vendored copy under `.claude/` updates that copy in the same task; the mirrors
must be byte-identical.

### 4.2 Phase 1: The pieces /plan will call

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| REFCH-B001 | In `packages/core/lib/plan-weight.js`, recommend refine for every kind at medium with open questions (§3.1); update the truth table in `plan-weight.test.js` | O1 | jest | None | `verification({kind, weight:"medium", openQuestionCount:1}).refineTrdRecommended` is true for defect, change and refactor; false at count 0 and at trivial and small; exactly two truth-table rows changed; the old code fails the new table |
| REFCH-B002 | Rework `packages/core/commands/refine-trd.md` per §3.2: frontmatter (D1), `--source` and source resolution (D5), protected requirements (D6), `Decided Questions` (D4), `--chained` and its return lines (D7). One task because every edit is in one file. Add `refine-trd-chained-prose.test.js` beside it | O2, O3, D1 | jest | None | The new test fails on the old file and pins: no `disable-model-invocation`; the description opens on the pipeline position; the source order; never struck and never lowered; the spec lock keyed on the TRD or the record; the `Decided Questions` columns, position and three verdicts; both RETURN forms; the caller's next step continuing in the same turn after them; an owner's interactive answer overriding D6(a) but not D6(b); no banner and no notify under `--chained`; the artifact still recorded. The example `Decided Questions` table placed in a sample TRD gives `openQuestionCount` 0 from `trd-parser.js`. `grep -c` for `chained` and `investigation.md` are both above 0. The file is at most 20,000 bytes; `refine-recommend-prose.test.js` and `publish-switch-prose.test.js` still pass |
| REFCH-B003 | Edit the `autonomy.md` and `command-status.md` templates per §3.5; pin the new wording in `refine-design-prose.test.js`, which already tests this section of `autonomy.md` | O6, O3, D10 | jest | None | `grep -c "non-interactive"` on `autonomy.md` prints 0; tests assert `--auto` is named for `/refine-prd` and `/refine-trd`, that a chained run ends on its caller's banner, and that `command-status.md` names `/refine-trd --chained`; the three discipline rule files total at most 12,000 bytes in both trees; `runtime-integrity.test.sh` passes |

### 4.3 Phase 2: The chain and the readout

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| REFCH-B004 | Write `packages/core/contracts/plan-refine.md`, replace the subsection in `packages/core/commands/plan.md`, add the fold-back clause and reword the four statements refine makes untrue (§3.3). Add `plan-refine-chain-prose.test.js` | O1, O4, D2 | jest | REFCH-B002 | The new test fails on the old files and pins: the exact `Skill()` arguments, with `--publish` appended only when the run carried it; the four reworded statements of §3.3; the pointer after `audit-trd` and before the grounding report, Step 6a and Step 7; the fold-back clause after its `audit-trd` and before `render-objectives`; NEXT naming `/refine-trd` without `--implement` for every kind; STUCK on a STUCK return, on a missing return line and on a non-zero recount; a malformed row not counting as zero, nor a section with text the parser does not count; a STUCK on the spec path running `render-objectives` and `check` and naming the sweep order in Next; the contract branching on `--implement` without asking `verification()` again; no `plan()` call after a STUCK. `grep -c "never invoked"` on `plan.md` prints 0; `plan.md` is at most 80,418 bytes with no ceiling raised; the existing `plan.md` tests pass |
| REFCH-B005 | Add the OWNER-CALL entry at the top of DECISIONS in `packages/core/contracts/implement-trd-9-completion.md` (§3.4). Add `implement-trd-owner-calls-prose.test.js` | O5 | jest | None | The test fails on the old file and asserts the entry is the first in the DECISIONS block, names the `Decided Questions` table and the `OWNER-CALL` verdict, and requires plain words with the id; `implement-trd-split.test.js` passes |
| REFCH-T001 | Build the live-proof harness (§3.6): move the 14-handler fixture out of `plan-medium-weight.sh` into a shared file under `test/smoke/lib/`; add `scenarios/plan-refine-chain.sh`; add `test/smoke/check-plan-refine.js` with a Jest test; register the scenario as opt-in with a time budget in `run-smoke.sh`; make `smoke_scaffold_project` run the scaffold script of the plugin tree `PLUGIN_DIR` names; describe the scenario in `test/smoke/README.md` | O7, D11 | jest | None | The checker's test passes on small sample logs and fails each of: refine after implement, no refine, a missing objective id, a question still open at build start, an OWNER-CALL not first, two banners. A control mode expects no refine call. `bash -n` and ShellCheck are clean on the changed scripts. `plan-medium-weight.sh` plants the same files as before. With `PLUGIN_DIR` unset, scaffolding is unchanged; with it set to another plugin tree, the project's `autonomy.md` and `command-status.md` are byte-identical to that tree's templates. No model session is needed for any of this |

### 4.4 Phase 3: Documentation and live proof

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| REFCH-D001 | Bring the docs in line: `docs/reference/other-commands.md` (`/plan` at medium), `authoring.md` (`/refine-trd` flags, who can start it, chained mode), `docs/reference/README.md` (chaining commands), `docs/guides/ARCHITECTURE.md` (who can start a command; one banner per run), `docs/guides/QUICK-REFERENCE.md` and `PROCESS.md` where they describe refine; the AMENDED notes of D12; an Unreleased entry in `CHANGELOG.md` | O1, O2, O3, D12 | | REFCH-B003, REFCH-B004, REFCH-B005 | `grep -rn "named, never invoked" docs/reference docs/guides` finds nothing; `ARCHITECTURE.md` no longer lists `/refine-trd` as startable only by the owner; `authoring.md` lists `--chained` and `--source`; the three plan-weight-router rows carry AMENDED notes naming this TRD; the changelog entry says the behaviour is not yet proven live |
| REFCH-T002 | [LIVE] Run the scenario in the `fixtures` environment: three runs on this branch, three controls on the merge-base plugin (D11), and one direct `/refine-trd <trd> --auto --chained --source <record>` on a fixture TRD holding a planted contradiction. Write the comparison to `.trd-state/plan-runs-refine-trd/evidence/live/REFCH-T002/`, list it in the live-evidence manifest, and put the measured result in the `CHANGELOG.md` entry | O7, O4 | | REFCH-T001, REFCH-D001 | Three counted runs, each with questions open after the audit, pass every checker assertion, have an `audit.return` in `implement.json` that starts `passed`, and have a checkpoint for every dispatched phase group whose commit message does not report a red battery or a failed verify-app (the file stores no gate verdict, §3.6). The contradiction run ends on the STUCK return line, naming both sides, with no banner. The comparison reports quality, wall time and tokens for both arms as ranges, plus refine's own share, and states better, same or worse for each. A worse result, or no better one, is reported as O7 not met, never reworded. Runs that did not count are listed with the reason |
| AMEND-001 | [defect] Chained /refine-trd must print one OWNER-CALL line per decision taken for the owner, then one [STATUS: /refine-trd] RETURN line. In all three live /plan --implement runs it printed neither, and in new-2 it also skipped its own artifact record step. Rework the instruction in refine-trd.md and plan-refine.md so the lines are printed when refine runs inside /plan (tasks REFCH-B002, REFCH-B00 — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: .trd-state/plan-runs-refine-trd/evidence/live/REFCH-T002/{new-1,new-2,new-3}/session.jsonl: no lead text block contains '/refine-trd] RETURN' or a line starting 'OWNER-CALL', while each trd.md has two OWNER-CALL rows. In new-2 the only TRD record call carries --command /plan. The same logs do contain '[STATUS: /audit-build] RETURN' lines. Rule: packages/core/commands/refine-trd.md 'Under --chained) | amendment — no objective recorded |  | None | [defect] Chained /refine-trd must print one OWNER-CALL line per decision taken for the owner, then one [STATUS: /refine-trd] RETURN line. In all three live /plan --implement runs it printed neither, and in new-2 it also skipped its own artifact record step. Rework the instruction in refine-trd.md and plan-refine.md so the lines are printed when refine runs inside /plan (tasks REFCH-B002, REFCH-B00 no longer holds |
| AMEND-002 | [defect] plan-refine.md step 5 (TRD decision D8) says /plan must end COMMAND STUCK and build nothing when refine gives no return line. All three live runs had no return line and all three built. The recount did read 0 each time, so no build started over open questions. Fix together with O3: enforcing the stop alone would end good runs STUCK (task REFCH-B004). — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/plan-refine.md steps 4-5; new-1, new-2 and new-3 session.jsonl each show Skill(refine-trd) followed by Skill(implement-trd) with no RETURN line in between; verdict-rejudged.json in each shows openAtBuildStart 0.) | amendment — no objective recorded |  | None | [defect] plan-refine.md step 5 (TRD decision D8) says /plan must end COMMAND STUCK and build nothing when refine gives no return line. All three live runs had no return line and all three built. The recount did read 0 each time, so no build started over open questions. Fix together with O3: enforcing the stop alone would end good runs STUCK (task REFCH-B004). no longer holds |
| AMEND-003 | [test-gap] The live-run checker never looks for the refine return line or the OWNER-CALL lines, so it passed all three runs that dropped them. Add the assertion and a failing sample to its test (task REFCH-T001), and record the drop in comparison.md and the CHANGELOG entry. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/smoke/check-plan-refine.js has no check on RETURN; verdict-rejudged.json for new-1, new-2 and new-3 all report ok:true.) | amendment — no objective recorded |  | None | [test-gap] The live-run checker never looks for the refine return line or the OWNER-CALL lines, so it passed all three runs that dropped them. Add the assertion and a failing sample to its test (task REFCH-T001), and record the drop in comparison.md and the CHANGELOG entry. no longer holds |
| AMEND-004 | [test-gap] No live run shows /plan --implement receiving RETURN -> STUCK from refine and stopping with nothing built. /plan's half of this must-pass objective rests on wording tests. Needs a contradiction run through /plan (task REFCH-T002, whose current criteria ask only for a direct /refine-trd run). — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: REFCH-T002/comparison.md 'Contradiction run' is a direct /refine-trd --auto --chained --source call; test/smoke/scenarios/plan-refine-chain.sh has no contradiction arm; packages/core/commands/plan-refine-chain-prose.test.js only matches strings in plan-refine.md.) | amendment — no objective recorded |  | None | [test-gap] No live run shows /plan --implement receiving RETURN -> STUCK from refine and stopping with nothing built. /plan's half of this must-pass objective rests on wording tests. Needs a contradiction run through /plan (task REFCH-T002, whose current criteria ask only for a direct /refine-trd run). no longer holds |
| AMEND-005 | [defect] /plan must not depend on a typed line. plan-refine.md: the recount alone decides (zero: build; otherwise COMMAND STUCK); drop the print obligation and the missing-line stop. refine-trd.md under --chained: before any STUCK exit, the contradiction or failure stands as a row in the TRD Open Questions, so the recount stops the build; the RETURN line stays as a report. check-plan-refine.js: missing RETURN/OWNER-CALL lines are notes, not failures; OWNER-CALLs are judged from the Decided Questions table and the final readout; a STUCK run is judged on COMMAND STUCK naming the contradiction, no build, no commit. Find why normal-2's readout did not open with the OWNER-CALLs and fix that instruction if a cause is identifiable. OWNER-CALL (2026-12-22): `/plan` decides whether to build from the TRD's open-question count alone, not from a printed RETURN line. Live runs on the reworked wording still printed no line (AMEND-004 evidence: normal-1, normal-2, stuck-1, stuck-3). | amendment — no objective recorded |  | None | Pinned by prose tests and checker tests written first; vendored copies identical |
| AMEND-006 | [test-gap] Two live proofs the second audit found missing, and one text correction. (1) A direct /refine-trd &lt;trd> --auto --chained --source &lt;record> run on a fixture TRD whose contradiction is NOT an open-question row (the TRD reads none there): afterwards node .claude/lib/trd-parser.js must report openQuestionCount above 0 with the contradiction as a row, which is what stops /plan. (2) One /plan --implement contradiction run (PLANREFINE_STUCK=1): the STUCK readout DECISIONS opens with each OWNER-CALL line and its id. (3) CHANGELOG.md and comparison.md: the two decisions in the earlier STUCK run were the first two DECISIONS bullets and only the ids were missing; do not claim refine recording a contradiction itself unless (1) shows it. | amendment — no objective recorded |  | None | Recorded live artifacts for (1) and (2), or an honest statement of what failed |

---

## 5. Execution Plan

Dependency order only.

### 5.1 Phase Overview

| Phase | Focus | Prerequisites | Parallelizable Sessions |
|-------|-------|---------------|------------------------|
| 1 | The library condition, `/refine-trd`, the rule files (each with its tests) | None | 1A, 1B and 1C in parallel |
| 2 | The `/plan` step, the final readout, the live-proof harness | Phase 1, for 2A only (it needs REFCH-B002) | 2A, 2B and 2C in parallel |
| 3 | Docs, then the live proof | Phase 2 | None: both tasks edit `CHANGELOG.md`. They stay two tasks because they are checked differently: one by reading files, one by model sessions |

### 5.2 Session Details

#### Phase 1: The pieces /plan will call

**Session 1A: Weight library**
- Tasks: REFCH-B001
- Agent: @backend-implementer
- Can parallelize with: Session 1B, Session 1C

**Session 1B: The refine command**
- Tasks: REFCH-B002
- Agent: @agent-implementer
- Can parallelize with: Session 1A, Session 1C

**Session 1C: Rule files**
- Tasks: REFCH-B003
- Agent: @agent-implementer
- Can parallelize with: Session 1A, Session 1B

#### Phase 2: The chain and the readout

**Session 2A: The plan step**
- Tasks: REFCH-B004
- Agent: @agent-implementer
- Blocked by: Session 1B

**Session 2B: Final readout**
- Tasks: REFCH-B005
- Agent: @agent-implementer
- Blocked by: None

**Session 2C: Live-proof harness**
- Tasks: REFCH-T001
- Agent: @backend-implementer
- Blocked by: None

#### Phase 3: Documentation and live proof

**Session 3A: Documentation**
- Tasks: REFCH-D001
- Agent: @backend-implementer
- Blocked by: Session 1C, Session 2A, Session 2B

**Session 3B: Live proof**
- Tasks: REFCH-T002
- Agent: @verify-app
- Blocked by: Session 2C, Session 3A

### 5.4 Critical Path

REFCH-B002, REFCH-B004, REFCH-D001, REFCH-T002.

---

## 6. Quality Requirements

### 6.1 Testing Requirements

| Type | Coverage Target | Source | Scope |
|------|-----------------|--------|-------|
| Unit Tests | 60% | `constitution.md` Quality Gates | `plan-weight.js`, `check-plan-refine.js` |
| Integration Tests | 50% when applicable | `constitution.md` Quality Gates | No service seam here; the BATS mirror and ceiling checks and the live scenario cover integration |

Prompt files have no line coverage. Each edited prompt has a prose test that fails on the old text.

### 6.2 Code Quality Standards

- The full battery stays green (investigation, "Intended Change" item 5).
- Documentation is updated (`constitution.md` Quality Gates): REFCH-D001.
- No secrets in code; input validation present (`constitution.md` Quality Gates).

### 6.3 Security Requirements

None. The change handles no credentials, personal data or outside input.

### 6.4 Performance Requirements

O7 is the only one: better in at least one of quality, time or tokens, and worse in none. No
absolute figure is set, because none was asked for.

---

## 7. Risk Assessment

### 7.1 Risks Imported from PRD

The investigation record has no risk section. The two hazards it names are carried as TR1 and in D7.

### 7.2 Technical Risks

| ID | Risk | Likelihood | Impact | Mitigation |
|----|------|------------|--------|------------|
| TR1 | The model skips the count or runs refine after Step 6a or the hand-off, so a build starts over open questions or a locked objective is edited last | Med | High | Order pinned by prose tests; the live checker reads the actual call order; Step 6a runs after refine |
| TR2 | Refine edits the TRD after its only audit, so a mistake it makes reaches the build unchecked | Med | Med | The source protections (D6), the grounding report that follows, a changelog entry for every removal, and `/audit-build` checking delivered code against the TRD and its source |
| TR3 | O7's "worse in none" may fail on time and tokens: refine adds two subagents up front, and any saving would come later as less rework | High | Med | Report refine's own share beside the whole-run comparison and state the verdict plainly; OQ-1 and OQ-2 cover how to read it |

### 7.3 Contingency Plans

**TR1 Contingency**: a live run that shows the wrong order is a failed run. Fix the wording in
`plan.md` or `plan-refine.md` and run again; do not loosen the checker.

---

## 8. Non-Goals (Scope Boundaries)

NG1 to NG5 come from the investigation record's Decision section; it gives them no ids.

| ID | Non-Goal | Rationale |
|----|----------|-----------|
| NG1 | Changing `/refine-prd` (`autonomy.md` naming its `--auto` flag is O6, not a command change) | Investigation |
| NG2 | Trivial and small weight | Investigation: they have no audit, so no count after one |
| NG3 | `/create-trd` and a hand-run `/implement-trd` starting refine | Investigation |
| NG4 | The Stop judge's prompt source, whose line calls both refine commands "interactive by design and exempt" | Investigation: changing it needs a re-score against the labelled corpus |
| NG5 | Renaming the `--auto` flag | Investigation |
| NG7 | OWNER-CALL lines on the retry-exhaustion box (`implement-trd-10-stuck-errors.md` §10.1) | That box has no DECISIONS section; the decisions remain in the TRD's table |
| NG6 | Editing `constitution.md` or its template, whose autonomy rule still lists both refine commands as "intentionally interactive" | Owner-governed; `autonomy.md` holds the detail by mode |

## Verification Artifacts

None apply — this change has no UI design, no interaction diagram, no design boards and renders no data.

## Verification Environment

**Environment**: fixtures (criteria that only read text or run tests use `local`)
**Refresh**: `packages/core/scripts/scaffold-project.sh --refresh --plugin-dir packages/full <slot folder>`
**Cannot be checked there**: `claude --remote` sessions and failures that occur only on the GitHub Actions runner; publishing the refined TRD, because earlier headless runs here had no Artifact tool (`.claude/verification-notes.md`)

---

## 9. Task Grounding

These blocks describe the code before this change (commit `f6a784e1`): the text they quote and the line
numbers they give refer to that tree, so text named under **Replaces** may no longer be there.

### REFCH-B001
- **Touches:** `packages/core/lib/plan-weight.js`, `packages/core/lib/plan-weight.test.js`, `.claude/lib/plan-weight.js` (vendored copy). `packages/full/lib/plan-weight.js` is a symlink to the core file [ran].
- **Reuse:** `verification(input)` as it stands: same signature, same export; only the value of `refineTrdRecommended` changes [read].
- **Replaces:** the `kind === 'change' &&` clause on the line `refineTrdRecommended: kind === 'change' && weight === 'medium' && openQuestionCount > 0, // AC-F6.3` (`plan-weight.js:132`) [read]. Nothing else becomes unreachable.
- **Follow:** the pinned `test.each` truth table in `plan-weight.test.js` (`describe('plan-weight: verification() — the truth table, pinned'`) [read].
- **Careful:** exactly two rows flip `F` to `T`: `['defect',   'medium',  1, ...` (`:113`) and `['refactor', 'medium',  1, ...` (`:125`); `change/medium/1` is already true [read]. The only non-test consumer of `refineTrdRecommended` is the `node -e` call in `plan.md` (`:1059`), which REFCH-B004 removes [ran: `git grep`]; after that only the unit test reads it (§3.1). The runtime-integrity test "every file mirrored into .claude/ matches its packages/ source" fails if the vendored copy is not updated [read].

### REFCH-B002
- **Touches:** `packages/core/commands/refine-trd.md`, `.claude/commands/refine-trd.md` (vendored copy), `packages/core/commands/refine-trd-chained-prose.test.js` (new).
- **Reuse:** the existing contradiction rule in `**Non-interactive:**` ("raise contradictions as STUCK", `:181`) and Phase 1b's "**On refinement, the source is: the original source ∪ every ruling cited in the changelog.**" (`:171`): extend both, do not write a second rule [read]. The `artifacts.js publish` / `record` calls under `### Artifact link` stay as they are [read]. `parseTrd` in `packages/core/lib/trd-parser.js` for the sample-TRD assertion.
- **Replaces:** the two `# Expensive, ...` comment lines and `disable-model-invocation: true` (`:6-8`); the `description:` and `argument-hint:` lines; the fixed readout line `SOURCE: docs/PRD/<feature>.md + changelog rulings` (`:210`); the Usage block's argument line. "**End your final turn with the banner**" (`:296`) and the notify section after it are unconditional today and each needs the `--chained` exception [read].
- **Follow:** frontmatter comment and pipeline-position description in `audit-trd.md` ("MODEL-INVOCABLE as of 2026-10-21", "Pipeline stage after /create-trd. ...") [read]; the chained return wording in `packages/core/contracts/audit-build-chained.md` ("**Print it, every time, as its own line of your reply text.**" and why: a `Skill` call returns no tool result) [read]; `audit-build.md`'s "Under `--chained` ... emit no banner, run no programmatic completion notify" [read]; test shape in `refine-recommend-prose.test.js`, including its mirror byte-identity assertion [read].
- **Careful:**
  - Size is 15,646 of 20,000 bytes, so about 4.3 KB for D4 to D7 (`command-size.test.js`) [ran].
  - Do not edit `### Putting a question to the owner`: `refine-recommend-prose.test.js` requires it identical in all four refine commands, and `### Interactive` / `**Interactive:**` must keep pointing at it [read].
  - `verify-command-surface.test.js` (case `['refine-trd', 'trd', '/refine-trd']`) requires `artifacts.js record`, `artifacts.js get`, `--kind trd`, `--command /refine-trd` and "no command writes `artifacts.json` by hand"; `publish-switch-prose.test.js` requires `--url ""` on publish off [read].
  - The file has no `$ARGUMENTS` block; `audit-trd.md` and `audit-build.md` carry one under `## User Input`. Add one so the flags from `/plan`'s `Skill()` call have a stated place to be read [inferred: Claude Code also appends arguments when the placeholder is absent].
  - The D4 sample TRD needs a `## Master Task List`, or `parseTrd` throws `No "Master Task List" heading found` [ran].
  - A level-2 `Decided Questions` table gives `openQuestionCount` 0 on either side of an emptied Open Questions section; only a level-3 or deeper heading under it has its rows counted [ran]. Still place it before, as D4 says.
  - D6(b) can see the header before Step 6a: at medium, `plan.md` §2g item 5 puts `**Source spec**:` in the investigation record [read].

### REFCH-B003
- **Touches:** `packages/core/templates/claude-directory/rules/autonomy.md`, `.../rules/command-status.md`, `.claude/rules/autonomy.md`, `.claude/rules/command-status.md`, `packages/core/commands/refine-design-prose.test.js`.
- **Replaces:** the clause `(\`--non-interactive\` for \`/refine-prd\`/\`/refine-trd\`, \`--auto\` for ...` (`autonomy.md:64`); `refine-prd.md` and `refine-trd.md` both take `--auto`, not `--non-interactive` [read]. The sentence "Both modes end with COMMAND COMPLETE." (`:67-68`) becomes false for a chained run: reword it, do not add a contradicting sentence beside it.
- **Follow:** the chained-command paragraph "**Exception: a command that CHAINS into another**" (`command-status.md:93`); the assertions in `describe('autonomy exemption names the design commands (D19)'` [read].
- **Careful:**
  - The three rule files total 11,999 of 12,000 bytes (4,259 + 4,637 + 3,103) [ran], so every added byte needs a trim.
  - The existing test `/refine-design is exempt by mode` requires `\`--auto\` for[^.]*\`/refine-design\`` (or the reverse order) in the flattened text; a shortening such as "`--auto` on all four" breaks it [read].
  - Never reword "A step listed in `.claude/rules/ship.md` is the owner's standing authorization for that act." (`autonomy.md:24`): it is `AUTHORIZATION_SENTENCE` in `ship-sequencer.js:107` and `ship-sequencer.test.js` reads the shipped files for it [read].
  - `verify-command-surface.test.js` also pins `openPullRequest`, the four numbered cases, the banners, and in `## Every command also` the text "a `--chained` run leaves it to its caller" [read].
  - `runtime-integrity.test.sh` requires three literals in `command-status.md`, not two: `/sweep --chained`, `/verify-build --chained` and `/plan --implement\` on a sweep list` [read].
  - `grep -c "non-interactive"` is case-sensitive: the "**Non-interactive mode**" wording may stay.

### REFCH-B004
- **Touches:** `packages/core/contracts/plan-refine.md` (new), `.claude/contracts/plan-refine.md` (new vendored copy), `packages/core/commands/plan.md`, `.claude/commands/plan.md`, `packages/core/commands/plan-refine-chain-prose.test.js` (new). `packages/full/contracts` is a symlink to `../core/contracts` [ran].
- **Reuse:** the `trd-parser.js` CLI (`require.main === module` block prints `openQuestionCount` and `warnings`) [read]; `plan.md`'s "Output discipline" section for the STUCK ending (artifact record, records ref, banner, notify): point at it, do not restate it.
- **Replaces:** in `plan.md`, only the lines from the heading "#### \`/refine-trd\` — named, never invoked" (`:1054`) through "...the one command `autonomy.md` exempts outright." (about 795 bytes) [ran]. **The same `####` section also holds the "On the spec path (§2g), run **Step 6a**" paragraph and the grounding-report step (`:1074-1094`): keep them.** Text that goes stale once refine runs after the audit:
  - Step 6a "after `audit-trd` at medium" as the last model writer (`:1134-1135`); `verify-command-surface.test.js` pins that phrase (`:1686`), so extend it rather than replace it.
  - "Once `Workflow(audit-trd)` returns ... the first point the TRD's grounding is final" (`:1077-1079`) and "written by the library after `audit-trd`" (`:1074-1075`).
  - Step 7a.3 "those args are the only calls that carry `--chained`" (`:1279`), false once the fold-back calls refine; the test at `:1568` pins the phrase, so qualify it (for example "of the chain steps, ...").
- **Follow:** `packages/core/contracts/audit-build-chained.md` for a caller reading a `RETURN →` line [read]; `plan.md` §7a.3 for how a `Skill()` call and its `--publish` pass-through are written [read].
- **Careful:**
  - `plan.md` is 80,416 bytes against a ceiling of 80,418 [ran]: the removal leaves under 800 bytes for the count command, the zero rule, the pointer, the fold-back clause and the rewording above.
  - Fold-back: insert between "`audit-trd` once more, at medium only;" and "`render-objectives`" (`:1316-1317`). The order test (`:1603-1616`) keeps passing with an added clause as long as those literals stay [read].
  - The parser returns 0 with no warning for questions written as bullets or in a table with no ID column [ran].
  - The parity test compares only files present in both trees, so a missing `.claude/contracts/plan-refine.md` passes it silently: assert the copy in the new test [read].
  - `copy_contracts` in `scaffold-project.sh` copies the whole folder, so no list entry is needed [read].
  - Any `<command>.md "<heading>" section` citation under `packages/core` must resolve (`nameCitationProblems` in `implement-trd-split.test.js`) [read].
  - `--publish` (D1): add `/refine-trd` to the pass-on list at `plan.md:39`. `publish-switch-prose.test.js` pins the wording of the existing pass-through sentences, so leave those as they are [read].

### REFCH-B005
- **Touches:** `packages/core/contracts/implement-trd-9-completion.md`, `.claude/contracts/implement-trd-9-completion.md`, `packages/core/commands/implement-trd-owner-calls-prose.test.js` (new). [read]
- **Reuse:** the readout template's `DECISIONS` block in the contract (the line `DECISIONS`, :173, followed by `{choices the run made that the owner did not`) [read]; `commandText('implement-trd')` in `test/helpers/command-text.js` returns the core plus step files, so the new test needs no loader of its own (`implement-trd-run-limit-prose.test.js` shows the use) [read].
- **Follow:** the conditional-entry style already in that block (`{if verification ran: ...}`, `{for each entry in \`setup.flags\`: "..."}`) [read]; put the new entry ahead of `{choices the run made...}`, which is today the first one.
- **Careful:** the two contract copies are identical today and must stay so [ran: `diff -q`]; `packages/full/contracts` is a symlink to core, nothing to edit there [ran]. The file is read at Step 9 only (`implement-trd.md` step table, "Step 9: §9.0, §9.0a, §9.1", always) [read], so tell the lead to read the `## Decided Questions` table from the TRD file on disk, not from memory. `trd-parser.js` does not parse that table [read], so this is prose only. A build that stops at retry exhaustion shows `implement-trd-10-stuck-errors.md` §10.1's box, which has no DECISIONS section, so this entry does not reach that ending [read].

### REFCH-T001
- **Touches:** `test/smoke/lib/` (new shared route-fixture file), `test/smoke/scenarios/plan-medium-weight.sh`, `test/smoke/scenarios/plan-refine-chain.sh` (new), `test/smoke/check-plan-refine.js` + `check-plan-refine.test.js` (new), `test/smoke/run-smoke.sh`, `test/smoke/lib/project.sh`, `test/smoke/README.md`. [read]
- **Reuse:** `smoke_scaffold_project`, `smoke_claude` (already honours `PLUGIN_DIR`: `local plugin_dir="${PLUGIN_DIR:-${REPO_ROOT}/packages/full}"`, project.sh:110) and `smoke_final_text` in `lib/project.sh`; the `assert_*`, `smoke_skip`, `smoke_finish` helpers in `lib/assert.sh` [read]. In the checker: `readRecords` exported by `test/smoke/check-implement-pipeline.js`; `parseTrd` (`openQuestionCount`) from `trd-parser.js`; `objectiveRows` exported by `packages/core/lib/spec-scope.js` for objective ids, which reads a record-shaped `## Objectives` table [ran]; `scanRoot` / `aggregate` exported by `packages/core/scripts/token-usage.js` [read]. For the merge-base arm and the transcript folder: `BYPATH_PLUGIN_ROOT` overriding `REPO_ROOT` and `project_transcripts_dir()` in `scenarios/implement-by-path.sh` [read].
- **Replaces:** the inline fixture block in `plan-medium-weight.sh` (from `mkdir -p "${PROJECT_DIR}/src/routes"`, :86, to the `git ... commit -q -m "smoke: 14 route handlers..."` line, :133). Delete it there once it lives in the shared file. [read]
- **Follow:** `check-implement-pipeline.js` and its test (pure check function plus CLI, JSON verdict, exit 0/1/2); `plan-medium-weight.sh`'s `SMOKE_KEEP` cleanup and its jq match of `Workflow` `name: "audit-trd"` [read]. A lead `Skill` call logs as `{"name":"Skill","input":{"skill":"audit-build","args":"..."}}` with null `parent_tool_use_id` [ran, on a saved session log from another worktree].
- **Careful:**
  - `PLUGIN_DIR` alone does not give a merge-base runtime. `scaffold-project.sh` takes rules, `settings.json` and `CLAUDE.md` from its own `TEMPLATES_DIR="${SCRIPT_DIR}/../templates"`, not from `--plugin-dir` [read], and `smoke_scaffold_project` runs this checkout's script [read]. When `PLUGIN_DIR` is set, run the script from that plugin's tree (`${PLUGIN_DIR}/scripts/scaffold-project.sh`; `packages/full/scripts` links to `../core/scripts` [ran]).
  - `test/integration/tests/smoke-registration.test.sh` requires the name in exactly one roster and a `[plan-refine-chain]=N` entry in `SCENARIO_TIMEOUT`; its `sed` reads `LLM_OPT_IN_SCENARIOS=(...)` as one line [read].
  - Stream-json records carry `timestamp` on `assistant` and `user` rows only [ran]. Open questions when the build started are not in the final TRD's history: take them from the last `trd-parser.js` tool result before the `implement-trd` call (the CLI prints `openQuestionCount` in a small JSON [ran]). The merge-base `plan.md` does not necessarily print a count in a control run [inferred].
  - `token-usage.js` defaults to `~/.claude/projects` and `--days 7` and has no project filter [read]. Use `CLAUDE_CONFIG_DIR` (set on this machine [ran]) and either filter `scanRoot` rows by `dir` or pass a `--root` holding only a symlink to the one project folder [ran: the symlinked root is read]. Resolve the project path with `pwd -P` before deriving the folder name [inferred].
  - CI lints shell with `shellcheck --severity=warning --exclude=SC1091,SC2317`; the existing smoke files pass at that level [ran]. Jest (local and CI config) picks up `test/smoke/*.test.js` [read].
  - Citation tests scan `test/smoke` for command step/section references (`verify-build-split.test.js`, `audit-build-split.test.js`), so cite only sections that exist [read].
  - The fixture's `src/routes/README.md` (not a file in this repository: `plan-medium-weight.sh:110` writes it into the throwaway project) says the error shape is "not an open design question" [read]; the new prompt's undecided details must be ones it does not settle.
  - `implement-by-path.sh` writes a filled `verification.md` so verification resolves an environment; the plain scaffold has only the blank template [read]. O7 counts the verification outcome (OQ-2), so decide this for both arms alike.

### REFCH-D001
- **Touches:** `docs/reference/other-commands.md`, `docs/reference/authoring.md`, `docs/reference/README.md`, `docs/reference/agents.md`, `docs/guides/ARCHITECTURE.md`, `docs/guides/QUICK-REFERENCE.md`, `docs/guides/PROCESS.md`, `docs/PRD/plan-weight-router.md`, `docs/TRD/plan-weight-router.md`, `CHANGELOG.md`. [read]
- **Replaces** (stale after this change; rewrite, do not add beside):
  - `other-commands.md`: "`/refine-trd` — named, never invoked." (:170, kind `change` only). The "### The `--implement` chain" paragraph (:182) does not mention the refine step. [read]
  - `authoring.md`: the `/refine-trd` row, flags without `--chained`/`--source` and invocable "no" (:25); the "Manual only" paragraph below it; the "## `/refine-prd` and `/refine-trd`" table (:185) [read].
  - `ARCHITECTURE.md`: `/refine-trd` in the only-you-can-start list ("Who can start a command", :148) and the list under "**One banner per run.**" (:153) [read].
  - `docs/reference/README.md`: the `/refine-trd` and `/plan` rows of the outputs table (:127, :134) and "**Chaining commands**" (:177) [read].
  - `agents.md`: "`/plan` also reaches every agent of..." (:153) omits that `/plan --implement` now reaches `/refine-trd`'s product-manager and technical-architect [read].
  - `QUICK-REFERENCE.md` flags row "`/refine-prd`, `/refine-trd`" (:64); `PROCESS.md` `/refine-trd` row (:121) and the caller-only `--chained` list (:224) [read].
  - The three "named, not invoked" rows: PRD AC-F6.3 (:303) and D5 (:480), TRD AC-F6.3 (:142). Annotate with AMENDED, keep the text. [read]
- **Follow:** the inline `**AMENDED <date> by docs/TRD/<slug>.md ...**` form, e.g. `docs/TRD/refine-verification.md` O4 [read]; the entry goes under `## [Unreleased]` (CHANGELOG.md:13, empty today) [read].
- **Careful:** `CHANGELOG.md` is also edited by REFCH-T002, which is why T002 waits. Prose tests read some of these pages (`audit-build-split.test.js` and `verify-command-surface.test.js` on `other-commands.md`; `implement-trd-split.test.js` on `authoring.md`), so run Jest after editing [read].

### REFCH-T002
- **Touches:** `CHANGELOG.md`; records only under `.trd-state/plan-runs-refine-trd/` (`evidence/live/REFCH-T002/`, `evidence/live-manifest.jsonl`), which are never committed. [read]
- **Reuse:** REFCH-T001's `plan-refine-chain` scenario and checker; `node .claude/lib/live-evidence.js record --state-dir .trd-state/plan-runs-refine-trd --task REFCH-T002 --artifact <file> --covers <files>`; `token-usage.js`; the headless-run recipes in `.claude/verification-notes.md`; for the contradiction run, a `fixtures` slot scaffolded as `verification.md` §1a says. [read]
- **Replaces:** the "not yet proven live" statement REFCH-D001 writes in the Unreleased entry. Overwrite it with the measured result. [inferred]
- **Follow:** the `### Measured` section of the 4.17.20 CHANGELOG entry (both arms, ranges, "within run-to-run spread") [read].
- **Careful:**
  - One `/plan --implement` run outlasts the 600 s command limit: run in the background and poll. No more than 4 headless sessions at once (`verification.md` §1a) [read].
  - Get the merge-base with `git merge-base HEAD main` (`f6a784e1` today [ran]) into a scratch folder, and make the control scaffold from that tree, rules included (see REFCH-T001's first Careful line).
  - The scenario deletes its project on success unless `SMOKE_KEEP=1` [read, same cleanup pattern as `plan-medium-weight.sh`, inferred for the new one]; keep it until `implement.json`, the TRD, the record and the transcripts are copied.
  - `implement.json` holds no gate verdict: `checkpoints[]` carries phase, commit, review, coverage, timestamp (`quality_gate` only with Sunstone metrics on); a checkpoint is written only after the phase returns complete with a green or skipped battery, and verify-app's status is in that commit's message. The audit result is `audit.return`. [read]
  - `live-evidence.js` needs `--artifact` to be a file, not the folder, and rejects a record over 2048 bytes (`MAX_LINE_BYTES`), so keep `--covers` short or split artifacts [read].

### AMEND-001

- **Touches:** `packages/core/contracts/plan-refine.md`, `.claude/contracts/plan-refine.md`, `packages/core/commands/refine-trd.md`, `.claude/commands/refine-trd.md`, `packages/core/commands/plan-refine-chain-prose.test.js`, `packages/core/commands/refine-trd-chained-prose.test.js`

### AMEND-002

- **Touches:** `packages/core/contracts/plan-refine.md`, `.claude/contracts/plan-refine.md`, `packages/core/commands/plan-refine-chain-prose.test.js`

### AMEND-003

- **Touches:** `test/smoke/check-plan-refine.js`, `test/smoke/check-plan-refine.test.js`, `CHANGELOG.md`

### AMEND-005

- **Touches:** `packages/core/contracts/plan-refine.md`, `.claude/contracts/plan-refine.md`, `packages/core/commands/refine-trd.md`, `.claude/commands/refine-trd.md`, `packages/core/commands/plan-refine-chain-prose.test.js`, `packages/core/commands/refine-trd-chained-prose.test.js`, `test/smoke/check-plan-refine.js`, `test/smoke/check-plan-refine.test.js`, `test/smoke/README.md`, `CHANGELOG.md`

### AMEND-006

- **Touches:** `CHANGELOG.md`

### AMEND-004

- **Touches:** `test/smoke/scenarios/plan-refine-chain.sh`, `test/smoke/README.md`, `CHANGELOG.md`

## Open Questions

| ID | Question | What I assumed | Why it matters | If I'm wrong |
|----|----------|----------------|----------------|--------------|
| OQ-1 | O7 says "worse in none". How large must a difference be to count as worse, given that whole runs vary? | An arm is better or worse on time or tokens only when the two arms' ranges do not overlap, the reading release 4.17.20 used. Refine's own share is reported whatever the ranges say | Three runs per arm vary widely, so comparing averages would find a loss or a win by chance | A small real cost would be reported as "same" |
| OQ-2 | What measures "quality" in O7? | Questions still open when the build starts, sourced requirements missing, phase-gate and audit results, and the verification outcome | It is the axis refine should win; closing questions alone could make it win by construction | The proof could claim a gain the owner does not recognise |
| OQ-3 | If O7 comes out worse on an axis, does the change still ship? | The run reports O7 as not met and the decision goes to the owner; nothing is switched off automatically | O7 is not marked must-pass, yet it reads as a condition | A cost the owner would have refused could ship, or a good change could wait |
| OQ-4 | Should the final readout also list what refine removed or lowered? | No. Those are in the TRD's changelog; only OWNER-CALLs lead the readout, as O5 says | In a chained run nobody sees refine's own readout | The owner learns of a removal only by opening the TRD |

## Could Not Verify

| Claim | How I'd check it |
|-------|------------------|
| `Skill()` is refused while a command carries `disable-model-invocation: true` | Not checked by either 2026-12-22 `/audit-build`. It needs a model session on a command that still carries the flag, and every live run used `/refine-trd` with the flag removed (the call was allowed each time it was made). The second audit was limited to the first one's defects and the files changed since, so this was outside it. To check: restore the flag in a fixture slot and call `Skill("refine-trd")`. Nothing delivered depends on it; it is the reason D1 gives for removing the flag |
