# Investigation: pass-briefs-and-contracts-by-path

**Kind**: change
**Weight**: medium
**Route**: plan

Source: docs/plans/prompt-size-reduction/roadmap.md item 4 ("Pass subagent briefs and contracts by
path"), read whole with its Out-of-scope fence. Base commit: 35444848 (origin/main, PR #287 merged).

## Objectives
| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | No Exercise, Debug, deriver or implementer prompt contains the text of a contract, the notes file or a rules file; each names the paths to read instead | your instruction, 2026-12-21 | no |
| O2 | Exercise and Debug prompt length no longer depends on the size of the contract, notes or rules files; the length before (about 406,000 characters at the longest) and after is recorded | your instruction, 2026-12-21 | no |
| O3 | Every rule in the old task-delegation and functional-verification contracts is still read by the role it governs; a written table maps each rule to its role and its file | your instruction, 2026-12-21 | yes |
| O4 | Owner rulings still reach the agents | your instruction, 2026-12-21 | yes |
| O5 | The new workflows run by an old command file, or the reverse, fail with a clear message rather than running without their contract | your instruction, 2026-12-21 | yes |
| O6 | `packages/core/scripts/token-usage.js` prints starting tokens and prompt size per agent type, with tests | your instruction, 2026-12-21 | no |
| O7 | No existing test is deleted or weakened; all suites pass and .claude/ matches packages/ | your instruction, 2026-12-21 | yes |
| O8 | A headless fixture run of /implement-trd, including the verification loop, completes with prompts passed by path | your instruction, 2026-12-21 | yes |

Why the "yes" marks: O3 failing means an agent works without a rule it is bound by (the credential
rule S-1, the capture-only discipline), so verification still runs but reports on the wrong basis.
O4 failing re-opens criteria the owner already ruled on, so the fix loop re-litigates them. O5 failing
is the silent run without a contract. O7 is the shipped definition (green CI on main). O8 is the main
flow itself. O1, O2 and O6 failing leaves prompts large or unmeasured; every flow still works.

## Intended Change

Each criterion below fails on the base commit, so none can pass if the change does nothing.

- **IC-1 (O1, O2).** A new harness test, `packages/core/workflows/inputs-by-path.test.js`, runs
  `verify-functional.js` through `test-harness.js` with `contractDir: ".claude/contracts"`,
  `notesPath: ".claude/verification-notes.md"`, three `stackHintPaths`, a `rulingsPath` and eight
  criteria, driven through one Exercise and one Debug. It asserts: every Exercise prompt names the
  core contract, the exerciser's role files, the notes path and each stack-hint path; every Debug
  prompt names the debugger's files and the notes path; no prompt contains any 120-character window
  sampled from the real contract files, `.claude/verification-notes.md`, `.claude/rules/*.md` or
  `CLAUDE.md` (the test reads them; Jest has file access); and every Exercise and Debug prompt is
  shorter than the notes file it names, its size read at test time. Fails on base: the old workflow
  names none of these paths.
- **IC-2 (O2, recorded).** The completion report records Exercise and Debug prompt length before and
  after, measured the same way: before, 396,514 and 396,408 characters with the real files and eight
  criteria [ran], against the roadmap's "about 406,000" at the longest; after, the same harness with
  paths.
- **IC-3 (O1).** `implement-phase.js`, run through the harness with records `{ id, brief, agentType }`
  and `contractDir`, sends each implementer a prompt that names `<contractDir>/task-implementer.md` and
  its brief path, states the unreadable-brief return (IC-7), and contains no 120-character window of
  `task-delegation.md` or `task-implementer.md`. Fails on base: the old workflow requires `prompt`.
- **IC-4 (O1).** Prose tests on `implement-trd-3-derive.md` §3.6 step 2 and `verify-build.md` step 3a:
  the deriver's Agent prompt names `.claude/contracts/functional-verification.md` and the deriver's
  role files, and no longer carries the `<packages/core/contracts/functional-verification.md text>`
  placeholder. Fails on base: the placeholder is there.
- **IC-5 (O3).** The core contract carries a `## Role files` table (role, files to read). A test
  checks: each of the old contract's 19 `## ` headings (listed literally in the test, from base
  35444848) appears exactly once across the core and its role files; the workflow's role-to-file
  constant, and the file lists in the two derive dispatch texts, equal the table's rows; every
  implementer-facing element of the old `task-delegation.md` is in `task-implementer.md`; every
  placeholder of the old per-task template is in the brief §3.5 writes. The TRD carries the full
  rule-to-role-to-file table. Fails on base: no table, no role files.
