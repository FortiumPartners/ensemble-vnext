<task>
  <id>REFCH-B004</id>
  <description>Write `packages/core/contracts/plan-refine.md`, replace the subsection in `packages/core/commands/plan.md`, add the fold-back clause and reword the four statements refine makes untrue (§3.3). Add `plan-refine-chain-prose.test.js`</description>
</task>

<context>
  <trd_file>docs/TRD/plan-runs-refine-trd.md</trd_file>
  <strategy>tdd</strategy>
  <quality_gates>
    <unit_coverage>60%</unit_coverage>
    <integration_coverage>50%</integration_coverage>
  </quality_gates>
  <completed_tasks>REFCH-B001, REFCH-B002, REFCH-B003</completed_tasks>
</context>

<grounding>
  <touches>packages/core/contracts/plan-refine.md
.claude/contracts/plan-refine.md
packages/core/commands/plan.md
.claude/commands/plan.md
packages/core/commands/plan-refine-chain-prose.test.js
packages/full/contracts
../core/contracts</touches>
  <reuse>the `trd-parser.js` CLI (`require.main === module` block prints `openQuestionCount` and `warnings`) [read]; `plan.md`'s "Output discipline" section for the STUCK ending (artifact record, records ref, banner, notify): point at it, do not restate it.</reuse>
  <replaces>in `plan.md`, only the lines from the heading "#### \`/refine-trd\` — named, never invoked" (`:1054`) through "...the one command `autonomy.md` exempts outright." (about 795 bytes) [ran]. **The same `####` section also holds the "On the spec path (§2g), run **Step 6a**" paragraph and the grounding-report step (`:1074-1094`): keep them.** Text that goes stale once refine runs after the audit:
  - Step 6a "after `audit-trd` at medium" as the last model writer (`:1134-1135`); `verify-command-surface.test.js` pins that phrase (`:1686`), so extend it rather than replace it.
  - "Once `Workflow(audit-trd)` returns ... the first point the TRD's grounding is final" (`:1077-1079`) and "written by the library after `audit-trd`" (`:1074-1075`).
  - Step 7a.3 "those args are the only calls that carry `--chained`" (`:1279`), false once the fold-back calls refine; the test at `:1568` pins the phrase, so qualify it (for example "of the chain steps, ...").</replaces>
  <follow>`packages/core/contracts/audit-build-chained.md` for a caller reading a `RETURN →` line [read]; `plan.md` §7a.3 for how a `Skill()` call and its `--publish` pass-through are written [read].</follow>
  <careful>- `plan.md` is 80,416 bytes against a ceiling of 80,418 [ran]: the removal leaves under 800 bytes for the count command, the zero rule, the pointer, the fold-back clause and the rewording above.
  - Fold-back: insert between "`audit-trd` once more, at medium only;" and "`render-objectives`" (`:1316-1317`). The order test (`:1603-1616`) keeps passing with an added clause as long as those literals stay [read].
  - The parser returns 0 with no warning for questions written as bullets or in a table with no ID column [ran].
  - The parity test compares only files present in both trees, so a missing `.claude/contracts/plan-refine.md` passes it silently: assert the copy in the new test [read].
  - `copy_contracts` in `scaffold-project.sh` copies the whole folder, so no list entry is needed [read].
  - Any `<command>.md "<heading>" section` citation under `packages/core` must resolve (`nameCitationProblems` in `implement-trd-split.test.js`) [read].
  - `--publish` (D1): add `/refine-trd` to the pass-on list at `plan.md:39`. `publish-switch-prose.test.js` pins the wording of the existing pass-through sentences, so leave those as they are [read].</careful>
  <decision>The TRD's "Key Technical Decisions" table (section 1.2, D1-D12) and Technical Specifications (section 3) are the decision for this whole change. Read both in the TRD before you edit; the rows named in your description are binding.
