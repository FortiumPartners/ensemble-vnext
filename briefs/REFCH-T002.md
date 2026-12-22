<task>
  <id>REFCH-T002</id>
  <description>[LIVE] Run the scenario in the `fixtures` environment: three runs on this branch, three controls on the merge-base plugin (D11), and one direct `/refine-trd <trd> --auto --chained --source <record>` on a fixture TRD holding a planted contradiction. Write the comparison to `.trd-state/plan-runs-refine-trd/evidence/live/REFCH-T002/`, list it in the live-evidence manifest, and put the measured result in the `CHANGELOG.md` entry</description>
</task>

<context>
  <trd_file>docs/TRD/plan-runs-refine-trd.md</trd_file>
  <strategy>tdd</strategy>
  <quality_gates>
    <unit_coverage>60%</unit_coverage>
    <integration_coverage>50%</integration_coverage>
  </quality_gates>
  <completed_tasks>REFCH-B001, REFCH-B002, REFCH-B003, REFCH-B004, REFCH-B005, REFCH-T001, REFCH-D001</completed_tasks>
</context>

<grounding>
  <touches>CHANGELOG.md
.trd-state/plan-runs-refine-trd/
evidence/live/REFCH-T002/
evidence/live-manifest.jsonl</touches>
  <reuse>REFCH-T001's `plan-refine-chain` scenario and checker; `node .claude/lib/live-evidence.js record --state-dir .trd-state/plan-runs-refine-trd --task REFCH-T002 --artifact <file> --covers <files>`; `token-usage.js`; the headless-run recipes in `.claude/verification-notes.md`; for the contradiction run, a `fixtures` slot scaffolded as `verification.md` §1a says. [read]</reuse>
  <replaces>the "not yet proven live" statement REFCH-D001 writes in the Unreleased entry. Overwrite it with the measured result. [inferred]</replaces>
  <follow>the `### Measured` section of the 4.17.20 CHANGELOG entry (both arms, ranges, "within run-to-run spread") [read].</follow>
  <careful>- One `/plan --implement` run outlasts the 600 s command limit: run in the background and poll. No more than 4 headless sessions at once (`verification.md` §1a) [read].
  - Get the merge-base with `git merge-base HEAD main` (`f6a784e1` today [ran]) into a scratch folder, and make the control scaffold from that tree, rules included (see REFCH-T001's first Careful line).
  - The scenario deletes its project on success unless `SMOKE_KEEP=1` [read, same cleanup pattern as `plan-medium-weight.sh`, inferred for the new one]; keep it until `implement.json`, the TRD, the record and the transcripts are copied.
  - `implement.json` holds no gate verdict: `checkpoints[]` carries phase, commit, review, coverage, timestamp (`quality_gate` only with Sunstone metrics on); a checkpoint is written only after the phase returns complete with a green or skipped battery, and verify-app's status is in that commit's message. The audit result is `audit.return`. [read]
  - `live-evidence.js` needs `--artifact` to be a file, not the folder, and rejects a record over 2048 bytes (`MAX_LINE_BYTES`), so keep `--covers` short or split artifacts [read].</careful>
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

<unverified_claims>
  <claim check="Not checked by the 2026-12-22 audit: it needs a model session. The first live run of REFCH-T002; so far it rests on the investigation and the note in plan.md">Skill() is refused while a command carries disable-model-invocation: true, and allowed once it is removed</claim>
</unverified_claims>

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
Three counted runs, each with questions open after the audit, pass every checker assertion, have an audit.return in implement.json that starts passed, and have a checkpoint for every dispatched phase group whose commit message does not report a red battery or a failed verify-app (the file stores no gate verdict, §3.6). The contradiction run ends on the STUCK return line, naming both sides, with no banner. The comparison reports quality, wall time and tokens for both arms as ranges, plus refine's own share, and states better, same or worse for each. A worse result, or no better one, is reported as O7 not met, never reworded. Runs that did not count are listed with the reason
</objective>

<skills>
  <matched>none</matched>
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
    NEVER run a live, model-spending check (anything that starts claude sessions, e.g. test/smoke/run-smoke.sh or claude -p) EXCEPT as this [live] task itself requires. If a check would need one and your task does not require it, report it "not run".
  </instruction>
</check_battery>

<discovered>
  <instruction>
    If you find work this task does not cover, RECORD it and carry on. Do not fix it or spawn an agent for it:
      node -e 'require("./.claude/lib/discovered").record(".trd-state/plan-runs-refine-trd", {kind:"bug", foundBy:"REFCH-T002", phase:3, summary:"one line", file:"path", evidence:"how you know"})'
  </instruction>
</discovered>

<live_evidence>
  <instruction>
    Bring the environment to the CURRENT code before you capture anything: run the fast refresh section 2 of the copy `node .claude/lib/owner-rules.js path verification.md` prints declares (skip when none). Save each artifact under .trd-state/plan-runs-refine-trd/evidence/live/REFCH-T002/, then record each:
      node .claude/lib/live-evidence.js record --state-dir .trd-state/plan-runs-refine-trd --task REFCH-T002 --artifact <path> --covers <comma-separated source files whose behaviour it exercises> --shows "<what it proves>" --environment fixtures
    --covers must name every source file the artifact depends on.
  </instruction>
</live_evidence>

<live_run_mechanics>
  <instruction>
    Each /plan --implement session can take 20-60 minutes. Start sessions in the background (run_in_background, long timeout), at most 4 headless sessions at once (verification.md 1a), and WAIT for them with repeated foreground polling calls (each under 600 s) inside this task. Never end your turn or return while a session you started is still running: nothing would resume you.
    Sessions use the running user's claude login. Do not print or copy credentials.
    Report honestly: a result that shows the change worse, or a criterion not met, is a valid finding to record, not something to retry until green.
  </instruction>
</live_run_mechanics>