- **IC-6 (O4).** `verify-functional.js` requires `rulingsPath` (a string, `""` when there are none).
  The harness test sees a non-empty path, with "binding" wording, in every Exercise and Debug prompt,
  and none when it is `""`. Prose tests: the fix loop's step 0 and the `--criteria` section of
  `verify-build.md` write the plan's tables (fix loop: `## Owner rulings`; `--criteria`: that and
  `## Accepted as not verifiable`) to `owner-rulings.md` beside the run's state file and pass its path.
  `packages/core/contracts/ship-primitives.test.js` keeps its table-name and "whatever ... Written"
  assertions and swaps "into `notes`" for "`rulingsPath`". Fails on base: no such field.
- **IC-7 (O5, new workflow under an old command).** Harness tests: `verify-functional.js` called with
  today's argument shape (`contract`, `notes`, `stackHints`, no `contractDir`) throws an Error naming
  the missing field, saying the dispatching command predates contracts by path, and naming
  `/rebase-project`; `implement-phase.js` called with records that carry `prompt` and no
  `contractDir` throws the same way. A record with no `brief` is a failed task, "no brief path for
  this task id in args.tasks.records", not dispatched. Fails on base: the old shape is accepted.
- **IC-8 (O5, new command over an old workflow).** `node .claude/lib/workflow-inputs.js check
  verify-functional implement-phase` exits 1, one line per stale workflow, when
  `.claude/workflows/<name>.js` lacks the `INPUTS_BY_PATH` marker or a role file the marker names is
  missing from `.claude/contracts/`; it exits 0 otherwise. Jest test on temporary trees: the base
  workflow text (a fixture) gives 1, today's gives 0, a removed role file gives 1. Prose tests:
  `implement-trd-1-preflight.md` (right after 1.0) and `verify-build.md` step 2 run it and end
  COMMAND STUCK with its message on a non-zero exit; `implement-trd-4-phase-loop.md` §4.4 reads "every
  task failed with 'no record with a prompt'" as a stale `implement-phase.js` and ends STUCK naming
  `/rebase-project`. Fails on base: the library does not exist.