| ID | Decision | Choice | Serves Objective | Rationale | Alternatives Considered |
|----|----------|--------|------------------|-----------|------------------------|
| D1 | How `/plan` reaches `/refine-trd` | `Skill()` with `--auto --chained --source`, plus `--publish` when the `/plan` run carried it (as `/plan` already does for its other chained calls that publish; without it refine would resolve publishing off and clear the stored link). Remove `disable-model-invocation: true` from `refine-trd.md` and move its guard (against being picked up by accident) into the description, which opens on where the command sits in the pipeline, not on how a user phrases the task | O1, O3 | The flag exists to refuse exactly this call. The same remedy was used for the audits and `/refine-verification` in 4.13.7. `docs/TRD/plan-weight-router.md` D5 says stages are reached through a workflow and never `Skill()`, because a chained command prints its own banner; `--chained` removes that reason, and `/refine-trd` has no workflow script | `/plan` following `refine-trd.md` inline: a second way to run one command. A new workflow script: no need. Revisit if live runs show the new description being picked up by accident |
| D2 | Where the `/plan` side lives | A new contract, `packages/core/contracts/plan-refine.md`, read only when questions stand. `plan.md` keeps a short count-and-pointer that replaces the "named, never invoked" subsection, plus one clause in the sweep fold-back, and rewords the sentences that running refine after the audit makes untrue (listed in §3.3) | O1, O4 | `plan.md` is 80,416 bytes against a held ceiling of 80,418 (`command-size.test.js`), whose stated remedy is moving text out. Deleting the old subsection frees 795 bytes; a trial wording of everything that replaces it took about 500 | Raising the ceiling: the test forbids it without a recorded reason. Revisit when `plan.md` is split into a core and step files |
| D3 | How open questions are counted | By code: `node .claude/lib/trd-parser.js <trd>`, field `openQuestionCount`, both to decide and to confirm afterwards. A "Malformed Open Questions row" warning, or a count that cannot be read, is treated as not zero. Zero means all of: count 0, no malformed warning, and the `Open Questions` section absent, empty or reading `none` (questions written as bullets, or in a table with no ID column, count 0 with no warning) | O1, O4 | The CLI already prints both fields. The parser skips a malformed row, so the bare count could say 0 with a question standing | The model counting by eye: not repeatable. A new library function: the CLI already answers. Revisit if question rows gain an in-place "closed" state |
| D4 | How refine closes a question | It writes the answer into the task or criterion affected, removes the row from the open-questions table, and adds a row to a level-2 `Decided Questions` section placed directly before the open-questions section: ID, Question, Decision, Reasoning, Verdict (`answered`, `default` or `OWNER-CALL`). Both modes use it; an interactive answer is `answered`, citing the owner and the date | O1, O5 | Removing the row is what makes the second count mean something. The table is saved with the TRD, so it survives a compaction and reaches the final readout. The heading must not contain the words "Open Questions", because `findSection` takes the last heading that does. It must stay level 2: a level-3 or deeper heading under the open-questions section has its rows counted as open, while a level-2 table is not counted on either side (all three run through the parser). Placing it before is reading order only | Marking rows decided in place, as some older TRDs do: the count never falls. Passing the decisions only in the reply: lost on compaction. Revisit if a consumer needs them as parsed data; then add a parser field |
| D5 | What counts as the source | `--source <path>` when given; otherwise the file the TRD's `Source PRD` header names, when it exists; otherwise `docs/plan/<trd basename>.investigation.md`, when it exists. The changelog rulings are always added, as today. A `--source` path that does not exist is STUCK. When none resolves, behaviour is as today | O2 | `create-trd` writes the record's path into the header, so a hand-run refine works without the flag, while `/plan` names the file and leaves nothing to inference | `--source` only: a hand-run refine would still judge the TRD against nothing. Revisit if TRDs gain another kind of source |
| D6 | Requirements that may not be touched | (a) Nothing the source carries is struck or lowered. (b) When the TRD or its source record carries `**Source spec**:`, the named spec section is also source: the Objectives table is never edited and no task serving one of its criteria is struck. An open question about such a criterion closes with the criterion as written, recorded as an OWNER-CALL | O2 | On the spec path the header reaches the TRD only at Step 6a, after refine, so the rule must also look at the record. Criteria folded back from a sweep are in the spec but not in the record, so judging against the record alone would strike them. `trd-authoring.md` "Locked scope" already forbids editing them | Skipping refine on the spec path: leaves the questions O1 wants closed. Revisit if Step 6a moves ahead of the audit |
| D7 | Shape of the chained return | OWNER-CALL lines, then one `[STATUS: /refine-trd] RETURN → ...` line, printed as reply text. `--chained` implies `--auto`. The artifact section runs unchanged. No banner, readout or `notify-complete.sh` | O3 | Same shape as `audit-build-chained.md`. `Skill()` runs in the caller's session, so no tool result carries the line; it exists only if printed. `notify-complete.sh` would switch off the autonomy judge mid-run | A result file on disk: another record to clean up, when the TRD already carries the decisions. Revisit if live runs show the line being dropped |
| D8 | When `/plan` refuses to build | Any of: refine returns STUCK; refine ends with no return line; the second count is not zero. `/plan` then ends `COMMAND STUCK` through its existing ending (record the TRD, write the records ref, readout, banner, `notify-complete.sh` with `stuck`). Refine runs at most once per audit and is never retried | O4 | The two extra cases are the same fact, "refine did not finish", seen from disk. No retry, because a contradiction needs a person | Building anyway with the questions listed: contradicts O4. Revisit if non-contradiction STUCKs turn out to be common |
| D9 | Where the final readout gets the OWNER-CALLs | `implement-trd-9-completion.md` DECISIONS opens with one line per `OWNER-CALL` row of the TRD's `Decided Questions` table, on any build of such a TRD. When `/plan` itself ends the run after a refine, its own DECISIONS opens the same way | O5 | `/plan` chains `/implement-trd` as its last act and prints nothing after it, so that readout is the only one the owner sees. Reading the TRD covers more than the chained case and needs no flag | A flag carrying the decisions through `/implement-trd`'s arguments: long text in an argument string. Revisit if owners find repeats noisy on re-runs |
| D10 | Rule-file edits | Edit `autonomy.md` and `command-status.md` in place, keeping the three discipline rule files within 12,000 bytes by trimming words in the same paragraphs | O6, O3 | They total 11,999 bytes, and both `runtime-integrity.test.sh` and `refine-design-prose.test.js` enforce 12,000. A straightforward wording measured 16 bytes over, so a trim is needed | Raising the ceiling: these files load in every session. Stating the rule only in a contract: O6 names `autonomy.md`. Revisit only with the owner |
| D11 | How the live proof is run | One opt-in smoke scenario, reusing the 14-handler fixture of `plan-medium-weight.sh` through a shared helper, plus a small transcript checker with unit tests. Three runs on this branch and three controls on the merge-base plugin, same fixture and prompt; each project is scaffolded by the script inside the plugin tree it tests, because the script takes the rule files from its own tree. A run whose TRD had no open question after the audit does not exercise the change: it is recorded and replaced | O7 | O7 asks for at least 3 runs and a comparison with the same change without refine. Equal arms allow comparing ranges, as release 4.17.20 did. Refine's own share is also read from the transcript, because run-to-run spread may hide it | One control: cannot tell a cost from spread. Reading transcripts by eye: not repeatable. Revisit the run count if the ranges are too wide to read |
| D12 | Record the reversal of an earlier decision | Add an inline AMENDED note to `docs/PRD/plan-weight-router.md` D5 and AC-F6.3 and to `docs/TRD/plan-weight-router.md` AC-F6.3, pointing here | O1 | Those rows say refine is "recommended only". Left alone they contradict the code, and inline AMENDED is this repository's convention | Rewriting the rows: loses the history. Revisit never; this is a record |
</decision>
</grounding>