- **IC-9 (O6).** `token-usage.js --starts` (with `--json`) prints, per agent type: count, median and
  maximum starting tokens (input + cache creation + cache read on the first assistant message that
  carries usage), median and maximum prompt characters (the first user message's content). Tests on a
  temporary projects tree with two agent types. Fails on base: no such flag.
- **IC-10 (O7).** `npx jest --no-watchman`, `pytest packages/router/tests` and the BATS files
  (`runtime-integrity.test.sh`, `scaffold-project.test.sh`, `rebase-engine.test.sh`) pass; no test file
  is deleted and the test count is not below base; every assertion that read old contract text reads
  it through a joined-text helper with an equal or stronger matcher. Fails on base: two
  `rebase-engine.test.sh` tests fail today [ran] (see absorbed, below).
- **IC-11 (O8).** In a `fixtures` slot (verification.md §1), /implement-trd on a two-task TRD with at
  least one locally verifiable criterion reaches COMMAND COMPLETE with the verification loop run. Its
  transcript shows implementer prompts naming `.trd-state/<feature>/briefs/<id>.md` and
  `.claude/contracts/task-implementer.md`, Exercise (and Debug, if one runs) prompts naming role files
  and the notes path, and no subagent first message holding a 120-character window of a contract,
  the notes or a rules file. `token-usage.js --starts` over that project records prompt characters and
  starting tokens per agent type. Fails on base: the prompts carry the text.

## Decision

Pass every contract, the notes and the rules by path; split the two contracts so each role reads
only the files that govern it; refuse mixed versions in both directions. Each decision names what it
serves.

**D1. Handshake, both directions (O5).**
- *New workflow, old command.* Each workflow requires a field the old command never sends and throws
  when it is absent. `verify-functional.js`: `contractDir`, `notesPath`, `stackHintPaths` and
  `rulingsPath` replace `contract`, `notes` and `stackHints` at the same position in the dispatch
  list, so 34 fields become 35. Each field stays flat on one line, because the test's field
  extractor reads `^name\s*[,:]` lines and miscounts a nested object [read]. `implement-phase.js`:
  `args.contractDir`, and each record carries `brief` instead of `prompt`. The message names the
  missing field, says the dispatching command or step file predates contracts by path, and says to
  run /rebase-project. The workflows never read `a.contract`, not even in a comment: the
  trd-sync test counts every `a.<field>` in the source [read].
- *New command, old workflow.* The old workflow cannot be changed, and it reads
  `a.contract || ''` without validating, so no argument shape makes it refuse [read]. The refusal
  therefore sits on the command side, before dispatch: a new library,
  `packages/core/lib/workflow-inputs.js check <workflow>...`, reads `.claude/workflows/<name>.js` for
  a marker constant (`const INPUTS_BY_PATH = [...]`, listing the role files that workflow names) and
  checks each file exists in `.claude/contracts/`. /implement-trd runs it in Step 1, right after 1.0
  (in `implement-trd-1-preflight.md`, not the core, which has 19 bytes of headroom), for
  `implement-phase` always and `verify-functional` unless verification is skipped; /verify-build runs
  it at step 2. Non-zero ends the run COMMAND STUCK with the printed line. A fallback in §4.4 catches
  an old `implement-phase.js` if the preflight was not followed: every task failed with "no record
  with a prompt" [read: the old workflow's own error] means STUCK with the same advice. There is no
  such fallback for `verify-functional`: the old workflow returns normally with an empty contract.
- *Old command reaching new contract text.* The core `functional-verification.md` opens by telling
  each role which files to read, so an old derive step that pastes the core still gets a deriver
  that reads its role files.
- Rejected: a pointer string in `contract` (the old workflow would run, not fail, and the field stays
  dead); abusing a validated argument such as `criteria` to force the old workflow to throw (its
  message would describe the wrong problem); renaming the workflow so the old tree has no such name
  (the name appears across commands, tests, skills and records; the platform's "not found" names no
  fix); a nested `inputs` object (miscounted by the field extractor).

**D2. Split the contracts by role (O1, O3).** Predecessor pattern: text moves verbatim into flat
files in `packages/core/contracts/` and is not rewritten, so the move can be inventoried. When it is
unclear which role a rule governs, the rule goes in the core, which every role reads.
- `functional-verification.md` (core, about 7.7 KB plus the index): preamble, evidence markers, the
  four judge statuses and the unbuilt/misbehaving boundary, the notes file (with D3's method), S-1,
  S-2, and a new `## Role files` table.
- `functional-verification-derive.md`: Deriving the success definition, Must pass (about 12.1 KB).
- `functional-verification-evidence.md`: evidence artifacts, the locator rule, Tier 1, Check
  criteria (about 8.4 KB).
- `functional-verification-exercise.md`: the four stack hint rows, the exercise discipline, S-3
  (about 4.8 KB).
- `functional-verification-debug.md`: the debugger's brief (about 5.1 KB).
- `functional-verification-judge.md`: the cause vocabulary, cause keys and report shape (about
  14.4 KB). These are the source the workflow's inline Judge, Record and Render text must agree
  with. The Judge never reads the contract today [read: "the Judge never sees the contract"], and
  this change keeps it that way.
- Reads per role: the deriver reads core, derive and evidence (about 28 KB); the exerciser reads
  core, evidence and exercise (about 21 KB); the debugger reads core, debug and judge, because its
  brief cites "Cause keys above" [read] (about 27 KB). Every role reads the full 52 KB today.
- `task-delegation.md` keeps the orchestrator's half (placeholders, assembly comments, the UI-heading
  rule, the Invoke line). The implementer's half moves to a new `task-implementer.md`: the evidence
  key, grounding instruction, the `<decision>` "NOT prior art" note, unverified claims and open
  questions, scope discipline, the scratch-folder sentence, the skills instruction, "When a check
  fails", and Autonomy. Instructions that apply only when an element is present are reworded "when
  your brief has `<x>`".
- Rejected: generating role files from an unchanged contract (the `build-judge-prompts.js`
  precedent). It keeps one source, but ships the same text twice and needs a generator, a check and
  a refresh step for a one-time move. Also rejected: keeping one contract and naming sections to
  read (an agent handed a 52 KB file reads it all).

**D3. Notes are found by section, not read whole (O1, O2).** The roadmap decides the notes stay
whole and are passed by path. The Exercise and Debug prompts, and the core's notes section, give
the method:
- run `grep -n '^## ' <notesPath>` for the section index (186 headings today, each named
  "Exercising <subject> (<date> run, <feature-slug>, iteration N)" [ran]);
- read every section whose heading names this feature's slug (the workflow's `feature` argument);
- grep for each file path, command, library, check skill and environment name the agent's criteria
  and stack hints mention, and read the section around each hit (Read with offset and limit, from
  its heading to the next).
- Writing appends a new `## Exercising <subject> (<date> run, <feature>, iteration N)` section with a
  shell append. Correcting a line reads only that line's section, then edits the line. The existing
  "re-read immediately before writing" concurrency sentence stays.
- `verify-app.md` Mode 2 says "read `packages/core/contracts/functional-verification.md` in full" and
  reads the notes "at the start of every Exercise stage" [read]. Both change to the files the prompt
  names. The old path does not exist in a scaffolded project [inferred], so this also fixes a stale
  path.

**D4. Owner rulings travel in their own file (O4).** /verify-build writes the plan's tables
verbatim, under today's heading `## Owner rulings (verification-plan.md)`, to `owner-rulings.md` in
the directory of the run's state file: `.trd-state/<feature>/`, or the re-verify directory under
`--criteria`. It passes that path as `rulingsPath` (`""` when the plan has no rows). The Exercise and
Debug prompts say to read it in full and that it binds. Rulings are not searched for the way notes
are, because a missed ruling re-fails a criterion the owner settled. This keeps today's reach
exactly: only Exercise and Debug, which are the only prompts that receive the notes now [read]. See
Q1.

**D5. Briefs on disk (O1).** §3.5 writes each assembled task brief to
`.trd-state/<feature>/briefs/<task-id>.md` before the phase dispatch, and writes it again on a retry.
The record carries `brief: "<that path>"`, and §4.2 adds `contractDir: ".claude/contracts"`. The brief
holds the filled task-specific elements: objective, grounding, decision, scope boundaries,
deliverables, strategy, ui_context, check battery, live evidence, discovered, beads, and
`<task><id>`. The workflow has no filesystem, so it builds a short prompt: "read
<contractDir>/task-implementer.md, then your brief <path>". The implementer checks the brief: if it
is missing or empty, or its `<task><id>` is not this task's id, the implementer changes nothing and
returns `{ status: "failed", filesChanged: [], error: "brief unreadable: <path>: <reason>" }`.
`TASK_RESULT_SCHEMA` already has these fields [read], and §4.4's existing retry, which rewrites the
brief, then STUCK at 3, handles the rest. Briefs are folded onto the records ref like
`derive-source.md` (Q3).