<scope_boundaries>
  <non_goals>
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
  </non_goals>
</scope_boundaries>

<objective>
The new test fails on the old files and pins: the exact Skill() arguments, with --publish appended only when the run carried it; the four reworded statements of §3.3; the pointer after audit-trd and before the grounding report, Step 6a and Step 7; the fold-back clause after its audit-trd and before render-objectives; NEXT naming /refine-trd without --implement for every kind; STUCK on a STUCK return, on a missing return line and on a non-zero recount; a malformed row not counting as zero, nor a section with text the parser does not count; a STUCK on the spec path running render-objectives and check and naming the sweep order in Next; the contract branching on --implement without asking verification() again; no plan() call after a STUCK. grep -c "never invoked" on plan.md prints 0; plan.md is at most 80,418 bytes with no ceiling raised; the existing plan.md tests pass
</objective>

<skills>
  <matched>jest</matched>
</skills>

<strategy_instructions>
Strategy is: tdd
Write the failing test and the minimal fix within this task; do not add beyond what the test requires, and do not refactor. No separate RED stage ran: you write the failing test yourself, first.
Where a file has a vendored copy under .claude/, update it in this same task; the two must be byte-identical. Do not commit; the orchestrator commits.
</strategy_instructions>

<deliverables>
1. Implementation complete per objective
2. Every file changed, with paths
3. Tests written
4. Brief outcome summary
5. Anything deleted under <replaces>, named explicitly, or a statement that <replaces> was empty
6. Any [inferred] grounding you checked, and what you found
7. Scope compliance confirmation
8. Skills used and rules applied
</deliverables>

<check_battery>
  <unit>npx jest {paths this task touches that Jest can run}</unit>
  <shell>shellcheck --severity=warning --exclude=SC1091,SC2317 {changed .sh files, if any}</shell>
  <instruction>
    Run the commands above against files you changed, and any BATS test that covers them. On failure, debug it yourself
    (5 Whys, fix, re-run) before returning. Only report "failed" if the battery is still red after you've genuinely tried.
    NEVER run a live, model-spending check (anything that starts claude sessions, e.g. test/smoke/run-smoke.sh or claude -p). If a check would need one and your task does not require it, report it "not run".
  </instruction>
</check_battery>

<discovered>
  <instruction>
    If you find work this task does not cover, RECORD it and carry on. Do not fix it or spawn an agent for it:
      node -e 'require("./.claude/lib/discovered").record(".trd-state/plan-runs-refine-trd", {kind:"bug", foundBy:"REFCH-B004", phase:2, summary:"one line", file:"path", evidence:"how you know"})'
  </instruction>
</discovered>