**D6. Stack hints by path (O1).** `stackHintPaths` lists the stack.md copy `owner-rules.js path
stack.md` prints, `CLAUDE.md`, and the verification.md copy `owner-rules.js path verification.md`
prints, in §8.3's current order. Subagents already load `.claude/rules/*.md` and `CLAUDE.md`
(context-model-hygiene O4 [read in the fix-always-loaded-context brief]), so the paste repeated text
the agent already had. The path matters when `owner-rules.js` names the base copy.

**D7. `token-usage.js --starts` (O6).** Pure functions over a transcript (first user message length,
first usage-bearing assistant message's three input counts), grouped by the existing
`agentTypeOf`. CLI tests extend the existing temporary-tree tests. It stays in
`packages/core/scripts/` (not vendored), as today.

**D8. One joined-text helper for split contracts (O7).** Generalise `test/helpers/command-text.js`
so a contract name returns the core plus `<name>-*.md` in its `## Role files` order (the predecessor's
`## Step files` mechanism with another index heading). Every test that reads
`functional-verification.md` or `task-delegation.md` text switches to it; byte-identity tests cover
every new file and its mirror.

size: about 42 files touched in packages/, docs/ and test/ (10 new: five role contracts,
task-implementer.md, workflow-inputs.js and its test, its packages/full/lib symlink,
inputs-by-path.test.js; 32 edited: both workflows and their tests, the trd-sync test, the two
contracts and their tests, five implement-trd step files, verify-build.md, verify-app.md,
token-usage.js and its test, the helper and its test, docs/TRD/functional-verification.md §3.3,
docs/reference/verification.md, the verify-flow-as-built skill, nine prose tests,
runtime-integrity.test.sh, shipped-hashes.json), plus about 19 .claude/ mirrors

Predecessor: the merged split of implement-trd into a core and step files (PR #287). Reuse: flat
step files in `packages/core/contracts/` mirrored to `.claude/contracts/` (delivered by
`copy_contracts`'s `*.md` glob, no registration); an index table in the core naming each file and when
it is read; `test/helpers/command-text.js` (`commandText`, `commandFiles`, `INDEX_HEADING`) for joined
text in original order; `packages/core/commands/command-size.test.js` (BUDGET 20,000, CEILINGS) as the
size gate for every command touched. Its rule holds here too: the move is verbatim, and nothing is
dropped without an inventory line.

Related: roadmap item 2 (split verify-build and audit-build) edits the same dispatch step. It is not
merged at 35444848. Whichever merges second keeps both changes.

absorbed: `packages/core/scripts/generate-shipped-hashes.sh --append v4.17.19` [BLOCKS]. Two tests in
`packages/core/scripts/rebase-engine.test.sh` fail on main without it: "generate --check: exits 0 on
the committed files" and "generate --check: a retired entry covers a listed path no render ships".
The cause: `shipped-hashes.json` stops at v4.17.18 while v4.17.19 is merged [ran]. O7 requires every
suite to pass.
absorbed: the derive dispatch texts name `.claude/contracts/...`, not `packages/core/contracts/...`,
which does not exist in a scaffolded project [inferred]. This is required to name role paths at all.
absorbed: `docs/TRD/functional-verification.md` §3.3 `VerifyFunctionalArgs` changes, because
`verify-functional-trd-sync.test.js` requires it to equal the workflow's fields [read].
not absorbed: the `checks` argument (verification skills' SKILL.md text pasted into Exercise slices,
the Judge and Render). It is not a contract, notes or rules file, and it is already sliced per
criterion.
not absorbed: giving the Judge the owner rulings (Q1). It would change what a verdict is.
not absorbed: pruning or restructuring `.claude/verification-notes.md` (out of scope by the roadmap's
decision).

## Grounding

**packages/core/workflows/verify-functional.js** (259,597 bytes). Now: lines 60-62 read
`a.contract || ''`, `a.notes || ''` and `a.stackHints || ''`, unvalidated [read]. They are pasted only
into `buildExercisePrompt` (715-717) and `buildDebugPrompt` (1287-1289) [read]. The Judge, Setup,
Record, Render, state-sync and reconcile prompts never get them; the KS-1/KS-2 image sentences sit
inline at 431-432 [read]. Measured: Exercise 396,514 characters, Debug 396,408, Judge 20,325,
state-sync 2,996 with the real files and eight criteria; Exercise 4,214 and Debug 4,108 with the
three inputs empty [ran]. Line 746 tells the exerciser to read the notes before it starts and to add
or correct a marked line; the Debug prompt says its rule beats "one gap at a time wording in the
contract below" [read]. Reuse: its existing throw-on-invalid argument guards (`criteria`,
`coverageFloor`, `checks`, `evidenceDir`...) and their message style [read]; `FEATURE` (`a.feature`)
for D3; the state directory it derives from `statePath` for D4. Replaces: the three text arguments
and the "contract below" wording. `meta.whenToUse` mentions "the contract text, project notes/stack
hints" and must change [read]. Hazard: no `require`, no filesystem, no `Date.now` (source tests
enforce) [read].

**packages/core/workflows/verify-functional.test.js** (351,525 bytes). `baseArgs` sets
`contract: 'contract text', notes: '', stackHints: 'stack hints'` in one place [read]. Tests that
assert on those strings in a prompt must move to the path fields [inferred]. The KS-1/KS-2 test
(line 2596) reads `contracts/functional-verification.md` and must use the joined helper [read].

**packages/core/workflows/verify-functional-trd-sync.test.js**. Asserts the workflow reads exactly
34 distinct `a.<field>` (regex `\ba\.([A-Za-z_]\w*)`, comments included) and that
`docs/TRD/functional-verification.md` §3.3 declares the same set [read]. 34 becomes 35.

**packages/core/workflows/implement-phase.js** (17,625 bytes). Records `{id, prompt, agentType}`; a
missing record or prompt becomes `{id, missingRecord: true}` and a failed task with "no record with a
prompt for this task id in args.tasks.records", and the gate still runs [read]. `agentType` defaults
to `backend-implementer`; `TASK_RESULT_SCHEMA` is `{status, filesChanged, error}` [read]. It throws only
on a missing `trd`/`phase`, non-array waves, or records not in waves [read]. Reuse: that
missing-record path for a missing `brief`; the schema for D5's failure. Replaces: `rec.prompt`.

**packages/core/workflows/implement-phase.test.js**. `baseArgs` records `{ id: 'A', prompt: 'do A' }`
and many `'p'` prompts [read]: a mechanical change to `brief` plus `contractDir`.

**packages/core/workflows/test-harness.js**. `runWorkflow(source, {agent, parallel, args})` records
every agent call's prompt and options [read]. Reuse it for IC-1, IC-3 and the IC-2 measurement; the
measuring script used here is in the scratchpad, not the repository.

**packages/core/contracts/functional-verification.md** (52,521 bytes, 19 sections) [ran: section
sizes]. The preamble says it is read by "four different agents" [read]; D2's mapping comes from
reading each section [read]. Tests that read it directly [ran: grep]:
`contracts/functional-verification.test.js` (mirror byte-identity plus about 30 text and order
assertions slicing by heading), `commands/no-prd-objectives-prose.test.js` (slices from
`**Output:**` to `**The citation rule` and reads Must pass), `commands/verify-command-surface.test.js`
(lines 998, 1019, 1039, 1139, 1732), `commands/waived-defect-wording.test.js`,
`commands/owner-rules-wiring.test.js` (expects "owner-rules.js path stack.md", which moves to the
exercise file), `lib/owner-rules.wiring.test.js` (WIRED list), and the KS test above. Hazard: some
tests compare positions of two headings (vocabulary before keys, S-2 before S-3 before report shape).
The helper's order must keep the old order, or those tests weaken [inferred].

**packages/core/contracts/task-delegation.md** (11,980 bytes). "Two audiences, one file": the
orchestrator fills placeholders, and the implementer reads the rest [read]. Tests:
`lib/fix-template.test.js:265` expects "NOT prior art" in it; `workflows/rm-shape.test.js` SITES
requires the scratch-folder sentence in it [read]. Both follow the text to `task-implementer.md` with
the same matcher. `runtime-integrity.test.sh` line 63 lists it, with `implement-phase.js`, for mirror
parity [read]; add the new files to that list.

**packages/core/contracts/implement-trd-3-delegation.md** §3.5. Fills placeholders and appends
`<check_battery>`, `<live_evidence>`, `<discovered>` and `<beads>`; it ends "The assembled string is
`rec.prompt`" [read]. Changes to: write the brief file and set `rec.brief`.

**packages/core/contracts/implement-trd-4-phase-loop.md** §4.2 builds records with
`prompt: assembledPrompt(id)` and passes `gate: { verifyPrompt }`; §4.4 retries, then STUCK at 3
[read]. The gate prompt pastes no contract [read] and is unchanged.

**packages/core/contracts/implement-trd-3-derive.md** §3.6 step 2. A background product-manager
prompt of `<packages/core/contracts/functional-verification.md text> + <source file path> +
<objectives block> + <output path>` [read]. Already passes its source by path
(`derive-source.md`): reuse that wording.

**packages/core/contracts/implement-trd-8-verify.md** §8.3 (lines 402-537). Reads the notes, the
stack.md copy, CLAUDE.md and the verification.md copy as `stackHints`, plus the contract text; its
dispatch block lists 34 fields beginning `criteria, contract, notes, stackHints` [read]. Replaces: the
text reads, with paths.

**packages/core/contracts/implement-trd-1-preflight.md**. 1.0 runs `implement-start.js` first and
follows the `steps` it prints [read]. The workflow-inputs check goes right after 1.0, in this file.

**packages/core/commands/implement-trd.md**. The core is 19,981 bytes against a 20,000 budget
[read]. Hazard: no edit to the core; every change goes in step files.

**packages/core/commands/verify-build.md** (77,496 bytes; its ceiling in `command-size.test.js` is
77,496) [read]. Edits: step 3's input list (line 202, "the stack hints, the contract text"), step 3a's
foreground derive (287), step 4's dispatch block (444-480) and "All 34 fields" (406, 490, 763), the
`--criteria` rulings fold (749-753), the fix loop's step 0 fold (832-834), and step 2's preflight
line. Hazard: the file cannot grow. Keep the edits at net zero by replacing its own description of
the inputs with a citation of /implement-trd §8.3, which already exists ("see /implement-trd §8.3")
[read]. The size test decides. Line 833 says the rulings fold is "so the Judge applies them (D11)";
the Judge never receives the notes [read] (Q1).

**packages/core/commands/verify-command-surface.test.js**. Lines 276-335 check both dispatch blocks
for the same 34 fields in the same order, `criterionCovers` after `liveEvidence`, `setupTargets` after
`coverageFloor` and the last 12 fixed; negative assertions cover 30, 29, 28, 26, 25, 23, 22, 21 and
18, but not 35. Lines 2677-2680 check "the list is the 34 fields" and "same 34 fields except" [read].
34 becomes 35 throughout, with no assertion removed.

**packages/core/contracts/ship-primitives.test.js:799-812**. The `--criteria` section must contain
`## Owner rulings`, `## Accepted as not verifiable`, "into `notes`", "whatever ... Written" and
"builds nothing" [read]. Only "into `notes`" changes, to `rulingsPath`.

**packages/full/agents-lib/verify-app.md** (17,007 bytes). Mode 2, line 264: "read
`packages/core/contracts/functional-verification.md` in full before doing anything else"; the notes
are read "at the start of every Exercise stage" [read]. Mirrored to `.claude/agents/` with the skills
block stripped [read]. `app-debugger.md` names no contract [read].

**.claude/verification-notes.md**. 307,350 bytes, 1,988 lines, 186 `## ` sections; lines carry
[ran]/[read]/[inferred]; headings name the subject, date, feature slug and iteration. FS ids repeat
across features, so a criterion id is not a search key [ran].

**packages/core/scripts/token-usage.js** (14,243 bytes, not vendored). Scans `~/.claude/projects`
main sessions and `subagents/**/agent-*.jsonl` with the sibling `.meta.json` agent type; has
`--by project|model|day|agent` and `--json`; exports `aggregate`, `agentTypeOf`, `subagentFiles`,
`scanRoot` and others [read]. A subagent transcript's line 0 is `type: "user"` with the dispatch
prompt as a string (2,535 characters in the sample), followed by attachment lines and then the first
assistant message with usage [ran]. `token-usage.test.js` (287 lines) has temporary-tree CLI tests
from line 204 [read].

**packages/core/lib/** and **packages/full/lib/**. Every non-test core library has a per-file
symlink in `packages/full/lib`, which also holds `plugin-config.sh` [ran]. `copy_libs` copies
`$PLUGIN_DIR/lib/*.js` with `cp -L` [read], so `workflow-inputs.js` needs that symlink or it never
reaches a scaffolded project. `scaffold-delivery.test.sh` checks named modules load [read]; add the
new one. `copy_contracts` globs `*.md` and `copy_workflows` skips `*.test.js` [read], so the new
contracts and test files need no registration.

**packages/core/lib/record-ref.js**. `selectFolder` folds `.trd-state/<feature>/` except `evidence/`,
`findings/`, `dispatch.jsonl`, `implement.lock`, `record.json` and temporary files, with MAX_FILES
1000 and MAX_FILE_BYTES 10 MB [read]. A `briefs/` folder is folded in with no change [inferred].

**packages/core/lib/owner-rules.js**. `path <file>` prints the copy of stack.md or verification.md to
read, the branch copy or a base copy under the git directory [read]. D6 passes what it prints.

**packages/core/scripts/rebase-engine** and **shipped-hashes.json**. Replaces a framework file only
when it matches a shipped hash; an owner-edited file is kept as a conflict, which is how mixed
versions arise [read]. Coverage requires only that listed paths still ship, so adding files needs no
retired-files entry [read]. `bats -f "generate|shipped-hashes"`: 13 tests, 2 failing on base [ran].

**docs/TRD/functional-verification.md** (213,703 bytes). §3.3 (line 515), with
`interface VerifyFunctionalArgs` at 553 declaring `contract`, `notes` and `stackHints` (559-561) [ran].

**docs/reference/verification.md**. Line 82 says verification.md reaches every loop agent "inside
`stackHints`"; lines 150 and 208 cite contract sections by name [read]. Update to the role files.

**packages/skills/verify-flow-as-built/SKILL.md:31** cites the stack-hint table "in
`functional-verification.md`" [read]; it moves to the exercise file. `verify-data-fidelity` cites S-1
and S-2, which stay in the core [read].

**test/helpers/command-text.js** (with a 139-line test). Exports `commandText` and `commandFiles`;
`INDEX_HEADING = 'Step files'`, `TREES` for packages and .claude [read]. Contract prefixes in use:
`implement-trd-*` and `ship-primitive-*`; `functional-verification-*` and `task-implementer` collide
with neither [ran].

## Open Questions
| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| Q1 | /verify-build's fix loop folds owner rulings into the notes "so the Judge applies them (D11)", but the Judge prompt never receives the notes; only Exercise and Debug do. Should the rulings reach the Judge as well? | No: keep today's reach (Exercise and Debug), and correct the sentence to say so. Giving the Judge rulings changes what a verdict is, which the roadmap's fence excludes | owner-only |
| Q2 | Does a bare `Workflow({ name })` resolve to the project's `.claude/workflows/` copy before a plugin copy of the same name? | Yes; the preflight checks `.claude/workflows/`. If not, it must check the copy that resolves | no |
| Q3 | Should task briefs go onto the records ref with the other run records? | Yes, like `derive-source.md`: they record what each implementer was told, and a run's task count is far below the 1,000-file cap | no |
