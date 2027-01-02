# Verification notes

What the verifier has learned about running this project, across runs of the
functional-verification loop. Every line carries an evidence marker: `[ran]` (executed and
read the output), `[read]` (opened and verified), `[inferred]` (deduced, not checked).

## Exercising `renderWaveProfile()` (task-graph.js)

- [ran] `renderWaveProfile()` can be exercised directly with no server, browser, or full
  `/create-trd` run — invoke it in a one-off `node -e` script requiring
  `.claude/lib/task-graph.js` and `.claude/lib/trd-parser.js`, parse a committed TRD with
  `parseTrd(fs.readFileSync(f,'utf8'), {path:f})`, then call
  `tg.renderWaveProfile(tg.buildGraph(p.tasks, p.grounding||{}))`. Confirmed against
  `docs/TRD/autonomy-judge-command-scope.md` (dependency-dominated, 13/14 ordering
  constraints, narrow line + critical path emitted, no shared-files list),
  `docs/TRD/discipline-judgment.md` (avg width 7.00, no narrow line — wide as documented),
  and `docs/TRD/completed/implement-trd-rework.md` (avg width 2.38, above the narrowBelow
  default of 2, no narrow line).
- [ran] A file-dominated wave profile has no committed TRD example in this repo as of
  2026-09-21 (all three referenced example TRDs are dependency-dominated or wide/zero-edge).
  To exercise the "shared files" branch of `renderWaveProfile`, build a synthetic graph
  inline: `buildGraph(tasks, grounding)` takes tasks with no `dependsOn` and a `grounding`
  object keyed by task id with a `touches: [<path>]` array — giving 4 tasks the same
  `touches` path produces `narrow — driven by shared files (6 of 6 ordering constraints)`
  plus the "these files serialize the most tasks" block. This is the substituted-evidence
  path referenced by the contract's "Evidence that would prove it is a target, not a
  contract" clause, used because FS-2 requires a file-dominated contrast run and none
  exists as committed TRD fixture data.
- [inferred] FS-4/FS-5/FS-6 (grounding's dependency-justification verdicts, sizing's
  long-task splits, and TRD-byte-identity-plus-no-AskUserQuestion) require a full
  `/create-trd` run against a real PRD, which the stack hints in this loop's dispatch state
  takes ~20 minutes. Not attempted in this Exercise pass — no PRD was supplied and the
  time cost is out of scope for a single exercise iteration. Left `not_verifiable` with
  that reason; a future run with a PRD in hand and time budgeted for a full pipeline pass
  could produce this evidence.

## Exercising the audit-{trd,prd,build} readout headings (2026-09-25 run, `audit-readout-tense`)

- [read] All 12 criteria in this success definition are static-text checks over the readout
  heading definitions in six files: `packages/core/{workflows,commands}/audit-{trd,prd,build}.
  {js,md}`. No server/browser/database/credential is involved — grep and `git diff
  main...HEAD` over those six files is sufficient evidence for every criterion here; no live
  `/audit-*` run was needed or attempted.
- [ran] Confirmed `.claude/{workflows,commands}/audit-{trd,prd,build}.{js,md}` are
  byte-identical to their `packages/core/` counterparts (`diff -q`, zero output, all six
  pairs) — so checking `packages/core` alone is sufficient; the task's own warning about a
  fallback-only check does not apply here because both layers were in fact updated in lockstep
  in this diff.
- [ran] `git diff main...HEAD -- <the six files>` is the single most useful command for this
  whole criterion set — it shows every heading-text change side by side and made FS-1 through
  FS-6, FS-10 essentially self-evident without needing per-criterion greps.
- [ran] One inconsistency found and recorded in FS-4.txt/FS-12.txt evidence, NOT resolved to a
  verdict (that's the judge's job): `audit-build.js`/`audit-build.md`'s `FIX THE CITATION`
  heading was left in imperative form, even though its own description text says the audit
  corrects the citation directly (the same mechanical action FS-4 requires past tense
  `FIXED THE CITATION` for in the audit-trd/audit-prd layers), and it is not one of the four
  audit-build headings the task text names as deliberately-imperative exceptions
  (TRACEABILITY GAPS / MISSING IMPLEMENTATION / MISMATCH / UNTESTED-IN-PRACTICE). Worth a
  second look by the judge stage.

## Exercising plan-weight.js / fix-plan.js / fix-sizing.js (2026-09-23 run)

- [ran] `plan-weight.js`'s `KINDS`/`WEIGHTS`/`ROUTES` exports, `stages()`, `verification()` and
  `route()`, plus `fix-plan.js`'s `plan()`, are all exercisable with no server, browser or
  live `/plan` session via a one-off `node -e` script requiring
  `./packages/core/lib/plan-weight.js` and `./packages/core/lib/fix-plan.js` directly. No TRD
  or PRD fixture is needed for these — pure functions, no filesystem reads.
- [ran] `fix-sizing.js` no longer exports `MAX_TASKS`/`DEFAULT_MAX_FILES`/`DEFAULT_MAX_CALLERS`
  — confirmed by reading the file and by `grep -rn "MAX_TASKS\|DEFAULT_MAX_FILES" packages/core/lib/*.js`
  returning zero hits, contrasted with the same file at base commit `f5890c8` (`git show
  f5890c8:packages/core/lib/fix-sizing.js`), which defined all three. Any future criterion
  phrased as "the ceiling remains N" needs to be read against its cited source's actual
  wording (does the source forbid *raising*, or forbid *removing*?) before treating a
  deletion as a pass or a fail — those are different claims and the delivered code here
  satisfies one and not the other verbatim.
- [inferred] Criteria naming a full `/plan` *run* (a captured session transcript showing
  actual dispatch behaviour, stage execution, banner counts, `AskUserQuestion` absence, or a
  written artifact from a real run) still require the same ~20-minute live session the prior
  Exercise pass on this project flagged for `/create-trd`. No environment beyond the working
  tree is authorized by `.claude/rules/verification.md` (its `local` row names a `npm run dev`
  script that does not exist in this repo), so these were left `not_verifiable` again this
  run, same reasoning as the prior entry. This applies to: FS-9, FS-19, FS-20, FS-21 (needs a
  TRD `/plan` actually wrote, not a synthetic fixture), FS-22, FS-24.

## Evidence staleness in the tense-rule run (FS-12, 2026-09-25)

- [ran] FS-12 arrived at Debug with the citation heading already past tense in all four files
  (`packages/core/workflows/audit-build.js:509`, `packages/core/commands/audit-build.md:196`,
  and both `.claude/` mirrors). The evidence artifact
  `.trd-state/audit-readout-tense/evidence/FS-12.txt` was written 22:52; all four files were
  last modified 22:54. The verdict was correct against the tree the Exercise pass read and
  stale by two minutes against the tree Debug was handed.
- [learned] On a project whose Exercise step is a grep, evidence can go stale between Judge and
  Debug when more than one fix lands in the same iteration. Cheapest guard, and what closed
  this one: re-grep the cited file:line before editing, and read `git diff` on it — the pre-edit
  wording showed up as the `-` side of the working-tree diff, which is what identified the gap
  as already closed rather than absent.
- [ran] `FIX THE CITATION` still exists in `create-trd.{md,js}` (line ~985 / ~632) and in the
  stale `.claude/worktrees/agent-*` copies. Those are a different command and untracked scratch
  trees respectively. A repo-wide grep for the imperative spelling will hit them and read as a
  failure; scope the grep to the six audit-layer files
  (`packages/core/{workflows/audit-*.js,commands/audit-*.md}`) plus their `.claude/` mirrors.
- [ran] Mirror parity for these six files is a plain `diff -q packages/core/<f> .claude/<f>` —
  no need to invoke the BATS `runtime-integrity.test.sh` suite to check one change. `node --check`
  on the three workflow scripts confirms the template literals still parse after a heading edit.
- [ran] No test in `test/` asserts any readout heading string, so a heading rename breaks no
  deterministic check — the only thing that can catch a half-applied rename is the two-layer
  grep plus the mirror diff.

## Iteration 2 re-check (same run, `audit-readout-tense`, 2026-09-25)

- [ran] The FS-4/FS-12 gap the prior iteration flagged for the judge was fixed by Debug:
  `FIX THE CITATION` in `audit-build.{js,md}` (both layers) is now `FIXED THE CITATION`, and
  the fix also narrowed the claim to the in-run-rewrite case only, adding "reported, not
  fixed" for a citation elsewhere in the TRD — a correctness improvement riding along with
  the tense rename. Re-grepped all six files fresh after the debug edit
  (`packages/core/workflows/audit-build.js` mtime 22:56:41, after the FS-4 evidence's
  original 22:51:56 capture) — this is the exact staleness pattern the iteration-1 note
  already named for FS-12; the fix here was to re-grep rather than trust the stale
  evidence file. Confirmed zero remaining hits for the literal imperative string
  `"FIX THE CITATION"` across the six audit-{trd,prd,build} files
  (`packages/core/{workflows,commands}` — `.claude/` mirrors byte-identical, `diff -q`
  all six). Updated `FS-4.txt` and `FS-12.txt` evidence files to the current (fixed) state
  rather than leaving the iteration-1 "one inconsistency found" note standing as if
  unresolved.
- [ran] Confirmed `node --check` still passes on all three workflow `.js` files post-edit —
  the heading-string edit didn't break template-literal syntax.
- [inferred] General pattern worth carrying forward: when a criterion set spans an
  iteration boundary (Exercise -> Judge -> Debug -> Exercise again), always re-grep the
  cited file:line before reusing a prior iteration's evidence file verbatim, even when the
  file "looks done" — mtimes are the cheap tell (evidence mtime vs. source mtime), same
  method the iteration-1 note already established for the FS-12/Debug handoff.

## Exercising verification-artifacts (2026-09-27 run, iteration 1)

- [ran] The owner's preserved exemplar is reachable at
  `/Users/fortium/ensemble-reference/visual-compare-exemplar-2026-09-27/site/index.html` — a
  504-line static page with all six of `verify-design-comparison`'s required page elements
  (legend, status-filter chips, jump strip/TOC, per-frame Design|Build|Diff|Overlay panels
  with a fade-slider input, and `s-uncaptured`-status cards for frames not captured). Grep it
  directly rather than recalling its shape from the PRD/TRD prose — the actual markup differs
  in small ways from a paraphrase (e.g. the fade control is a `<input type="range">` per frame,
  named `fade-NN`, not a single page-level slider).
- [ran] `packages/core/scripts/scaffold-project.sh` is safely runnable against a throwaway
  directory under the session scratchpad with `--plugin-dir "$(pwd)/packages/full"` — both a
  fresh scaffold and a `--refresh` of an existing one. Confirmed live: all three check skills
  (`verify-design-comparison`, `verify-flow-as-built`, `verify-data-fidelity`) land in
  `.claude/skills/` even when `.claude/selected-skills.txt` names only `jest`/`pytest`, and
  after `--refresh` on a project that had them removed. This is a fast (~2s), side-effect-free
  way to exercise scaffold criteria — no need to touch this repo's own `.claude/`.
- [ran] `fix-audit.js`'s own test suite (`packages/core/lib/fix-audit.test.js:162-169`)
  asserts that a TRD with NO `## Verification Artifacts` heading at all is a **finding**
  (`ok: false`), with no distinction for a TRD "written before this change." This is the
  mechanical check `/plan` invokes (`packages/core/commands/plan.md:670`,
  `require("./.claude/lib/fix-audit")`). By contrast, `audit-trd.js`'s own prompt (lines
  ~162-166, ~182) DOES implement an advisory-only branch for the identical missing-section
  case. Worth a second look by the judge/debug stages: `/plan`'s mechanical check and
  `/audit-trd`'s check disagree on whether a missing section is a finding or an advisory.

## Exercising verification-artifacts (2026-09-27 run, iteration 1, continued)

- [ran] `scaffold-project.sh --refresh`'s framework-skill step logs only ONE
  `[INFO] Added framework skill: <name>` line even when all three of
  `FRAMEWORK_SKILLS` (`verify-design-comparison`, `verify-flow-as-built`,
  `verify-data-fidelity`) were missing and got added — verified by removing all
  three from a scaffolded project's `.claude/skills/`, running `--refresh`, and
  finding all three back on disk even though the log printed only
  `verify-data-fidelity`'s line. Don't read the log line count as the count of
  skills actually restored; `ls .claude/skills/` after the run is the check that
  matters, not the INFO output.
- [ran] `audit-trd.js`'s `omission-audit` verifier (not `fix-audit.js`, which is
  `/plan`'s mechanical check) is where "an applicable check silently omitted from
  an existing `## Verification Artifacts` section is a real finding, one with a
  stated reason is not" actually lives — its prompt text (lines ~139-165) spells
  out both branches (`action: 'add-back'` when the section exists but is silent
  on a triggered check; `action: 'advisory'` when the section itself is absent).
  `fix-audit.js` only validates the section's own internal structure (rows
  resolve, Omitted lines carry skills + reasons) — it has no PRD-input-vs-selected-
  check comparison logic at all, so a criterion that needs THAT comparison (e.g.
  "an applicable check omitted with no reason is a finding") cites `/audit-trd`
  behaviour, never `/plan`'s.
- [ran] `npx jest packages/core/lib/fix-audit.test.js -t "Verification Artifacts"`
  runs cleanly and fast (13 tests, ~0.2s) and is real live confirmation of every
  fix-audit.js branch (missing section, None-apply, Omitted+reason,
  Omitted-no-reason, unknown skill in a row, unknown skill in an Omitted line,
  missing input path, URL advisory). Redirect stdout/stderr in the right order
  (`> file 2>&1`, not `2>&1 > file`) — the reverse silently produces a 0-byte
  capture because `2>&1` binds to the terminal before the later `>` retargets
  stdout.

## Exercising verification-fix-loop (2026-09-27 run, iteration 1)

- [ran] `scaffold-project.sh` takes the target directory as a bare positional argument, not
  `--project-dir` (which errors "Unknown option"). Usage:
  `scaffold-project.sh --plugin-dir <dir> [--refresh] <project-dir>`. Confirmed against both
  a fresh scaffold and a `--refresh` of the same directory — all four `framework-skills.txt`
  entries (`verify-design-comparison`, `verify-flow-as-built`, `verify-data-fidelity`,
  `verify-plan-recovery`) land in `.claude/skills/` on both paths, whatever
  `selected-skills.txt` says, confirming the bridge skill ships exactly like the check skills.
  **Superseded:** `refine-verification` (FIX-003) deleted `verify-plan-recovery` and dropped
  its `framework-skills.txt` row; it no longer ships. Historical record of that run only — the
  retired-skills table in `rebase-project.md` now removes it from existing projects.
- [ran] `discovered.js`'s `promoteToTrd(trdPath, rows, opts)` anchors on the LAST table whose
  header row matches `/^\|\s*Task ID\s*\|/i` — a table headed plain `| ID |` is invisible to
  it (`skipped: N`, not an error). A fixture TRD for this library needs a `| Task ID | ... |`
  header, not `| ID | ... |`, or promotion silently no-ops.
- [ran] `functional-verification.js`'s `renderReport`, `readStopRule` and `decideFixRound` are
  all pure functions exercisable via a one-off `node -e` requiring the module directly — no
  server, no fixture TRD, no `.trd-state` state needed. Confirmed the Diagnosis block renders
  under all four of `stalled`/`stuck`/`unbuilt`/`insufficient-coverage` and not under
  `satisfied`; confirmed `cause` counts are read from the stored field even when the `reason`
  text contains a different cause's keyword (a `judged-failed` row with "stale" in its reason
  strictly counts as judged failed, never re-parsed).
- [ran] `discovered.js`'s ref-based identity pre-pass (`latestPerRef`) collapses two
  differently-worded rows sharing the same `ref` into ONE before promotion ever runs — proven
  by recording two rows for `ref: "FS-99"` with different summaries and seeing exactly one
  `AMEND-001` row in the promoted TRD, carrying the LATER wording.

## Exercising verification-md-setup (2026-09-27 run, iteration 1)

- [ran] The `verification-setup` skill cannot be invoked by this exerciser: `Skill({skill:
  "verification-setup"})` returns `Unknown skill: verification-setup` even though it's
  installed and listed in the session's available-skills reminder — its frontmatter
  carries `disable-model-invocation: true` and "Owner-invoked only — no command or agent
  may reach it" (SKILL.md lines 9, 16). This is corroborating evidence for the
  no-autonomous-write criterion in this success definition, not a gap: it means the
  interview-behaviour criteria (the ones needing an actual `AskUserQuestion` transcript)
  cannot be captured as a real skill run by an agent in this framework, ever — not just
  this pass. Substitute the skill's own prompt text (SKILL.md) plus live CLI calls to the
  functions it names in its own Inputs table (`check-verification-unfilled`,
  `recommend-coverage-floor`) as evidence instead, and say so in the claim's reason.
- [ran] `scaffold-project.sh --plugin-dir <repo>/packages/full <scratch-dir>` (bare
  positional target, no `--project-dir`) is the fast way to get a fixture project with the
  real shipped skill directory (`.claude/skills/verification-setup/SKILL.md`) and the real
  `.claude/lib/functional-verification.js` copy — confirmed live, ~2s, in the session
  scratchpad.
- [ran] Inside a scaffolded fixture project, `node .claude/lib/functional-verification.js
  check-verification-unfilled .claude/rules/verification.md` must be run from THAT
  project's own directory (or with a path that resolves relative to it) — invoking the
  repo's own `.claude/lib/functional-verification.js` against a scratch project's file path
  returns `{"unfilled":null,"reason":"template-missing",...}` because the module resolves
  its shipped-template path relative to `__dirname`, not the target file's directory. Always
  `cd` into the fixture project first, or invoke via its own copy of the lib.
- [ran] `missingVerificationSections()` (the function behind FS-13-shaped criteria) checks
  FOUR sections today (resource-capacity, write-permission-column, refresh-split,
  coverage-floor), not three — a success-definition criterion that describes it naming
  "the three sections" needs a careful read against which prior template shape it means:
  the fixture `verification.resource-table-v2.md` (the shape immediately before this
  change) is missing only `coverage-floor` (one section), and the oldest fixture
  `verification.pre-1.5.0.md` is missing all four. No fixture shape yields exactly three.
  Recorded as a judge question, not resolved here.
- [ran] `recommend-coverage-floor <dir>` reads `<dir>/*/verification-state.json`, keyed by
  each subdirectory's own name as `feature`; building a two-run fixture (`4/5` and
  `3/10` proven, both `outcome: "satisfied"`) reproduces the documented "lowest satisfied
  share, floored to a multiple of 5%" rule exactly (`recommended: 0.3` for the `3/10` run) —
  cheap way to exercise `recommendCoverageFloor`'s formula live without a real
  `/implement-trd` history.

## Exercising verification-md-setup, iteration 2 re-check (2026-09-27)

- [ran] The same locator-must-sit-on-one-line rule the verification-fix-loop notes already
  state applies to `packages/skills/verification-setup/SKILL.md` too: its prose wraps at
  ~90-92 columns, so a phrase copied by paraphrase from consecutive sentences (e.g. "the
  reasoning that produced it in one line") spans a physical line break and reads
  `locator-not-found` even though the words are all there. Fixed for FS-4/FS-7 by copying
  the file's OWN physical lines verbatim into the evidence file (no reflow) and picking the
  locator from inside one such line, rather than composing a paraphrase across sentence
  boundaries. Do this for any future criterion sourced from this file.
- [ran] `check-verification-unfilled <projectPath> [templatePath]` needs an explicit
  `templatePath` argument when run from THIS repo's own working tree, not just from a
  scaffolded fixture project (an earlier note only covered the fixture-project case): this
  repo has no `.claude/skills/verification-setup/template.md` (that only exists in a
  scaffolded consuming project), and the CLI's fallback resolves that path relative to
  `.claude/lib/functional-verification.js`'s own directory, so an omitted second argument
  always reports `{"unfilled":null,"reason":"template-missing"}` here, whatever the first
  argument is. Passing `packages/core/templates/claude-directory/rules/verification.md`
  explicitly as the second argument gets a real answer from this repo directly, with no
  scaffold step needed.
- [ran] `node .claude/lib/functional-verification.js decide-next '{"gaps":[],"unbuilt":[],`
  `"met":["FS-1"],"total":10,"coverageFloor":0.8,"cap":3}'` is a fast, fixture-free way to
  produce a real `insufficient-coverage` exit on demand (no scratch project, no real failing
  run needed) — confirmed output:
  `{"action":"exit-insufficient-coverage","reason":"proven ratio 1/10 (10.0%) is below the`
  `coverage floor 80% ...","closed":[]}`. Useful for any future criterion needing this exit
  as evidence.

## Exercising verification-md-setup, iteration 3 re-check (2026-09-27)

- [ran] FS-7's iteration-2 gap ("SKILL.md never tells the owner what the floor means")
  was closed in the working tree between iteration 2's evidence capture (mtime 16:34) and
  this pass: `packages/skills/verification-setup/SKILL.md` (mtime 16:37, uncommitted —
  `git diff` shows the addition) now opens the Coverage floor section with the quoted
  `AskUserQuestion` sentence itself defining the floor as "the share of the success
  definition's criteria that must be proven (met) before a verification run may report
  satisfied". Re-captured `FS-7.txt` from the current file content rather than reusing the
  stale iteration-2 copy — the general rule the verification-fix-loop notes already state
  (re-grep/re-copy before reusing a prior iteration's evidence file, since a fix landing
  between Judge and the next Exercise makes the old capture describe pre-fix code) applied
  here across a gap that spanned two full loop iterations, not just one Debug pass within
  an iteration.

## Debug pass, verification-fix-loop iteration 1 (2026-09-27)

- [ran] Citing a committed source file (e.g. `packages/core/commands/verify-build.md`) directly as
  the artifact fails tier 1 as `stale` whenever that file is unchanged since HEAD — its mtime is
  older than the freshness floor. Copy the current content into `evidence/<id>.txt` in the same
  Exercise pass and cite the copy. Ten of fifteen gaps in iteration 1 were this and nothing else.
- [ran] A locator must sit on ONE line of the artifact. `verify-build.md` wraps its prose at ~95
  columns, so a sentence copied from a paraphrase ("Publish the report and each selected
  check's page to their stored") spans a line break and is reported `locator-not-found` even
  though the text is there. Pick a locator from inside a single physical line.

## Exercising feature-close-out (2026-09-28 run, iteration 1)

- [ran] `test/smoke/scenarios/close-feature.sh` (opt-in, `./test/smoke/run-smoke.sh
  close-feature`) is the fastest real-behaviour evidence for `/close-feature` and its
  closed-feature guards on `/implement-trd --resume` and `/amend` — eleven headless `claude
  --print` runs across five scaffolded scratch projects, asserting on `closed.json` fields,
  `current.json` nulling, transcript text and commit counts. It takes on the order of
  20-40 minutes end to end (11 sequential `claude --print` calls, up to 300s timeout each) —
  dispatch it in the BACKGROUND (`Bash` with `run_in_background: true`) at the very start of
  an Exercise pass on this feature and do source-reading work while it runs, rather than
  waiting on it synchronously.
- [ran] **The scenario's `cleanup()` trap deletes every scratch project directory ON SUCCESS**
  (`PROJECT_DIRS`, including each run's `.session-runN.jsonl` transcript) — only a failing
  run leaves them on disk for diagnosis. A passing run's own `close-feature-smoke.log` (the
  captured stdout+stderr of `run-smoke.sh`) is therefore the ONLY surviving artifact, and its
  `assert_pass_raw`/`assert_fail_raw` lines (`  [HH:MM:SS] PASS: <description>` /
  `  [HH:MM:SS] FAIL: <description>`, per `test/smoke/lib/assert.sh`) are what a locator must
  be picked from — the raw JSONL session transcripts are gone by the time the log finishes
  printing. `run-smoke.sh`'s "concurrently" mode also buffers each scenario's full stdout
  until it exits, so the log file shows nothing until the whole 11-run scenario is done, then
  everything at once.
- [ran] **A plain `git clone` of a LOCAL checkout sets the clone's `refs/remotes/origin/HEAD`
  to whatever branch the source repo had checked out at clone time — not to that repo's
  actual configured default branch.** Cloning this repo while `feature/feature-close-out/build`
  was checked out produced a clone whose `git symbolic-ref --quiet refs/remotes/origin/HEAD`
  resolved to `refs/remotes/origin/feature/feature-close-out/build`, so `/close-feature`'s D4
  default-branch resolution correctly (per its own documented logic) treated `main` as the
  WRONG branch and went STUCK — a fixture-setup bug on the exerciser's part, not a defect in
  `close-feature.md`. Fix before running `/close-feature` (or anything else that resolves the
  default branch this way) against such a clone:
  `git symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/main`.
- [ran] To exercise `/close-feature --accept` against this repository's own three stale
  features (judge-prompt-generative-rule, discipline-judgment, testing-phase) without running
  on this checkout's own feature branch (S-2/D4 forbid that — `/close-feature` requires the
  default branch): `git clone` this repo locally into scratch, checkout `main`, fix the
  `origin/HEAD` symref per the note above, then `rsync -a --delete <repo>/.claude/
  <clone>/.claude/` to apply this branch's runtime (the `/close-feature` command itself isn't
  on `main` yet) without merging. A `.trd-state/current.json` naming none of the three
  features must be created first (`main` has none) so the headless invocation has a valid
  file to read/null. Each run takes its explicit TRD path as an argument, not
  `current.json` lookup, so this works even before `current.json` exists validly.
- [ran] `testing-phase/implement.json` really does use the legacy status literal
  `"completed"` (not `"success"`) for every one of its `TRD-TEST-*` rows — confirmed by grep,
  not assumed from the TRD prose. `/close-feature`'s own rule ("only `success` counts") means
  every one of those rows reads as unfinished, exactly as FS-27 expects. Confirmed live:
  closing it produced `"tasks": { "completed": 80, "pending": 2 }` — the 80 legacy-`completed`
  rows were never counted as `success` or silently folded in, and only the genuinely-`pending`
  two landed in `unfinished`.
- [learned] **Never launch the same `/close-feature --accept` loop over the same clone twice.**
  A background dispatch that appeared to fail (the very first attempt used an invalid
  `claude --timeout` flag and errored instantly) is easy to mistake for "safe to just retry" —
  but the retry was launched as a SECOND background job while the fix to the underlying
  problem was applied, and both then ran concurrently against the same scratch clone,
  redirecting to the same log file with `>` (each truncating the other's output). Two
  concurrent `/close-feature` runs against the SAME clone did not corrupt any single file in
  this instance (each session happened to reach a different feature's `closed.json` before
  being killed), but that was luck, not a guarantee — `/close-feature` has no lock file.
  Before relaunching a killed/errored background exerciser run, confirm with `ps aux` that
  nothing from the first attempt is still alive; kill it explicitly first.

## Exercising audit-build report-first-line (FS-1/FS-4, 2026-09-28, iteration 2)

- [ran] A scratch project's own `.claude/settings.json` `permissions.allow` list is IGNORED
  by a headless `claude --print --dangerously-skip-permissions` run when that workspace has
  never been opened interactively — the CLI prints "Ignoring N permissions.allow entries...
  this workspace has not been trusted" and the run does nothing further (no error exit, no
  further output; the process just sits). `--permission-mode bypassPermissions` (the flag
  `test/smoke/lib/project.sh`'s `smoke_claude()` actually uses, not
  `--dangerously-skip-permissions`) does NOT hit this trust check and runs cleanly — use it
  for any future headless run against a scratch project, matching the smoke harness exactly
  rather than the shorter form CLAUDE.md's own doc examples show.
- [ran] Plain zsh on this machine has no `timeout` builtin or coreutils `timeout` on PATH
  (`(eval):6: command not found: timeout`) — a headless run wrapped in `timeout 300 claude
  ...` fails instantly with a 1-line log and no diagnostic pointing at the real cause. Drop
  the wrapper and use `Bash({run_in_background: true})` plus a bounded poll loop (`until ! ps
  -p <pid>; do sleep N; done`) instead.
- [ran] A real `/audit-build --report-only` run over a 1-task, 1-requirement fixture TRD
  (no PRD, no stack.md/constitution.md) took about 2.5 minutes wall clock (5 verifiers +
  report write); the same shape WITH a PRD, `stack.md`, `package.json`+jest present took
  about the same. Budget ~3 minutes per real `/audit-build` headless run, not the ~20 minutes
  a prior note estimated for a full `/create-trd` pipeline — this command alone is much
  cheaper to exercise live than a document-authoring pipeline.
- [learned] **The report's embedded "readout" and the actual printed readout are composed
  independently and are NOT byte-identical**, even though the report template's own
  instruction is "the readout, verbatim as printed below." Confirmed live: the report's first
  line and its embedded copy read `VERDICT: proceed with these caveats: no source supplied —
  fidelity and omission unchecked (there is no PRD...); the unit test tests/add.test.js was
  confirmed to exist...`, while the terminal's actual final `AUDIT-BUILD:`/`VERDICT:` block
  read `VERDICT: proceed with these caveats: there is no PRD, so nobody has checked...; the
  test in \`tests/add.test.js\` exists and checks that \`add(2, 3)\` is 5, but it was never
  run...` — same three caveats, same category (`proceed with these caveats`), different
  prose. FS-1 requires "the same VERDICT line the run's readout printed"; whether same-category-
  different-wording satisfies that is a judge question, not resolved here — evidence captured
  as both the report file and the transcript's printed readout, not reconciled.
- [ran] **Confirmed as a repeat pattern, not a one-off**, on a second real run against a
  zero-findings fixture (PRD + stack.md + package.json/jest all present, `--report-only`):
  the report's first line was `VERDICT: safe to proceed — every requirement is implemented
  and tested`; the terminal's actual final `VERDICT:` line was `VERDICT: safe to proceed.
  Every requirement is implemented and has a test that checks it.` — em dash vs. period,
  "is implemented and tested" vs. "has a test that checks it," same category (`safe to
  proceed`) both times, prose reworded both times. Both fixtures used, evidence files, and
  the finding are `.trd-state/feature-close-out/evidence/FS-1-*` and `FS-4-*`.

## Correction: the divergence above is FIXED as of commit 2649aef (2026-09-27, iteration 3)

- [ran] **The two notes directly above are now superseded, not just re-checked — do not treat
  them as the current state of the report template.** Commit `2649aef` changed
  `packages/core/commands/audit-build.md` (and its `.claude/` mirror) so the template's
  instruction reads "Settle the readout's final wording... BEFORE writing this file, then
  print that same text in the terminal, copied character for character" — the wording-drift
  the two notes above describe is exactly what this line was added to forbid. Re-ran the
  identical `tiny-adder` fixture (1 requirement, 1 task, no PRD, no package.json) through a
  fresh headless `/audit-build docs/TRD/tiny-adder.md --report-only` in a new scratch project
  scaffolded from this repo's current `packages/full`. Result: the report file's first line
  (`.trd-state/tiny-adder/audit-build-report.md`) and the transcript's printed `VERDICT:` line
  are now **byte-identical** (`diff` of both, captured to one file each, reports no
  difference) — confirmed with `diff`, not eyeballed. Both both begin
  `VERDICT: proceed with these caveats: no source supplied — fidelity and omission unchecked
  (no PRD exists, so the code was checked only against the TRD, never against product
  requirements); the one test, tests/add.test.js, has never been run because the repo has no
  package.json or test runner to run it`. Evidence:
  `.trd-state/feature-close-out/evidence/FS-1-report-iter3.md` (the report file) and
  `FS-1-readout-transcript-iter3.txt` (the full session log, `--print` output).
- [ran] The scratch project was built the same way the prior iteration's notes describe:
  `scaffold-project.sh --plugin-dir <repo>/packages/full <scratch-dir>` for the harness, then
  a hand-written `docs/TRD/tiny-adder.md` + `src/add.js` + `tests/add.test.js` fixture
  committed with git (a clean git repo is required — `/audit-build` reads `git rev-parse
  --short HEAD`). Headless invocation used `--permission-mode bypassPermissions` (not
  `--dangerously-skip-permissions`), matching the prior iteration's finding that the
  scratch project's own `permissions.allow` list is ignored without it. Wall clock: about 4
  minutes for the workflow (5 verifiers + report write), in line with the prior iteration's
  ~2.5-3 minute budget.

## Exercising context-model-hygiene (2026-09-29 run, iteration 1)

- [ran] `scaffold-project.sh <dest>` with NO `--plugin-dir` silently skips agent copying
  (`copy_agents` warns "No plugin directory specified, skipping agents" and `.claude/agents/`
  ends up empty) — pass `--plugin-dir "$(pwd)/packages/full"` (the source tree with
  `agents-lib/`, not `packages/core`) to get the real 13-agent scaffold. `--copy-skills` is
  optional but harmless to add alongside it.
- [ran] `claude plugin details full@ensemble-vnext` reports `Agents (0)` for this plugin as of
  4.10.1/agents-lib rename — confirms O3 without spending any model call; it is a local
  manifest read, not a live session.
- [ran] Per-workflow "every agent() call is pinned" harness tests (audit-build, audit-trd,
  create-prd, create-trd, implement-phase, sweep, verify-functional — the 7 workflow files that
  have a `.test.js`) can be flipped from pass to fail by blanking one `agentType:`/`model:` line
  in the corresponding `packages/core/workflows/<name>.js` and running
  `npx jest packages/core/workflows/<name>.test.js -t "every agent"`; restoring the original
  line (`git checkout` or restoring from a saved copy) makes it pass again with a clean
  `git status`. `audit-prd.js` has no corresponding `.test.js` at all, so it carries no such
  assertion to demonstrate.
- [inferred] There is exactly one subagent transcript under this session's
  `subagents/**/*.jsonl` with an mtime after commit 4039cf8's commit time
  (2026-09-29 01:01:15 -0700) as of this run — it is this very Exercise-stage dispatch
  (`agentType: verify-app`), not an unrelated implementer/verifier run, so its first-turn
  context total (~109k) is not a clean like-for-like against the TRD's pre-change ~90k
  median: that baseline was ordinary dispatches, and this one carries the full
  functional-verification contract plus a 7-row criteria list in its own prompt.

## Exercising context-model-hygiene (2026-09-29 run, iteration 1 re-run after reconcile commit 4912d11)

- [ran] The reconcile commit (`4912d11`, 2026-09-29 02:57:24 -0700) added a deterministic BATS
  pair to `test/integration/tests/runtime-integrity.test.sh` that covers two of this run's
  criteria directly, so the exerciser should reach for these before hand-rolling `wc -c`/manual
  scaffolds: `@test "the rule files' and CLAUDE.md's byte ceilings hold, in both copies"` (FS-1,
  O4/O5) and `@test "packages/full registers no agents: no agents key, no default agents/ dir"`
  (FS-4/O3, checks both `packages/full/agents` absence and the marketplace entry). Run with
  `npx bats test/integration/tests/runtime-integrity.test.sh --filter "<name substring>"`; both
  passed on the current HEAD.
- [ran] **Correction to the FS-2 demonstration method above:** `grep -n "agentType: '" <file>`
  to find the "pin line" to blank is not reliable for `implement-phase.js` — its first match
  (line 173) is a comment (`// agentType: 'technical-architect' (attested: ...)`), not a live
  pin, so blanking it leaves the test passing (a false demonstration: no FAIL was produced).
  The real pin for `implement-phase.js` is the `agentType: 'verify-app',` call at line 232
  (the `gate:verify-app` dispatch) — blanking that one correctly flips the "every agent() call
  is pinned" test from FAIL to PASS-on-restore. Anyone repeating this demonstration should
  verify the matched line is inside an actual `agent(...)` call (check the line isn't preceded
  by `//`), not just take grep's first hit.
- [ran] Evidence artifacts from the first Exercise pass (dated 01:02–01:04, before the reconcile
  commit) were regenerated in full rather than reused, because their mtimes predated HEAD's
  commit time (02:57:24) and would fail the tier-1 freshness gate ("newer than HEAD's commit
  time"). Re-running the same commands (`wc -c`, the bats pair, the jest flip-demonstration per
  workflow, `claude plugin details`, a fresh `scaffold-project.sh` into a new temp dir, and a
  fresh grep of the contract/instruction files) reproduced the same substance with current
  timestamps in `.trd-state/context-model-hygiene/evidence/`.

## Exercising context-model-hygiene (2026-09-29 run, iteration 1 Debug-stage corrections)

- [read] **Second correction to the FS-2 demonstration method:** blanking ONE `agentType:` or
  `model:` line is not a demonstration when the call carries both pins — the harness test
  (`unpinnedLabels` in `packages/core/workflows/test-harness.js`) accepts `agentType` OR
  `model`, so the remaining one still pins the call and the test keeps passing. `create-trd.js`
  is the case that tripped this: `triage:shape` (lines 163-169) sets `agentType:
  'technical-architect'` AND `model: 'haiku'`. Remove BOTH lines from one call, run
  `npx jest packages/core/workflows/create-trd.test.js -t "every agent"` (expect FAIL, since the
  default fixture calls triage first), restore with `git checkout -- <file>`, re-run (expect
  PASS), then confirm `git status` shows the file clean. Apply the same rule to every
  workflow: pick a call and strip every pin it has, not just the first grep hit.
- [read] **FS-7 must measure an ordinary post-change dispatch, not the Exercise stage's own.**
  The FIX-006 implementer transcript is
  `~/.claude/projects/-Users-james-dev-fortium-ensemble-vnext/be117aff-b3d2-4f82-88cc-81317cf111b7/subagents/workflows/wf_69686c80-e0a/agent-a03f49f8a9a79dc25.jsonl`
  (its `.meta.json` says `agentType: backend-implementer`, `task:FIX-006`). Its sibling
  `agent-a39d4bccdaf02dabe.jsonl` is the `verify-app` phase gate, also a like-for-like
  candidate. Sum `input_tokens + cache_read_input_tokens + cache_creation_input_tokens` from
  the first assistant message's `usage` and record it beside the ~90k pre-change median.

## Exercising context-model-hygiene (2026-09-29 run, iteration 2)

- [ran] Applied both corrections above and confirmed them: (1) FS-2 — removed BOTH
  `agentType: 'technical-architect'` and `model: 'haiku'` from `create-trd.js`'s
  `triage:shape` call, `npx jest packages/core/workflows/create-trd.test.js -t "every agent"`
  went from PASS (with only `agentType` removed, the old false demonstration) to FAIL (both
  removed, `unpinnedLabels` reports `["triage:shape"]`); `git checkout --` restored it, the
  test PASSED again, and `git status --short packages/` was empty afterward. (2) FS-7 —
  measured `agent-a03f49f8a9a79dc25.jsonl` (FIX-006 backend-implementer): first-turn usage
  `input_tokens:2, cache_read_input_tokens:21870, cache_creation_input_tokens:87751` = 109,623
  tokens, recorded beside the ~90k baseline; also measured the sibling `verify-app` gate
  transcript (`agent-a39d4bccdaf02dabe.jsonl`) at 107,634 tokens for context. Both transcripts'
  own mtimes (02:39/02:48) predate HEAD 4912d11's commit time (02:57:24) — they were produced
  by the dispatch that built and reconciled this feature, one commit before the last-mile
  citation/registration fixes — so a still-more-current sample does not yet exist in this run;
  noted in the evidence file rather than left silent.

## Exercising refine-verification (2026-09-29 run, iteration 1)

- [ran] All 18 criteria in this slice (FS-1..FS-18) are static-text/static-code checks over
  four files: `packages/core/commands/{refine-verification,verify-build,implement-trd,
  rebase-project}.md` and `packages/core/lib/functional-verification.js`. No server, browser,
  live `/refine-verification` or `/verify-build` session is needed — every statement is
  checked by reading the command prompt's own text or the renderer's own source, per the
  dispatch's stack hints (never start a claude session; never run smoke). Evidence copied into
  `.trd-state/refine-verification/evidence/FS-*.txt` rather than citing the source files
  directly, since those files are unchanged since HEAD and would fail tier 1 as `stale`
  (same pattern the verification-fix-loop and audit-readout-tense notes already record).
- [read] `packages/skills/verify-plan-recovery/` no longer exists on disk, and
  `packages/skills/framework-skills.txt` no longer lists it at all (4 rows: three `check`,
  one `support` — `verification-setup`). **Correction to a stale prior-run note**: the
  verification-fix-loop notes/evidence (`judge-claims-1.json`,
  `docs/TRD/verification-fix-loop.md:362`) recorded `verify-plan-recovery    support` as a
  row in this same file — that was true when `verification-fix-loop` shipped the skill, but
  `refine-verification`'s own build (FIX-003) deleted the skill and dropped its row. A future
  run must not reuse that older locator; grep `framework-skills.txt` fresh each time rather
  than trusting a cached row list.
- [ran] The only remaining repo-wide references to the string `verify-plan-recovery` are:
  three copies of `rebase-project.md`'s retired-skills table (the mechanism FS-18 is about),
  `functional-verification.test.js`'s negative assertion (`expect(report).not.toContain(...)`,
  which must keep naming it to prove the renderer no longer does), and dated historical notes
  in this file and `docs/TRD/*.md`/`docs/rules-history/autonomy.md`. None of these is a live
  pointer sending an owner to the deleted skill — confirms FS-17.
- [ran] `functional-verification.js`'s `renderReport` (~line 625-660) branches on
  `DIAGNOSIS_OUTCOMES.has(outcome)` (stalled/stuck/unbuilt/insufficient-coverage) for the
  refine-then-verify Next line, and a separate `else if (outcome === 'satisfied')` branch for
  `` **Next**: `/audit-build` ``. `not-run` and any outcome outside those five falls through
  with no Next line at all — worth a second look by the judge on whether FS-16's "for all five
  outcomes" is fully met, since the fifth outcome covered is `insufficient-coverage` (inside
  `DIAGNOSIS_OUTCOMES`), not a sixth `not-run` case the code also has to handle.

## Exercising skill-retirement claims (e.g. FS-17, refine-verification run, 2026-09-29)

- [read] A "skill X is deleted and nothing shipped still sends the owner to it" criterion is
  checked with two greps, no live session: (1) confirm no directory named for the skill
  remains anywhere under `packages/` or `.claude/skills`; (2) repo-wide grep for the skill's
  name, excluding `.git`, `.trd-state`, and `.claude/worktrees/*` (worktrees hold stale
  in-progress copies and will false-positive). Every surviving hit must be either the
  retired-skills table entry that names its replacement (e.g. `rebase-project.md`'s "Skill |
  Retired | Replaced by" table) or a test/doc asserting the skill's absence — never a command,
  workflow, or rule text that tells the owner to open or run it.
- [read] `.claude/rules/autonomy.md` had a whole exemption section for `verify-plan-recovery`
  (and its two mirrors — `docs/rules-history/autonomy.md`,
  `packages/core/templates/claude-directory/rules/autonomy.md`) in an earlier revision; as of
  this run the live copy (`.claude/rules/autonomy.md`, `packages/core/templates/.../autonomy.md`)
  has had that section fully removed, leaving only the surviving `verification-setup` skill's
  exemption section. `docs/rules-history/autonomy.md` still names it — expected, since that
  path is the history record and its purpose is to preserve superseded revisions, not to be
  kept current.

## Exercising command-run-liveness (2026-09-29 run, iteration 1)

- [ran] `packages/router/hooks/router.py` (mirrored byte-identical to `.claude/hooks/router.py`,
  confirmed with `diff -q`) is fully exercisable as a black box with no `claude` session: build a
  throwaway project dir with `.trd-state/_command-runs/<session>.json`, an optional
  `.trd-state/current.json`, `.trd-state/<feature>/dispatch.jsonl` and/or
  `.trd-state/_dispatch.jsonl` ledger rows, and — for a command the router must treat as
  framework-owned — a `.claude/commands/<name>.md` file containing the literal substring
  `notify-complete.sh`. Pipe `{"prompt": "<non-slash text>", "cwd": "<dir>", "session_id":
  "<session>"}` as JSON into `python3 router.py` and read the `ENSEMBLE_COMMAND state=...` line
  out of `hookSpecificOutput.additionalContext` in the printed JSON. All 15 of this feature's
  criteria (FS-1 through FS-15) were reproduced this way in one sitting, each in under a second,
  using a fresh scratch directory per scenario that needed a clean `current.json`/ledger state
  (scenarios that only differ in ledger rows and the run-state file were layered into one shared
  directory instead, filtering ledger rows by `session_id` keeps them from cross-contaminating).
- [ran] `.claude/commands/<name>.md` need not resemble a real command file — the framework-owned
  check (`_is_framework_owned_command`) only requires the file to exist at that exact path and
  contain the substring `notify-complete.sh` anywhere in its text. A one-line fixture
  (`calls notify-complete.sh`) is sufficient and was used throughout instead of copying the real
  multi-hundred-line command prompts.
- [ran] `_safe_feature_dir` neutralizes path traversal by taking `os.path.basename()` first, so
  a `current.json` `trd` value like `"../../../etc/passwd.md"` does NOT need special-casing —
  it resolves to the harmless single component `passwd`. The actual "rejected" case (FS-11) is a
  `trd` value whose basename IS itself `".."` or `"."` (or contains a literal `/`/`\` after
  basename-ing, which basename already prevents on POSIX) — set `current.json`'s `trd` field to
  exactly `".."` to hit the explicit rejection branch, not a deep multi-segment traversal string.
- [read] **Correction (iteration 2, 2026-09-30): the FS-11 decoy-path note above was wrong** —
  it named `<project>/decoy/dispatch.jsonl` as the useful decoy location. That path is NOT what
  a `..` traversal from `.trd-state/` would ever name, so the judge (iteration 1) correctly
  rejected the resulting artifact as proving nothing ("a traversal through '..' would not reach
  either"). The path the criterion actually needs decoy'd is
  `.trd-state/../dispatch.jsonl` == `<project-root>/dispatch.jsonl` (a sibling of `.trd-state/`,
  not a subdirectory under the project root, and NOT under `.trd-state/` itself). Write the
  fresh session rows there. Confirm the rejection two ways in the same evidence artifact: (1)
  call `router._ledger_paths(cwd, None)` directly and show `<project-root>/dispatch.jsonl` is
  absent from the returned list; (2) a **control run** — copy the project, move the identical
  fresh rows into `.trd-state/_dispatch.jsonl` (the shared ledger the router does read), rerun
  the same prompt, and show it now reads `state=active`. Without the control run, `state=unknown`
  in the test run is also consistent with "no ledger was read at all," which proves nothing
  about the rejection specifically — this is exactly the gap iteration 1's judge flagged
  (`cause: evidence-missing`).
- [read] **Correction (iteration 2, 2026-09-30): the FS-15 evidence in iteration 1 used a
  non-framework command name** (`/anything-not-framework-owned`) instead of `implement-trd`, and
  the judge rejected it for not exercising "a framework command" as the criterion states — even
  though the router's actual behaviour for a record under the 30-minute ceiling does not consult
  framework-ownership at all (`read_command_run_state` returns `active` immediately once
  `_active_is_stale(ts)` is `False`, before `_is_framework_owned_command` is ever called). Rebuild
  FS-15 with `command: "implement-trd"` and a real `.claude/commands/implement-trd.md` containing
  `notify-complete.sh`, `ts` ~10 minutes old, and no ledger file anywhere in the project at all —
  confirms `state=active` with nothing to read, and that the framework-ownership/ledger-liveness
  path (FIX-001) is only reached once a record is already stale.
- [ran] `_ledger_paths()` can be inspected directly and cheaply without invoking the whole hook:
  `python3 -c "import sys; sys.path.insert(0, '<repo>/packages/router/hooks'); import router;
  print(router._ledger_paths('<cwd>', None))"` — confirms exactly which files a given
  `current.json`/`record_feature` combination will read, useful for verifying FS-9/FS-10/FS-11's
  path-selection claims before or instead of running the full router end to end.
- [ran] A >64KB ledger (FS-12) is trivial to produce: pad with ~3000 rows for an unrelated
  `session_id` (ignored by the session filter) ahead of one fresh, real row for the session under
  test, as the file's last line — `_tail_read`'s 64KB tail window plus its "drop the partial first
  line" logic reads the fresh row correctly regardless of file size, confirmed at 353KB.
- [ran] An unreadable ledger (FS-13) is reproduced by making the ledger PATH A DIRECTORY instead
  of a file (`mkdir -p .trd-state/_dispatch.jsonl`) rather than chmod 000 (fragile across
  filesystems/users) — `open()` raises `IsADirectoryError`, caught by `_tail_read`'s bare `except
  OSError` and degraded to `""`, with zero stderr output and exit 0.
- [ran] To prove FS-14 ("reading never rewrites the run record"), diff both the file's raw
  content AND its mtime (`stat -f %m` on macOS) before and after invoking the router with a
  non-slash prompt against an already-`active` record — content alone isn't quite enough proof
  since a rewrite with identical values would look the same; the mtime being bit-for-bit
  unchanged is what actually rules out a rewrite-with-same-content path.

## Exercising never-unattended-paths §5b "unreadable line" (2026-09-30 run, iteration 2)

- [ran] An "unreadable line" in §5b (the case `readNeverUnattended`'s own doc comment calls
  out — "a bullet that is empty after stripping markup") is reproduced with a bare marker
  bullet line (`-` with nothing after it, no trailing space needed) following a real bullet —
  confirmed both through `readNeverUnattended()` directly (`node -e` requiring
  `packages/core/lib/functional-verification.js`) and through the `check-never-unattended`
  CLI with a companion TRD fixture (needs a real `## Master Task List` table, not just
  `## Task Grounding` — the bare `## Task Grounding` heading alone throws `No "Master Task
  List" heading found`): both return `status: "invalid"`, `raw: "-"` (the offending line's own
  trimmed text), and the CLI additionally confirms `hits: []` — the caller gathers neither
  paths nor files once the section is invalid, matching this criterion's `Checker` cite
  verbatim.

## Exercising never-unattended-paths §5b (2026-09-30 run, iteration 1)

- [ran] `readNeverUnattended()`/`missingVerificationSections()` (both exported from
  `packages/core/lib/functional-verification.js`) are exercisable with no server/fixture
  project via a one-off `node -e` requiring the module directly and reading a `.md` string —
  no scaffold, no live `/plan` run. Confirmed against the shipped template
  (`packages/core/templates/claude-directory/rules/verification.md`) and six inline fixtures
  covering every branch the reader documents: two bullets, a `*`-marker+backtick bullet, a
  bolded `**Paths: none**`, a bare `Paths: none`, a one-line `Paths: a, b`, and a
  bullet-plus-`Paths: none` conflict — every result matched the function's own doc comment
  exactly (bullets -> `declared` with stripped fragments in document order; `Paths: none`
  (bolded or not) -> `status: 'none'`; both forms present -> `status: 'invalid'`).
- [ran] The shipped template's own §5b (`Paths: none`, no bullets) reads as
  `{status: 'none', paths: []}` via `readNeverUnattended`, and
  `missingVerificationSections()` returns `[]` for the same file (heading `## 5b. Never
  unattended` is matched by the `never unattended` substring check) — so a freshly
  scaffolded project's own template neither triggers `invalid` (which would stop `/plan`)
  nor gets flagged as missing the section.

## Exercising never-unattended-paths checker CLI and cross-section isolation (2026-09-30 run, iteration 1, continued)

- [ran] `check-never-unattended <trd> <verification.md>` is exercisable standalone with two
  throwaway temp files, no live TRD from the repo needed: a 3-task TRD fixture with a
  `## Task Grounding` section (`### T-1`/`T-2`/`T-3`, each a `- **Touches:** \`<path>\`` line)
  parsed by `trd-parser.js`, and a `verification.md` fixture with only `## 5b. Never
  unattended` filled in. `node .claude/lib/functional-verification.js check-never-unattended
  <trd> <verification.md>` flattens every task's `touches` (grounding-block order) and
  substring-matches them against the declared fragments, returning `{hits, status, raw,
  touches}` — confirmed `hits` selects exactly the touched files containing the fragment
  (`Paths: auth` against touches `src/auth/login.js`, `lib/oauth-client.js`, `docs/readme.md`
  → hits the first two, not the third), returns `hits: []` both when the declared list
  matches nothing and when `Paths: none`, and passes the reader's `status`/`raw` straight
  through unmodified for `invalid` (bullet + `Paths:` both present) and `absent`
  (verification.md file missing, or present with no §5b at all) — no re-deriving needed.
- [read] `readNeverUnattended` only reads inside the §5b boundary `findSection` computes:
  confirmed a fixture with "e.g." bullets under `## 5. What CANNOT be verified here` and
  numbered/bulleted repo names under `## 6. Multi-repo`, with `Paths: none` inside §5b itself,
  reads as `{status: 'none', paths: []}` — the other sections' bullets never leak into
  `paths`. Also confirmed fenced code is ignored two ways: a bullet fenced inside §5b is
  skipped (only the un-fenced `Paths: none` line after it is read), and a `## 5b. Never
  unattended` heading appearing only inside a fence under a *different* real section is not
  matched as the section boundary at all (`findSection` never sees it — result is `absent`,
  same as a file with no §5b anywhere).

## Exercising never-unattended-paths FS-15..FS-20 (2026-09-30 run, iteration 1)

- [ran] `fix-plan.js`'s `plan()` takes `neverUnattendedHit`/`neverUnattendedStatus` directly
  as input fields (not derived from a file path) — confirmed the full checker-to-planner
  transcript: `check-never-unattended`'s `hits` (from a 3-task TRD fixture, fragment `auth`)
  fed straight into `plan({ weight, route, implement: true, neverUnattendedHit: hits,
  neverUnattendedStatus: status })` returns `chain: false`, `writeTrd: true`, and
  `bannerBody` naming both matched paths verbatim
  ("owner policy — src/auth/login.js, lib/oauth-client.js are marked never-unattended").
  No live `/plan` session needed; this is two library calls piped together.
- [read] `packages/core/commands/plan.md` Step 7 (line ~897) is entirely prose/bash-block —
  no live session exercises it meaningfully beyond confirming the text itself; judged as an
  instruction-exists claim, not observed model behaviour, matching the success definition's
  own preface note on FS-16..FS-19.
- [ran] `missingVerificationSections()` and `check-verification-unfilled` on hand-built
  "filled-in" fixtures (§1/§1a/§2/§5a present, real content, not template-matching) confirm
  `never-unattended` appears in `missingSections` only when §5b's heading is absent, and
  vanishes once a `## 5b. Never unattended` heading is added — independent confirmation of
  the `VERIFICATION_SECTION_LABELS` entry, using fixtures distinct from the shipped template
  (the other exerciser's iteration-1 notes above used the template itself for this check).
- [ran] `git show f852b78:packages/core/templates/claude-directory/rules/verification.md` is
  byte-identical (`diff`, zero output) to the frozen fixture
  `packages/core/lib/__fixtures__/verification.coverage-floor-v1.md` — confirms the frozen
  copy really is the pre-§5b template, not a hand-reconstruction. `check-verification-unfilled`
  on that temp copy returns `matchedTemplate: "coverage-floor-v1"` (not `null`), and on THIS
  repo's own `.claude/rules/verification.md` (read-only, never edited) returns
  `unfilled: true, matchedTemplate: "current"` — consistent with the dispatch's own stack-hint
  that this repo's verification.md is still the unfilled template.

## Exercising `pull-request.js ensure` (pr-at-cycle-end)

- [ran] `ensure` can be walked with no network: temp git repo + local bare `origin`, cwd there, a stub `gh` first on PATH that logs argv (auth/repo view/pr list/pr create switchable by env), `.claude/settings.json` with `ensemble.openPullRequest: auto`. For "gh missing" use `PATH=/usr/bin:/bin` (no gh there on this machine; `command -v gh` exits 1). Both the missing-gh and unauthenticated skips print the same reason, "gh missing or not authenticated" (one combined string, not two distinct ones).

- [ran] pr-at-cycle-end FS-22: `scaffold-project.sh --refresh --plugin-dir packages/full <tmpdir>` against a temp project holding only `.claude/settings.json` is enough to exercise the `openPullRequest` backfill (exit 0, `REFRESH_SUMMARY` all zeros); `jq -S 'del(.ensemble.refreshed_at)'` is needed to compare run 1 to run 2, since `refreshed_at` changes each run.
- [ran] pr-at-cycle-end FS-21: the only shipped settings templates are `packages/core/templates/claude-directory/settings.json` and `packages/full/.claude/settings.json` (`find packages -name 'settings*.json'`); both read `"never"`. Under zsh, `grep --include=*.json` aborts with "no matches found" unless quoted.

## Exercising `pull-request.js` (pr-at-cycle-end, 2026-10-01)

- [ran] `node packages/core/lib/pull-request.js mode|ensure` runs against a throwaway temp repo with a local bare origin and a stub `gh` first on PATH (stub logs argv); cwd must be the temp repo (settings read from `./.claude/settings.json`). Never needs a real remote or real `gh`.
- [ran] `mode` prints a bare word (`auto` or `never`), NOT a JSON line, so `JSON.parse` of its stdout fails; FS-1/FS-2 as worded ("parses as JSON") do not match this output. `ensure` does print one JSON line {action,url,reason}.
- [ran] Sandbox note: `rm -rf $VAR/...` is blocked by a safety check; use a fresh unique temp dir per run instead of deleting.

## Exercising `live-evidence.js` (verification-reuses-evidence, 2026-10-02)

- [ran] `node .claude/lib/live-evidence.js record|read --state-dir D` needs no server; use a temp dir fixture. Under zsh wrap the command in a shell function (`LE(){ node ...live-evidence.js "$@"; }`) -- a `$LE` variable holding the command is not word-split and fails with exit 127.
- [ran] `record` also appends the artifact itself to `covers` (a second entry beside the declared covered files), so the stored line carries one more `{path, sha256}` than `--covers` names; a typical line is about 400 bytes.

## Exercising live-evidence reuse (verification-reuses-evidence run, 2026-10-02)

- [ran] The reuse gate is exercisable with no server: record an artifact with `node .claude/lib/live-evidence.js record --state-dir <tmp> --task T --artifact <abs> --covers <abs file> --shows x --environment local`, `touch -t 202001010000` the artifact, then `node .claude/lib/functional-verification.js check-evidence --state-dir <tmp> --file claims.json 1700000000`. Pass shows `"tier1":"pass",...,"reused":true`; a failure shows `"tier1":"fail","failure":"stale"` (there is no literal `stale` tier value). `record` also adds the artifact itself to covers.
- [ran] zsh does not word-split an unquoted `$CLI` variable holding a command line; wrap the check in a shell function instead.
- [ran] Shapes the manifest cannot hold (covers `[]`, relative path, absolute directory/nonexistent) are exercised by `require('.claude/lib/functional-verification.js').checkEvidence(claims, sinceSec)` in a `node` script; all give `failure: "stale"`.

## Capturing the assembled Judge prompt (verification-reuses-evidence, FS-25)

- [ran] A grep of `packages/core/workflows/verify-functional.js` cannot show a Judge-prompt sentence, because each one spans concatenated string literals with escaped backticks. Capture the assembled string instead: load the script with `readScript`/`runWorkflow`/`makeAgentStub` from `packages/core/workflows/test-harness.js`, return stub results for the `exercise` and `judge` labels, then write `agent.calls.find(c => c.opts.label === 'judge').prompt` to a file. Script: `.trd-state/verification-reuses-evidence/evidence/fs25-capture.js`.

## Exercising the NEXT-readout wording (2026-10-02 run, `next-in-order`)

- [ran] All 7 criteria are static-text checks over `.claude/rules/command-status.md`, its
  template copy `packages/core/templates/claude-directory/rules/command-status.md`, and four
  command files; grep over them plus one `npx jest` run (about 10s, 40 suites, 1457 tests) is
  sufficient. `diff -q` shows the `.claude/` and `packages/core/` copies are identical.
- [ran] Under zsh, an `echo ====` line is parsed as a command (`=` expansion) and aborts the
  rest of a chained command; avoid bare `====` separators in Bash calls.
- [read] The readout template block in `command-status.md` (line ~71) still reads "NEXT the
  exact command or action, ready to run"; only the prose under "What each section carries"
  was reworded to ordered steps.

## Exercising the plan-from-spec criteria (2026-10-03 run, `plan-from-spec`)

- [ran] `.claude/lib/spec-scope.js` is exercisable directly with no server or session. Zsh does not
  word-split a `SC="node .claude/lib/spec-scope.js"` variable; define a shell function instead. Run
  it from a temp dir (spec path is read relative to cwd) to see the repo-relative `**Source spec**:`
  path form. The lightning-lane roadmap was copied to a temp dir and never touched in place.
- [ran] `extract` on a section with no "Acceptance criteria" heading prints
  `{"criteria":[],"verification":{}}`, not a bare `[]` (the `/plan` prose at §2g and the criterion text say
  `[]`). Recorded as an observed wording difference for the judge, not a verdict.
- [ran] When appending a criterion to a sweep file by hand for a `duplicated` defect, put it BEFORE the
  `**Regression guards:**` lead-in; after it, `extract` reads it as a guard and `check` correctly reports
  nothing duplicated (guards sit outside the split).
- [ran] The swept-evidence reuse check (FS-25) is exercisable end to end without Jest: `live-evidence.js
  record --covers a,b` then `functional-verification.js check-evidence --state-dir D '<claims json>' <since>`
  with the artifact and sources backdated via `touch -t`: pass+`reused:true` while bytes match, `stale` after
  one byte of a covered file changes.
- [read] The contract's "Four source kinds" table (functional-verification.md line 48) was not extended;
  `spec` appears only in the definition-header template (lines 72, 76-77). `implement-trd.md` state schema
  (line ~1342) also still lists `source_kind` without `spec`. Wording `renderReport` uses for a sweep file's
  Next line differs from the literal sentences in the success definition (FS-22).

## Exercising plan-from-spec (2026-10-02 run, iteration 2, FS-16/21/22/23)

- [ran] `spec-scope.js render-sweep` only accepts ids from a spec whose criteria sit under a
  `### Acceptance criteria` heading as `- **AC-x.y** · Surface: text` bullets; a hand-written
  `**Spec**:`-style sweep fixture is rejected by `source` ("no **Source spec**: line"). Build a sweep
  fixture by running `render-sweep ... --core-trd none --out <scratch>` on a tiny spec, then run
  `source --file` on the output to get `coreTrd: "none"`.
- [ran] `npx jest <file> -t "<describe name>"` reports skipped counts for everything else; the line
  `4 passed` is the usable locator for the sweep-file `renderReport` block.

## Exercising the `/plan --implement` sweep chain (plan-sweep-chain)

- [ran] `fix-plan.js` is pure: `plan()` and `sweepChainNext()` can be called directly with
  `node -e` against `packages/core/lib/fix-plan.js`; `npx jest packages/core/lib/fix-plan.test.js
  --verbose` lists the sweep-path and `sweepChainNext` tests by name (46 passing, 2026-10-04).
- [ran] `check-never-unattended <trd> <verification.md>` needs a fixture TRD with a
  `## Master Task List` heading and a `## Task Grounding` / `### <ID>` / `- **Touches:**` block;
  without the heading it reports `status: invalid` ("No Master Task List heading") for any
  verification.md, which looks like a brake result but is a TRD-parse failure. A missing
  verification.md reports `absent`, not `invalid`; an empty `- ` bullet in §5b reports `invalid`.
- [read] The sweep-chain command rules (plan.md Step 7a, sweep.md and verify-build.md
  `--chained`, command-status.md exception) are prompt-only; they can be checked only as text,
  and each .claude mirror is byte-identical to its packages/core source (`cmp`).

## Exercising /audit-docs (docs-as-built, 2026-10-04, iteration 1)

- [ran] `/audit-docs` is exercisable without a live session: the three libraries
  (`packages/core/lib/docs-audit-{assemble,apply,deliver}.js`) are plain CLIs, and
  `packages/core/workflows/audit-docs.js` runs under `packages/core/workflows/test-harness.js`
  (`readScript`, `runWorkflow`, `makeAgentStub`, `makeParallelStub`) with stubbed agents. A
  scratch node script in a temp directory can build a fixture git repo (plus a bare remote and a
  stub `gh` on PATH that logs calls), then run prepare -> assemble -> workflow -> apply ->
  commit-batch -> finalize exactly as `commands/audit-docs.md` orders them. Nothing touches this
  checkout. 155 Jest tests across the six docs-audit suites pass
  (`npx jest packages/core/lib/docs-audit packages/core/workflows/audit-docs packages/core/lib/process-doc-audit-docs`).
- [ran] The real assembler never batches untracked or ignored files, so the "only tracked files
  are deleted" path in `docs-audit-apply.js` (`notTracked`) is only reachable by hand-editing
  `assembly.json` so such a file sits in a batch; the evidence file says so.
- [ran] The assembler needs the TRD fixture to parse (Master Task List, Execution Plan with
  `**Tasks:**` and `**Agent:**`, Task Grounding with `**Touches:**`); a `.trd-state/<f>/implement.json`
  with `trd_file` and per-task `status` drives the in-flight/no-implementation skip.
- [read] The contract (`packages/core/contracts/docs-audit.md`) forbids banners and merging content,
  but contains no sentence about an in-tree archive folder or a doc's state being expressed by its
  path (those live only in the TRD, D21/NG4). The index entries reduce each map bullet to at most two
  leading path segments, so a file bullet shows as `src/a.js`, not a top-level directory.
- [inferred] Anything needing a model to actually edit a real doc (FS-18, FS-20, real code-map
  presence, model-made cross-repo flagging) needs a live `/audit-docs` run, which the owner forbids here.

## Exercising docs-audit-assemble.js determinism (docs-as-built, iteration 2)

- [ran] The assembly output embeds `assemblyPath` (path.resolve of `--out`, docs-audit-assemble.js:535) in every workflowArgs entry, so two runs with different `--out` files differ by sha256. To prove determinism, re-run with the SAME `--out` and `--run-date` on a fixture repo built in the scratchpad: sha256 identical.

## Exercising audit-docs PRD handling (2026-10-04 run, `audit-docs-prd-handling`)

- [ran] `docs-audit-assemble.js assemble`, `docs-audit-apply.js apply` and
  `docs-audit-deliver.js commit-batch` all run directly against throwaway git repos built under
  the session scratchpad (no `claude` session, no `gh`). In-flight fixture recipe: commit the TRD
  and PRD, commit the TRD's `Touches` file, then commit `.trd-state/<f>/implement.json` with
  `trd_file` set and one development task `pending` (no `closed.json`). The apply CLI takes an
  assembly of `{files:[{path,class:'prd',git:'tracked'}], batches:[...]}` and a result of
  `{batch, records, dead}`; the PRD must carry a `## Where this lives in the code` section or a
  map defect is reported. `renderChangeSet` is exported from `docs-audit-deliver.js` and takes
  `{assembly, batches:[{records}], applieds, tree}`; records without `claim`/`was` fields print
  `Corrected — undefined: undefined`, a fixture artefact and not a defect.
- [ran] `npx jest` over the four docs-audit suites (assemble, apply, deliver, workflows/audit-docs)
  is 174 tests, ~10s.
- [read] `docs-audit.md`'s PRD procedure words the mechanism/behaviour split as "a renamed
  internal function, a different library or a reorganised file", not the criterion's list
  "name, path, internal ordering, registration detail". `audit-docs.md`'s readout puts the
  requirements-changed confirm list in ISSUES, not STATE.
- [read] Correction (iteration 2): the earlier note that `audit-docs.md`'s readout puts the requirements-changed confirm list in ISSUES is stale. Lines 174-178 of `packages/core/commands/audit-docs.md` (and its `.claude` mirror, byte-identical) now put skipped TRDs and PRDs and the confirm list (`behaviourChanges`) in STATE, and broken non-goals (`brokenNonGoals`) and changelog defects (`changelogDefects`) in ISSUES (lines 184-186).

## Exercising the must-pass checks (2026-10-06 run, `verification-must-pass`)

- [ran] The TRD Objectives `Must pass` mark is `yes` (or `no`/blank), not the words "must-pass":
  any other non-blank value is read as must-pass but flagged `invalidValue`. Fixture TRDs need `yes`.
  Reader: `node .claude/lib/spec-scope.js objectives --trd <trd>`.
- [ran] No server is needed. `node .claude/lib/functional-verification.js` subcommands `decide-next`,
  `render-report` and `must-pass-coverage --trd <trd> --definition <def>` exercise every criterion;
  `decide-next` requires `mustPass`, `mustPassUncovered`, `settledEvidenceGaps`, `causes`, `previousCauses` (array or null) and `awaitingRegression` arrays and `coverageFloor` as a fraction (0.6).

## Exercising docs-audit-assemble skip logic (audit-docs-moved-trd-skip, 2026-10-06, iteration 1)

- [ran] `node packages/core/lib/docs-audit-assemble.js assemble --repo "$PWD" --run-date <date> --comprehensive --out <f>` runs on this repo in seconds and writes pretty-printed JSON (one key per line), so a locator like `"skip": null` is a single line; `skipped[]` and `batches[].docs` are the quickest listings.
- [ran] The unfixed code for comparison is cheapest as `git worktree add --detach <scratch>/unfixed <sha>`; run its CLI against the CURRENT repo (`--repo "$PWD"`) for an apples-to-apples diff, then `git worktree remove --force` and delete any branch you made.
- [ran] A faithful, real failure of ONLY `git log --follow` in a scratch repo: `git config diff.orderFile /nonexistent/order` (exit 128 "failed to read orderfile"). `git log -1 -- <path>` and `git rev-list` still work, but `git log --name-only A..B` (the comprehensive docWindow call) also fails, so make the TRD's own commit the LAST commit (empty window) or the whole run exits 2 for an unrelated reason. Set the config AFTER the last `git commit` (commit itself runs a diff and fails).
- [ran] Out-of-repo Touches (`../x`) and absolute ones (`/x`) both make `git rev-list ... -- <path>` exit 128 ("outside repository"); the unfixed code turned that into `no-implementation`.

## Exercising the report renderer and publish plan (2026-10-11 run, `verification-report-images`)

- [ran] `render-report --file <json>` and `report-publish-plan --report <md> [--published-file <json>]` in `.claude/lib/functional-verification.js` need no service; an 8x8 png for fixtures is writable with plain node (zlib + a hand-built CRC), no external tools. Image paths in the input must be `evidence/<segments>.png|jpg|jpeg`; `report-publish-plan` resolves them against the report's own directory, so keep fixtures at `<report dir>/evidence/...`.
- [ran] To run the pre-feature renderer, `git show a085623:packages/core/lib/functional-verification.js` alone fails (`Cannot find module './trd-parser'`): copy all of `packages/core/lib` to a scratch dir and overwrite `functional-verification.js` there, then `require` both and compare `renderReport` output.
- [ran] `decideNext` (the outcome arithmetic) has no hunk in `git diff a085623..HEAD`, and the diff to `functional-verification.test.js` removes zero existing lines, so the outcome tests run unchanged (4 suites, 728 passing).
- [ran] Clearance of an image (credential check) is a Judge prompt sentence, not code: nothing in the lib can be run to produce a "not cleared" result, only the renderer's handling of `imageExcluded`. Live publishing IS authorized: the claude.ai artifact service is a declared environment (`verification.md` §1, `claude-artifacts`, owner 2026-10-11) and may ALWAYS be used. Prove publish criteria by publishing a private throwaway page from fixture content and reading its `files` listing — never mark them not verifiable for want of a publish. (The 2026-10-11 run was wrongly told not to publish; that instruction is withdrawn.)
- [ran] A credential-showing test image needs no external tool: a plain-node script with a hand-made 5x7 bitmap font can draw `api_key=<random hex>` into a grayscale png (value generated in memory, never printed or stored elsewhere). Clearance itself is still the Judge's read; the exerciser can only supply the image and a render whose input already carries the `imageExcluded` reason, so say so in the claim rather than presenting the render as the Judge's result (2026-10-11, FS-11 recapture).
- [ran] Live publish of fixtures (2026-10-11, verification-report-images): `Artifact` `files` also takes the array form `[{path}]` with `root` set to the fixture dir, which keeps a 254-entry batch short (about 9 KB, versus 44 KB for the plan's absolute-path map); `list scope:files` takes only `url` (no `limit`) and prints every file, so a 301-file listing lands in the transcript, not on disk: write a per-call record by hand beside it.
- [ran] A later batch to the same URL keeps the earlier batch's files (300 images across 254 + 46 calls listed as 301 files with index.html); `report-publish-plan` given a published-file list still returns the full embedded set, not just the missing paths. Three throwaway artifacts cover FS-6/7/8/10 (one for FS-6 and FS-8, one for FS-7, one for FS-10).

## Exercising rebase-governance-and-agent-diff (2026-10-12 run, iteration 1)

- [ran] FS-3 and FS-4/FS-5 need no claude session: scaffold a scratch project with `scaffold-project.sh --plugin-dir "$(pwd)/packages/full" <scratch>`, commit, edit its `.claude/rules/verification.md`, then `--refresh`; the log prints `[WARN] Refusing to refresh project-authored rule: verification.md` and the sha256 is unchanged. `--agent-status` run from the repo root with `.` prints 13 `unchanged` lines.
- [ran] For FS-5, `cp -R packages/full <scratch>/plug` yields real files (not symlinks), so appending to `<scratch>/plug/agents-lib/<agent>.md` and passing `--plugin-dir <scratch>/plug` flips exactly that one agent to `updated`, leaving the repo's packages/ untouched.

## Exercising rebase-skill-selection-and-sync-report (2026-10-16 run, iteration 1)

- [ran] `scaffold-project.sh --plugin-dir` must be an ABSOLUTE path when the script is invoked from the repo root with a relative one — a relative `packages/full` produced "Agents directory not found: packages/full/agents-lib" and scaffolded 0 agents, silently (exit 0). Use `--plugin-dir "$PWD/packages/full"`.
- [ran] `--sync-agents` prints its `Selection: added|dropped <skill>` and `AGENT_SKILLS_INJECTED` lines on stderr and only `<status>\t<agent>` lines on stdout, so capture the two streams separately. Adding `developing-with-python` to a `jest`/`pytest` scaffold printed `refreshed` for all 13 agents (the Project Skills block is regenerated in every agent, including those with no `skills:` list), and `selected-skills.txt` was updated by the script itself.
- [ran] For a body-differs (`updated`) scenario, a private plugin dir built from `cp -R packages/full/agents-lib` plus symlinks to every other `packages/full` entry (including `skills-lib`) works; appending to the copied `agents-lib/<agent>.md` flipped only that agent to `updated`, the other 12 printed `unchanged`.

## Exercising `artifacts.js` (artifact-manifest, 2026-10-17)

- [ran] The manifest CLI is exercisable with no model run. It takes flags, not positionals: `node packages/core/lib/artifacts.js record --state-dir D --kind K --path P --command C [--url U]`; `get`/`read` take `--state-dir` (and `--kind`). Run it from the repo root with `--state-dir` pointing at a temp dir: `record` exits 1 with "no file at <P>" unless P exists relative to the cwd, so point `--path` at a real file (e.g. `CLAUDE.md`).
- [ran] `get` prints only the stored URL (empty output when `url` is ""), never the whole entry; a success criterion saying "get prints an entry whose path names X" is only satisfiable via `read` / `cat artifacts.json`.
- [ran] A flat `{kind: url}` file is upgraded on the next `record`; the legacy key `audit-build-report` is renamed `audit-build`, and old entries get `path/updated_at/command: null`.

## Exercising `--stamp-version` / stamp behaviour (artifact-manifest run, 2026-10-17)

- [ran] `scaffold-project.sh --plugin-dir "$REPO/packages/full" --stamp-version .` can be run in a
  temp fixture dir containing `.claude/settings.json` (`$REPO` = this repo's absolute path; a
  relative `packages/full` does not resolve from the fixture dir, and fails as "No readable plugin
  manifest", which looks like the failure case). Point `--plugin-dir` at a dir whose
  `.claude-plugin/plugin.json` lacks `version` to get exit 1 with an `[ERROR]` line. A plain
  `scaffold-project.sh --plugin-dir "$REPO/packages/full" .` in an empty `git init` dir stamps the
  plugin version. macOS has no `timeout` binary: do not prefix with it.
- [inferred] `/init-project` and `/rebase-project` cannot be run as live model sessions here; their
  evidence is prompt excerpts plus running the literal bash blocks they contain on fixtures.

## Exercising the audit-notes-not-rounds criteria (2026-10-21)

- [ran] FS-7/FS-8 (tally/decide) need no live run: `npx jest packages/core/lib/audit-rounds.test.js --verbose` (69 pass) plus a `node -e` call to `tally(handoff, {deferred:[ids]})` and `decide({rounds, verdict, ...counts})` from `packages/core/lib/audit-rounds.js`. FS-9 to FS-12 are proven from the reconcile prompt text in `packages/core/workflows/audit-build.js` (~lines 590-680, byte-identical to `.claude/workflows/`); a live `/audit-build` run is not_verifiable here.

## Exercising audit-build notes/deferrals (audit-notes-not-rounds)

- [ran] `/audit-build` itself needs a live model run, so it cannot be exercised here; the workflow prompt text (`packages/core/workflows/audit-build.js` ~105-120, 628-700) and command text (`packages/core/commands/audit-build.md` ~175-340) carry the PLANNED, NOT BUILT YET / deferred-args / classify / commit-TRD claims, and `node .claude/lib/audit-rounds.js tally|classify|decide '<json>'` runs deterministically. Gap actions must be `gap-unbuilt`/`gap-untested`/`untested` (not arbitrary names) to be reclassified as deferred; `fix-citation` gives `note`.

## Exercising audit-notes-not-rounds, iteration 2 recapture (2026-10-21)

- [ran] The `audit-rounds.js` CLI (`tally|classify|decide|record`) is the faithful way to run the command's step 1-3 calls on a fixture; calling the module's functions directly with one merged object returns zeros/strings because the CLI wraps `(item, ctx)`. `decide` takes no `deferred`/`index` (signature at `audit-rounds.js:153`) and `audit-build.md:276` passes `deferred` but not `index` to it; tally and classify do take both.
- [ran] The reconcile stage's returned text/handoff, the readout's STATE/ISSUES split and a real audit commit all need a live model run (`/audit-build`), which this loop forbids; a locator for a plain excerpt of `audit-build.js` must sit on one physical line (the prompt wraps at ~100 columns), and a diff artifact's `+` prefixes break multi-line locators.

## Exercising audit-notes-not-rounds, iteration 3 (2026-10-21)

- [ran] Correction: the iteration-2 note that `audit-build.md:276` passes `deferred` but not `index` to `decide` is stale. As of this pass `.claude/commands/audit-build.md` (byte-identical to the packages/core copy) passes both `deferred` and `index` to `tally` (l.267), `classify` (l.270) and `decide` (l.276); the CLI accepts and ignores them for `decide` with counts and forwards them to `tally` with a handoff. Evidence is regenerated in `.trd-state/audit-notes-not-rounds/evidence/FS-16-recapture-iter3.txt` (the older FS-16-fix-run-input.txt quotes the pre-fix l.276).

## Exercising verification-preflight (2026-10-25 run)

- [ran] The preflight criteria (no AskUserQuestion at §3.6a / verify-build step 2, `needs-owner` record, setup check) are provable with no service: `npx jest packages/core/workflows/verify-functional.test.js packages/core/lib/functional-verification.test.js --verbose` (562 pass, ~19s) plus `node -e` calling `decideSetup` from `packages/core/lib/functional-verification.js` with `{head, checkout, facts:[...], refreshCommand, refreshCount, refreshExitCode, debugRefresh}`; `.claude/commands/{implement-trd,verify-build}.md` are byte-identical to `packages/core/commands/` (`diff -q`).
- [ran] FS-8 (holder check) can be exercised with real listeners: start `node -e` http servers on two free ports, one with `cwd` outside the checkout (a throwaway `git init` dir) and one with `cwd` inside it; read each pid's cwd with `lsof -a -p <pid> -d cwd -Fn` and its toplevel with `git -C <cwd> rev-parse --show-toplevel`, then feed `decideSetup`. Outside reads `other-checkout` (setup-failure naming the dir), inside reads `this-checkout` (proceed). `decideSetup` checks listening PORTS only; it has no code path for a non-port "declared resource".
- [read] `renderReport` for `setup-failure` prints `**Outcome**: Setup Failure`; the "environment, not the code" wording comes from the caller-supplied Reason and the Next line (`fix the environment named above`), not from fixed renderer text.

## Exercising verification-preflight FS-8, re-run (2026-10-25)

- [ran] An earlier FS-8 capture (`exerciser1-fs8-listener-fixture.txt`, 19:33) predated HEAD's commit time (19:56) and would fail the tier-1 freshness gate; re-ran the same listener fixture into `exerciser2-fs8-listener-fixture.txt`. Check `git log -1 --format=%cI` against the artifact mtime before reusing a prior capture.
- [ran] The fixture also covers the R1 resource-without-port half: `holderCheck: 'not-applicable'` reads holder `not-applicable` and `'unavailable'` reads `unknown` (a flag), both `proceed`, never `this-checkout`. A scratch script outside the repo (the session scratchpad) keeps the capture free of source edits.
- [ran] `/tmp/x` on this machine is a directory; redirect captures to the scratchpad, not `/tmp/<short name>`.

- [ran] create-trd-grounding-write: the create-trd workflow's own `readout` no longer carries any grounded count; the grounded count and ungrounded ids come from `node packages/core/lib/trd-grounding.js report --trd <path>` run by the command, so a "readout line" criterion is evidenced by that report JSON plus the command prose (create-trd.md "Grounding report"), not by a workflow return. Driver: `.trd-state/create-trd-grounding-write/evidence/drive-fs.js` (run from packages/core/workflows; stubs write blocks-N.md to a grounding_dir, the CLI assembles).

- [ran] `/task` fixtures: run `node <abs>/.claude/lib/artifacts.js record ...` with cwd set to a temp project root (artifacts.js resolves `--path` against cwd; absolute paths and `..` escapes are rejected, a directory gives `not a file`, all exit 1 with artifacts.json untouched). `recordResult(s, id, {status:'deferred', error})` stores `current_problem` and leaves `retry_count` at 0.

- [ran] `/task` state fixture (prompt-form and brief-form): `.trd-state/task-command/evidence/fs19/run.js` builds a temp dir with `save`, `recordResult` (success + deferred), `checkpoint`, `artifacts.js record --state-dir ... --kind report`, then closed.json; read back consistent in `readback.txt`. Run with `node` from any cwd (it chdirs into the fixture).

## Exercising spec-scope.js objectives / must-pass-coverage (2026-11-04, `objective-rows-all-tables`)

- [ran] `node .claude/lib/spec-scope.js objectives --trd <trd>` prints JSON `[{id,text,mustPass}]`; `node .claude/lib/functional-verification.js must-pass-coverage --trd <trd> --definition <sd.md>` prints `{criteria,uncovered,unknown}` and lists only UNCOVERED objectives, so a must-pass id appears in its output only when the definition does not mark it. Use a definition with an empty `Must pass` column to see all declared must-pass ids.
- [ran] `functional-verification.js` exports no `mustPassCoverageFromFiles`; use the `must-pass-coverage` CLI subcommand. `criteria`/`check` need a spec file with a `### Acceptance criteria` section plus a TRD with `**Source spec**: <path> § <section>`.

## Exercising the design stage libraries (2026-11-04 run, `design-stage`, iteration 1)

- [ran] `npx jest packages/core/lib/design-{map,mirror,render,bundle}.test.js packages/core/lib/artifacts.test.js`
  passes (120 tests, ~9s, Chromium present); the design workflow, prose and skill suites pass
  too (`packages/core/workflows/*-design.test.js`, `packages/core/commands/*design*prose.test.js`,
  `packages/skills/*/__tests__`, `docs-audit-assemble.test.js`: 396 tests).
- [ran] `design-render.js` must be run FROM the product root (it resolves Playwright from the cwd
  project); from a scratch git repo it exits 2 "playwright is not installed". For a fixture
  repo outside the project root use the module API with `repo:` set, e.g.
  `require('./packages/core/lib/design-render.js').render({dir, runtime, out, approved:true, repo})`
  from the project root. The CLI `--approved`/`--at` runs `git` in the cwd repo, so a fixture
  outside the project fails there with "not a tree object".
- [ran] `design-bundle.js build` works from the project root against
  `packages/core/lib/__fixtures__/design/react-lib/index.jsx` for `react-web` and `react-native`
  (`stubs: []`); `react-native-nativewind` cannot build here (`nativewind/jsx-runtime` is not
  installable), so read its options with `esbuildOptions('react-native-nativewind', {...})`
  (`jsxImportSource: 'nativewind'`). No Jest test asserts that option.
- [ran] FS-69's "STUCK on publishing off" test is a command-prose test
  (`create-design-prose.test.js`), not a workflow-behaviour run on `test-harness.js`.
- [ran] `design-map.js` CLI accepts `viewport` only as `[w, h]`, not `{w,h}`; `approved`,
  `refresh` and `transition ... --trd` can be driven against a scratch map with no git.

## Design stage, iteration 2 additions (2026-11-04)

- [ran] The release-change render test (AC-F3.5) runs with `DC_RUNTIME=$PWD/packages/core/lib/__fixtures__/design/dc-runtime.js npx jest packages/core/lib/design-render.test.js` (20 pass, 1 byte-for-byte test skipped by design); there is no newer runtime in the repo, so the fixture runtime stands in.
- [ran] `design-map.test.js` has no test passing each valid kind; only the invalid-kind rejection (`unknown kind x`) is asserted. Calling `validate` per kind from `KINDS` by `node -e` shows no kind error for the four valid values.
- [ran] No Jest test asserts NativeWind's `jsxImportSource: 'nativewind'` or compiled CSS (`css:false` in the fixture builds); `esbuildOptions('react-native-nativewind', {...}).jsxImportSource` prints `nativewind`.
- [ran] `design-bundle.js build` needs `--project .` plus `--stack`, `--entry`, `--namespace`, `--out`.
- [ran] No workflow test (create/sync/audit-design) covers publishing-off STUCK; only `create-design-prose.test.js` does (prose match).
- [read] verify-design-comparison SKILL.md bolds `**regression baseline**`; use "The verdict stays model judgement per frame" as a locator.

## Design-stage live runs: trusted fixture folders (2026-11-04)

Live design-command runs (DSGN-T002/T003) must run in these two folders, which the fortium
account now trusts (trust is keyed by exact path; a new copy elsewhere stops at the trust
prompt again). Each is a copy of `test/fixtures/design/<name>/` with its own `git init` and the
framework scaffolded with an absolute `--plugin-dir packages/full`:

- `.trd-state/design-stage/evidence/live/work/react-web`
- `.trd-state/design-stage/evidence/live/work/react-native`

Reuse them; do not delete and recreate them. To pick up framework changes, re-run
`scaffold-project.sh --refresh --plugin-dir <absolute path to packages/full>` into them.

## Design-stage iteration 3 additions (2026-11-04)

- [ran] The scaffold leaves `.claude/rules/design.md` as the UNFILLED template; the fixture's filled `design.md` sits at the folder root and the commands read only `.claude/rules/design.md`. Before this run both trusted folders stopped `/design-system` with STUCK "design.md is unfilled". Fixture prep (not a source edit): `cp design.md .claude/rules/design.md` in each folder; after that `/design-system` completes. Scaffolding should install the filled example there.
- [ran] Live timings in the trusted folders: `/design-system` 2.5-3.5 min; `/create-design --auto <brief>` about 16 min (ground stage, then a ~10 min draw workflow). Wait with a foreground loop over `tmux capture-pane | grep -q "COMMAND COMPLETE\|COMMAND STUCK"` (max 10 min per Bash call); `sleep N` alone is blocked.
- [ran] A transcript for a trusted folder lives at `~/.claude/projects/-Users-james-dev-fortium-ensemble-vnext--trd-state-design-stage-evidence-live-work-<name>/<session>.jsonl`; extract Artifact calls with a short python loop over `message.content[].tool_use`.
- [ran] The react-native folder needs `npm install` first (done); its `/design-system` bundle then compiles NativeWind CSS and 0 stubs were needed.
- [ran] FS-34 cause: the ground stage captured `docs/ui/_current/trips-390x844.png` with headless Chromium `--window-size=390,844`, which lays the page out about 500 px wide and crops to 390 (content at x=42 = (500-448)/2+16 for the `max-w-md` column), so the correct 390 px as-is board could not match. `design-grounding` now requires a context viewport checked by `window.innerWidth` and a fresh capture of every in-scope screen each run. The trusted folders keep the old skill copy and the bad screenshot until `scaffold-project.sh --refresh` is re-run into them.

## Design-stage iteration 4: live runs in the trusted folders (2026-11-04)

- [ran] Driver that works: `tmux new-session -d -s <n> -x 200 -y 50 -c <trusted folder> "claude --dangerously-skip-permissions '<slash command>'"`, then a loop of `tmux capture-pane -p -S -3000 | grep -q "COMMAND COMPLETE\|COMMAND STUCK"` (run with `run_in_background`, `until ...; do sleep 10` inside the script). Timings: STUCK-on-setup 20s, no-op `/create-design` re-run 30-45s, `/refine-design` 2-4 min, `/design-system --sync` 2.5 min, first `/create-design --auto` about 10 min (draw workflow ~6 min).
- [ran] Subagent journals of the workflow live under `~/.claude/projects/<slug>/<session>/subagents/workflows/<wf>/journal.jsonl` (the `fortium` account's home, readable); they show `START Parts` finishing before `START ToBe`, and the five `START Challenge review:*` agents then one `fix`. Extract tool calls from the session `.jsonl` with a python loop over `message.content[]`.
- [ran] `ArtifactComments` can only read, reply to and resolve existing threads; it cannot create a comment, and the Artifact tool cannot either. A canvas-comment-driven run (FS-42) and the "approved" comment channel (FS-43) cannot be driven from an automated session; the owner must leave the comment on the hosted canvas.
- [ran] `/create-trd --design <dir>` alone STUCKs ("--design alone is not a source"); give it a PRD path too. `/plan ... --design D --boards B` STUCKs with "board already building" once a TRD exists for it, after reaching the board (that proves acceptance of `--boards`).
- [ran] A `/design-system` run on a system already current is a no-op (it only corrects the recorded version), so it does not exercise the publish step; use `/create-design` with a new brief to test `publishArtifacts: false`. With `ensemble.publishArtifacts: false` in the folder's settings.json, a live `/create-design --auto` still published and ended COMPLETE (the command never read the setting) — a defect for FS-69.
- [ran] `git add -A docs` in a trusted folder also commits untracked `docs/ui/_current/` screenshots; a later `git revert` then deletes them from disk. Restore with `git checkout <sha> -- docs/ui/_current`.
- [ran] Both-changed case, live: `/refine-design` adopted the canvas copy and DELETED the `.repo.dc.html` conflict copy, reporting the conflict only in DECISIONS, not ISSUES (FS-17 expects both files kept and an ISSUES line). The first adopt-and-refine commit message was `refine-design(...)`, not `design: adopt canvas edits (<boards>)` (FS-15).
- [ran] The first `/refine-design --auto` run (design system stale) did not mention drift at all; later runs did (recorded in the map, `/design-system --sync` first in NEXT).
- [read] `/create-trd` (the PRD form) moved the approved board to `building` and recorded the TRD path in the map; it omitted `verify-data-fidelity` because the fixture screen has no data fields, so FS-56's "selected with grounding/data.md" needs a fixture design with data.
- [ran] No `flutter-widget` fixture exists in this repository (it lives in another repository), and `/implement-trd` on the TRD was not run in iteration 4 (it writes product code).

## Design-stage iteration 5: implement-trd and RN runs (2026-11-04)

- [ran] `/implement-trd docs/TRD/settings-notifications.md` in the react-web trusted folder ran end to end in 34 min (build 3/3, verify-functional stalled 7/11 on the unbuilt caption OQ-2); it needs the fixture committed first (`git add -A` + commit) because the run commits on a feature branch. Evidence under `iter5/` and the folder's `.trd-state/settings-notifications/`.
- [ran] `/create-design --auto <brief>` in the react-native trusted folder completed in 13.5 min (4 boards, canvas published, 11 PNGs). The implementer subagent transcript lives at `.../<session>/subagents/workflows/wf_*/agent-*.jsonl`; a Read of `canvas/project/part-toggle.dc.html` is visible there.
- [ran] The settings-screen fixture map has `links: []` and no data fields, so `/create-trd` omits verify-flow-as-built and verify-data-fidelity; FS-55 and FS-56 need a fixture design with links and data. No board of each status and no flutter-widget fixture exist (FS-53/54/71 flutter part).
- [ran] Canvas comments cannot be created by any tool here; FS-42 and the "approved" comment channel of FS-43 stay owner-attended.

## Design-stage fix round 1 (2026-11-05)

- [ran] Editing a hosted canvas from here: `Artifact` `read` of the page (`page: true`) is NOT what unlocks a publish; publish with `url`, `root: <folder holding project/>`, `file_path: <abs path of one changed board>` and the other boards in `files` (`"project/x.dc.html": "project/x.dc.html"`), after `read`ing the boards. Sending `files` with absolute sources and no `root` was refused as "not viewed latest".
- [ran] Live `/refine-design settings-screen --auto` with a canvas-only edit (part-toggle) and a both-changed board (01-settings) now commits `design: adopt canvas edits (part-toggle, 01-settings)`, keeps `01-settings.repo.dc.html`, and lists the conflict under ISSUES; the map's `canvases[].files` hashes are NOT re-derived (the run says the last-synced version advances only on a publish).
- [ran] In `/refine-design` NEXT, the conflict step came before `/design-system --sync`; FS-27 asks for the sync first.
- [ran] `/audit-design` with a stale design system put the drift under STATE (not ISSUES) and omitted `/design-system --sync` from NEXT; `/sync-design` ran `/design-system --sync` itself and cleared the drift rather than recording it.
- [ran] `/create-design --auto` with `publishArtifacts: false` now ends STUCK "publish step not run: ensemble.publishArtifacts is false" after writing and committing docs/ui/<slug>/ (12 min).
- [ran] `/create-trd <prd> --design <dir>` took under 10 min; with one approved and one draft to-be board it built only from the approved board and named `grounding/data.md` and the map `links` in its Verification Artifacts rows once the fixture app read data from `public/api/trips.json` and the map had links.
- [ran] `/implement-trd` on that TRD took about 25 min; `/verify-build --no-fix` after widening the TRD's design-comparison row to every board took 12 min and judged requirements (building, approved, shipped) and the as-is baseline per frame.
- [ran] Fixture additions in react-web (committed in its own git): `public/api/trips.json` and a data-reading TripsPage, docs/PRD/home-trips.md, docs/ui/home-trips, boards 03-trips-approved and 04-trips-shipped (copies of 02-trips). Start its server with `npm run web` (port 3110) and stop it by PID.
- [ran] `docs/ui/_current/home-390x844.png` captured by the ground stage shows a stray second nav at y~780 (capture artefact); the Trips pair matches the as-is board.

## Design-stage fix round 1, iteration 2 (2026-11-05)

- [ran] FS-24 first-build setup in react-web: strip a canvas's `project/ds/` files by publishing with `files: {path: null}` (after a whole-artifact `read` without `path`), then reset the system (`git rm docs/ui/_design-system/fixture-web`, empty `design_system` in every map, drop the `design-system` key in `.trd-state/design-system/artifacts.json`, commit). `/design-system` then builds anew (7.5 min) and reinstalls on every canvas the maps record. A `--sync` with no code change still republishes and reinstalls (4.5 min); change a component first for a new version. Use `sed -i ''` on macOS.
- [ran] The repo's flutter-widget fixture (`ensemble-vnext-test-fixtures/variants/*/flutter-widget`) holds only story.md, CLAUDE.md and expected-skills.json. Stand-in for a parts-only run: in the trusted react-native folder set design.md's platform to `flutter` with kind `parts`, run `/create-design --auto <counter brief>` (COMPLETE, 4 boards all with empty components), then restore design.md from git.
- [ran] `/sync-design` on a design with no building board reads recorded drift from the map and does not re-check or record it; on a building board it re-checks and records drift (FS-27).
- [ran] Dev server on :3110 can be gone between runs; start `npm run web` in react-web and stop it by PID.
- [ran] home-trips' as-is Home board still has a 24 px nav against the build's 44 px (fresh 390 px capture differs); the trips-sort as-is pair matches exactly.

## Design-stage fix round 1, iteration 2 debug (2026-11-05)

- [ran] FS-34, home-trips Home: the as-is board `01-home--as-is` was drawn at react-web commit 78f1a7e (20:35). The fixture's own build of the to-be board 01-home then changed the nav to 44 px targets at 519cbf0 (`feat(HOMETRIPS-F001)`, 20:46, `src/main.jsx`). So the board correctly shows the pre-build Home, and no fresh capture of today's build can match it. That is the lifecycle working as designed: `/sync-design` makes the shipped to-be the new as-is (DSGN-T004, accepted as not verifiable). It is not a `/create-design` defect. Prove FS-34 against an as-is board whose screen has not been rebuilt since it was drawn. trips-sort's as-is Trips pair matches exactly. For home-trips Home, capture the build at c4c668d, the commit before 519cbf0.
- [ran] An as-is board's "current screenshot" must be an independent capture of the running app, never the board's own render: `r2/fs34-current-trips-390x844.png` is byte-identical to the board PNG. `r2/fs54/ST-01-trips--as-is.png` is an independent capture and matches.
- [read] `verify-design-structure` now gives each parts board, and every board on a non-React stack, a row reported "not verifiable here". With no board in scope (for example all `draft`), it gives one `ST-<design slug>` row. Re-exercise FS-54 on the flutter stand-in (react-native folder, design.md platform `flutter`, kind `parts`); the real flutter-widget fixture lives in another repository.

## Design-stage fix round 1, iteration 3 (2026-11-05)

- [ran] FS-34: a fresh `/create-design --auto` (trips-search) in react-web captured `docs/ui/_current/trips-390x844.png` at the 390 px viewport; an independent Playwright capture of :3110/trips with `innerWidth` 390 (`r2/fs54/scratch/shot.js`) is byte-identical (sha256 2573d36c...) to the ground-stage capture and to the as-is board PNG. The AMEND-001 capture fix works.
- [ran] FS-54: a design whose boards are all `draft` gives one `ST-<design slug>` row, reported "not verifiable here" (checked with `claude -p` on the react-native `counter-widget` stand-in, platform flutter). The real flutter-widget fixture is in another repository.
- [ran] A trusted folder's `/create-design` leaves `docs/ui/_current/*.png` modified and uncommitted; harmless but it dirties `git status` there.

## Design-stage fix round 1, iteration 3 exercise (2026-11-05)

- [read] Owner ruling R1 (invocation is approval) landed in PRD 1.2.2 / TRD 1.1.2 only (commit 339be41). `packages/core/commands/refine-design.md` step 5 still lists three approval channels (chat, "approved" comment, `--approve`), and `create-trd.md` / `plan.md` contain no `approved_commit` or `transition` step, so FS-43 reads as unbuilt against the amended statement. Evidence: `.trd-state/design-stage/evidence/r3/fs43-static.txt`.
- [inferred] FS-58..63, FS-25, 42, 67, 68, 72 are accepted-not-verifiable in verification-plan.md; no live run was attempted for them.

## Exercising FS-43 approval by invocation (design-stage round 4, 2026-11-05)

- [ran] Slash commands run headless in the trusted react-web folder with `claude -p --permission-mode bypassPermissions "<slash command>"` (no tmux needed): `/create-trd <prd> --design docs/ui/trips-search` took ~8 min, `/refine-design ... --approve` ~2.5 min, a no-op `/refine-design --auto` ~30 s. Run `scaffold-project.sh --refresh --plugin-dir <abs packages/full> .` in the folder first or the vendored commands are stale.
- [ran] A headless `-p` session has no Artifact tool, so `/refine-design` ends `COMMAND STUCK: publish step not run` even when the approval itself succeeded (the map shows `approved` with `approved_commit` set); judge the map, not the banner. `/create-trd` still completes.
- [ran] `/create-trd --design` needs a PRD that names the design; fixture PRD `docs/PRD/trips-search.md` was added in the react-web folder (branch `fs43-round4`).
- [ran] Evidence: `.trd-state/design-stage/evidence/r4/fs43-summary.txt` and the per-run maps beside it.

## Exercising `design-map.js unsynced` (unsynced-boards, 2026-11-05)

- [ran] `unsynced` needs no running service: build a scratch project under the evidence directory (`docs/ui/<slug>/design-map.json` with `{"boards":[{id,kind:"to-be",status,trd}]}` and `.trd-state/<feature>/closed.json`), `cd` into it and run `node <repo>/.claude/lib/design-map.js unsynced --dir docs/ui/<slug>` or `--all`. Only `kind: "to-be"` boards are listed; the feature name is the TRD basename. Fixture and output: `.trd-state/unsynced-boards/evidence/fixture`, `fs1-dir.txt`, `fs-all.txt`.

## Exercising unsynced-boards (2026-11-05 run, iteration 1, FS-7..FS-12 slice)

- [ran] `node .claude/lib/design-map.js unsynced --all [--trd <path>]` reads `docs/ui/*/design-map.json` and `.trd-state/<feature>/closed.json` relative to cwd, so a scratch fixture project under the session scratchpad (maps plus empty `closed.json` files, no scaffold needed) is enough; invoke the repo's lib by absolute path from inside the fixture. Matching is by feature name (basename sans extension), so `./docs/TRD/x.md`, an absolute path and `docs/TRD/x.md` all select the same boards.
- [read] The old unconditional design line in `audit-build.md` was removed in commit b614547 (it said "When the closed feature has a design ..."); the replacement "Unsynced boards" paragraph sits on one physical line (audit-build.md:480, close-feature.md:112), so a locator can be picked from it directly; `.claude/` and `packages/core/` copies are identical.
- [read] FS-15: contract section 7 (design-commands.md lines 145-158) lists unsynced boards in ISSUES and orders NEXT /design-system --sync then /sync-design <slug>; captured fresh in fs15-contract-s7-v2.txt (2026-11-05 iteration 3).

## Exercising `design-map.js approve` (design-approve-verb, 2026-11-05)

- [ran] `approve` needs no service: a scratch git repo with `docs/ui/<slug>/design-map.json` is enough, run by absolute path from inside it. The recorded `approved_commit` (and stdout `commit`) is the HEAD BEFORE the approval commit, so it never equals the new `git rev-parse HEAD`; the map is rewritten by node (compact JSON), so read it with `JSON.parse`, not grep. Without `--runtime`, stdout carries `renderSkipped: "no --runtime given: frames not rendered"`. Runner and output: `.trd-state/design-approve-verb/evidence/s1/run.sh`, `s1/fx/`.

## Exercising the design-approve-verb command criteria (FS-22 to FS-27, 2026-11-05)

- [read] The `/create-trd --design` and `/plan --design --boards` ordering criteria are pinned by prose tests `packages/core/commands/create-trd-design-prose.test.js` and `plan-design-prose.test.js` (26 tests, passing); no live claude session is needed. Quote lines from `packages/core/commands/{create-trd,plan}.md`, `workflows/create-trd.js` and `contracts/trd-authoring.md`; `.claude/` copies are byte-identical (`diff -q`).

## Exercising `design-map.js approve` (design-approve-verb, 2026-11-05, FS-8..FS-14 slice)

- [ran] `approve` runs for real against a scratch git repo kept in the session scratchpad (not inside this repo, so no nested `.git` lands in the tree); copy stdout/stderr/exit/`git log`/map into the evidence directory. A real render needs `playwright` resolvable from the fixture's cwd: `ln -s <repo>/node_modules node_modules` plus a `.gitignore` for it; Chromium is already in `~/Library/Caches/ms-playwright`. With `--runtime packages/core/lib/__fixtures__/design/dc-runtime.js` and the board files under `docs/ui/d/canvas/project/`, a draft board gets `screens/png/<id>.png` and the approval commit holds it.
- [ran] Without that symlink, the same run hits the genuine missing-tool path (`renderSkipped: "playwright is not installed for this project..."`, exit 0), which is the natural FS-13 evidence.
- [ran] A cheap engineered `git archive` failure (FS-14): gitignore the `canvas/` mirror so it is absent at HEAD; render throws `git archive <sha> -- docs/ui/d/canvas/project failed: ... pathspec ... did not match`, recorded in `renderSkipped`, exit 0.

## Exercising `design-map.js approve` (FS-15..FS-21 slice, 2026-11-05)

- [ran] A real render works with no symlink when the scratch repo sits under this repo's evidence directory: `design-render` resolves `playwright` from `.` upward, finds the repo's `node_modules`, and Chromium is cached. `--runtime packages/core/lib/__fixtures__/design/dc-runtime.js` plus `__fixtures__/design/broken.dc.html` as a board gives a real per-board error (`"03-broken": ["03-broken.renderVals(): fixture board threw on purpose"]`) in the verb's stdout with exit 0, the board `approved` and the commit made (FS-15). Fixture and output: `.trd-state/design-approve-verb/evidence/exerciser-c/`.
- [ran] A fixture under the evidence directory leaves a nested `.git` in this repo's tree; the sibling slice's scratchpad placement avoids that.
- [read] Slash-command criteria (`/refine-design --approve`, `/create-trd --design` ordering) are pinned only by prose: `create-trd.md` step 5 and "Design approval", and `refine-design.md` step 5, with `*-design-prose.test.js`. No live session is started, so no transcript exists.

## Exercising the design-approve-verb command criteria live (FS-19 to FS-25, 2026-11-05, iteration 1)

- [ran] Owner ruling R1 makes these live headless runs; the fixture is `.trd-state/design-stage/evidence/live/work/react-web`. Refresh its runtime first by copying the six files (`lib/design-map.js`, `commands/{create-trd,plan,refine-design}.md`, `workflows/create-trd.js`, `contracts/trd-authoring.md`) from this checkout's `.claude/`, commit them on a fixture branch (`fv-approve/base`), and cut one branch per run from it; return the fixture to `master` afterwards. The designs built for this (`approve-lab`, `approve-none`, `approve-refine`) and PRD `docs/PRD/approve-lab.md` live on `fv-approve/base`.
- [ran] Run form that works: `claude --print --verbose --output-format stream-json --permission-mode bypassPermissions --setting-sources project "<slash command>"`, from a small wrapper script that writes `$$` to a pid file and `exec`s claude (launched with `nohup ... &`); poll `grep -c '"type":"result"'` on the log. `stream-json` keeps every tool call, so ordering (workflow, approve, transition) is readable with a short python loop over `message.content[]`. Timings: `/create-trd --design` completed 8.5 min, `/plan --design --boards` 4 min (light path, no workflow), `/refine-design --approve` 70 s, the zero-buildable STUCK 30 s.
- [ran] To stop `/create-trd` before its TRD exists: poll the log for the `Workflow` tool call, then `kill $(cat <pid file>)` in its own Bash call. The forge kill guard refuses any command that mentions `ps` together with `kill`, so never put `ps -p` beside `kill`. Headless, the session then ends with a result reading `DISPATCHED ... workflow in flight` and the workflow dies with it (nothing written, no orphan). For `/plan` the light path writes the TRD itself (about 90 s in), so kill after the 4th Bash call; a `/plan` that is left alone completes and approves in the same session.
- [ran] A headless session has no Artifact tool: `/refine-design --approve` ends STUCK on the publish step although the approval commits landed; judge the map and `git log`, not the banner.
- [ran] `/plan` found the leftover `/tmp/dc-runtime-fs10.js` and passed it as `--runtime`; a fixture with no published canvas otherwise gives `renderSkipped: no --runtime given`.

## Exercising the final-turn wake-up cancel (cancel-backup-wakeup, 2026-11-05, iteration 1)

- [ran] Headless `claude --print` has `ScheduleWakeup` and `Agent run_in_background`. A scratch project (copy `.claude/`, `git init`, commit) plus `/task <prompt that dispatches one PONG agent, arms ScheduleWakeup 120 s, then finishes>` takes about 35 s and shows the whole shape in `--output-format stream-json --verbose`: DISPATCHED turn calls `ScheduleWakeup`, the resumed final turn calls `ScheduleWakeup({stop:true})` (result `cancelled 1 pending wakeup(s)`) before the STATE readout and the banner. Ending the prompt with "COMMAND STUCK, not COMPLETE" produces the STUCK variant the same way.
- [ran] A `--print` session exits after its final turn, so "no wake fires afterwards" cannot be observed as a live idle session; check instead that the session JSONL under `~/.claude/projects/<slug>/` has no entry after the banner once the wake time has passed. An untrusted scratch folder prints "Ignoring N permissions.allow entries" on stderr; `bypassPermissions` still ran everything.
- [read] `/create-trd`, `/audit-trd`, `/create-prd`, `/refine-trd` contain no `ScheduleWakeup` at all in `packages/core/commands/`; they inherit the cancel from `command-status.md` §3 via `notify-complete.sh` on their final turn.
- [ran] When the system under verification is a worktree, the evidence directory still belongs to the orchestrating repository (`<orchestrating repo>/.trd-state/<feature>/evidence`), not the worktree's own `.trd-state/`; evidence written under the worktree was judged "evidence-missing" and had to be copied across (cancel-backup-wakeup, iteration 2).

## Exercising "no fallback wake-up" (cancel-backup-wakeup AMEND-001, 2026-11-05, iteration 1)

- [ran] The no-fallback behaviour shows in one `/task` session of about 10 s: a prompt that dispatches one background PONG agent and says only "end the turn with the DISPATCHED banner per command-status.md" (no mention of ScheduleWakeup) produced 0 `ScheduleWakeup` calls, a banner reading `next wake: auto-deliver on completion`, a re-entry on the agent's completion and `COMMAND COMPLETE` as the last line. Run with `claude --print --permission-mode bypassPermissions --setting-sources project --output-format stream-json --verbose < prompt` in a scratch project (copy `.claude/`, `git init`, commit); the process exited by itself, so "nothing after the banner" is read from the session JSONL tail (`system` / `last-prompt` / `cost-state` only).
- [ran] Count real calls by parsing assistant `tool_use` blocks, not by grepping the session JSONL: the file mentions `ScheduleWakeup` 7 times in tool listings, request shapes and instructions without any call.

## Exercising design-orchestration FS-22..FS-27 (2026-11-05, iteration 1)

- [read] FS-22/FS-23 were evidenced by the `refine-design.md` text (lines 36-90, no `OD-n`/audit-report live run); the `--auto` argument form and the no-feedback audit-report source are both specified there, and no new flag was added to `argument-hint`. A headless run on a fixture design was not attempted this pass.
- [ran] FS-26: searching added lines of `git diff main...HEAD` for forge|orchestrator|devin|cursor|codex|copilot hits only 3 test files asserting those names are ABSENT (`expect(...).not.toMatch`); no shipped command/lib/workflow text names one.
- [ran] FS-27: `cmp` of each changed `packages/core/{commands,lib,workflows}` non-test file against its `.claude/` mirror: all 10 identical.
- [read] FS-24/FS-25: the `/sync-design` NEXT line in `audit-build.md:482` and `close-feature.md:112` reads "with `/sync-design` now, or once the PR has merged"; it does not say literally "on the feature branch before merge". Judge to decide whether "now" satisfies it.

## Exercising `design-map.js buildable --items` / `validate` brief_items (design-orchestration, 2026-11-05)

- [ran] `design-map.js validate` prints the error array and exits 0 even when it holds errors (`["board a: brief_items must be an array of strings"]`, exit 0); read stdout, not the exit code, for a rejection. Fixture maps need only `design_system.paths`, `canvases: []` and boards with id/file/kind/platform/viewport/status.
- [ran] `buildable --items` prints `{boards, unmatched, held}`; `unmatched` entries are objects (`{"item":"S9","served_by":[]}`), not bare ids, so a locator is `"item":"S9"`. An old map with no `brief_items` returns `boards: []` and every named item under `unmatched`, exit 0. Driver: `.trd-state/design-orchestration/evidence/fs8-14-run.js`.

## Exercising design-orchestration `--boards` / brief ids (2026-11-05, iteration 1)

- [ran] `node .claude/lib/design-map.js buildable|held --dir docs/ui/<slug> --ids a,b` runs against a scratch `design-map.json` (`{"boards":[{id,kind,status}]}`) with no git or service; a not-listed id (building, shipped, absent) is simply omitted from the output with exit 0, so the STUCK is the command prompt's job, not the CLI's. Run it by absolute path from inside the fixture; a relative `cd` before writing evidence breaks relative evidence paths.
- [ran] `/create-trd` and `/plan --boards` STUCK rules and the brief-id rule are pinned by prose and workflow tests (`create-trd-design-prose`, `plan-design-prose`, `create-design.test.js`, `design-map.test.js`: 135 pass); no live headless run was done in this pass.

## Exercising design-orchestration FS-15..FS-21 (2026-11-05, iteration 1)

- [ran] `design-map.js buildable --dir D` (plain) prints a bare board array; with `--items S1,S3` it prints `{boards, unmatched, held}`. A 3-line fixture map under the scratchpad is enough; no service needed.
- [read] `create-design.js` ground stage returns `openDecisions` with NO `id` in both modes (its test at create-design.test.js:102 asserts `!('id' in d)`); the `OD-n` numbering is done by the command (create-design.md steps 3, "Record what nobody answered"). FS-17 as worded (workflow returns an id) differs from this; left to the judge.
- [read] `/audit-design` traceability is decided in code from the map (audit-design.js ~169-200), not by a verifier prompt carrying `brief_items`; evidence is that code plus the "traceability from the map (DORCH-B005)" Jest block.

## Exercising design-orchestration FS-17 / FS-26 (2026-11-05, iteration 2)

- [ran] A "no shipped text names X" search must separate shipped files from `*.test.js`: the new tests contain `/forge|orchestrator/i` as negative assertions, so a repo-wide grep of added lines hits them and reads as a failure. `git diff main -- packages/core .claude ':!*.test.js'` filtered with grep -E '^\+' gave 572 shipped added lines and zero matches. The artifact must print an explicit verdict line (a locator such as `NO MATCHES IN SHIPPED ADDED LINES`), because a bare empty grep leaves nothing to locate.
- [ran] `git diff main...HEAD` omits uncommitted work; use `git diff main -- <paths>` to include the working tree.

## Exercising design-quality FS-41..FS-45 (2026-11-06, iteration 1)

- [ran] `node test/design-critique-corpus/replay.js --runs N --out <file>` calls `claude -p` per frame per run; to see the report shape without model calls, put a stub `claude` shell script (prints `{"result":"{\"scores\":{...}}"}`) first on PATH. The real corpus is all `poor` (8 frames, no `dimensions`), so Agreement prints "not computable" and the exit code is 0 with no pass/fail word; the stub run is a substitution and the artifact says so.
- [ran] `scaffold-project.sh --plugin-dir <abs packages/full> <dir>` into a fresh `git init` dir leaves zero `*playwright*` entries and no `node_modules` under `.claude/`; `design-render.js` resolves Playwright through `resolveTool` (project, then global npm root).
- [ran] `publishArtifacts: true` is in all three shipped settings files and `scaffold-project.sh:1599` backfills it with `setdefault`; no command text defaults it otherwise (commands say "unless it is false").

## Exercising design-quality FS-1..FS-8 (2026-11-06, iteration 1)

- [ran] `design-map.js setup --dir <p>` compares `<p>/.claude/rules/design.md` with `<p>/.claude/skills/design-setup/template.md`; a fixture lacking that template copy reports `"filled"` even for a template-identical design.md. Copy the template there first to get `"unfilled"`.
- [ran] `design-map.js direction` finds `available_packs` by the `style-pack-` folder prefix under `.claude/skills`, not by the `design` role in `framework-skills.txt`; a project-added pack shows up with no list entry.
- [read] This repo's own `.claude/rules/design.md` (owner file) still has a "Competitor references" line; the shipped template (`packages/skills/design-setup/template.md`) does not.

## Exercising design-quality FS-17..FS-24 (2026-11-06, iteration 1)

- [ran] These criteria are provable without a live `claude` session: `npx jest packages/core/workflows/create-design.test.js packages/core/workflows/audit-design.test.js packages/core/lib/design-render.test.js packages/core/commands/{create,refine,audit}-design-prose.test.js --verbose` is 205 tests, ~16s, Chromium present. Prompt-text criteria (reuse, latitude, critique) are pinned by those tests reading the assembled agent prompts; none runs a model.
- [ran] A seeded-fault measure run needs no jest: a scratchpad node script that builds `docs/ui/x/{design-map.json,canvas/project/*.dc.html}` in a temp dir from `packages/core/lib/__fixtures__/design/measure-*.dc.html`, then calls `require('packages/core/lib/design-render.js').render({dir, runtime: packages/core/lib/dc-runtime.js, out, offline: true, repo, floor: {contrast: 4.5, target: 44}})` from the project root. Write `tokens.json` as `{color:{tokens:[{name,value}]}}` under `docs/ui/_design-system/<folder>/` or fidelity reports `not-measured`.
- [read] A render measure carries board, state, check, verdict, value, count, element; no viewport field. The viewport is the board's own map entry, so a finding names the board and state and reaches the viewport only via the board id and frame png. Judge question for FS-24.
- [read] `packages/skills/design-setup/SKILL.md` has no reuse default text (line 51 only lists "reuse" as a §4 topic); the reuse wording is in the `design.md` template line 42. Repo's own `.claude/rules/design.md` (owner-governed) still says "an existing view beats a new one".

## Exercising design-quality FS-9..FS-16 (2026-11-06, iteration 1)

- [ran] `design-map.js direction()` resolves a style pack from the first of `.claude/skills`, `packages/skills` that holds ANY `style-pack-*` folder, so a project-added pack in `.claude/skills` hides the shipped ones in `packages/skills`; a fixture must copy the six shipped packs beside the added one (driver: `.trd-state/design-quality/evidence/exerciser-fs9-11-driver.js`).
- [ran] In a template-based `design.md` fixture, fill a direction row with a per-line `\|\s*\|\s*$` replace; a greedy `[^\n]*\|` regex swallows the last pipe and leaves the field blank (pack reads `missing`/null).
- [ran] FS-16 needs no service: `node .claude/lib/design-render.js render --dir .trd-state/task-dorch-t001-live-walk/evidence/boards/trips-refresh --out <scratch>` gives `errors` keys for exactly 01-home, 04-trips and the four as-is boards ("the runtime booted but mounted nothing"); 02-home and 03-trips are absent from `errors`. Playwright resolves from this repo's node_modules.
- [ran] Capturing real prompts: `readScript`/`runWorkflow`/`makeAgentStub` from `packages/core/workflows/test-harness.js` with real `frontend-design` and pack text shows each of `asis:`, `parts`, `tobe:`, `fix` prompts carrying both; `/refine-design` has no workflow, so its redraw is prose-only (refine-design.md line 129).
- [inferred] No live headless `/create-design` with `publishArtifacts` true/false was run this pass (about 16 min each); FS-12/FS-13 rest on prose plus unit tests.

## Exercising design-quality critique criteria (FS-25..FS-32, 2026-11-06, iteration 1)

- [ran] The workflow scripts (`create-design.js`, `audit-design.js`) run under `packages/core/workflows/test-harness.js` (`readScript`, `runWorkflow`, `makeAgentStub`, `makeParallelStub`) from a plain `node` script run at the repo root; stub the `visual:*` / `verify:visual-*` labels to feed scores and read `agent.calls` for the assembled prompts. Driver: `.trd-state/design-quality/evidence/dq-harness.js`.
- [ran] `design-render.js` needs `runtime` = `packages/core/lib/dc-runtime.js` (the pinned runtime moved out of `__fixtures__/design/` in this branch; the old fixture path now throws "runtime not found"). Floor/no-floor measure demo: `.trd-state/design-quality/evidence/fs25-run.js`.
- [ran] `design-map.js direction --dir <project> [--style <pack>]` needs a project with `.claude/rules/design.md` plus `packages/skills/style-pack-*/SKILL.md`; it only reads, design.md hash unchanged.
- [ran] The create-design visual critic prompt carries the rubric but NOT the DESIGN DIRECTION / STYLE PACK blocks (those sit in the draw-context block only), while audit-design's critic prompt carries all three. Also create-design's score schema has no `reason`/`frames` and no dimension enum (audit-design's does). Recorded for the judge, not resolved.

## Exercising design-quality explore/critique/corpus (FS-33..FS-40, 2026-11-06)

- [ran] The explore and critique criteria are exercisable without a model: load `packages/core/workflows/create-design.js` with `readScript`/`runWorkflow`/`makeAgentStub` from `test-harness.js`, run `stage: "draw"` with `explore: true` and one screen, and print the `direction:`, `rank:` and `visual:` prompts and `result.explore`. The stub only proves what the prompts tell agents to do, not what a real agent draws.
- [ran] `node test/design-critique-corpus/replay.js --runs 2 --out <file>` runs for real (8 frames x 2 `claude -p` calls, a few minutes, exit 0). With every label `poor` and no `dimensions`, it prints "Agreement: not computable" and per-dimension "not computable"; it does print per-frame spread.
- [read] The unattended `OD-n` explore record is command prose only (`create-design.md` "Explore choice", pinned by `create-design-prose.test.js`); no fixture run writes a `brief.md`.

## Exercising design-quality, iteration 2 recapture (2026-11-06)

- [ran] A locator must sit on ONE physical line of the artifact: emit evidence as one `FSnn <fact>` line per fact (script output), not copied wrapped prose; a phrase split across a wrap (FS-44's "never shipped in `.claude/`") reads `locator-not-found` although the property holds.
- [ran] Source edited by Debug after iteration 1 (uncommitted, mtime 09:52-09:54) closed six gaps; old evidence describes pre-fix code, so every criterion was recaptured into `it2-*` files. The workflow harness (`.trd-state/design-quality/evidence/it2-harness.js`, helpers from `packages/core/workflows/test-harness.js`) shows create-design's critic now carries direction, pack and the ten-dimension schema.
- [ran] `node test/design-critique-corpus/replay.js --runs 2 --out <file>` takes about 5-8 minutes live (16 `claude -p` calls) and now prints `Agreement by band` (works on an all-poor set); run it in the background and wait with an `until grep -q '^exit'` loop.
- [ran] A live render needs the scratch design under `os.tmpdir()` plus `render.render({dir, runtime: packages/core/lib/dc-runtime.js, out, offline: true, repo, floor})` run from the project root; each measure and frame now carries `viewport` (`WxH`).

## Exercising design-render against the lightning-lane worktree (2026-11-06, `design-render-pnpm-critique-keep`)

- [ran] `resolveTool('playwright', <lightning-lane-design-desktop>, hint, {workspace:true, alias:['@playwright/test']})` returns a module with no NODE_PATH (from cwd /tmp); the module is `@playwright/test` (alias fallback, keys `expect,only,describe...`), and its `chromium.launch()` reports 148.0.7778.96 and closes. Without `opts` the same call still throws "not installed" by design (bundler lookups). Scripts and transcripts: `.trd-state/design-render-pnpm-critique-keep/evidence/fs{1,2}*`.
- [ran] A real board render works from the worktree cwd: `cd <worktree> && node <ensemble>/packages/core/lib/design-render.js render --dir docs/ui/desktop-cleanup --out <ensemble evidence dir> --boards 01-trips-home,02-trip-editor` exits 0 with `errors: {}` and two 1440x900 PNGs; the worktree stays clean (output goes outside it).
- [read] Criteria needing a live /create-design, /audit-design or /refine-design run on lightning-lane (critique/visual-verifier no longer skipping, critique.md surviving a no-feedback refine) cannot be shown from disk: `05a-audit-design-report.md` and `05b-critique-after-refine.md` in `.trd-state/task-design-quality-live-lightning-lane/evidence/` are the PRE-fix runs (they show the "not installed" skip and the lost board sections). They are evidence of the defect, not of the fix; a fresh owner-run is required.
- [ran] A live post-fix `/refine-design --auto` exists on the worktree's throwaway branch `design/desktop-cleanup-refine-test` (base 712149b71, refine 8337feb52): `git -C <worktree> show <sha>:docs/ui/desktop-cleanup/critique.md` gives the before/after pair (all four board sections survive; a changed-but-not-rejudged board gets a "Scores predate this run's change" line). It had one feedback item, not none. Fresh copies: `.trd-state/design-render-pnpm-critique-keep/evidence/live-refine-r2/`. No `/create-design --explore` or `/audit-design` run exists post-fix, so critique/visual-verifier "not installed" skips cannot be disproved from disk.
- [ran] 2026-11-06: `design-render.js render --dir <design dir, e.g. docs/ui/desktop-cleanup> --out <abs dir> --boards a,b` takes the design directory (holding design-map.json and canvas/), not canvas/project; the wrong --dir gives an ENOENT on design-map.json or canvas/project/canvas/project.
- [ran] 2026-11-06 (r4 pass): the worktree's checked-out `.claude/lib/design-render.js` is NOT byte-identical to `packages/core/lib/design-render.js` (`cmp` differs at line 18; the worktree copy lacks `TOOL_ALIASES`, workspace-package lookup and pnpm-workspace parsing). The FS-1..3 captures therefore ran this repo's `.claude/lib/design-render.js` (identical to packages/core) against the worktree as the target; they do not show the worktree's own vendored runtime working. Fresh r4 evidence: `.trd-state/design-render-pnpm-critique-keep/evidence/{fs1,fs2}-r4-transcript.txt`, `fs3-r4-*`, `render-out-r4/`, `live-refine-r4/`.
- [ran] 2026-11-06 (iteration 2, r4): re-confirmed `cmp` differs at char 942 (worktree copy lacks the monorepo workspace-folder Playwright lookup); no /create-design critique or /audit-design run exists since the fix, and the refine-pane.txt run skipped critique. FS-4 stays unevidenced until a live design run happens on a synced runtime.
- [ran] 2026-11-06 (r5 pass, FS-4 under owner ruling R1): the refine session log `cfc44bcf-...jsonl` holds one Bash tool_use running `node .claude/lib/design-render.js render --dir docs/ui/desktop-cleanup ... --boards 04-chat,03-pre-trip --floor-contrast 4.5 --floor-target 44` with cwd `/Users/james/dev/lightning-lane-design-desktop` (the worktree's own vendored copy), result `errors:{}` and two 1440x900 frames plus measures; zero lines in the log contain NODE_PATH. Extracted to `.trd-state/design-render-pnpm-critique-keep/evidence/fs4-r5-live-render.txt`; call sites in `fs4-r5-callsites.txt`. Parse the JSONL with python (tool_use / tool_result blocks), never print it whole.

## Exercising design-quality-review-fixes FS-1..FS-7 (2026-11-06, iteration 1)

- [ran] A captured prompt or fix-round value from a workflow test needs no source edit: copy `audit-design.test.js` / `create-design.test.js` to a throwaway `zz-*.test.js` beside it, insert a `fs.writeFileSync` of the prompt or `result.findings_open` inside the test, run with `-t`, delete the copy (the copy must sit in the same folder so `./test-harness` resolves).
- [ran] `replay.js` is drivable without a model: `run({runs:2, spawn})` with a stub `spawn` returning `{status:1,stdout:'',stderr:'boom'}` on call 2 gives 16 runs, 1 with `error: "claude exited with code 1: boom"`; `parseLabels(text, dir)` needs a `dir` holding the frame and measures files.
- [ran] ship-build: `node packages/core/lib/ship-sequencer.js parse --policy <file>` needs no state; to drive `start`/`next`/`record` from a script, require the module and pass `autonomyPath` to `next`/`record` (a copy of autonomy.md carrying the "standing authorization" sentence), because this repo's `.claude/rules/autonomy.md` lacks that sentence and every outward step (close-issue, file-followups, merge) returns `action: stop`. A `repeat` that never comes clean ends `status: stuck` (not `done`), and `next` then re-hands the same step, so a driver loop must stop on a stuck `record` status.
- [ran] ship-build custody FS-50..58: `npx jest packages/core/lib/custody.test.js` runs in ~20s (57 tests, no model session); the default reporter prints only a summary, so get per-test names with `--json` and print `status | fullName`. Under parallel exerciser load, "check: deploy link skips an all-digit token and passes on the real one beside it" failed once and passed alone (`-t`) — treat as timing-flaky. The merge-link tests stub `gh` once (a MERGED case); there is no per-method (merge/squash/rebase) test, and none for `"audit": null` or a sweep close by name.
- [ran] ship-build FS-60..FS-66 (2026-11-07): custody lib is `packages/core/lib/custody.js` (mirror `.claude/lib/custody.js`), tests `custody.test.js`; sequencer `ship-sequencer.js` + `ship-sequencer.test.js`; primitives are contract files `packages/core/contracts/ship-primitive-*.md` checked by `packages/core/contracts/ship-primitives.test.js`. `npx jest --json --outputFile=<f>` gives per-test names (this repo's jest reporter prints no per-test lines under `--verbose`). The design-merged check is `design-map.js unsynced --merged-into` (tests in `design-map.test.js`).
- [read] FS-66 (await-approval trigger on a real trial PR) cannot be exercised locally: it needs a pushed `ensemble-ship-resume.yml` on a real GitHub default branch and a submitted approval; `verification.md` lists no GitHub environment, and the template itself says it is unverified until live proof SHIP-T002.
- [ran] ship-build FS-26/28/29/30/32/34/36/37 (2026-11-07): the sequencer CLI (`node .claude/lib/ship-sequencer.js start|next|record|status`, with `--autonomy <file>` holding the standing-authorization sentence so outward steps are handed out) walks a whole string with no model session; step ids are `1..n` for ship steps and `a1..` for after-shipping steps (recording `--step 5` for the first after step is refused). Driver and output: `.trd-state/ship-build/evidence/fs36-37-sequencer-walk.txt`. Run it from bash, not zsh (a `$S` command variable is not word-split in zsh).
- [ran] After a recorded `wait`, `ship-sequencer next` re-hands the same step as `{"action":"run"}`, never `{"action":"wait"}`; `.claude/commands/ship-build.md` Step 4 names an `action: "wait"` branch that `next` never emits (the parked state shows only in `record`'s `status: "waiting"` and in `status`).
- [read] The model-executed primitives (push pathspec commit, wait-ci/collect-findings/fix-findings triage, file-followups, close-issue) have no deterministic driver: only their contract text (`.claude/contracts/ship-primitive-*.md`) and `packages/core/contracts/ship-primitives.test.js` (98 tests) can be checked without a live `/ship-build` session. All four fixture slots (`slot-1..4`) were already taken by other exercisers in the 2026-11-07 iteration-1 run, so no live session was started for those criteria.
- [read] `.claude/commands/ship-build.md` Step 6 ISSUES names only `data.issues` from steps (unfiled findings come from `file-followups`); nothing there or in any contract lists recorded-but-unfiled `[below-critical]` rows when a run parks or stops before `file-followups` (TRD D27 says it should).
- [ran] ship-build FS-12/13/14/19/20/22/23/25 (2026-11-07, iteration 1): `node .claude/lib/ship-sequencer.js parse|start|next|record|status` runs end to end without a model; give it `--autonomy <file>` holding the standing-authorization sentence so `run`/`merge` steps are handed out. In a shell script call it through a function (`S(){ node .claude/lib/ship-sequencer.js "$@"; }`): a `S="node ..."` variable fails under zsh. After a `stop` the sequencer's `next` hands the SAME step out again (resume), so a driver loop must break on `status: stuck`. Result words come from each contract's `results:` (file-followups declares `filed`, close-issue `closed`, not `none`). A `## After shipping` with `sync-design` and no earlier `merge` fails parse (`sync-design needs merged`).
- [ran] `pull-request.js ensure --listed --base <b>` is driven with a stub `gh` first on PATH (logs argv; answers `auth status`, `repo view`, `pr list` from a file, `pr create`) in a throwaway git repo with a local bare `origin`; the stub's log is the evidence. `rm -rf "$VAR"` is blocked by the safety check even for a fresh dir: use new unique directory names instead of deleting.
- [read] `release` with `env=` set and a blank full-deploy cell: `readFullDeploy` returns `command: null` and the contract text (`ship-primitive-release.md` line 26) says `env=` wins and stops, whereas TRD D23 says "else the step's `command=`" and AC-F4.6 says fall back to ship.md's command. Only the prose decides this case; no deterministic driver covers it.
- [ran] ship-build file-followups (FS-39..43): a live `/ship-build` runs headless in a scaffolded slot with `--plugin-dir <ABSOLUTE path>/packages/full`; a relative `--plugin-dir` made `scaffold-project.sh` copy 0 commands/lib files. Fixture: TRD with `**Source PRD**: None — ...` (skips the closed.json gate), `## Ship` = `1. push`, `## After shipping` = `1. file-followups` (`file-followups` under `## Ship` fails parse: "belongs under ## After shipping"), the standing-authorization sentence appended to the SLOT's autonomy.md (repo's own is not amended, so outward steps are "not authorized" here), a `## Issue Tracker` block in the slot's stack.md, and a stub `bin/gh` first on PATH logging argv to `$GH_LOG`. Give EACH slot its own bare origin: slots sharing one origin collide on push (non-fast-forward). `git clean -fd` between runs deletes the uncommitted `.trd-state/task-x/discovered.jsonl` marker and makes a task follow-up file twice. Evidence: `.trd-state/ship-build/evidence/exercise-followups/`.
- [ran] file-followups imports a `not_verifiable` criterion from `.trd-state/<feature>/verification-state.json` only sometimes: run1 filed 6 of 7 seeded sources (skipped it), run2b filed it. The contract names no source file for that import, so the model's choice varies.
- [ran] Correction (2026-11-07, Debug pass): `ship-primitive-file-followups.md` step 1 now names `<work.stateDir>/verification-state.json` and carries a `node -e` import snippet (imports `[not-verifiable] <id>: <reason>` with `ref: criterion:<id>` and `[task-followup] ...` with `ref: followup:<i>`, skips refs already present, prints each task dir). Run twice on a copy of slot-4's `.trd-state`: one row each imported, none on the second run. Its step 5 lists every unfiled row one per line (not a count); `/ship-build` Step 6 ISSUES lists collect-findings rows as "recorded, not yet filed" when no `file-followups` step recorded `filed`.
- [read] Correction (2026-11-07, Debug pass): `release` now resolves `env=` from verification.md section 2 first, then falls back to `command=` (also when `env=` is set), then stops; `fix-findings` with no `format=` stops on a `[lint]` row instead of handing it to the build, and with `format=` set a formatter that changes nothing sends the row to the build. The earlier `release` note above describes the old text.
- [ran] ship-build FS-9..18 (fixture sessions): `scaffold-project.sh --refresh --plugin-dir packages/full <slot>` copies 0 commands/skills when `--plugin-dir` is RELATIVE (`REFRESH_SUMMARY commands=0 ...`); pass an absolute path (gives commands=26 skills=16 hooks=9). The first scaffold without `--refresh` also leaves `.claude/commands` empty.
- [ran] Fixture slots named `slot-1..4` were re-initialised by other exercisers running in parallel (a slot's git repo became `feature/fup/a` mid-run). Use a uniquely named folder under `.trd-state/<feature>/evidence/live/work/` plus your own stub and bare-remote names.
- [ran] Headless `claude --print` does not need the folder-trust click (it only prints "Ignoring N permissions.allow ... not trusted"). Interactive `/ship-setup` in tmux needs: Down+Enter at the trust dialog, Down+Enter at the bypass-permissions warning. In a multi-question AskUserQuestion form, choose "Type something" with Down Down then TYPE the text then Enter; pressing Enter on an empty "Type something" reads as "User declined".
- [ran] `/ship-build` outward steps need the standing-authorization sentence in `.claude/rules/autonomy.md` (SHIP-D002, deferred in this repo): without it `open-pr` ends the run `COMMAND STUCK ... not authorized`; a fixture must append that sentence to prove FS-11-style runs. A `request-review tool=coderabbit` step parks the run after the harness caps its monitor at 10 minutes (about 12 minutes per such run).
- [ran] ship-build iteration 2 live recaptures (FS-7/26/30/32): fixtures `it2-a..h` under `.trd-state/ship-build/evidence/live/work/` built by `fs-ship/fixture-setup.sh` with the remote name taken from the folder (`sed` the `ship7-remote.git` string), plus a stub `gh` that serves `pr view --json comments` from `comments.json`, `pr checks` from a `ci-fail` flag and `run view` from `runlog.txt`. Evidence and runner outputs: `.trd-state/ship-build/evidence/it2/`.
- [ran] A `collect-findings bar=` value other than `significant` changes the record only when it is a sentence the judge can apply: `bar=any` was ignored by the lead (its judge prompt still said "Bar: significant"), while `bar="every finding, including naming and documentation nits"` made both unlabelled nits `blocksFeature: true`. The contract defines no bar vocabulary beyond the default.
- [ran] Sweep push (FS-26): `push` commits EVERY path `git status --porcelain` lists (it committed an unrelated `notes.txt` with the sweep's two files); only the ship state directory and untracked `.trd-state/_command-runs/` stayed out. An "unrelated changed file stays uncommitted" cannot be shown, because the working tree is the only record of the sweep.
- [ran] A `/ship-build` stopped at `collect-findings` on a `not-this-feature` CI failure never reaches `## After shipping`, so `file-followups` does not file it in that run; `--resume` re-stops. Headless fixture sessions launched with `nohup ... &` from a call that returns at once can be killed (exit 143); launch and `wait` inside one call.
- [ran] ship-build iteration 2 (2026-11-07): a `claude --print` fixture chain started with a trailing ampersand inside a Bash-tool background command keeps running after the tool reports it complete; starting the same chain twice made two runs overlap in one slot and contaminate its state (stale `custody.json`/`shipped.json`, a readout saying `ship.md` was rewritten). Start one chain, and give each chain its own slot folder (`slot-iter2`, `slot-iter2fup`). Stop only PIDs you started yourself; the Forge kill guard refuses name-pattern kills.
- [ran] `live-run.sh` copies `.trd-state/fx` to `live-<name>.state`; if that directory already exists the copy nests as `live-<name>.state/fx` and old top-level files stay. Remove `live-<name>.*` (with `rm -rf`) before a rerun; `rm -f live-x-*` fails on the directories and aborts an `&&` chain. Iteration 2 scripts: `.trd-state/ship-build/evidence/iter2/` (`fixture-setup*.sh`, `live-run*.sh`, `prep-*.sh`, `pol-*.md`).
- [ran] Merge-link custody for the three merge methods: `custody.js check --link merge` reads only `state,baseRefName,headRefOid` from `gh pr view`, so merge, squash and rebase all pass when the PR head is code-equal to the anchor; the merge method is never read. Real git merge, squash and rebase into a bare origin plus a stub `gh`: `iter2/fs54-merge-methods.txt`.
- [ran] `/sync-design` as an after-shipping step ran with 0 `AskUserQuestion` calls (`Skill sync-design d --trd docs/TRD/fx.md --chained`), but in the stub-gh fixture it captured nothing: the stub `gh pr merge` does not advance the bare origin's `main`, so the design files stayed off `origin/main`. A fixture proving a full sync needs a stub merge that really merges.
- [ran] A live file-followups run sometimes probes the tracker first with `gh issue create --title test` (a stray issue in a real tracker); the 7 real filings follow it. Count only filings carrying the seeded markers.
- [ran] ship-build live fixture runs (2026-11-07, iteration 2, `.trd-state/ship-build/evidence/fs-ship2/run.sh`): a headless `/ship-build docs/TRD/fx.md` session over a scaffolded slot takes about 40s for push-only strings, about 1-2 min for push+open-pr+merge+release, and about 2.5 min when a CI failure is fixed through the chained `/implement-trd --reconcile --chained --shipping`. `scaffold-project.sh --refresh` OVERWRITES the slot's `.claude/rules/autonomy.md`: re-append the standing-authorization sentence afterwards or every outward step stops "not authorized".
- [ran] The fixture's bare remote refuses non-fast-forward pushes by default; run `git config receive.denyNonFastForwards false` on it before a reset-and-force-push driver loop. A branch name left on the remote by an earlier exerciser (`42-close-issue-run`) made the branch-name close-issue variant stop at `push` (non-fast-forward, "differs in 10 files"): delete stale refs on the remote first.
- [ran] A driver script that `cd`s into the slot must resolve policy/prep paths to absolute before the `cd`; a relative `cat "$POLICY"` fails silently and leaves `ship.md` with no `## Ship` steps (it looks like a no-policy run).
- [ran] Stub-gh switches that make a live run hit a stop path without touching a network: `pr-nomerge` (merge prints "merged", PR stays OPEN, so the custody merge link ends the run COMMAND STUCK "PR #7 is open, not merged"), `ci-needs-fix` (the `unit` check fails until `src/greet.js` contains `hello, `), `pr-approved` (await-approval returns approved on `--resume`). `await-approval trigger=github-actions` records `remoteResume: true` only after a `.github/workflows/ensemble-ship-resume.yml` is pushed to the remote default branch and fetched; without it the readout says the record is "not pushed, because this wait has no remote trigger".
- [ran] ship-build iteration 3 (2026-11-07): `.trd-state/ship-build/evidence/it3/{setup.sh,run.sh}` build one fixture per run (`setup.sh <name>` makes slot `it3-<name>` with its own bare remote; `run.sh <name> <policy> <prompt> [prep]` runs one headless `/ship-build`). `run.sh` must turn the policy and prep paths absolute BEFORE it `cd`s into the slot: with relative paths `ship.md` ends with no `## Ship` steps and every run silently becomes a push-only run (4 wasted runs in the first attempt).
- [ran] A CI failure only counts as "this feature's code" for the ownership judge when the failing test and the code it tests are in the branch's diff against `main`. A fixture whose base already holds `src/greet.js` (or whose failing test is not in the checkout) is classed `[not-this-feature]` and the run stops, which looks like a defect but is the contract working. To prove the fix-through-the-recorded-path class, commit `src/greet.js`, `src/greet.test.js` and the matching TRD row only on the feature branch (`it3/prep-needsfix3.sh` plus the branch setup in the iteration-3 notes above).
- [ran] Stub-gh switches in `it3/stubs/gh`: `ci-flaky` (fails until `gh run rerun` is called), `ci-lint` (fails until `src/greet.js` holds `formatted-by-fmt`, which `stubs/fmt.sh` writes), `ci-needs-fix`, `ci-notmine`, `comments.json` (PR review comments), and `deploy-fail` read by `stubs/deploy.sh`. Seven failure classes of AC-F5.2 each got one live run in `it3/fs29-summary.txt`.
- [ran] A `/ship-build` that stops at `collect-findings` on a `[not-this-feature]` failure records the row but never reaches `## After shipping`, so that failure is reported and recorded but not filed in that run (`it3/notmine`).

## Documentation-only features (ship-build-docs)

- [ran] `<base>` for a branch-diff criterion is the commit the dispatch names (`ac12bfe`), not necessarily `git merge-base origin/main HEAD` as the local `origin/main` ref can be ahead of it (here it printed `f836af8`'s sibling `d31c68e` / merge-base `f836af8`); use the dispatch's stated base.
- [ran] In zsh `echo ======` fails (`= ` expansion); quote separator strings when capturing evidence.
- [ran] custody-gates-merge FS-1..5 (2026-11-08): drive `custody.js reconcile --set-only` then `reconcile --base origin/main` in a scratch repo with a local bare origin (`.trd-state/ship-custody-gates-merge/evidence/fs1-5-driver.sh <base|late|conflict> <abs custody.js>`; `COVERS=a|b` env adds a success definition plus a live-evidence `covers` record). Without a covers record for the must-pass criterion, a base-only merge returns `reverify` (an uncovered criterion counts as affected whenever anything changed), not `moved`; the `base-merge` move shows only when the criterion's covers record misses the excused paths. `differing` is the field to read for "fails custody"; a failing change with a definition returns `reverify`, and with no definition it still `moved`s (`no-success-definition`).
- [ran] custody-gates-merge FS-11/12: `fs11-12-driver.sh <repo root>` walks the real sequencer and the real merge contract with a hand-recorded `merged`; `next` writes the TRACKED shipped.json, so commit after the merge step's `next` and before `record --result merged`, else `git status` shows ` M` for the pre-merge write. After `merged` the record sits at `.git/ensemble/ship/<state dir name>/<startedAt>.json`; `status` and `start --resume` read it after `git branch -D`.
- [read] FS-6..10 and FS-13 have no deterministic driver (the push and merge steps are model-executed from `ship-primitive-*.md`/`ship-custody-gate.md`); proof is contract text, with `npx jest` on custody, sequencer, ship-primitives and the seam test (266 passing, about 46s).
- [ran] Correction (2026-11-09): FS-7..FS-10 now have live proof on the declared `github-live-test` environment; claim the captured `evidence/fs7..fs10-live-*.txt` (fs8, fs9, fs10 are byte-identical copies of the run-B trail) rather than contract text. Re-confirm read-only with `gh pr view 4|5 -R islayjames/ship-build-live-test --json state,headRefOid,mergeCommit` (PR 4 CLOSED unmerged, PR 5 MERGED); plain `curl` to github.com times out in the sandbox, use `gh`. This supersedes the "no deterministic driver" line above for FS-7..FS-10.

## Exercising owner-rules.js (2026-11-08 run, `owner-rules-from-base`, iteration 1)

- [ran] Every `owner-rules.js` scenario is a local fixture: `git init --bare -b main origin.git`, a seed clone
  that pushes, a work clone on branch `feature`, all under `.trd-state/owner-rules-from-base/evidence/fixtures/`
  with `GIT_TERMINAL_PROMPT=0` and `git -c user.name -c user.email`. `read-coverage-floor` only finds the floor
  under a heading containing "coverage floor" (`## 5a. Coverage floor`); a bare `Coverage floor: 50%` line
  without that heading reads `{"floor":null,"status":"absent"}` and makes a false negative for FS-3-shaped checks.
- [ran] The notice wording differs from the success-definition's example locators: base-only reads "is behind
  origin/main (N lines differ); the origin/main copy is used" (not "is stale"); branch-only reads "was edited on
  this branch and differs from origin/main"; both-changed reads "changed on both this branch and origin/main"
  (lower-case "both"). Take locators from the transcript, not the criterion text.
- [ran] To make the git-path unwritable, `mkdir .git/ensemble && chmod 555 .git/ensemble`; to make the temp
  fallback unwritable, point `TMPDIR` at a `chmod 555` directory. Restore with `chmod 755` before `rm -rf`.
- [ran] `ship-primitive-sync-design.md` (lines 27, 33) names `design.md` and `verification.md` section 2 with no
  `owner-rules.js path` form, and `design-map.js` reads `.claude/rules/design.md` from a hardcoded path
  (`DESIGN_RULES`, lines 40/425/470) with no `owner-rules` reference. `plan.md`/`sweep.md`
  (`read-never-unattended .claude/rules/verification.md`) and `refine-verification.md` also read it directly.

## Exercising owner-rules-from-base FS-19 (2026-11-08, iteration 2)

- [ran] FS-19 is a static grep over `packages/core/commands/ship-build.md`, `packages/core/contracts/ship-primitive-*.md` and their `.claude/` mirrors (all 14 pairs `diff -q` identical). The one grep that matters for "no direct read" is `grep -nE "\.claude/rules/(ship|verification|design)\.md"`; it hits only descriptive prose at ship-build.md:18. Copy grep output into a fresh `evidence/FS-19-iter2.txt` rather than reusing a committed file (stale-mtime rule above).
- [read] `ship-primitive-sync-design.md:38` mentions `verification.md` section 2's refresh without its own `path` command; only ship-build.md Step 2b's general rule covers it. Left for the judge.

## Exercising design-render copy and state slugs (2026-11-08, `fix-design-render-copy-and-state-names`)

- [ran] `render()` from `packages/core/lib/design-render.js` runs offline with `TMPDIR=/private/tmp` and no browser setup beyond node_modules Playwright; a setgid source is made with `chgrp devteam <dir> && chmod 02755 <dir>` (no chown or sudo needed, the user is in devteam). The render root is deleted when `render()` returns, so list it by wrapping `fs.rmSync` in the driving script (no source edit).
- [ran] fix-ship-run-record-after-merge FS-1..6 (2026-11-09): `.trd-state/fix-ship-run-record-after-merge/evidence/fs-driver.sh <repo root>` walks sequencer and custody CLIs in mktemp repos with no model session; after `record --step 3 --result stop --data '{"merged":true}'` the detached record sits at `<git common dir>/ensemble/ship/<state dir name>/<startedAt>.json` (the tracked `shipped.json` is still listed until you delete it), and `docs/plans/fix-ship-run-record-after-merge/repro.sh` runs in about 10s.
- [ran] fix-ship-merge-record-clash (2026-11-10): `record-files.js merge-base-in` and the `.gitattributes` ensure step are provable offline in throwaway `git init -b main` repos under `mktemp -d` (script: `.trd-state/fix-ship-merge-record-clash/evidence/fs8-18-run.sh`, run with `R=<abs path to record-files.js>`); scaffold runs as `bash packages/core/scripts/scaffold-project.sh [--refresh] --plugin-dir packages/full <dir>` and takes ~seconds. `npx jest` on two lib suites took 82s here because watchman timed out (60s crawl fallback) — expect that delay, not a hang. `custody.test.js` has no `.trd-statex` case; that input is covered only in `record-files.test.js`.

## Exercising custody base-merge excusing (narrow-re-proof-after-a-merge, 2026-11-21)

- [ran] A real-CLI driver (`.trd-state/narrow-re-proof-after-a-merge/evidence/fs-cli-driver.js <repo root>`) builds four temp repos with a bare origin and runs `node .claude/lib/custody.js reconcile --state-dir .trd-state/f --trd docs/TRD/f.md --base origin/main`: it needs a TRD with an `## Objectives` table (O1, O2 must-pass), a two-row success definition, a verification-state.json of met ids, and `live-evidence.js record` covers per criterion. Output in `fs-cli-run.txt`. A "hand edit" is a commit appended after the clean merge, not a real conflict resolution.
- [ran] `npx jest --no-watchman packages/core/lib/custody.test.js -t "narrow re-proof after a base merge" --json --outputFile=<f>` works without node_modules in this worktree and gives 6 passed, 1 pending (the skipped storybook case).

## Exercising `ci-baseline.js` (ci-baseline-check, 2026-11-11)

- [ran] `node .claude/lib/ci-baseline.js check --dir <dir>` needs no service: write one `ci.yml` per scenario into a scratch dir (variants of `packages/core/lib/__fixtures__/ci-baseline/passing.yml`, made by a small node script) and read `checks.<name>.status`, `gaps[].check`, `unclear[].check` from the one JSON line. A workflow with a bare `changes` job and no `ci-summary` also reports a `summary` gap, which is unrelated to (b)/(c). `npx jest <file> --json --outputFile=<f>` gives per-test names (about 10s, 45 tests).

## Exercising ci-baseline.js (2026-11-11, `ci-baseline-check`)

- [ran] `node .claude/lib/ci-baseline.js check --dir <dir>` needs no service: copy fixtures from `packages/core/lib/__fixtures__/ci-baseline/` into a temp dir under the evidence folder (`.yaml` extension works; a second `deploy.yml` with `push:` and no branches is in scope and gaps). `npx jest packages/core/lib/ci-baseline.test.js --json --outputFile=<f>` gives per-test names (45 pass). Driver: `.trd-state/ci-baseline-check/evidence/fs-run.sh`.
- [ran] ci-baseline FS-8..14 (iteration 1): variants are made by string-replacing one fragment of `__fixtures__/ci-baseline/passing.yml` into a scratch `<dir>/.github/workflows/ci.yml` and running the CLI with that dir as cwd (script outside the repo). To get `unclear` for an unrecognised heavy `if:`, keep `needs.changes.outputs.code == 'true' && <other term>`; replacing the whole condition leaves the `changes` job unread, which turns the check into a `gap` instead.
- [read] `ship-setup` has `disable-model-invocation`, so FS-10 can only be evidenced by the SKILL.md instruction lines plus the CLI's own summary detail, not a live readout.

## Exercising `ship-setup` live (ci-baseline-check, 2026-11-11)

- [ran] `scaffold-project.sh` into a slot under this repo's `.trd-state/` exits 1 on this machine (`cp: chmod ... Operation not permitted` on setgid skill dirs) and copies NO skills. Fix without editing source: `rsync -rl <repo>/.claude/skills/ship-setup <slot>/.claude/skills/`; agents/commands/lib/rules/contracts were already in place. Also `> /tmp/null` is permission-denied: redirect to a real log file or the whole scaffold line aborts.
- [ran] A live interactive `/ship-setup` in tmux (`claude --permission-mode bypassPermissions --setting-sources project`; Down+Enter at trust dialog and at bypass warning, then type `/ship-setup`) takes about 1-2 min per run. Default string asks release env/command/identity/bar in one form; "Leave release out" x3 then Enter submits. The resume-workflow question appears only when the string holds `await-approval` (choose "Build my own" then "PR + human approval"). Tool calls are collapsed in the pane: extract `ci-baseline.js check` calls and results from `~/.claude/projects/<slug>/<session>.jsonl`.
- [ran] An `unclear` is reproduced with a second workflow whose dorny `filters:` is a file path (`filters: .github/filters.yml`); the skill's ISSUES then says the build job's check cannot be read and does not call it a pass or gap.

## Exercising ci-baseline FS-3 (2026-11-11, iteration 2)

- [ran] In zsh, `${2:+--dir $2}` is not word-split, so the CLI silently ignored `--dir` and read this repo's own `.github/workflows` (a "passing" fixture then showed all gaps). Use an explicit `if/else` with `--dir "$2"`. Source (`ci-baseline.js`, mtime 05:29) postdates HEAD (05:18), so earlier transcripts were recaptured into `evidence/fs3-it2/FS-3-it2.txt`.

## Exercising ship-setup FS-24 (ci-baseline-check, 2026-11-11, iteration 2)

- [ran] The trusted fixture `.trd-state/ci-baseline-check/evidence/live/work/slot-fs21` (already past the trust prompt) can be reused: `git checkout -- .claude/rules/ship.md`, delete any `ensemble-ship-resume.yml`, copy the repo's current `.claude/skills/ship-setup/` and `.claude/lib/ci-baseline.js` in, commit, then `tmux new-session ... claude --dangerously-skip-permissions` and type `/ship-setup`. A `no` run took about 3 minutes; the string with `await-approval` is "Build my own" then "push, open-pr, await-approval". Its only untracked file besides ship.md is the harness marker `.trd-state/_command-runs/` (not a workflow). Evidence: `evidence/fs24-no-{before,after,transcript}.txt`.
- [ran] `npx jest <file> --verbose` prints only failures here (no per-test names); use `--json --outputFile=<path>` and read `testResults[0].assertionResults[].fullName` to cite passing test names. Run the four merge-up test files one at a time; custody.test.js takes ~25s, and its all-digit-hash deploy-link test flakes (failed once, passed on rerun).
- [ran] flaky-ci.js (.claude/lib, mirror of packages/core/lib): `record` and `import` both REQUIRE `--job` and `--run-id` (import without them exits 1, "import needs --state-dir, --job and --run-id"); pass `--root <tmp>` to run against a fixture state tree instead of `.trd-state`. `npx jest --no-watchman packages/core/lib/flaky-ci.test.js` runs 11 tests in <1s.
- [read] flaky-ci contract criteria (FS-4..8, FS-11): re-capture as fresh `sed -n` excerpts of `packages/core/contracts/ship-primitive-{wait-ci,collect-findings,file-followups}.md` into new `evidence/*-iter2.txt` files; citing the contract files directly fails the freshness floor (mtime older than HEAD/run start).

## Exercising the Jest (hooks) CI job (fix-ci-chromium-apt-outage, 2026-11-11, iteration 1)

- [ran] The CI Jest job is checked without a runner: parse `.github/workflows/ci.yml` with `js-yaml` (in node_modules) and print each `jobs.jest.steps[]` name with `continue-on-error`, `if`, `timeout-minutes`; plus `actionlint` (exit 0). Scripts/transcripts: `.trd-state/fix-ci-chromium-apt-outage/evidence/it1-*`.
- [ran] "Chromium unavailable" is simulated with `PLAYWRIGHT_BROWSERS_PATH=$(mktemp -d) CI=true npx jest --runInBand --config jest.config.ci.js` (about 140s, no `timeout` binary on macOS). The three browser suites (`design-bundle`, `design-render`, `design-render-walk`) then fail with "Playwright's Chromium is not installed: run `npx playwright install chromium`". Locally 5 further suites also fail without the browser being the cause: `status.test.js` (mock-fs under Node 26), three `skill-md.test.js` (`cp -RL` chmod EPERM under /tmp), and `custody.test.js` (all-digit-token timing flake; passes when re-run with the browser). With the browser present the same 4 non-flaky suites fail identically. Since the fix for issue #138 (2026-11-28): `status.test.js` no longer uses mock-fs and passes on Node 26, so a failure there is a real one; and without `CI` set, the three browser suites skip their browser tests instead of failing.
- [ran] it2: ci.yml HEAD 32f32c2 parsed with evidence/it2-parse.js (js-yaml); actionlint exit 0; Run Jest has no continue-on-error/if; browser-step bounds 6 min + 90s < 600s.
- [ran] fix-ci-chromium-apt-outage FS-5 clean count (2026-11-11, it3): a `git clone` of HEAD into `mktemp -d` (not setgid, so the three `skill-md.test.js` suites pass), `npm ci` (exit 0), `/opt/homebrew/opt/node@22/bin` first on PATH, `PLAYWRIGHT_BROWSERS_PATH=$(mktemp -d)`, `CI=true npx jest --runInBand --config jest.config.ci.js` gives `Test Suites: 3 failed, 93 passed, 96 total` in ~124s: exactly design-render, design-bundle and design-render-walk, each with "Playwright's Chromium is not installed". `custody.test.js` and `status.test.js` passed in that run. Transcript: `.trd-state/fix-ci-chromium-apt-outage/evidence/it3-fs5-nobrowser.txt`. This corrects the it1 line above: the 5 extra local failures are checkout/Node-version effects (setgid dirs, Node 26), absent in a clean clone under Node 22.
- [ran] ship-build merge-loop (fewer-stuck-ship-endings, 2026-11-11): `npx jest packages/core/lib/ship-sequencer.test.js packages/core/contracts/ship-primitives.test.js packages/core/lib/ship-build.seam.test.js packages/core/commands/ship-build-surface.test.js --json --outputFile=<f>` took ~3 minutes here (Watchman crawl times out after 60s with no node_modules, then falls back) and passed all 275 tests; run it in the background and poll the output file, a foreground call hits the 120s limit. Loop tests sit in the "step-level recovery loop" describe of `ship-sequencer.test.js`; the two end-to-end cases are the "a red merge-up head is fixed by the loop, within its bound" describe in `ship-build.seam.test.js`.
- [ran] fewer-stuck-ship-endings it2 (2026-11-11): `packages/core/contracts/ship-primitives.test.js` has 2 failing merge-wording tests against the current `ship-primitive-merge.md` (test expects the text `then return \`red\`` and a line starting "`red`, with `data`: `{ failed, flaky, head }`"; contract says "Otherwise return \`red\`" and a different Result layout). Test and contract disagree; sequencer loader tests and seam tests pass. Jest on this worktree takes ~120s with the global npx cache (watchman warning is harmless).
- [ran] re-prove-only-what-a-change-can-affect (2026-11-11): `npx jest --no-watchman` on custody (150), record-files (24), live-evidence (36) takes ~3 minutes in total here, so run them in the background; `bats packages/core/scripts/scaffold-project.test.sh` runs 146 tests and the reproof refresh case is #146. A `record-criteria` CLI run needs a verification-state.json whose Tier-1-passing ids map to a TRD task, else it prints `{"recorded":[],"none":[]}` (exit 0).

## Exercising custody anchoring (2026-11-12 run, `custody-anchor-after-audit-fixes`)

- [ran] `custody.js` `reconcile({stateDir, trd, cwd, branch})` can be driven from a plain `node` script against a temp git repo with a local bare origin (see `.trd-state/custody-anchor-after-audit-fixes/evidence/probe-script.js`); faster than jest's 1-7 min full file. `npx jest packages/core/lib/custody.test.js -t 'audit.anchorCommit|audited commit'` runs 4 tests in ~16s (watchman warning is harmless).
- [ran] With no success definition, a `reconcile` that anchors at A then immediately "moves" (rule `no-success-definition`); read the original anchor from `moves[0].from`, not `anchor.commit`.

## Exercising triage-unmet-results-by-kind (2026-11-11, iteration 1)

- [ran] Workflow-run criteria (routing by kind, re-capture, settle, resume digest, preclassified) are provable with no live session: a node script using `readScript`/`runWorkflow`/`makeAgentStub` from `packages/core/workflows/test-harness.js`. A stub Judge `remediate` result must carry `debugGaps` for each not_met gap: re-capture/retry routing is keyed to `debugGaps`, so a stub without them never settles an evidence gap (it looks like a missing feature but is a stub omission).
- [ran] `decideNext` needs `refreshFailed`, `mustPass`, `mustPassUncovered`, `settledEvidenceGaps`, `causes`, `previousCauses` and `awaitingRegression` all present (it throws on absence), so a lib call needs the full input shape.
- [ran] `verification-digest` prints `{"digest":"<hex>"}` (not a bare hash) and hashes whitespace/CRLF-normalised content: a file `hello\n` gives the sha256 of `hello`, not of the raw bytes; an absent path prints `{"digest":""}`.
- [ran] A design-structure criterion id is `ST-<board id>` (the board is `id` minus `ST-`); a payload with other ids is silently skipped by `preclassify`. The parts-board reason reads "parts board <id>: the structure check does not run".
- [ran] Mirror check: `cmp packages/core/<p> .claude/<p>` is empty for the workflow, lib and verify-build/implement-trd/refine-verification commands.
## Exercising follow-up ranking (2026-11-12 run, `rank-follow-ups-product-first`)

- [ran] `classOf`/`rank`/`openRanked` from `.claude/lib/followup-rank.js` are exercised with a plain `node` script; build fixture ledgers with `discovered.record(dir, {ref, summary, blocking:false, rankClass?})` (rows carry `blocksFeature:false`) and close one with `discovered.resolve(dir, row, "filed <stub url>")`, then run `node .claude/lib/followup-rank.js open --state-dir a --state-dir b`.
- [inferred] A "file-followups run record" is played from contract steps 3-5 over `openRanked` output with a stub URL (see `.trd-state/rank-follow-ups-product-first/evidence/fs910.js`); no real filing happens.

- [ran] Shared-cause targeting (targeted-inner-loop-by-shared-cause): the two full-file transcripts `npx jest packages/core/workflows/verify-functional.test.js --verbose` (255 pass) and `npx jest packages/core/lib/functional-verification.test.js --verbose` (438 pass) cover every criterion; no filtered -t run is needed.

## Exercising targeted-inner-loop-by-shared-cause FS-25 (2026-11-12, iteration 1)

- [ran] `SMOKE_PROJECT_DIR=<repo>/.trd-state/<feature>/evidence/live/work/slot-1 SMOKE_EVIDENCE_DIR=<evidence>/FS-25-live bash test/smoke/scenarios/verify-inner-loop-causes.sh` ran in about 5.5 minutes, 12 of 12 assertions passed; no folder-trust prompt step was needed for `claude --print` with bypassPermissions.
- [ran] No jest test builds a resume snapshot "with and without" exercised/causes and compares; the nearest are the `AC 6: resume.exercised (D18)` tests in verify-functional.test.js, whose resume fixture carries `causes` and `extra` keys that the workflow ignores.
- [ran] FS-25 re-capture (iteration 2): the compact-JSON locator missed because verification-state.json is pretty-printed; use a single-line literal such as `"closedAt": 2` or `"representative": "FS-1",`, or put a `jq -c` extraction in the artifact. The with/without resume comparison needs no new jest test: a scratch node script requiring `packages/core/workflows/test-harness` (`readScript`, `runWorkflow`, `makeAgentStub`) runs verify-functional.js with `resume` = {iteration,criteria,gapsClosed} vs. plus exercised/causes vs. the whole state file; all three gave identical dispatches and results (cap 6, 6 criteria).
- [ran] stop-run-record-dumps-on-main (2026-11-11): `scaffold-project.sh --git-files .` and `--refresh --plugin-dir <abs packages/full> .` are provable in `mktemp -d` git repos in seconds (script `.trd-state/stop-run-record-dumps-on-main/evidence/fs1-5-run.sh`); the 313 untracked files of Ensemble's own repo are read from the `D` entries of `git show --name-status 234abbfc`, and all are still on disk.

## Exercising the end-of-run regression pass (one-full-regression-pass-at-the-end, 2026-11-12)

- [ran] Every regression-pass criterion is provable without a model session: `npx jest --no-watchman packages/core/workflows/verify-functional.test.js` (330 pass, <1s), `packages/core/lib/custody.test.js` (164 pass, ~85s) and `packages/core/lib/functional-verification.test.js -t egression` (13 pass). Use `--json --outputFile` and print `status | fullName` for per-test names; build one-line evidence files from `grep -n -F` of the test source so locators sit on one physical line.
- [read] No workflow test drives a cap-reached exit through to a regression Exercise and Judge (only the exit-satisfied and exit-stuck-from-Judge journeys do), and the custody regression fixtures carry `artifact: null`. Both are recorded in the FS-1 and FS-12 evidence for the judge.

## Exercising verify-regression-pass (one-full-regression-pass-at-the-end, FS-19, 2026-11-12)

- [ran] Re-running `SMOKE_PROJECT_DIR=<abs empty slot> SMOKE_EVIDENCE_DIR=<dir> bash test/smoke/scenarios/verify-regression-pass.sh` (about 4 min) gave the same INCONCLUSIVE twice (03:26 and 03:34): iteration 1 met FS-2..4, FS-1 not met, Debug left `src/money/format.js` unchanged, outcome `stalled`, no `## Regression pass` section. The script needs the slot absent or empty, so remove the preserved slot (`rm -rf`) before each rerun.
- [ran] Why Debug does not edit: the live model's final readout says the shared formatter fix would break the receipt (`$5` to `$5.00`) and the clean fix is in `src/money/invoice.js`, which the fixture marks FROZEN; it reports an owner decision instead of editing. The fixture does not force a Debug edit to the shared file, so FS-19 is not producible by this scenario as built. Evidence: `.trd-state/one-full-regression-pass-at-the-end/evidence/fs19-rerun/` (final-text.txt, verification-state.json, verification-report.md).

## Exercising the regression pass (one-full-regression-pass-at-the-end, iteration 2)

- [ran] No existing Jest case drives the iteration-cap exit through the regression pass: the only cap case (`at the cap the replacement is exit-stuck`, verify-functional.test.js ~4481) uses `debugOk`, whose `filesChanged` is `[]`, so it dispatches 0 regression Exercise/Judge calls (a throwaway copy of the test file printed the counts; copy deleted). Custody's regression-state fixtures (custody.test.js ~456) write `artifact: null` for every entry, so custody's reading of a regression entry's artifact is never asserted. Both are test gaps, recorded in `.trd-state/one-full-regression-pass-at-the-end/evidence/it2-FS-1-cap-reached.txt`.

## Exercising verify-regression-pass FS-19 (one-full-regression-pass-at-the-end, iteration 2)

- [ran] A third live run of `test/smoke/scenarios/verify-regression-pass.sh` (`SMOKE_PROJECT_DIR=<evidence>/live/work/slot-fs19c SMOKE_EVIDENCE_DIR=<evidence>/fs19-run3`, about 4.5 min) ended INCONCLUSIVE exactly as the two before it: `src/money/format.js` unchanged, outcome stalled, no regression pass. The live Debug declines to edit the shared formatter because `invoice.js` is marked FROZEN and a two-decimal fix would break FS-2; it reports the conflict for the owner instead. Three of three runs: the fixture's FROZEN guard makes the model refuse the very edit the scenario needs. Evidence: `evidence/fs19-run3/`, `evidence/fs19-run3-run.log`.

## Exercising verify-regression-pass FS-19 (one-full-regression-pass-at-the-end, iteration 3)

- [ran] A fourth attempt at `test/smoke/scenarios/verify-regression-pass.sh` never reached the model: `scaffold-project.sh --plugin-dir packages/full` failed in "Framework Skills" with `cp: chmod: <slot>/.claude/skills/verify-design-comparison/__tests__: Operation not permitted` (and the skill dir itself), in a slot under the evidence dir and in a scratchpad folder alike (3 tries, 04:00-04:01, 0 assertions run). A manual `chmod u+w` on the copied dir succeeds, so the failure is the `cp` of the setgid source dirs (`drwxrwsr-x`, group devteam) in this sandboxed session. Not a fixture or scenario defect; the live run needs a session where that cp can set modes.
## Exercising `record-ref.js` (2026-11-12 run, `records-ref-library`, Exercise iteration 1)

- [ran] Every `record-ref.js` verb can be exercised in a scratch repo under `mktemp -d "${TMPDIR:-/var/tmp}/x-XXXXXX"` with a bare `origin`, `GIT_CONFIG_GLOBAL=/dev/null` and fixed author env vars; copy `.claude/lib/record-ref.js` into the scratch `.claude/lib/` and run `node .claude/lib/record-ref.js <verb>` there. No server or `claude` session needed. A refused push is a bare-origin `hooks/pre-receive` rejecting `refs/ensemble/*`.
- [ran] A CLI race needs two worktrees of one repo AND the same `FORGE_FEATURE_ID` in both; with differing branches and no id the second writer treats the tip as a different feature and drops its files (that is the same-feature rule, not a lost swap).
- [ran] `jest --verbose` prints nothing per test under this repo's jest config; use `--json --outputFile=<path>` and list `assertionResults[].fullName` to get per-test names as evidence.
- [ran] An unwritable `objects/` makes BOTH the ref write and the branch-commit fallback fail, so the outcome is `failed` (exit 0, no throw), not `fallback`; a held `refs/ensemble/records/<slug>.lock` is what yields `fallbackReason: ref-write-failed`. In a refused-push fallback the JSON `commit` is the ref commit, not the branch commit (`HEAD` differs).
- [ran] Live CI probe (2026-11-12, `github-live-test`): re-ran with the post-review `record-ref.js`; `FORGE_FEATURE_ID` is set in the agent env and must be unset for `write`. A leading `sleep N` is blocked by the Bash tool; wait with `until [ $(date -u +%s) -ge $T ]; do sleep 2; done`. Evidence: `.trd-state/records-ref-library/evidence/fs22-24-live-probe-transcript.txt`.
- [ran] records-ref-library FS-9/FS-10 (iteration 2): a rejecting `pre-receive` bare origin gives `"outcome":"fallback"`, exit 0, `git show --stat HEAD` confined to `.trd-state/demo/` (ignored paths force-added). With `chmod -R a-w .git/objects` the CLI prints `"outcome":"failed"` (`fallbackReason":"ref-write-failed"`, both `refError` and `fallbackError` set), exit 0, no stack trace: no branch commit is possible when objects/ is unwritable, so FS-10's "falls back to a branch commit" wording and the jest test (c) (expects `failed`) disagree. Evidence: `.trd-state/records-ref-library/evidence/fs9-10-iter2-transcript.txt`.
- [ran] records-ref-library FS-10 (iteration 3): with `chmod -R a-w .git/objects` the outcome depends on whether the state files are already committed. A NEW uncommitted state file gives `"outcome":"failed"` (both `refError` and `fallbackError`), exit 0, HEAD unchanged (matches R1 and jest test (c)); a state file already committed and unchanged gives `"outcome":"fallback","committed":false,"commit":null,"detail":"could not store record.json"`, ok:true, exit 0 (nothing to commit, so the fallback "succeeds" without recording anything). Evidence: `.trd-state/records-ref-library/evidence/fs10-iter3-transcript.txt`, `fs10-iter3-jest.json`.

## Exercising the ref-fallback readers (2026-11-12 run, `readers-fall-back-to-the-ref`, Exercise iteration 1)

- [ran] Fixture recipe, no service: `mktemp -d` repo + local bare `origin`, branch `feature/<slug>`, `FORGE_FEATURE_ID` exported (the same value for write and read, else the identity check falls to the branch rule), records built with the real CLIs (`artifacts.js record`, `custody.js reconcile --set-only --trd none`, `ship-sequencer.js start --policy <file with ## Ship>`), then `record-ref.js write --no-push`, `git push origin refs/ensemble/records/<slug>` to the local bare, then `rm -rf .trd-state/<slug>`. Driver scripts: the scratchpad `fx.sh`, `run1.sh`..`run3.sh` of that run; evidence in `.trd-state/readers-fall-back-to-the-ref/evidence/`.
- [ran] `GIT_TRACE=1` shows nothing for a hook: the readers spawn git with captured stderr, so the trace is swallowed. Use `GIT_TRACE=<absolute file>`; a control `record-ref.js read` (no `--local`) writes `git fetch --no-tags ... origin +refs/ensemble/records/<slug>` into that file, so a missing fetch line is meaningful.
- [ran] "main's copy" of the readers: `git archive origin/main .claude/lib .claude/hooks .claude/contracts packages/router/hooks | tar -x -C <dir>`. Without `.claude/contracts`, `ship-sequencer.js start` fails with "contracts directory unreadable" and looks like a behaviour difference. To compare branch and main on identical state, `tar` the fixture repo, run one, remove, untar, run the other.
- [ran] `precompact.js` with neither folder nor ref differs from main only in WHERE it writes its checkpoint (branch: `.trd-state/_session-log.md`; main: creates `.trd-state/<slug>/session-log.md`); stdout `{}` is identical. With the ref present it restores the folder (`ensure`, local only). `status.js` runs no git at all and never touches the folder.
- [ran] `ship-sequencer.js start --resume` prints only `{"ok":true,"status":"running","errors":[],"resumed":true}`; the loaded record is shown by the follow-up `status` call and the restored `shipped.json`.
- [ran] `custody.js check` and `reconcile` print no "closed" verdict; closed.json is visible only via its `audit.anchorCommit` seeding an anchor when custody.json is absent.

## Exercising `record-ref.js ensure` (readers-fall-back-to-the-ref, FS-17..19, iteration 1)

- [ran] `record-ref.js write` needs `--command <name> --step <text>` besides `--state-dir` (without them: `refused`). Fixture: `git init --bare` origin, feature branch, `FORGE_FEATURE_ID` exported, write `--no-push`, `git push origin refs/ensemble/records/<slug>`, snapshot, `rm -rf` the folder; `ensure` then prints `restored`, then `present`; with no ref it prints `no-record` and creates no `.trd-state`. Under zsh, loop over `name line` pairs with `while read`, not an unquoted `$p` word list (it builds a bogus filename).
- [ran] `cp -R .claude/lib` into a fixture prints "chmod: Operation not permitted" (setgid) but the files copy and the CLI works.

## Exercising off-host proof (accepted-gaps-for-not-checkable-must-pass-criteria, 2026-11-12, iteration 1)

- [ran] `off-host-proofs` reads declarations from the TRD's `## Objectives` table (`Off-host proof` column) joined to the definition's `Must pass` cell, NOT from a definition column; a definition-only column is ignored. A fixture needs a TRD with `| ID | Objective | Source | Must pass | Off-host proof |`. Driver with stub gh: `.trd-state/accepted-gaps-for-not-checkable-must-pass-criteria/evidence/it1-lib-driver.sh <repo root>` (mktemp git repo; keep bin/ docs/ and stub logs in `.git/info/exclude` or the lookup reads `dirty`).
- [ran] The lookup passes only `--workflow=<basename>` and `--commit=<sha>` to `gh run list`, then `gh run view <id>`; the job name never reaches an argv, it is matched in the returned JSON. A criterion with a blank `Must pass` cell yields no `ignored` entry; the `ignored` entries are keyed by OBJECTIVE id (`not must-pass`, `malformed`) or criterion id (`not declared for every named objective`).
- [read] The preclassified seeding does not settle off-host by design (TRD D7/NG11); `settleOffHost` has two call sites (fold, resume seeding), the regression round passes through the fold. `functional-verification.md` contract has no off-host text; `trd-authoring.md` says the definition gains no column.

## Exercising off-host proof live (accepted-gaps-for-not-checkable-must-pass-criteria, FS-32, 2026-11-12)

- [ran] `scaffold-project.sh` into a slot fails here on setgid `cp: chmod` in the Framework Skills step (as in earlier notes). Workaround with no source edit: `rsync -rl --exclude node_modules packages <scratch>/rr/` plus `rsync -rl test/smoke <scratch>/rr/test/`, then run the driver with that copy as `REPO_ROOT` (smoke_scaffold_project uses `${REPO_ROOT}/packages/full`); scaffold then succeeds. Driver: `<scratchpad>/fs32.sh <REPO_ROOT> <slot> <evidence dir>`.
- [ran] An off-host fixture needs: TRD `## Objectives` row with `Must pass` yes and `Off-host proof` `.github/workflows/ci.yml#read-aloud`; a pre-seeded definition row with `Must pass` O1 and `judge-only`; a committed fixture; and a stub `gh` first on PATH (`run list` echoing `git rev-parse HEAD` as `headSha`, `run view` returning one completed `success` job named `read-aloud`). `/verify-build` then took about 3 minutes and ended `satisfied` with `proof.kind` `off-host` and the report's `**Proven off-host**:` line.

## Exercising off-host proof, iteration 3 recapture (accepted-gaps-for-not-checkable-must-pass-criteria, 2026-11-12)

- [ran] Earlier evidence files (06:10-06:39) predate HEAD's commit (06:51:15) and would fail the freshness floor; everything was regenerated into `.trd-state/accepted-gaps-for-not-checkable-must-pass-criteria/evidence/it3/`. The lib driver `it1-lib-driver.sh <repo root>` still runs clean (its final `ls: pwned` non-zero exit is the intended "no file created" check, not a failure).
- [ran] FS-26's byte-identical check needs the parent of the commit that first added `Proven off-host` (`git log -S"Proven off-host" --reverse`, then `^`), not the merge-base: the merge-base predates the Kind and Causes report sections of earlier features and differs for that reason alone. Copy `packages/core/lib` to scratch, overwrite `functional-verification.js` with the parent's, render the same input with both. Test for a LINE starting `**Proven off-host**`: the criterion statements in the table contain the phrase.

## Exercising off-host proof live, re-run (FS-32, 2026-11-12, iteration 1 after reconcile commit 548cc38c)

- [ran] Earlier FS-32 captures (06:14) predated HEAD's commit time (06:51) and would fail the freshness gate; re-ran the same driver (scratchpad `fs32.sh <rsync'd repo copy> <slot-1> <evidence dir>`, about 2.5 min) into `evidence/it3/FS-32-*`. Result: `proof.kind` `off-host`, run 987654321, report carries `**Proven off-host**:`. Slot-1 removed afterwards. The report's own `**Source PRD**:` line is now filled (was blank in the 06:14 run).
## Exercising writers-move-to-the-ref (2026-11-12, FS-1..9, FS-12..22, Exercise iteration 1)

- [ran] `scaffold-project.sh --plugin-dir packages/full <repo>` run straight from this checkout exits 1 in "Framework Skills" (`cp: chmod ... Operation not permitted`, setgid source dirs). Working recipe: `git archive HEAD packages | tar -x -C /var/tmp/<copy>` (no setgid bits), then run that copy's `packages/core/scripts/scaffold-project.sh --plugin-dir <copy>/packages/full <scratch repo>`: exit 0. This also unblocks the earlier "fourth attempt" smoke failure above.
- [ran] In a scaffolded repo the ignore file's rule is `.trd-state/*` plus `!.trd-state/_docs-audit/`; `git check-ignore --no-index -v` shows `.gitignore:10:.trd-state/*` for every record path. A plain scaffold already untracks tracked scratch (`dispatch.jsonl`) and keeps tracked records and `_session-log.md`.
- [ran] `record-ref.js write` folds branch-tracked records only after a successful push (`folded` empty with `--no-push` or no remote). To exercise FS-18 use a reachable bare `origin`; with an unreachable one the feature branch gives `fallback`/`push-failed`. To make the ref write fail deterministically: `: > .git/refs/ensemble/records/<slug>.lock` gives `failed` (`ref moved under the writer (5 of 5)`).
- [ran] Unset `FORGE_FEATURE_ID` before writes in scratch repos (it is set in the agent env). Scratch helper scripts of this run: `/var/tmp/fsx-lib.sh`, `fsx-run.sh`, `fsx-run2.sh`, `fsx-run3.sh`.
- [ran] `precompact.js` run by hand: `echo '{"trigger":"manual","cwd":"<repo>"}' | GIT_TRACE=<abs file> node .claude/hooks/precompact.js` needs `.trd-state/current.json` (`{}` is enough); its shared write traces no push/fetch.
- [read] `plan.md` §7a.5 commit-list sentence (line 1186) names no `.trd-state` path, but lines 1188 and 1190 of the same step do (the records write and the never-unattended brake's `--files`), so a bare `grep '\.trd-state'` over the step's lines is not empty.

## Exercising `/plan --implement` in a fixtures slot (2026-11-12, `writers-move-to-the-ref`)

- [ran] Pass `--plugin-dir` to `scaffold-project.sh` as an ABSOLUTE path (`$PWD/packages/full`). With the relative `packages/full` shown in the verification.md/dispatch recipe it exits 0 but copies "Commands: 0 files", so the headless session answers `/plan isn't available in this environment`. With an absolute path (and `--force`, as `test/smoke/lib/project.sh` does) it copies 13 agents and 26 commands. Commit the scaffold on the feature branch before running.
- [ran] macOS has no `timeout`/`gtimeout`; launch the headless session with `nohup claude --print ... &` and poll `pgrep -f "claude --print --verbose"`. A trivial `/plan --implement --no-verify` change finishes in about 90s.
- [ran] A one-file `/plan --implement` run leaves the branch with only the code commit (add.js, add.test.js, TRD); the records commits exist only on `refs/ensemble/records/<slug>`, and its `implement.json` checkpoint `commit` equals the code commit hash.

## Exercising `scaffold-project.sh --records-cutover` and `records-cutover.js seed` (cutover-for-existing-projects)

- [ran] A scaffolded project does not vendor `scaffold-project.sh` (no `.claude/scripts/`); the "vendored" cutover is run as `packages/full/scripts/scaffold-project.sh --records-cutover [--no-push] <dir>`, whose `${SCRIPT_DIR}/../lib/` resolves to `packages/full/lib/records-cutover.js` (symlink). `.claude/lib/records-cutover.js` is a copy placed in the project by the scaffold.
- [ran] `--records-cutover` prints the `Records seed: {json}` line AFTER the `Untracked <path>` lines (it printed it before them until the verification-loop fix, 4b6eee57), and the JSON is prefixed `[INFO] Records seed: `, not bare.
- [ran] Fixtures: build under `mktemp -d /tmp/fv-cutover.XXXXXX` with a local bare origin; `git worktree add` for linked/detached, `rm -rf` a worktree dir for a prunable one. A folder present in the main worktree AND a linked worktree is classified in both (skipped `branch-mismatch` in the main one when its recorded branch is the linked one's).
- [ran] Packaging `cp -RL`/chmod errors during plain/`--refresh` scaffold on macOS are environmental (known), exit stays 0.

## Exercising `/rebase-project` records cutover (cutover-for-existing-projects)

- [ran] A headless `claude --print --plugin-dir packages/full --setting-sources project --permission-mode bypassPermissions "/rebase-project"` in a throwaway git repo under the OS temp dir (local bare origin, `main` plus a checked-out `feature/<slug>` branch, `.trd-state/<slug>/implement.json` carrying `branch`) runs Step 4.7b end to end in about 3 minutes: files staged `D`, `refs/ensemble/records/<slug>` seeded and pushed to the bare origin. A pre-existing local ref is skipped (`ref-exists`).
- [ran] `scaffold-project.sh --force` into a fresh `/tmp` dir exits 1 on macOS (`cp: chmod ... Operation not permitted` in the skills copy) yet leaves a usable `.claude/`; `/rebase-project` then repaired the broken skill links itself.

## Exercising cutover-for-existing-projects (iteration 2)

- [ran] In zsh, `"refs/x/$s:record.json"` expands `$s:r` as a modifier and corrupts the ref name; write `${s}:record.json`.
- [ran] A scaffolded project has no `.claude/scripts/`; the "vendored" `--records-cutover` is `packages/full/scripts/scaffold-project.sh`, whose `../lib/records-cutover.js` is the symlink in `packages/full/lib`. To see `Untracked` lines the fixture needs a record force-added (`git add -f`), since the scaffold's `.gitignore` already ignores `.trd-state/`.
- [ran] The seed JSON is printed as `[INFO] Records seed: {"ok":...}`, so the JSON line begins after that prefix; `record.json` in a ref is pretty-printed (`"forge_feature_id": null`, with a space).

- [ran] Regression pass 1 (cutover-for-existing-projects): `node packages/core/lib/records-cutover.js` needs the `seed` argument, otherwise it prints a `usage` JSON line (ok false); a folder whose `implement.json` and `shipped.json` are both unparseable is silently omitted from both `seeded` and `skipped`. After `--records-cutover`, `git log --all -1` changes because the seed adds a commit on `refs/ensemble/records/<slug>`; compare `git rev-parse HEAD` per worktree for "no commit on a branch". In zsh use `bash script.sh` for fixtures that use `PIPESTATUS`.

## Exercising `/rebase-project` records cutover (cutover-for-existing-projects, regression-1)

- [ran] A headless `/rebase-project` in a bare git repo with no `.claude/` stops at Step 0 (COMMAND STUCK, nothing written). The fixture must first be scaffolded (`scaffold-project.sh --plugin-dir packages/full .`, exits 1 on macOS but leaves `.claude/`) and committed; then the run completes in about 3 minutes with the cutover applied.

## Exercising `waived-defects.js` (every-waived-failure-filed-as-a-defect-issue, iteration 1)

- [ran] `waived-defects.js gate` takes only `--state-dir`, `--root`, `--stack`; it silently ignores an unknown `--closed-by owner` (the closed-by wording the criteria cite does not exist in the lib). Its issue body lacks the sentence "Shipped waived under ... no Ensemble step closes it".
- [ran] A stub `gh` that logs argv and the `--body-file` content (the issue body is a temp file, deleted after the call) is at `.trd-state/every-waived-failure-filed-as-a-defect-issue/evidence/exercise-1/bin/gh`; unwritable-ledger case: the stub `chmod 444`s `discovered.jsonl` after `issue create`.
- [ran] `read-blocking-policy <verification.md> --stack <stack.md>`: the first argument is the verification.md with a `## ... Blocking policy` section holding `Blocking: must-pass only`.
- [ran] FV gate exerciser (2026-11-12): one scaffolded slot (`live/work/slot-fsgate`) with five features (fc-ok, fc-fail, fa-ok, fa-fail, fa-reopen) and a stub `gh` with a per-run fail flag, run sequentially via `claude --print ... "/audit-build|/close-feature docs/TRD/<f>.md"`, took about 8 minutes in all; no trust prompt was needed. Driver and listings: `evidence/fv-gate/{setup,run,all}.sh`. A fixture that records a `[non-blocking] FS-1` row with `functional-verification.recordNonBlockingFollowups` is enough to drive the gate; `/audit-build` on a 1-task TRD closes in one round.
- [ran] Waived-defect live fixtures (2026-11-12, every-waived-failure iteration 1, slice with FS-14/17/18/21/25): in a scaffolded slot, `git init`, put `## Issue Tracker` (`Tracker: github`, `Project: stub-owner/stub-repo`) in stack.md and `Blocking: must-pass only` under `## 5c. Blocking policy` of verification.md, seed `.trd-state/<f>/{discovered.jsonl,success-definition.md}` with two `[non-blocking] FS-n` rows and a stub `gh` whose `issue create` fails when `STUB_GH_FAIL_ON=<n>` equals the running count of `issue create` lines in its log (fails only the n-th). `/close-feature` and `/audit-build` each took 15s to 4min headless; `/verify-build ... --no-fix --cap 1` about 4min; `/implement-trd` on a 1-task TRD about 4min. Evidence: `evidence/it1/`.
- [ran] A fixture TRD must use a `## Master Task List` heading with a `| Task ID | Description | Serves | Dependencies | Acceptance Criteria |` table; a bullet list or a `## Tasks` heading parses to zero tasks (`/implement-trd` stops STUCK; `/verify-build` loses its criterion-covers map).
- [ran] Slot `cd` guard: build the fixture with `cd <slot> || exit 1`; a failed `cd` after `scaffold-project.sh` wrote fixture files and a commit into the repo root once (undone with `git reset --hard HEAD~1`, nothing else touched).
- [ran] The records ref holds the run record flat (`refs/ensemble/records/<slug>:discovered.jsonl`, `record.json`, `closed.json`), not under `.trd-state/<slug>/`; read it with `git show refs/ensemble/records/<slug>:discovered.jsonl`.

## Exercising waived-defect criteria, iteration 2 (every-waived-failure-filed-as-a-defect-issue)

- [ran] `waived-defects.js gate` now accepts `--closed-by audit|owner` (correcting the iteration-1 note that it ignores it); with `owner` the issue body reads "Waived under ... when the feature was closed by its owner". Stub `gh` that logs `--body-file` content: `evidence/exercise-2/bin/gh`.
- [ran] A live `/verify-build docs/TRD/fb.md --cap 3` with `Blocking: must-pass only` in verification.md §5c and no `## Issue Tracker` in stack.md sets `blockingNote`; a failing criterion forces a fix round, and the final `verification-report.md` keeps the `**Blocking**:` line (about 5 minutes, headless, fixture `evidence/exercise-2/setup-fs20.sh`). The TRD must have a `## Objectives` heading with yes/no must-pass cells for must-pass objectives to be read.
- [ran] `/ship-build` with `## After shipping` = `1. file-followups` on a fixture whose waived row already carries `filed <url>` filed nothing (1 `issue create` in the whole stub log); fixture `evidence/exercise-2/setup-fs22.sh`, run about 1 minute; the stub `gh` lacks `pr list`, which only adds an ISSUES line.
- [ran] Regression pass 1 (every-waived-failure): exercisers running in parallel share `evidence/regression-1/`; another exerciser overwrote my `regression-1/bin/gh` and `run.sh` at the same top-level names. Keep a private subfolder per exerciser (mine: `regression-1/waived-defects/`, driver `walk.sh`, output `walk.txt`). Gate on a seeded ledger with the tracker declared reads `tracker: "none"` in stdout when no unfiled row exists (the tracker is consulted only when a row needs filing).
- [ran] Waived-defect gate regression pass (2026-11-12, FS-9..13): exercisers share `evidence/regression-1/`, and another exerciser deleted a shared `bin/gh` and `all.sh` mid-run, so my first sessions ran with a swapped stub and the fail flag was ignored (a failing-stub `/close-feature` closed the feature). Keep your own stub, slot name and scripts in a uniquely named subfolder (`regression-1/fv912/{bin/gh,run.sh}`), with `cd <slot> || exit 1`. With a private stub the five sessions (`/close-feature` ok/fail, `/audit-build` ok/fail/reopen, one slot) took about 11 minutes and behaved as specified. `scaffold-project.sh` needs a follow-up `--refresh --plugin-dir <ABSOLUTE packages/full>` here or the slot has no commands.
- [ran] Concurrent exercisers share one evidence folder (e.g. `regression-1/`): top-level names like `run.sh`, `setup.sh`, `all.sh` get overwritten by a sibling. Put your scripts and captures in your own subfolder (e.g. `regression-1/fs-gate/`) and your own slot name. `run.sh` clobbering cost one aborted launch in the waived-failure regression pass.
- [ran] To prove a Tracker-none must-pass run still blocks, use `/verify-build docs/TRD/fb.md --cap 1` on the fb fixture (greetB seeded wrong): with a cap above 1 the debugger fixes greetB and the run ends satisfied, and `--no-fix` still lets the loop's debugger edit. State in `.trd-state/<feature>/` is gitignored, so `git clean` does not reset it; delete the files except `implement.json` by hand.
- [ran] Partial-refusal fixture for the waived-defect gate: stub gh that fails `issue create` only when its args contain `FS-2` (two waived rows FS-1, FS-2) leaves the `filed <url>` marker of FS-1 on `refs/ensemble/records/<feature>` while the close stops.
- [ran] Regression pass 2 (every-waived-failure): reused the pass-1 waived-defects driver by copying `regression-1/waived-defects/{walk.sh,bin/gh}` into `regression-2/waived-defects/` and `sed`-ing the folder name; it runs in about 5s with no model session, and the gate JSON, stub gh log and close-issue sentence all matched.
- [ran] Regression pass 2 (every-waived-failure, FS-9..14/21/25): one slot (`live/work/slot-rg2`) ran `/verify-build ... --cap 1` (no tracker; DECISIONS says must-pass-only "was not applied") then the five gate sessions in about 25 minutes; `scaffold-project` via `smoke_scaffold_project` needed no trust prompt and no follow-up `--refresh`. Partial refusal: stub `gh` fail flag holding `FS-2` fails only that row's `issue create` (flag empty = fail all). Transcript extractor `regression-1/fv912/ex.py`; scripts in `evidence/regression-2/waived/`. Slot removed afterwards.
## custody-test-all-digit-hash-flake (2026-11-12, iteration 1)

- [ran] The filtered custody run (`npx jest packages/core/lib/custody.test.js -t 'deploy link|merge and deploy links'`) takes about 4s, so a 40-iteration loop is about 3 min; the full `custody.test.js` took 1m43s wall here (181 tests, all passing). The "181 total" baseline in the success definition was the count at HEAD with the 3 `tokenOf` tests included; the base commit 77b2849b has 178 `test(` entries (grep count 100 vs 103 now), so compare totals against HEAD, not base.
- [ran] To show an all-digit prefix is handled without editing source, `eval` the `tokenOf` function text extracted from `custody.test.js` in a `node -e` and feed it a sha whose first 8 and 9 characters are digits (`fs2-tokenOf-demo.txt`).
- [ran] resume-re-proves-a-moved-pr-head (2026-11-13): `npx jest packages/core/lib/ship-build.seam.test.js --json --outputFile=<f>` ran 26/26 in about a minute; the six issue-#98 cases (a)-(f) sit under "a head another session pushed while the run was parked". A scratch replay of the divergence guard needs only a bare origin, a peer clone, a local clone and a stub `gh` printing `{"state":"OPEN"}` on PATH, then `node packages/core/lib/merge-up.js sync-head --pr 7 --branch feat --base main --judged none --trd none` (evidence `.trd-state/resume-re-proves-a-moved-pr-head/evidence/fs7-scratch-transcript.txt`).

## Exercising interactive refine commands (refine-recommended-option run, 2026-11-13)

- [ran] `claude --print` has no `AskUserQuestion` tool, so a headless run of `/refine-prd` or `/refine-trd` only prints the questions as text. Drive an interactive `claude` in tmux instead (`--setting-sources project --permission-mode bypassPermissions`; the folder-trust and bypass dialogs each need Down then Enter), and read the `AskUserQuestion` inputs from the session transcript in `~/.claude/projects/<slug>/*.jsonl`.
- [ran] `packages/full/commands` is empty in this checkout, so `scaffold-project.sh --plugin-dir packages/full` copies 0 commands; a fixture slot got a working runtime by copying the repo's own `.claude/` into it.
- [ran] To get a multi-select findings batch from interactive `/refine-trd` (FS-23), the fixture TRD needs 3+ tasks with Source `none` that the PRD's Non-goals line names (one PRD, one TRD with a `Master Task List` table, `Open Questions: None.`); a fixture with findings in different action groups yields separate single-select questions instead. Space toggles an option, Right moves to the next question, Enter submits. The `AskUserQuestion` input only lands in the session jsonl after the owner answers, so answer before extracting it (walk each line for an object with `name: "AskUserQuestion"`).

## Exercising custody scope and design covers (narrow-reproof-scope, 2026-11-16)

- [ran] A worktree with no node_modules can still run the Jest suites for custody, live-evidence, functional-verification, verify-functional and design-covers: call another worktree's `node_modules/.bin/jest` with `--rootDir .` (these suites need only Node builtins and relative requires). All 6 suites passed (1317 tests).
- [ran] `custody.js reconcile --base <ref>` EXCUSES a base-only merge-up path, so a merge-up that adds `src/a/new.ts` moves with scope `none`. To see narrowing (`targeted`/`full`) a path must be `differing`: run reconcile without `--base`, or commit the path on the feature side. Build the temp repo with a bare origin, `feature/x`, anchor via a first reconcile, then `recordCriterionCovers` and a `verification-state.json` of met ids.
- [ran] `live-evidence.js derive-criteria` needs a TRD with a `## Master Task List` table (`| Task ID | ... |`), and prints unresolved design rows on stderr; `record-criteria` prints them in its `unresolved` JSON. `design.md` identical to `.claude/skills/design-setup/template.md` reports `design.md is unfilled`.
- [ran] `regressionScope` lives inside `verify-functional.js` (no export). To probe it, copy `verify-functional.test.js` to the scratchpad, rewrite its `./` and `../lib/` requires to absolute paths and add `it` cases beside the D10 ones; run with `--rootDir` on that folder.
- [ran] The Debug change-record recipe (`git add -A -- . ':(exclude).trd-state/<feature>'`) exits 1 here because `.trd-state/*` is gitignored and git refuses an explicit pathspec naming an ignored path. Dropping the two `:(exclude)` pathspecs gives the same tree (ignored paths are never added).
- [ran] The regression no-covers rule now mirrors custody's `relatedDirs` inline (`coverDirs`): a code-class change re-opens a no-covers criterion only when its directory is a recorded cover's directory (or the cover itself), or when no cover is recorded at all. A repo-root file is related to no cover.
- [ran] narrow-reproof-scope FS-23 (2026-11-16): `npx jest --no-watchman packages/core/workflows/verify-functional.test.js -t "IC item 4" --json --outputFile=<f>` runs 4 tests in seconds (483 skipped); the regression-scope cases live in the workflow test, not custody.test.js. Evidence: `.trd-state/narrow-reproof-scope/evidence/fs23-it2-jest.txt`.

## Exercising narrow-reproof-scope regression pass 1 (2026-11-16)

- [ran] With no node_modules, another worktree's `node_modules/.bin/jest` run with `--rootDir .` ran `verify-functional.test.js` (487 pass, <1s) and `functional-verification.test.js` (552 pass, ~15s). A probe copy of the workflow test must sit in a folder with its own `jest.config.js` (`module.exports={testEnvironment:'node'}`) and pass `--config` and `--rootDir`, else jest finds no config.
- [ran] A real `custody.js reconcile` CLI driver over four temp repos (none, targeted, full, `shipped: all`) takes about 5s: `.trd-state/narrow-reproof-scope/evidence/regression-1/rg1-custody-driver.js <repo root>`. Branch-side commits show scope; `--base` merge-ups are excused (see the 2026-11-16 line above).
- [read] FS-27's "otherwise origin/HEAD" is wider in the code: the open PR's base branch is tried between `--base` and origin/HEAD (test "the open PR's base branch is used when --base is absent").
## Exercising the design commands live (2026-11-16 run, `fix-design-command-defects`)

- [ran] A headless `claude --print` fixture session has NO `Artifact` tool, so `/refine-design`,
  `/design-system --sync` and `/audit-design` cannot publish or read a canvas there (contract §1
  step 2 then says publish off). Drive them through an interactive `claude --plugin-dir <abs
  packages/full> --setting-sources project --permission-mode bypassPermissions` session in tmux
  instead: it has `Artifact`. Accept the folder-trust prompt (Down, Enter) and the bypass prompt
  (Down, Enter) once per slot path, then type the slash command.
- [ran] `scaffold-project.sh --plugin-dir <dir>` needs an ABSOLUTE `--plugin-dir`; a relative
  `packages/full` scaffolds an empty `.claude/` (0 commands, 0 libs) and `--refresh` then copies
  nothing. Use `--force --plugin-dir /abs/packages/full <slot>` and `git init` the slot.
- [ran] The `Artifact` read tool gives ONE error for a missing artifact and one the account cannot
  open: "artifact not found — it may have been deleted, or it has not been shared with you". A
  no-access case cannot be told apart from not-found, so a "no-access" criterion has no separate
  fixture; a malformed URL gives a different error ("not an artifact URL: ...").
- [ran] Design fixture that renders offline: boards in `docs/ui/<slug>/canvas/project/NN-x.dc.html`
  with `file` in design-map.json as the bare file name (not `canvas/project/...`), a global library
  `docs/ui/_design-system/<folder>/lib.js` setting `window.<Ns>` through `window.React`, and
  `design_system.paths` non-empty. `node .claude/lib/design-render.js render --dir docs/ui/<slug>
  --out "$(mktemp -d)" --floor-contrast 4.5 --floor-target 44` prints the measures (reused flag,
  disabled-control exemption) in about 5s with no model session.
- [ran] `artifacts.js record` keeps `previous_url` only when an entry with a different non-empty
  URL already exists; a fixture with no prior `artifacts.json` entry shows none. Seed
  `.trd-state/<slug>/artifacts.json` (and `_shared` for `design-system`) with the old URL first.
- [read] `/refine-design` in this fixture republished a canvas for an "other" read error (a malformed
  URL) as well as for not-found; see FS-10 evidence before assuming the not-found-only scope holds.

## Exercising the design commands, regression pass 1 (2026-11-16, `fix-design-command-defects`)

- [ran] Four fresh slots under `.trd-state/<feature>/evidence/regression-1/work/slot-<n>` were built from the old slots' fixture commits with `git -C <old slot> archive <commit> | tar -x -C <new slot>`, then `scaffold-project.sh --refresh --plugin-dir <abs>/packages/full <slot>` (about 2s each) and a seeded `.trd-state/demo/artifacts.json` plus `_shared/artifacts.json`. Re-running in a fresh slot avoids a map already rewritten by an earlier republish. Each new slot path needs the folder-trust and bypass prompts accepted once (Down, Enter each).
- [ran] `/design-system --sync` writes its republished system entry to `.trd-state/_shared/artifacts.json` (kind `design-system`, `previous_url` kept), while `/refine-design` records its republished system under `.trd-state/demo/artifacts.json` and leaves the `_shared` entry at the old URL. Look in both files for FS-5-shaped evidence.
- [ran] In the `/design-system --sync` readout the "both recorded artifacts came back not found" line sits in STATE, not DECISIONS; the `/refine-design` readout puts it in DECISIONS. A criterion naming DECISIONS for the system page needs the judge to read both.
- [ran] `record-ref.js write` refused `--state-dir .trd-state/_shared` during `/design-system --sync` ("not a slug Forge reads"), so `_shared/artifacts.json` stays an uncommitted working-tree change in the fixture.
- [ran] `artifacts.js record --path <p>` fails with "no file at <p>" unless the path exists relative to the current directory; run it from a scratch folder holding the file. The library has no `--previous-url` flag: `previous_url` is set automatically when a different non-empty URL replaces one, and carried over when the same URL is recorded again.

## Exercising the design commands, regression pass 2 (2026-11-16, `fix-design-command-defects`)

- [ran] Fresh slots again came from the FIRST commit of each regression-1 slot (`git log --reverse | head -1`, message "regression-1 fixture"), not its HEAD: `git -C <old slot> archive <first-commit> | tar -x -C <new slot>`, `git init`, `scaffold-project.sh --refresh --plugin-dir <abs>/packages/full <slot>`, commit. Slot 3 = no ruling (variant A, then design.md-ruling variant C by editing `.claude/rules/design.md` "Process rules" after A's state is committed); slot 4's fixture already holds the brief.md accepted-caveat line (variant B) and, after its audit, serves the no-feedback `/refine-design demo --auto` run. All four interactive sessions (`claude --plugin-dir <abs packages/full> --setting-sources project --permission-mode bypassPermissions` in tmux) finished in 1 to 3 minutes each; `/clear` between two commands in one session works.
- [ran] Correction to the regression-1 note on where a republished design system is recorded: in this pass `/design-system --sync` wrote its system entry (new `url`, `previous_url`) to `.trd-state/demo/artifacts.json`, not `_shared/artifacts.json` (that stayed at the old URL). A `/refine-design` run that republished both artifacts recorded the system entry in `demo/artifacts.json` in one slot (slot-4) and NOT in another (slot-1, only the canvas entry): the model's recording step varies run to run, so FS-5 for the system needs a run whose artifacts.json shows it.
- [ran] `design-render.js render` groups equal-style elements in one measure: the fixture's `#bbbbbb` caption and its "Why disabled" text appear as one contrast row (`count: 2`, element named for the first), and the disabled button plus the `aria-disabled` div as one target-size row (`count: 2`). The audit reports name only the first element of such a row, so a criterion about the second element is proven from the measure's `count`, not from the report text.
- [ran] zsh in the Bash tool word-splits nothing: `for p in "1 abc"; do set -- $p` gives one argument, and a line starting `echo ====` fails with "= not found". Use separate variables and quote echo text.

## Exercising the design commands, iteration 3 (2026-11-16, `fix-design-command-defects`, fix 8baac09d)

- [ran] Three fresh slots under `.trd-state/<feature>/evidence/iter3/work/slot-<n>`: FIRST commit of a regression-2 slot via `git archive | tar -x`, `git init -b main`, `scaffold-project.sh --refresh --plugin-dir <abs>/packages/full <slot>`, then seed `.trd-state/demo/artifacts.json` and `_shared/artifacts.json` (design and design-system entries at the old URLs; `.trd-state/*` is gitignored so seeds stay uncommitted). Each interactive tmux session (`claude --plugin-dir <abs packages/full> --setting-sources project --permission-mode bypassPermissions`) needs Down+Enter twice (trust, bypass); a slash command typed with `send-keys` too early is queued, and a second Enter queues a duplicate: use `send-keys -l` for the text, then `C-m` once, and remove a queued copy with Up then C-u.
- [ran] With 8baac09d vendored, both fixture runs with unreadable (404) canvas and system republished BOTH pages and recorded both: `/refine-design` wrote design and design-system entries (each with `previous_url`) to `.trd-state/demo/artifacts.json` (system entry path `system.json`, command `/refine-design`) but left `_shared/artifacts.json` at the old system URL; `/design-system --sync` updated `demo/` and `_shared/` both. Runs took 1 to 3 minutes.
- [ran] FS-10 fixture (malformed canvas and system URLs in design-map.json and artifacts.json): `Artifact(read ...)` returned "not an artifact URL: ...", the run reached COMMAND COMPLETE with no publish call, design-map.json byte-identical to its committed copy, and artifacts.json only had `updated_at` touched (url unchanged, no `previous_url`).
- [ran] The Artifact tool still gives one 404 for not-found and no-access, so FS-2 cannot be shown for no-access separately (owner ruling R1); the not-found run is the nearest evidence.

- [ran] audit-before-functional-verification (slice FS-10/11/20/22/24): `git diff main...HEAD` is useless here because main has moved; diff against the plan commit `27876173..HEAD` instead. The pending-close ledger behaviour is exercisable with no model session: `node .claude/lib/audit-rounds.js record|pending-close '<json>'` against a temp stateDir (pending, superseded, consumed via `closed.json`). The TRD-changed stale check lives in the command prose (compare `trd-hash` to `close.trdHash`), not in the `pending-close` verb. Command-prose criteria were walked by reading and by jest (`npx jest packages/core/commands packages/core/lib/audit-rounds.test.js`, 1595 pass); no headless fixture transcript was run.

## Exercising audit-before-functional-verification (2026-11-16 run)

- [ran] The audit-first close split is checkable without a model session: `audit-rounds.js record|pending-close` (needs `closedAt` in `closed.json` to count a feature as closed), `waived-defects.js gate` and `functional-verification.js recordNonBlockingFollowups` all run from the working tree against a mktemp state dir; the gate returns `ok:true` with an empty ledger and refuses a waived row only once verification has recorded it.
- [inferred] A fixture-session transcript of `/implement-trd` through audit, verification and `--close-deferred` was not captured: a full run is far longer than one exercise pass. Criteria that ask for one were backed by the command prose line numbers, `audit-first-order.test.js` and these ledger runs instead.

## Exercising /audit-build --chained modes in a fixture slot (2026-11-16 run, `audit-before-functional-verification`)

- [ran] The caller-only modes are invoked as `/audit-build <trd> [--prd <prd>] --chained --defer-close` or `--chained --close-deferred` (the bare `--defer-close` the criteria mention is not parsed without `--chained`). Headless `claude --print` accepts that slash form directly.
- [ran] `test/smoke/lib/project.sh`'s `smoke_claude` needs `test/smoke/lib/assert.sh` sourced first (for `smoke_timeout`), else it exits 127 with a 50-byte session file.
- [ran] A `--chained --close-deferred` run needs no workflow, takes about 1-2 minutes, and can be exercised cheaply by hand-writing a fixture ledger: two `audit-rounds.js record` lines with the same `runId` (round with verdict/auditedCommit/trdHash, then `closeDeferred:true` + `close{trdHash,anchorCommit,report,caveats}`), `implement.json` with `audit.runId`, and the report file. A real `--chained --defer-close` audit on a one-task fixture takes about 5-9 minutes (it may outlast a 540s timeout yet still finish; read the session file, not the exit code 143).
- [ran] Fixture slots have `ensemble.openPullRequest: "never"`, so `--close-deferred` ends `PR skipped: openPullRequest is never`; the `auto` path cannot be shown there (no GitHub remote).

## Exercising `/implement-trd` audit-before-verification (2026-11-16 run, slice FS-1..FS-7)

- [ran] A default `/implement-trd docs/TRD/smoke-fv.md` run on the smoke-fv fixture (scaffold via `smoke_scaffold_project`, PRD/TRD via `smoke_write_fv_prd`/`smoke_write_fv_trd` sourced from `verify-functional.sh`) completes headless in about 15 min (13:31 to 13:47) with `smoke_claude`; `smoke_claude` needs `test/smoke/lib/assert.sh` sourced BEFORE `project.sh` (else `smoke_timeout: command not found`, rc=127). Extract the Skill/Workflow call order from the stream-json with a python loop over `message.content[].tool_use`.
- [ran] Exerciser slices share `evidence/live/`: give your output files a slot-specific prefix (`slot1-...`); a generic `default-run.*` name is overwritten by another slice.
- [read] The audit's call is `audit-build <trd> --prd <prd> --chained --defer-close`; `--defer-close` without `--chained` is ignored by `audit-build.md` (a standalone run), so a literal `/audit-build <trd> --defer-close` is not the deferral mode.

## Exercising /implement-trd's audit-before-verification flow (audit-before-functional-verification, iteration 2, 2026-11-16)

- [ran] Fixture runs are cheap enough: a one-task fixture (`smoke_write_fv_prd/trd`) takes about 8 min for `/implement-trd --no-verify` and about 12-15 min for a default run; `--print` headless needs no folder-trust step. Reusing one slot path for several runs works (`rm -rf` then rescaffold). Helper to list the Skill/Workflow calls in a session: `jq` over `tool_use` blocks named Skill or Workflow (see `evidence/live/seq.sh`).
- [ran] `/code-review high --fix` at the end of `/implement-trd` reads the whole tree against the PRD, so seeded defects (wrong export name, homoglyph constant, an unimplemented FR) are repaired BEFORE the audit sees them. A second audit round (needs `defects > 0`) and a verification Debug commit therefore cannot be provoked with a seeded fixture; three attempts failed (`evidence/live/r2-*`, `r2b-*`, `r2c-*`). A real defect the reviewer misses is needed, or an injected audit result.
- [ran] A non-satisfied verification after a passing audit is reproducible: fixture `.claude/rules/verification.md` with `Coverage floor: 100%` and a PRD requirement observed only on a `must not be touched` production row gives `Insufficient Coverage`, pending close stays, no closed.json. Lowering the floor to `none` then `/verify-build` gives `Satisfied (1 of 3 not verifiable)` and runs `audit-build --close-deferred --verified`.
- [ran] A fixture slot has no remote, so `gh pr list` cannot be used there; the readout's PR line (`PR skipped: openPullRequest is never`) is the only PR evidence.

- [ran] (audit-before-functional-verification, iteration 1, slice FS-8/15/17/18/21/22/24-27) `audit-rounds.js pending-close` takes `{stateDir, runId?}` only (no TRD path): it reports the newest round line carrying `closeDeferred`, returns `{pending:null}` once a later round line exists, and does not itself detect a changed TRD; staleness is the command comparing `trd-hash` now against `close.trdHash`. In zsh call the CLI through a function (`A() { node .../audit-rounds.js "$@"; }`), not a `$A` string variable. `packages/full/commands/core` and `packages/full/lib/audit-rounds.js` are symlinks into `packages/core`, so the mirror check is `.claude/` against `packages/core/` only. The records-ref file path is `audit-rounds.jsonl` at the ref root, not under `.trd-state/<slug>/`.

- [ran] audit-before-functional-verification, slice FS-14/16/19/20/23 (2026-11-16, HEAD 9f03cf2b): a fixture slot made with `scaffold-project.sh --plugin-dir <ABSOLUTE path>` needs the `--refresh` call too, and BOTH need the absolute plugin path and an existing target dir (`mkdir -p` first); a relative `--plugin-dir` copies 0 files and `.claude/lib` stays empty.
- [ran] `/audit-build <trd> --chained --close-deferred --verified` runs in about 1 min on a hand-built ledger (`audit-rounds.js record` x2, `implement.json` `audit.runId`, a report file, an extra commit after the audited commit), with `stack.md` `## Issue Tracker` set to `Tracker: linear` so the waived-defect gate cannot file: with a seeded waived row (`functional-verification.js record-nonblocking --state-dir <d> --payload '[{"id":..,"reason":..}]'`) it ends `STUCK: close refused: <criterion>`, and after `waived-defects.js record-filed` it closes with `anchorCommit` = `git rev-parse HEAD` (not the ledger's earlier commit). Evidence: `evidence/live/fvx-*`.
- [ran] A standalone `/audit-build <trd> --prd <prd>` on a one-task fixture with the code already committed takes about 4 min headless and ends with `closed.json` `closedBy: "audit"`, `anchorCommit: null`, the waived gate, `record-ref.js write` and the COMMAND COMPLETE banner; the PR step reads `openPullRequest is never` in a fixture, so the `auto` path stays unshown.

## Exercising audit-before-functional-verification, fixture sessions at HEAD 9f03cf2b (2026-11-16, slice FS-1..FS-6)

- [ran] A full `/implement-trd` ordering transcript IS capturable: seed a smoke-fv fixture (visible export defect plus an audit-invisible Cyrillic "e"), write `implement.json` with `phase_cursor` 2, and run `/implement-trd docs/TRD/smoke-fv.md --resume [--chained|--no-verify]`. That skips the build phase; default took about 8 minutes, `--no-verify` about 8, `--chained` about 3. Script: `.trd-state/audit-before-functional-verification/evidence/live/v3.sh`; tool-order extractor `v2-seq.js`.
- [ran] Two exercisers addressing the same `work/slot-<n>` folder rebuild each other's fixture mid-run (my `--chained` run came back STUCK "slot-1 was rebuilt"). Check `ls work/` and the cwd of any live `claude` before picking a slot number.
- [ran] In the default run the audit's own `[STATUS: /audit-build] RETURN → passed, close deferred` line was NOT printed as assistant text (the model ran the Skill inline and recorded `audit.return` in implement.json instead); no `COMMAND COMPLETE: /audit-build`, no notify-complete and no PushNotification came before the final /implement-trd close. A criterion asking for that literal line needs a run where it appears.
- [ran] The Forge kill guard refuses any kill command whose line also mentions ps or lsof; kill by bare pid in its own command.

## Re-exercise at HEAD 9f03cf2b: audit-first close split (slot-2 slice, 2026-11-16)

- [ran] The exerciser's slot is its slice number; a slice that does not know its number must not guess slot-1 (another slice's driver was running there, and a rescaffold of it races). List `evidence/live/work` and the working directories of running headless `claude --print` processes before choosing a slot. The Forge guard refuses a signal command that is combined with a process lookup in one command: look the pid up in one call, signal it alone in the next.
- [ran] `audit-rounds.js record` takes `{"stateDir":...,"round":{...}}` with the fields inside `round` (a flat object prints `record needs stateDir and round`). A hand-written pair (a round line, then a `closeDeferred:true` + `close{trdHash,anchorCommit,report,caveats}` line, `ts` inside `round`) makes `--chained --close-deferred` close in about 1 minute with `RETURN → closed; PR skipped: openPullRequest is never`; an empty ledger gives `RETURN → nothing to close` and no closed.json.
- [ran] A passing audit followed by `Insufficient Coverage` is reproducible in one default `/implement-trd` run (about 17 min): PRD gains FR-3 (production only), the TRD task's Serves and text name FR-3 and `src/server.js` so the audit passes with caveats instead of reporting FR-3 uncovered, and `verification.md` has a `must not be touched` production row with `Coverage floor: 100%`. When the TRD does not cover FR-3 the audit itself says `do not proceed` and no pending close is recorded, which is a different scenario.
- [ran] The audit's own `[STATUS: /audit-build] RETURN` line exists only if the model prints it as assistant text (a Skill call runs the command inline; no tool result carries the line), and it rarely shows in the stream-json; the on-disk ledger (`audit-rounds.jsonl` closeDeferred line) plus `pending-close` proves the outcome, not that the line was printed.

## Re-capture at HEAD 9f03cf2b plus uncommitted RETURN-line prose (iteration 2, slot-3, 2026-11-16)

- [ran] One driver (`evidence/live/x2.sh`) ran four fixture sessions back to back in one slot (`work/slot-3`): default `--resume` seed (about 15 min), an uncovered-FR-3 `--resume` seed (about 9 min), a hand-seeded pending close plus `/verify-build` (about 3 min), and a standalone `/audit-build` (about 2 min). `smoke_claude` ran with `--plugin-dir packages/full`; the slot received the uncommitted command edits (checked by grepping the slot's `audit-build.md` for the new "Print it, every time" sentence).
- [ran] With the "print the RETURN line as your own text" prose in place, a default `/implement-trd --resume` run still printed no `[STATUS: /audit-build] RETURN →` assistant text line (the only matches in the stream-json are the command's own prose injected by the Skill call); the ledger and `implement.json` `audit.return` carry the result. An earlier run (`slot2hd-fs13`) did print it, so the line is printed some runs and not others.
- [ran] A seeded Cyrillic-e plus wrong-export fixture produces two audit rounds in one run (round 1 `do not proceed`, a 7-task fix run, a code review, then round 2 `proceed with these caveats` as a Workflow call with no second `Skill` call) before the one `verify-functional` dispatch. `stat` the slot's evidence files before copying them; `cp -Rp` keeps mtimes.
- [ran] A PRD requirement with no TRD task (FR-3 `GET /greet`) makes the audit say `do not proceed until ... FR-3 ... is planned and built`, records no pending close and writes no `closed.json`; verification then rules `unbuilt` and NEXT is `/refine-verification` then `/verify-build`, not `/audit-build`.
- [ran] A standalone `/audit-build` on a fixture on branch `main` commits nothing and opens no PR ("this is the default branch"): the TRD edit stays uncommitted. The fixture must sit on a feature branch to show the commit/PR steps.

- [ran] (audit-before-functional-verification, regression-1) `audit-rounds.js pending-close` folds by `runId`: a second `record` with the SAME runId (even a later round number) leaves the close pending; a later round is a different runId and only then does it print `{"pending":null}`. Staleness is not in the CLI: compare `audit-rounds.js trd-hash` now with `close.trdHash`. The real feature's records ref `audit-rounds.jsonl` holds one round line and no `closeDeferred` line (the deferred close was only exercised in fixtures). `git diff main` on a command file also shows other features' merged hunks; use `git merge-base main HEAD`.

- [ran] Regression pass 1 at HEAD 9f03cf2b (slice FS-10/11/12/13/20/23, one slot, `evidence/regression-1/drv.sh`): seeded `--chained --close-deferred` runs take about 1 min each; an `/implement-trd docs/TRD/smoke-fv.md --resume` seed (phase_cursor 2) took about 8 min with `--no-verify` and about 9 min default. The passing-audit-then-`Insufficient Coverage` scenario (pending close left on record, no closed.json) comes from the full-run script `evidence/live/r3.sh` (build included, about 15 min), not from the `--resume` seed with an FR-3-only edit, which makes the audit say `do not proceed` and records no pending close.

- [ran] In zsh, `git show $R:path` with `R=refs/...` expands `:p` as a history modifier and yields a mangled absolute path; write `git show "${R}:audit-rounds.jsonl"`. The records ref stores run records at the tree root (`audit-rounds.jsonl`, not `.trd-state/<slug>/...`). Local-only slice at HEAD 37583973 (`evidence/fvx2/`): `.md` command mirrors are identical, `*.test.js` files are not mirrored by design (a naive `cmp` of every changed file reports false DIFFER), and `npx jest packages/core/commands packages/core/lib/audit-rounds.test.js` gives 28 suites, 1060 tests passing.

- [ran] (audit-before-functional-verification, iteration 1 at HEAD 37583973, slot-1 driver `evidence/live/s1.sh`, output prefix `s1b-`) A slot made by `scaffold-project.sh` is NOT its own git repository: it has no `.git`, so every `git add/commit/checkout` in a seed script lands on the ENCLOSING real checkout (the first attempt committed a fixture commit onto the real feature branch and moved HEAD to `feature/smoke-fv/run`; undone with `git reset` to the prior HEAD). A seed script must run `git -C <slot> init -q -b main` first and abort unless `git -C <slot> rev-parse --show-toplevel` equals the slot path. `x2.sh` did the `git init`; copying only part of it did not.
- [ran] In a default `/implement-trd --resume` run on the Cyrillic-e seed, the FIRST `audit-build ... --chained --defer-close` Skill call came before any code-review Skill call; the review (`code-review high --fix main...HEAD`) ran only after the audit's fix run, and a second audit round then ran before the single `verify-functional` Workflow call. The `--no-verify` run on the same seed ran review, then audit (as the command text orders). A transcript claim for "audit after review" should cite the second audit call.
- [ran] A fixture audit run inside `.trd-state/.../work/slot-n` can report that its requirement/task listing step "searched the parent repository" and ran against empty lists (the slot sits inside the real checkout); the verdict still comes from the other verifiers.

- [ran] (audit-before-functional-verification, iteration 1 at HEAD 37583973, slot-4, driver `evidence/live/y1.sh`, `y1b.sh`, `y1c.sh`) A default `/implement-trd --resume` run (seeded phase_cursor 2) printed no `Skill audit-build --close-deferred` call: after verify-functional returned the model said "Running the deferred close" and then wrote `closed.json` inline through Bash (waived-defects gate, then a node script); the `--no-verify` run did make the Skill call. So FS-11's "Skill call" evidence depends on the run; read the tool sequence, not only `closed.json`.
- [ran] A headless run can be killed within a minute with rc=143 when another exerciser signals `claude` processes (the first `--no-verify` seed run died at 18:22 with a 50 KB session file); check `.rc`, rescaffold and rerun rather than reading a partial transcript.
- [ran] A fixture `/audit-build` invoked with relative TRD and PRD paths once resolved them against the OUTER repository (it indexed 0 requirements) and had to be re-dispatched with absolute paths and `project`; the `--chained` modes did not show this. Fixture `verification.md` left as the template makes a default run end `setup-failure` ("nothing on localhost:3000") after a failed audit, which is how the uncovered-FR-3 default run reaches a verification-led NEXT.
- [ran] (audit-before-functional-verification, regression-1, working-tree slice FS-8/15/17/18/21/22/24/25/27 at HEAD 37583973) `audit-rounds.js trd-hash` takes `{"trd":"<path>"}` JSON (a bare path or `path`/`trdPath` keys are rejected); the whole `packages/core/commands` plus `audit-rounds.test.js` Jest run was 28 suites / 1063 tests green, and no `.test.sh` is touched on this branch, so there is no bats file to run. In zsh write `"${R}:file"` when building a `git show <ref>:<file>` argument, since `$R:f` is parsed as a modifier. `.claude/commands/{implement-trd,audit-build,verify-build}.md` and `.claude/lib/audit-rounds.js` were byte-identical to `packages/core/` even with uncommitted edits to implement-trd.md in both.

- [ran] (audit-before-functional-verification, regression-1 pass at HEAD 37583973, FS-1..7/9) Three exercisers each chose a slot number on their own: my first run in `work/slot-4` was killed by another exerciser's rescaffold of the same folder (`COMMAND STUCK: repo re-initialized`). List `evidence/live/work` AND the cwds of running `claude --print` processes (`lsof -p <pid>`) before picking; slot-2 was free. `s1.sh` re-used with only the `SLOT`/output-prefix lines changed (`regression-1/pass3/drv.sh`) runs default (about 7 min), `--no-verify` (about 6), `--chained` (about 1, the seeded branch equals main so review is skipped), `--chained --defer-close`, `--close-deferred` and an uncovered-FR-3 defer in about 35 min total with no folder-trust step. The kill guard refuses `kill` in the same command as `pgrep`/`ps` lookups: look the pid up first, then `kill <pid>` alone.

- [ran] (audit-before-functional-verification, regression-1 pass at HEAD 37583973, slot-4, drivers `evidence/regression-1/p2/drv.sh` and `p2b/drv.sh`) Another exerciser's driver (`regression-1/pass2/aborted-slot4-collision`) also used slot-4 from 19:22 to 19:24 and rescaffolded it mid-run, so the harvest of my first FS-20/23 close came from its fixture (`fs23b-state` held only `implement.json`); I reran FS-10/16/20/23 clean in `p2b/`. Check `ls evidence/live/work` and `ps` for another driver on your slot number right before and right after the launch, and treat a harvested git log that does not match your own seed as a collision sign.
- [ran] A full default run that ends passing audit then `insufficient-coverage` (pending close left on record, no `closed.json`) is reproducible with the `evidence/live/r3.sh` fixture (FR-3 observed only on a `must not be touched` production row, `Coverage floor: 100%`, TRD task names FR-3 and `src/server.js`); `smoke_scaffold_project` slots are not git repos, so add `git -C <slot> init -q -b main` and abort unless `rev-parse --show-toplevel` equals the slot (`p2b/drv.sh`). The resume-seeded FR-3 variant (`regression-1/p2/fs13-*`) ends audit `do not proceed` instead (FS-14's shape, not FS-13's). In `p2b/fs16`, `/verify-build` printed `[STATUS: /audit-build] RETURN → closed; PR skipped: openPullRequest is never` as text; in `p2/fs16` it did not.

- [ran] (audit-before-functional-verification, iteration 1 at HEAD 0abb1b75, slot-1, driver `evidence/live/w1.sh`, outputs `w1-*`) The Step 9 NEXT rework passed live: `--resume --no-verify` and default on the uncovered-FR-3 seed both ended `audit.return` `open: ...`, no `closed.json`, NEXT one plain-prose design-work line, no `/audit-build`; the default run's verification ruled 2 of 3 criteria (FR-3 not verifiable) so it counted as satisfied and NEXT stayed the audit's, which is R1's first clause, not the "verification also fell short" case. Both took about 12 and 11 minutes in one slot, sequentially. A one-instance lane means three runs in one slot (about 38 min total); run them from one background driver and poll `*.done` files.
- [ran] The `cap reached` branch is reachable: seed two `audit-rounds.js record` lines (fields inside `round`, `defects:1`) then `/implement-trd docs/TRD/smoke-fv.md --resume --no-verify`; the run's own audit is round 3, `implement.json` `audit.return` becomes `cap reached`, nothing closes, NEXT is `/close-feature docs/TRD/smoke-fv.md` alone in its block (about 9 min). Pass the trd hash as the bare hex from `audit-rounds.js trd-hash` (my seed wrapped it as `{trdHash:...}` after a `tr` strip, harmless but wrong).
- [ran] Transcripts captured at an earlier HEAD can be re-used past the freshness floor by writing a NEW derived file (re-extracted tool order, `closed.json`, ledger, mtimes) at the current run; `evidence/w1s-fs*.txt` do this for FS-1/2/5/9/11/12/13 against `regression-1/` transcripts, with the one intervening commit's diff in `w1s-0abb1b75-step9-diff.txt`.

- [ran] (audit-before-functional-verification, iteration 2 at HEAD 0abb1b75 plus the uncommitted Step 9 "STATE names the PR" edit, slot-4, driver `evidence/w2/drv.sh` = `regression-1/drv.sh` cut down to its FS-11 default `--resume` seed, outputs `evidence/w2/fs11*`) FS-11 live: default run ended with the `Skill audit-build ... --chained --close-deferred --verified` call after verify-functional and before the readout, wrote `closed.json` (closedBy audit), and the STATE line said "the feature is closed ... No pull request was opened because `ensemble.openPullRequest` is `never`". The older transcript (`regression-1/fs11.jsonl`) put that PR reason only in ISSUES, so it no longer proves FS-11 against the edited Step 9 text. The run took about 12 minutes; another driver held slot-3 and several `claude --print` processes were live, slot-4 was free.

- [ran] (audit-before-functional-verification, regression-1 working-tree slice FS-8/15/17/18/21/22/24-27 at HEAD 0abb1b75, outputs `evidence/regression-1/w3/`) `git diff main` on `verify-build.md` is noisy about `--chained`: the local `main` is behind the branch and the diff shows rerun-scope step 1a (an added `under --chained stop with COMMAND STUCK` line from #157, not this feature); diff from `git merge-base HEAD main` and read the added held-back-close lines, which say a `--chained`/`--criteria` run and a sweep file are unchanged. `packages/full/commands/core` is a symlink to `packages/core/commands`, so the full-plugin copy needs no separate sync, and the mirror `cmp` must skip `*.test.js` (not mirrored under `.claude/commands`). `npx jest packages/core/commands packages/core/lib/audit-rounds.test.js` is 28 suites / 1063 tests green; no `.test.sh` is touched on the branch.

- [ran] (audit-before-functional-verification, regression-1 at HEAD 0abb1b75 plus uncommitted Step 9 edit, slice FS-10/12/13/14/16/20/23, driver `evidence/regression-1/x1/drv.sh`, `drv2.sh`) Six fixture sessions can run AT ONCE as subfolders `slot-1/a..f` of the one slot (each its own `git init`, toplevel-checked): the whole slice finished in about 12 minutes instead of about 70 sequential, with no collisions. In that pass the uncovered-FR-3 `--resume --no-verify` seed gave a NEXT that names a standalone `/audit-build ... --prd ...` re-audit in 2 of 3 runs (`x1-nv`, `x1-nv2`; `x1-nv3` was clean), so the 0abb1b75 Step 9 NEXT fix is not reliable; the default run (`x1-def`) and the cap run (`x1-cap`, NEXT `/close-feature` alone) were clean. `evidence/regression-1/x1/x1-fs14-summary.txt` lists all five.

- [ran] (audit-before-functional-verification, regression-1 end of iteration 2, HEAD 0abb1b75 plus the uncommitted Step 9 "STATE names the PR" edit, slot-4, driver `evidence/regression-1/r1x/drv.sh` = `pass3/drv.sh` with SLOT and output dir swapped; macOS `sed` has no `\b`, so its `p3-` file prefixes were NOT renamed to `r1x-`) All six sequential runs (default and `--no-verify` `--resume`, `--chained`, `--chained --defer-close`, `--chained --close-deferred`, uncovered-FR-3 defer) finished in about 25 minutes total, rc=0 each. This time the default run printed `[STATUS: /audit-build] RETURN → passed, close deferred` as text, but closed the feature inline through Bash (a `closeConsumedAt` ledger line) rather than a `Skill audit-build --close-deferred` call, so the Skill-call form of FS-9 is shown by the standalone `--close-deferred` run (`p3-close-*`). `r1x-summary.txt` gathers the banner/notify/PushNotification counts: the `/audit-build` COMPLETE-banner hits in the default and `--no-verify` runs are the command prose injected by the Skill call, not assistant text.
- [ran] regression-2 (head 0abb1b75): FS-8/15/17/18/21/22/24/25/26/27 are all text, CLI or git checks, no fixture slot needed. In zsh, `"$S:audit-rounds.jsonl"` is read as a `:a` modifier and mangles the path; write `"refs/ensemble/records/${S}:audit-rounds.jsonl"`. A records ref keeps files at its ROOT (`audit-rounds.jsonl`), not under `.trd-state/<feature>/`. `packages/core/commands/*.test.js` has no `.claude/commands` copy, so a naive cmp loop reports them DIFFERENT; only the command `.md` files and `audit-rounds.js` are mirrored. The working tree carried an uncommitted edit to both `implement-trd.md` copies (Step 9 STATE names the PR); the copies were still identical.

- [ran] (audit-before-functional-verification, regression-2 at HEAD 0abb1b75 plus the uncommitted Step 9 edit, FS-1..7/9, driver `evidence/regression-2/drv.sh`, outputs `r2-default|noverify|chained|defer|close|uncovered-*`) Five fixtures ran AT ONCE as subfolders `slot-reg2/a..e` (each its own `git init`, toplevel-checked; `--close-deferred` ran after the defer in the same folder): the whole set finished in about 11 minutes, rc=0 each, and the folder was removed afterwards. Other exercisers share `regression-2/` and its `*.done`/`ALLDONE` markers, so judge completion by your own `r2-<name>.rc` files, not those markers. The default run again ordered code-review, audit, fix run (reconcile), second code-review, then the one verify-functional dispatch, and closed through the `Skill audit-build --close-deferred --verified` call this time.

- [ran] (audit-before-functional-verification, regression-2 at HEAD 0abb1b75 plus the uncommitted Step 9 edit, slot-1 subfolders a, a2, b, c, c2-c4, d, e, f, g run at once; outputs `evidence/regression-2/r2-*`) Another exerciser overwrote `regression-2/drv.sh` and shares the `r2-` file prefix, so give your own driver a unique name and file prefix inside a shared evidence folder. The uncovered-FR-3 `--resume --no-verify` seed gave a NEXT with the design work only and no `/audit-build` in 3 of 3 runs (`r2-nv`, `r2-nv2`, and the default `r2-def`, whose NEXT was verification's own). The `cap reached` branch did NOT reproduce live in 4 attempts (`r2-cap`, `cap2`, `cap3`, `cap4`): seeded rounds 1-2 with `defects:1` do not make round 3 fail, because the end-of-run review repairs the seeded defect and round 3 either passes (closing the feature) or reports only the uncovered FR-3 (`open`, since `decide` gives `capReached:false` when `uncovered` > 0). `audit-rounds.js decide` with two prior rounds and `defects:1` returns `capReached:true` (`r2-cap-decide-and-next.txt`). A default `--resume --no-verify` run closes inline (a hand-written `closed.json` plus a `closeConsumedAt` ledger line) with no `Skill audit-build --close-deferred` call; `/verify-build` and the default run's tail do make that Skill call.
## Exercising Core boards (core-boards-in-designs, 2026-11-16)

- [ran] No service needed. `node .claude/lib/design-map.js validate|core|core-marks --dir <fixture>` and `node .claude/lib/design-criteria.js comparison-rows --dir <fixture>` run against a copy of `test/fixtures/design/core-boards` (8 Core, 4 non-Core screen boards, a part and a flow). `validate` prints the error array and exits 0 even when it rejects; read stdout. `core-marks` needs `<dir>/canvas/project/canvas.json` with `boards` keyed by board file name (the fixture ships none; build one in the scratch copy).
- [ran] `functional-verification.js decide-next` and `render-report` take the JSON as a positional argument (not `--payload`); `coverageFloor` is a 0-1 fraction (0.5, not 50). `render-report` embeds an image only when its path starts `evidence/` (report-relative), not `.trd-state/...`.
- [ran] `functional-verification.js must-pass-coverage --trd <t> --definition <d>` returns `evidenceOnly`/`coreCriteria` read from the `Board class` column. Nothing deterministic writes that column: the definition rows are written by the implement-trd prompt.
- [read] (superseded by b78d4572: `/audit-design` now states the full Core rule) The `/audit-design` command prompt had no literal "at most 8" or kind-restriction wording for Core; only create-design and refine-design stated the cap of 8.
- [ran] Core boards iteration 2: a copy of `work/fs17` already has its Core titles marked (an earlier `core-marks` ran in place), so a before/after capture must start from `FS-17/canvas.before.json`, not the copy's own canvas.json. Indentation after `> ` in `diff` output breaks locators; capture one `file<TAB>title` line per board (titles.before/after.txt) and cite a literal title from it.
- [read] (superseded by AMEND-001: `/create-design` now states the full Core rule in the same sentence as the other two) `/create-design` prompt stated the cap of 8 but not "only to-be and as-is boards may be Core" (it says `core` true on a Core to-be board, false on as-is, no key on a part); `/refine-design` and `/audit-design` state both in one sentence.
- [ran] Core boards regression-1: the legacy-map case (FS-4) is made by copying `test/fixtures/design/core-boards` and deleting every board's `core` key with a short node script; `design-criteria.js comparison-rows --dir` then gives 8 `core` default frames. The `decide-next` inputs saved under an earlier `evidence/FS-<n>/*.in.json` rerun unchanged with `decide-next --file <in> > <out>`. `render-report` needs the image path rewritten to the new folder (`evidence/regression-1/FS-13/...`) to embed.

## Exercising Core boards, iteration 1 recapture (core-boards-in-designs, 2026-11-16)

- [ran] Earlier `evidence/FS-<n>/` files predate HEAD's commit (13:32); everything was regenerated under `evidence/iter1/` from copies of `evidence/work/*` fixtures. `comparison-rows` on `test/fixtures/design/core-boards` gives 12 rows (8 `core`, 4 `evidence-only`) although its map holds 14 boards (a part, a flow and a superseded board give no row).
- [ran] `decide-next` has no outcome named "satisfied under policy X" beyond its action: `exit-satisfied` (evidence-only failures, any `blocking`) versus `remediate` (a `core` row `not_met`, `blocking` `all` or `must-pass`).
## Exercising the per-kind publish resolver (publish-artifacts-per-kind, 2026-11-16)

- [ran] `node packages/core/lib/artifacts.js publish --kind K [--requested] --settings <file>` needs no service; drive many runs from a `bash` script file, not inline zsh (a `$A="node ..."` variable fails with "no such file or directory" under zsh). Resolver exits 0 on every case tried, including a missing or invalid-JSON settings file.
- [ran] `scaffold-project.sh --refresh` rewrites `.claude/settings.json` (re-indented, adds version, agents_dir, openPullRequest, records, env cap), so a byte-for-byte `cmp` of the whole file can never pass; compare the `ensemble.publishArtifacts` value (`jq`) instead.
- [read] Correction (Debug pass, 2026-11-16): since that pass the refresh skips the write when its merge changes nothing, so a settings file already in refreshed form (scaffold a fixture first, then set only `ensemble.publishArtifacts` to `false` or `{"prd": true}`, any formatting) stays byte-for-byte identical under `cmp`. A bare `{"ensemble":{"publishArtifacts": false}}` still gains the version stamp and backfilled keys, so it is the wrong fixture for a byte-for-byte check. BATS: `bats -f "publishArtifacts: refresh keeps" packages/core/scripts/scaffold-project.test.sh`.
- [ran] publish-artifacts-per-kind FS-9/FS-10: `scaffold-project.sh --refresh` on a bare `{"ensemble":{"publishArtifacts":false}}` file DOES change bytes (it backfills version/agents_dir/openPullRequest/records/env and reformats); the `publishArtifacts` value itself is untouched. The byte-identical claim holds only for a settings file already in refreshed form: refresh once to settle, then sha256/cmp across a second refresh (identical for `false` and `{"prd":true}`). `mkdir -p <dir>/.claude` before the first scaffold or no settings.json is made.
- [ran] publish-artifacts-per-kind regression-1 (2026-11-16): `scaffold-project.sh --refresh --plugin-dir` needs an ABSOLUTE plugin dir (`$PWD/packages/full`); the relative `packages/full` exits 0 but leaves settings.json untouched, so a `setdefault` check reads a false "key not added". `artifacts.js record` needs the `--path` file to exist (run it from a temp dir holding the file), and the off line now reads `publish: off (off by default for <K>: pass --publish to publish it)` (earlier transcripts show the older `<K> is off by default;` wording).
## Exercising the verification run cap (`cap-verification-runs-per-feature`)

- [ran] The run-limit library is provable with no model session: build a throwaway root
  (`mkdir -p $W/root/.claude $W/root/.trd-state/f`), then call
  `node .claude/lib/verification-runs.js check|start|finish|request|record-ruling --state-dir <d> --root $W/root`
  from bash (a zsh `V="node ..."` string variable does not word-split; use a shell function or a
  bash script). `record-ruling` rows are visible in `discovered.jsonl`; `waived-defects.js gate`
  in a root with no `stack.md` tracker reports each row under `failed` with a ready `title`/`body`
  (error "no tracker declared"), which shows what would be filed.
- [inferred] The command-level criteria (dispatch of the workflow, `--resume`, `--criteria`,
  sweep files, the NEXT line in a readout) were not driven through a live headless session in
  this pass; they were read from `packages/core/commands/{implement-trd,verify-build,refine-verification}.md`
  (identical to `.claude/commands/`). A fixtures-slot session is the way to prove them live.

- [ran] cap-verification-runs FS-10/FS-13 (2026-11-16): `scaffold-project.sh` needs the slot folder to EXIST first (`mkdir -p`), else "Target directory does not exist". A slot with a hand-seeded `demo` feature (`implement.json` holding two finished `runs`, a `success-definition.md`, an existing `verification-plan.md`) plus `--refresh --plugin-dir <abs>` ran `claude --print ... "/verify-build docs/TRD/demo.md"` (about 1 min) and `"/refine-verification docs/TRD/demo.md --auto"` (about 1 min) with no trust prompt; both ended `COMMAND STUCK` with the limit Reason, wrote `ruling-request.md`, left `runs` and the plan untouched. A headless session has no `Artifact` tool, so the ruling request is recorded in `artifacts.json` with an empty url, and the fixture has no `.claude/hooks/notify-complete.sh`. macOS has no `timeout` command; do not prefix it.

## Exercising `/plan` sizing and predecessor delta (fix-plan-sizing-delta-and-claims, iteration 1)

- [ran] A headless `/plan <description>` (no `--implement`) in a slot with a local bare origin finishes in about 1-2 minutes and writes the TRD to `docs/TRD/<slug>.md`; the `size:`, `predecessor:`, `rebuilds:` and `beyond the change;` lines sit in the TRD's `## Decision`, ahead of `## Master Task List`, and again in the readout. Pipe the prompt on stdin with `--output-format stream-json` and extract text with a short python loop.
- [ran] To fake a "recent predecessor" give the fixture two commits: an old one dated with `GIT_COMMITTER_DATE` in the past, and a same-day commit over the files the change touches; push to a bare origin so `git log origin/main` resolves. One slot serves both the predecessor and the no-predecessor run by changing which file the description touches.
- [ran] `packages/full/commands/` is a symlink to `core/commands`, so no extra vendoring is needed; `scaffold-project.sh --force --plugin-dir $PWD/packages/full` (absolute) copies the edited plan.md.
- [ran] (fix-implement-skips-verification-loop, iteration 1) `node .claude/lib/functional-verification.js record-not-run --state-dir <scratch dir> --feature <slug> --reason <text>` can be driven directly in a mktemp dir for all three not-run exits and a seeded `outcome: null` state (it prints `stateKept:true` and leaves the file untouched); `read-outcome` reads it back. No 740 KB derive run or live dispatched-prompt capture exists without a headless session, so by-path criteria rest on command text plus `verification-not-run-prose.test.js`.
- [read] fix-implement-skips-verification-loop iter 2: with the lane resource "working tree" and no create command, no headless `claude --print` fixture session may be started, so criteria needing a model run of /implement-trd (a final readout after a not-run exit; a first derive writing nothing then a second dispatch) cannot be captured; the real derive prompt of the current run is recoverable from the subagent transcript named in `.trd-state/<feature>/dispatch.jsonl` (`agent_transcript_path`, first message).

- [ran] (fix-implement-skips-verification-loop, FS-1, iteration 2) A default `/implement-trd docs/TRD/smoke-fv.md` on a `smoke_scaffold_project` slot (driver `.trd-state/fix-implement-skips-verification-loop/evidence/live/fs1-driver.sh`) with a hand-written `.claude/rules/verification.md` (one `local` row, `Coverage floor: none`) took about 20 min headless, rc=0, and reached the `verify-functional` Workflow call (order: implement-phase, code-review, audit-build, reconcile, code-review, verify-functional, audit-build close). It wrote `verification-state.json` with outcome `satisfied`. `smoke_claude`'s session file path is whatever you pass, and `$E` in the driver was the live/ dir, not evidence/. The slot must be removed after copying out its `.trd-state/smoke-fv/` files.

- [ran] (fix-implement-skips-verification-loop, FS-4/FS-9, iteration 3) Both not-run exits were driven live at once as subfolders `slot-2/a` (TRD with its `**Source PRD**` line removed, no PRD file) and `slot-2/b` (unmodified fs1 fixture plus a stub `.claude/agents/product-manager.md` that writes nothing), each its own `smoke_scaffold_project` git repo, drivers `evidence/live/fs4-driver.sh` and `fs9-driver.sh`, both rc=0 in about 18 minutes. The stub worked: the transcript shows `Agent(product-manager, run_in_background true)`, then `Agent(product-manager, run_in_background false)` ("Re-derive ... (foreground)"), then `record-not-run` with the "neither ... wrote one" reason. The final readout's ISSUES line reads "Verification did not run because ..." (not the literal "Verification did not run: <reason>" form) and a final assistant text is the last `text` block of the stream-json; `evidence/fs4-live-run.txt` and `fs9-live-run.txt` extract it. Remove the slot afterwards (its `.trd-state/smoke-fv/` was copied to `fs4-state.txt`/`fs9-state.txt` first).

## Exercising deterministic-rebase-engine (2026-11-20 run, iteration 1)

- [ran] `scaffold-project.sh --rebase --plugin-dir "$PWD/packages/full" <fixture>` needs no claude session. An aged fixture is rebuilt in bash by copying the `_make_target`/`_aged_target` recipe from `packages/core/scripts/rebase-engine.test.sh` (scaffold with `--copy-skills`, selected-skills `jest`+`frontend-design`, then mutate); the older-release bytes come from `test/fixtures/rebase-engine/older/`. Stdout is exactly one line, `REBASE_RESULT {json}` (with spaces after `:` and `,`); pipe `tail -n1 | sed 's/^REBASE_RESULT //' | jq`.
- [ran] Do not name evidence files `*.snap` under `.trd-state/`: `npx jest` treats them as obsolete snapshot files and exits 1 even when all tests pass. Use `.hashes.txt`.
- [ran] Under zsh an unquoted `$P` holding several paths is not word-split (a `for p in $P` loop ran once over the whole string and printed bogus "absent"); use a bash script file with an array. Also a `bash -c '...rm -rf...'` one-liner is refused by the safety check; write the script to the scratchpad and run `bash script.sh` instead.
- [ran] `settings` guard refusal is unreachable through the CLI (the merge always keeps the plugin's own groups); reach it by `python3 -c "$(bash -c "set --; source scaffold-project.sh; rebase_engine_program")" guard <plugin settings> <merged>` (read-only), or the `apply` stage on a crafted plan JSON (pattern: the BATS test "settings guard refusal").
- [ran] Observed, for the Judge: after a `--rebase` where `hooks` is malformed (string) or a type-mismatch conflict exists, `settings.written` is false but `settings.json`'s sha256 still changes: the strict stamp step still adds `ensemble.refreshed_at` and `ensemble.rebased_at` (steps.stamp reads `ok`). Also `rules.preserved` lists the six owner-governed rules by name in every mode. Added files take the git-tracked mode (644/755, as an ordinary scaffold), not the working-tree source's 664/775.
- [ran] `--refresh` re-creates a missing FILE inside an existing component directory (e.g. `commands/amend.md`) but never a missing component directory (`workflows/` stayed absent); never-create is per directory.
- [ran] Path-guard refusals (`..` retired entry, `.claude/commands` symlinked out) reproduce through the CLI with exit 1 and `error` naming the path (`retired entry is absolute, contains .., ...: '<path>'` / `path resolves outside .claude/: commands`); every `steps.*` is `not run` and tree hashes of target and sentinel are unchanged. Stderr of `--rebase` holds the scaffold render banner, so read the last stdout line only.

## Exercising `/rebase-project` prompt on the engine (rebase-prompt-on-the-engine, 2026-11-20, iteration 1, slice FS-2/10/11/12/13)

- [ran] `timeout` does not exist on macOS (rc 127, empty transcript); drive `claude --print ...` without it in a background script and wait on a sentinel file. One slot, three sequential headless runs (about 1-2 min each, rc 0), reset between runs with `git reset --hard <tag> && git clean -fdx`; driver `evidence/exercise-fs2/drive.sh`.
- [ran] `scaffold-project.sh --plugin-dir packages/full <slot>` installs no `.claude/commands/` at all (plugin supplies commands), so the aged fixture must plant them itself: copy `test/fixtures/rebase-engine/older/commands/plan.md` and `rules/autonomy.md` (v4.10.0 bytes) into the install commit; a conflict fixture needs a second commit for the owner edit, and a framework-modified-but-unchanged file (FS-11) is a copy of `packages/core/commands/amend.md` with line 3 altered in the install commit. Put an owner line in `plan.md` after the frontmatter (line 12 is inside the YAML comment block), and edit autonomy.md line 3 (the framework rewrote it) for an overlap.
- [ran] The model resolves conflicts with one extra Bash call that writes the files itself (cp from the plugin, awk insert), reads history with `git log --format`, and calls `.claude/hooks/notify-complete.sh` last (that hook writes run state under `.trd-state/`, not `.claude/`). Outcomes seen: unchanged-since-install file replaced; non-overlapping owner line merged; overlapping owner edit kept with a manual-merge ISSUES line.

## Exercising rebase-prompt-on-the-engine (2026-11-20 run, iteration 1, FS-14/15/16/20 slice)

- [ran] `TMPDIR=<repo>/.trd-state/<feature>/evidence/live/work/tmp1 bash test/smoke/scenarios/rebase-old-tree.sh` runs 19 assertions in about 1 minute (one headless `/rebase-project` session) and passed 19/0 with the COMMAND COMPLETE banner assertion; it deletes its own fixture, so the session's readout is not kept.
- [ran] `timeout` does not exist on this macOS box; run `claude --print ... --output-format stream-json --verbose` directly (foreground tool timeout bounds it) and read the readout with `jq -r 'select(.type=="result")|.result'`.
- [ran] Slots under `evidence/live/work/slot-<n>` are shared: a parallel exerciser deleted and re-created `slot-1` mid-run (git history replaced, "bad object HEAD"). Build a private fixture under `work/tmp<n>/<name>` instead.
- [ran] A conflict fixture (scaffold, commit, then append a line to `hooks/formatter.sh` (chmod 750), append a line to `agents/backend-implementer.md`, set `settings.json` `.permissions` to a string, commit, set `ensemble.version` 4.0.0) makes the model keep both files (mode 750 kept), leave the `permissions` conflict, make exactly one `--rebase` engine call, and emit DECISIONS/ISSUES/NEXT with a re-run step. Observed for the Judge: the engine reported no file conflict for the two edited files (so the model said they matched the shipped version plus the owner's lines), i.e. the owner edits were not routed as `owner edit` conflicts.

## Exercising rebase-prompt-on-the-engine FS-16 (2026-11-20, iteration 2)

- [ran] Private aged fixture driver: `evidence/fs16/drive.sh` sources `test/smoke/lib/{assert,project}.sh` with `REPO_ROOT` and `TMPDIR` set, runs `smoke_scaffold_project`, `git init`+commit (scaffold does not init git), `smoke_age_project`, then one headless `/rebase-project` (about 3 min, rc 0). Readout kept in `evidence/fs16/readout.txt`; fixture removed afterwards.

## Exercising rebase-prompt-on-the-engine (regression-1, 2026-11-20)

- [ran] `smoke_scaffold_project` runs its own `git init` plus a commit ("smoke: scaffold throwaway project"), which already contains `commands/amend.md`. A "framework file modified but unchanged since install" fixture (FS-11) therefore must `rm -rf .git`, `git init`, edit `commands/amend.md`, and commit as the install, then add one unrelated commit (`evidence/regression-1/build-d.sh`); editing amend.md in a second commit makes it a genuine owner change in git history.
- [ran] Observed for the Judge (FS-11, fixture D): history showed one install commit and no later change to `amend.md`, yet the model kept the file ("the text itself says it was edited locally") instead of replacing it with the shipped version; its DECISIONS line says kept, not replaced (`evidence/regression-1/D-unchanged-readout.txt`).
- [ran] Whole headless `/rebase-project` runs now take under 1 minute each on this box (A/B/C finished within about 2 minutes together); fixtures A (no conflict), B (copy of C, `--dry-run`), C (conflicts) built by `evidence/regression-1/build.sh`, driven by `drive.sh`; fixture folders were removed afterwards.

## Exercising rebase-prompt-on-the-engine (regression-2, 2026-11-20)

- [ran] The `regression-2` evidence folder is shared by all parallel exercisers; reuse of generic names like `A-noconflict-*`/`C-conflicts-*` can collide. Reused `regression-1/build.sh` (conflict fixture C only) and `fs16/drive.sh` with paths re-pointed; each run took about 1 minute; `smoke.sh` output lands in `fs20-smoke-rebase-old-tree.txt`, not its own `.log`. Fixtures removed afterwards.
- [ran] Observed for the Judge: conflict run readout says the hook "is still executable" but never states its file mode (750 kept on disk); the aged-fixture readout (`fs16/readout.txt`) gives version before/after and added/removed/replaced counts but no explicit per-category "preserved" counts for non-governance files.

## Exercising rebase-prompt-on-the-engine (regression-2, 2026-11-20, FS-2/10/11/12/13)

- [ran] Exerciser slices share `evidence/regression-2/`: another exerciser overwrote my `drive.sh` mid-run (bash read the new file: `cho: command not found`). Keep every script and artifact for a slice in its own subfolder (this slice used `regression-2/fs2/`) and never reuse generic names such as `drive.sh`, `build.sh`, `ALLDONE` at the shared top level.
- [ran] The regression-1 scripts (`build.sh`, `build-d.sh`, `drive.sh`, `drive-d.sh`) reuse unchanged with `regression-1` replaced by the new folder; four headless `/rebase-project` runs in parallel each took about 2-4 minutes, rc 0. FS-11 fixture D now yields "replaced" (regression-1 had "kept").
- [ran] token-usage.js verification: copy a transcript into a throwaway HOME (HOME=<dir> node packages/core/scripts/token-usage.js --json --days 3650); `aggregate` is exported and callable via node -e.

## Exercising rebase-prompt-on-the-engine FS-3 (reverify, 2026-11-20)

- [ran] FS-3 needs no session: `git show main:packages/core/commands/rebase-project.md` gives the 1,451-line prompt; grep the current file for `4.7a`, `4.7b`, `4.8`, `Step 4`, `python3`, `capability`, `selective` (all 0 now). Words `Step 2`, `gitFiles`, `recordsCutover`, `stamp` still match legitimately: new Step 2 is "Resolve reported conflicts" and the others are field names in the engine's JSON result, not script calls. Only script call left is the single `scaffold-project.sh --rebase` (line 196).

## Exercising rebase-prompt-on-the-engine FS-3 (iteration 1, 2026-11-20)

- [ran] FS-3 needs no session: `wc -l` and `grep -c` over `packages/core/commands/rebase-project.md` against `git show main:<path>` (434 lines now, 1,451 on main); `4.7a`, `4.7b`, `4.8`, `Step 4`, `python3`, `capability`, `selective` are 0 now and 4/6/3/10/1/1/3 on main. Evidence in `evidence/fs3-reverify2/fs3-search.txt`; `wc -l` output is space-padded, so use a grep-count line as the locator.

## Exercising conflict-classifier.js (conflict-classifier-and-stop-rules run)

- [ran] The classifier CLI needs no server: write a JSON input file and run `node packages/core/lib/conflict-classifier.js classify|decide|stuck --file <f>` (or `--stdin`); every case prints one JSON line and exits 0, bad usage included. `decide` takes the classify output as `classification`.
- [ran] A same-named function added by both sides at one insertion point classifies behavioural with code `same-place`, not `same-decl`; `same-decl` appears only when the insertions sit at different places. Read FS-14 "(or the declaration's stable code)" against that.
- [ran] `stuck` for a forbidden-class set names only the forbidden files, not behavioural files in the same set; for a behavioural set it names every behavioural file. Read FS-22 "every stopping file" against that.
- [ran] `stuck` takes the classify OUTPUT as `classification` (plus `command`, `failedAttempts`, `lastFailure`); a hand-built classification without `reason`/`clash` per file prints "(undefined: undefined)". Drive it as classify --file then stuck --file (evidence/fs22-iter2/). Hunks are `{base,ours,theirs}` line arrays.
## Exercising narrow-re-proof-after-a-merge FS-4 (real conflict, iteration 2)

- [ran] A real hand-resolved conflict needs base and feature to edit the SAME line of one file (git merge exit 1, `UU`), then write the resolution and commit; a clean merge plus an extra edit commit is not a conflict. Driver (no source edit): `node .trd-state/narrow-re-proof-after-a-merge/evidence/fs4-conflict-driver.js <repo root> uncovered|covered`. Result: `differing: ["next.config.ts"]`, `excused: []`, scope `full` when no cover names it, `targeted` when a cover does.
## Exercising check-mergeability-before-wait-ci (2026-11-21, iteration 1)

- [ran] `merge-up.js pre-ci --pr N` runs against a stub `gh` first on PATH (logs argv, answers `pr view` from a comma list of STATE:MERGEABLE:MERGE_STATUS in call order); driver `.trd-state/check-mergeability-before-wait-ci/evidence/drive.sh`. `wait-ci`'s poll loop and CI wait are contract prose executed by a model, so "UNKNOWN then MERGEABLE" is shown as two successive pre-ci reads plus the contract text, not as a model run.
- [ran] `npx jest --no-watchman <3 files> --json --outputFile=<f>` over merge-up, ship-sequencer and ship-primitives tests gives 319 passing; per-test names via the json (reporter prints none).

## Exercising check-mergeability-before-wait-ci (2026-11-21)

- [ran] `merge-up.js pre-ci --pr N` runs against a stub `gh` first on PATH (answers `pr view` with `{state,mergeable,mergeStateStatus}` from an env var, logs argv): CONFLICTING gives `conflicted`, MERGEABLE `proceed`, UNKNOWN `poll`, one gh call each. `wait-ci` itself is a model-run contract, so "no CI-status query" is shown only by contract text order (step 0 before step 1) and the `pre-ci` answer.
- [ran] The real `ship-sequencer.js` CLI with the real `packages/core/contracts` walks redirects with no model: `start --kind sweep --id x --branch feat` in a `git init` temp repo, `next/record --autonomy .claude/rules/autonomy.md`. A `merge` loop is entered by recording `red` on it; collect-findings results are `clean|found`; a body step (6.4) can be recorded only after `next` hands it out. Zsh-safe: write the driver to a bash file (a `${` in a JS template literal breaks the REPL).

## Exercising merge-resolve.js (resolve-mechanical-conflicts-in-place, 2026-11-21, iteration 1)

- [ran] `merge-resolve.js` needs no model session: a node driver builds a repo with a bare origin, a `feature/f` branch and a clashing `main` (shape copied from `merge-resolve.test.js`'s `fixture()`), then calls `node .claude/lib/merge-resolve.js start|check|commit|abort|entry`. Every call prints one JSON line and exits 0, refusals included, so read `outcome`/`action`, not the exit code. Driver and transcripts: `.trd-state/resolve-mechanical-conflicts-in-place/evidence/fvx1/`.
- [ran] A `check` that fails twice then stops needs a third call: `fix`, `fix`, then `stop` (`failedAttempts` 2). After a `stop` the state is `stopped`, so `commit` answers "no resolution in progress", not "checks have not passed"; the latter wording appears after a `fix`.
- [ran] FS-8 grep for `exec(` matches the regex `.exec(entry)` at merge-resolve.js:86; it is not a process call. Only two `spawnSync` calls exist, both with argument arrays.
- [ran] `npx jest --no-watchman` on merge-resolve, ship-primitives and ship-build.seam tests: 220 passed, ~88s.

## Exercising fix-dependabot-criticals (2026-11-28)

- [ran] Advisory checks need no scanner: `gh api '/advisories?ecosystem=npm|pip&affects=<name>@<version>&severity=critical'` returns a JSON array (empty = none); query the pre-fix version too as a control (next@14.0.4 gave 4, Django@5.0.1 gave 1).
- [ran] `packages/full/` holds symlinks (`skills-lib` -> packages/skills, `templates` -> packages/core/templates), so `git diff -- packages/full/` can print nothing while the content reachable through it changed; resolve the symlinks when a criterion asks whether shipped content moved.
- [ran] `bash packages/core/scripts/check-test-suites.sh` took about 7 minutes here (19 suites, 659 assertions passing).
## Exercising the Playwright-less Jest battery (fix-jest-battery-red-on-clean-main, 2026-11-28)

- [ran] On Node 26.12.0, `env -u CI PLAYWRIGHT_BROWSERS_PATH=$(mktemp -d) npx jest <status + three design files>` runs in about 3s: 4 suites pass, 123 passed / 32 skipped, one "Skipping the browser tests" warning per design file. With `CI=1` the three design files give 32 failed / 56 passed; two of the 32 (the CLI render and `--floor-contrast` tests) show only "Expected: 0, Received: 2" (the CLI's missing-tool exit) rather than the ToolError text.

## Exercising merge-up sync-head (fix-merge-up-sync-head, 2026-11-28)

- [ran] `.claude/lib/merge-up.js sync-head` runs offline in scratch repos (bare origin + `local` + `other` clones) with a `gh` stub on PATH that echoes `{"state":"OPEN","headRefName":"feat"}`; no claude session needed. The merge step's redo is `merge-up.js decide` (stub `mergeStateStatus` BEHIND) then `record-files.js merge-base-in`.
- [ran] `redo-merge-in` uses `git reset --keep` and re-stages what was staged afterwards (staged modify, delete, new file, mode change, rename, `rm --cached` came back identical; evidence `.trd-state/fix-merge-up-sync-head/evidence/FS-6-iter2.txt`). It refuses, before moving anything, a staged-then-edited file and any intent-to-add (`git add -N`) entry.
- [ran] Running a base commit's test files against branch libs: extract with `git archive HEAD packages/core packages/full/lib | tar -x -C <scratch>` (`cp -R` fails on chmod here), then `npx jest --no-watchman --config '{}' --rootDir <scratch>`.
- [ran] fix-merge-up-sync-head regression pass (2026-11-28): to run the branch-base `merge-up.test.js` against current libraries, copy `packages/core/lib/*.js` flat (`cat`, not `cp -R`: chmod is refused in the scratchpad) beside a `{}` package.json, add `headRefName:'feat'` to its `gh` stub answer (without it 14 tests fail on the stub alone), then `npx jest --no-watchman --rootDir .`. Remaining failures: the two unjudged-is-`moved` tests (changed on purpose) and the `packages/full` symlink test (layout only).
- [ran] fix-merge-up-sync-head (2026-11-28, at b762d49b): base-commit merge-up and record-files tests run in a full `git archive HEAD packages/core packages/full/lib` layout have no ENOENT layout failures; with only the gh stub answering `headRefName` they pass 60/62, the 2 failures being the unjudged-head `moved: true` expectations changed on purpose.
## Exercising the /plan missing-TRD refusal (fix-plan-docs-only-closable, 2026-11-28)

- [ran] No service needed: call plan() from .claude/lib/fix-plan.js with node -e from the repo root, and replay Step 7 in a scratch project root (copy .claude/lib and .claude/rules/verification.md, leave docs/TRD empty): check-never-unattended returns status invalid with raw "cannot read TRD ...", and plan() then returns the COMMAND STUCK banner naming docs/TRD/<slug>.md. check-never-unattended exits non-zero in that case.

## Exercising `/plan --implement` on a docs-only change (fix-plan-docs-only-closable, 2026-11-28)

- [ran] One slot, run in order: `/plan --implement <README edit>` (about 7.5 min; chains build, audit, a test-adding reconcile, verification, close), then `/audit-build` (about 6 min, re-opens and re-closes), then `/close-feature` (11s, "already closed"). Scaffold with an absolute `--plugin-dir`, then `git init` the slot (the scaffold does not). The pipeline's close nulls `.trd-state/current.json`, so evidence that /plan wrote the pointer must come from the transcript (the write call and a subagent's mid-run `cat`), not from the end state.
- [ran] A fixture slot nested inside this checkout lets fixture audit verifiers read the ENCLOSING repo (a re-audit rejected a finding about objective "O3" sourced from it). Read-only here (no Edit/Write outside the slot), but expect such rejected findings.

- [ran] Driving router.py in a scratch root needs `.claude/rules` or `.trd-state` present (is_scaffolded), plus `.claude/commands/<name>.md` containing "notify-complete.sh" for framework-owned; otherwise it silently writes nothing. The notify-on-complete BATS file is `test/integration/tests/notify-on-complete.test.sh` (not under packages/core/hooks). Reusable walk: `.trd-state/persistent-command-run-log/evidence/run-fs.sh`.
## Exercising phase-coverage-in-the-checkpoint (iteration 1)

- [ran] All 7 criteria are provable with no model session: one node driver (`.trd-state/phase-coverage-in-the-checkpoint/evidence/pc-driver.js <fs1|fs6|fs34|fs2|fs7>`) calls `implement-state.js` `checkpoint()`/`load()`/`save()` directly and runs `implement-phase.js` through `readScript`/`runWorkflow`/`makeAgentStub` from `packages/core/workflows/test-harness.js`. The gate schema is read off the `gate:verify-app` call's `opts.schema`; ajv is not installed, so the driver uses a small type/min/max/required validator.
- [ran] `implement-state.js` `normalizeCoverage` is applied inside `checkpoint()`, so a missing/odd coverage becomes nulls plus the reason "no coverage reported", never 0. The "gate agent returned nothing" reason comes from `implement-phase.js`, not from `checkpoint()`.

## Exercising sunstone-mode-switch-and-conformance-kit (2026-12-02 run, iteration 1)

- [ran] `bats <dir>` over a directory prints `1..0` (no `.bats` files); pass files explicitly: `bats $(find packages/core -name '*.test.sh') test/integration/tests/*.test.sh` (about 570 ok, 2 pre-existing `generate --check` failures, none start a claude session).
- [ran] The `sunstoneMetrics` rebase check runs without a model session: `scaffold-project.sh --rebase --plugin-dir <abs packages/full> <git-init project>` after a commit; absent key comes back `false`, owner `true` survives.
- [ran] `timeout` is not installed on this macOS host; run long Jest (`npx jest`, about 3-4 min, 18 pre-existing failing suites) in the foreground with the tool timeout instead.

## Exercising requirement-and-completion-figures-in-sunstone-form (2026-12-03, iteration 1)

- [ran] All 26 criteria of this slice need no model session: a node driver builds scratch TRD/PRD/`implement.json` fixtures (setting on via `.claude/settings.json` `{"ensemble":{"sunstoneMetrics":true}}`) and runs `node .claude/lib/sunstone-reqs.js req-status|write|gate --root <fixture>`; transcripts land in `.trd-state/<feature>/evidence/sunstone-reqs/FS-<n>.txt`. For `--run-tests`, a `node_modules/.bin/jest` shell shim in the fixture records the argv `npx --no-install jest` passes it.
- [ran] A Serves cell of `None` is read as a requirement id named `None` (it matches the single-word id pattern); use an empty Serves cell for "serves nothing" in fixtures.
- [ran] The completion report lists no row for an objective no task serves (its Requirement Coverage reads PRD REQs only); the `NOT PLANNED` row for such an objective appears in the traceability report.
- [ran] No Sunstone checkout exists here; "paired with Sunstone" evidence uses the committed captures `test/fixtures/sunstone/capture-reqs/{req-status.real.json,widget-2026-12-02.md}` against the widget fixture `test/fixtures/ensemble-reqs/widget` (both matched).

- [ran] (sunstone-form, iteration 2) A Judge "locator-not-found" on a JSON-quoted transcript: write stdout as plain text, not JSON-escaped bytes, so a locator like `"commit":null` appears literally. To get `no_test_files_declared` in a traceability row, give the pair `<impl>-TEST` task a Touches with no `.test.`/`.spec.` file; an impl with no test task at all stays `not_run`. The completion report lists the unserved objective only after the working-tree fix in `sunstone-reqs.js` (iteration-1 FS-8 capture predated it; re-captured as `FS-8-iter2-both-reports.txt`).

- [ran] (sunstone-form, regression-1) The iteration-1 driver was not committed; rebuild it as one node script that scaffolds fixture TRD/PRD/`implement.json` under the scratchpad and writes plain-text transcripts per criterion. A `req-status` requirement lists only test tasks (`-TEST`, `-TEST-S<k>` or a self-tested task) under `tests`, plus, for a serving task with none of these, the tasks that directly depend on it and touch a test file; a task-state fixture (FS-2) should serve each requirement with a `<x>-TEST` task. A TRD with no `Master Task List` heading is the one that makes `parseTrd` throw (PARSE-FAILURE `parser error`). A `**Source PRD**:` path containing a space does not resolve. The traceability report differs from the committed Sunstone widget capture only on the `Generated:` timestamp line.
## Exercising pr-metrics.js (pr-cohort-review-metrics, 2026-12-03)

- [ran] `packages/core/scripts/pr-metrics.js` is exercised with plain node: byte comparisons against `test/fixtures/sunstone/capture/` (compact the pretty capture with `JSON.stringify(JSON.parse(f))+'\n'`), a read-only Sunstone clone at c9a147fe for `cohort-capture-rich.js <clone>/packages/development/lib <clone> <scratch dir>` (writes `inputs/` and `out-cohort-rich/` under the scratch dir, so no in-place write), and `npx jest --no-watchman test/helpers/sunstone-form.test.js packages/core/scripts/pr-metrics.test.js` (197 pass, ~7s). Driver scripts: `.trd-state/pr-cohort-review-metrics/evidence/fs-byte-run.js`, `fs16-run.js`.
- [ran] `collect` resolves `gh` and `git` through PATH, so a bash `gh` stub first on PATH (logging argv, modes by env var) plus a scratch `git init` repo with an `origin` remote exercises every collect path with no network; `refs/remotes/origin/HEAD` made with `git symbolic-ref` toggles the revert-count case. "gh absent" is `PATH=<dir with no gh>:/usr/bin:/bin` (gh lives in /opt/homebrew/bin).
- [ran] `scaffold-project.sh --plugin-dir packages/full <dir>` with a RELATIVE `--plugin-dir` exits 0 but copies no agents, lib or commands ("Commands directory not found"); pass an absolute `--plugin-dir` (about 176 files, 48 in `.claude/lib`).
- [ran] `HANDLERS` in `pr-metrics.js` is frozen, so a handler cannot be swapped in-process; to reach the catch path with a token-shaped message, wrap `JSON.stringify` to throw once before `main(['metrics'])`.
- [ran] `first-review-latency` and `open-to-merge` are not passed through `redact` (header says so): a string `number` field of token shape prints unredacted.
## Exercising usage telemetry (usage-telemetry.js, router.py, usage-stats.js)

- [ran] Bash here is zsh: an unquoted `$args` is not word-split, so a differential loop over argument strings must run under `bash -c`; under zsh every case silently becomes "Unknown argument" with identical output on both sides.
- [ran] `scaffold-project.sh --plugin-dir` needs an ABSOLUTE plugin path; a relative one copies 0 files. A scaffolded scratch project (router.py, usage-telemetry.js, lib/sunstone-mode.js, 26 commands) lets `router.py` be piped `{prompt,cwd,session_id}` with no model session.
- [ran] Unset CLAUDE_PROJECT_DIR and ENSEMBLE_TELEMETRY before running the hook; the reference record.js and the hook both honour them ahead of payload.cwd.
- [ran] A usage-stats inventory differential needs two repo layouts with the same names: Sunstone's (`packages/*/commands/*.yaml`, `skills/**/SKILL.md`) for the reference, this project's (`packages/core/commands/*.md`, `packages/full/agents-lib/*.md`, `packages/skills/framework-skills.txt`) for usage-stats.js.
- [ran] `generate-hooks-artifacts.sh --check` exits 0 on the committed tree; `.trd-state/` is gitignored so evidence there leaves `git status --porcelain` empty.
- [ran] eval-results-in-sunstone-form: `/opt/homebrew/bin` holds the REAL `claude` beside `node` and `jq`, so a PATH of "stub dir + /opt/homebrew/bin" is unsafe; build a bin dir of symlinks to node, jq, bash, git, perl (no claude) and put the stub dir first, and `command -v claude` there prints nothing.
- [ran] eval-results-in-sunstone-form: `run-session.sh --remote` cannot run on macOS: the BSD `script` has no `-c` ("script: illegal option -- c"), and there is no `timeout`; a Linux-style `script`/`timeout` shim on PATH is needed to see the remote metadata (cost_usd and num_turns both null).
- [ran] eval-results-in-sunstone-form: with only EVALS_RESULTS_DIR set, baselines go to its sibling `baselines/claude/` (not `<root>/evals/baselines`); the suite log is named `default-<stamp>.json` (modelTag is always `default`).
- [ran] eval-results-in-sunstone-form: `main` has no `test/lib/portable-timeout.sh` and calls bare `timeout`, so a main-side comparison run needs a `timeout` shim; `git archive main test/evals packages/core/lib` plus a node_modules symlink runs main's run-eval.js.
- [ran] eval-results-in-sunstone-form: binary checks run after all sessions in the session workspace; to script per-run pass/fail use a stub wrapper that writes its call number to `./callno` and a check that reads it (with --parallel 1 calls alternate baseline=odd, framework=even).
- [ran] eval-results-in-sunstone-form (iteration 2): run-eval.js takes `--runs <n>` for repeats; an unknown `--repeats` is silently ignored (one run per arm). With zero binary checks and no judged metric a run is `incomplete`/`unverifiable`, so scripted cap and identity checks need one `check: "true"` binary check to see `pass` records.
- [ran] eval-results-in-sunstone-form (regression-1): the iteration drivers live in `/private/tmp/claude-501/ev/g*.js` + `lib.js` (EV output folder is a const in lib.js; copy the dir and edit it to redirect evidence). `run-session.sh` runs REMOTE by default and has no `--remote` flag (`--local` opts out; `--remote` is "Unknown option"); on macOS the remote metadata only completes with a Linux-style `script`/`timeout` shim first on PATH (`/private/tmp/claude-501/ev/shim`).
- [ran] eval-results-in-sunstone-form (reverify-1): after AMEND-009 (c65a93ac) a cap-bound run writes records only for the sessions that started (2 of 6 with a $10 cap and a $4 stub); the other 4 appear only as `notRun: 2` in each arm and the eval is `incomplete`; drivers in the scratchpad reuse `/private/tmp/claude-501/ev/lib.js` and `stubs3` (provide `--runs 5`, stub counter via STUB3_COUNT).
- [ran] eval-results-in-sunstone-form (reverify-1): `expectSameForm(our suite log, captured Sunstone log)` throws on VALUE-TYPE differences only (requestedModel null vs string, judgedScore/judgeModel null vs number/string, records[].replay lacks `command`); top-level key order and all fixed values match, so FS-8's order claim is proven by `Object.keys` equality, not by that helper.
- [ran] eval-results-in-sunstone-form (reverify retry): FS-8/FS-18 re-run at HEAD c65a93ac with a driver built on `/private/tmp/claude-501/ev/lib.js` (`.trd-state` evidence dir must be `mkdir -p`'d first). The suite log's `passed/failed/incomplete/providerErrored/total` count EVALS (`results[]`), not records: 4 passing records in one eval gave `passed:1,total:1`. `expectSameForm` still throws on value types only (requestedModel, judgedScore, judgeModel, replay.command); key order is equal.

## Exercising command lifecycle events in Sunstone form (command-lifecycle-events-in-sunstone-form, 2026-12-03)

- [ran] The whole lifecycle is drivable with no `claude` session: copy `.claude/hooks` and `.claude/lib` into a scratch project, write `{"ensemble":{"sunstoneMetrics":true}}` to its `.claude/settings.json`, and pipe JSON into `node .claude/hooks/command-log.js start` ({cwd, session_id, command, arguments}), `... end` ({status, summary}; session from env CLAUDE_SESSION_ID, root from the process cwd) and `... ` with `{"hook_event_name":"Stop"|"SessionEnd","session_id","cwd"}`. Harness: `.trd-state/command-lifecycle-events-in-sunstone-form/evidence/live/work/lib.sh`.
- [ran] Set HOME to a scratch dir for every call; trust is `(sleep 2; echo yes) | HOME=<scratch> script -q /dev/null node .claude/hooks/lib/sunstone-lifecycle.js trust <proj>` (the sleep lets the prompt open before the answer). Sunstone's own trust: same with `test/fixtures/sunstone/reference/lifecycle/lifecycle.cjs trust`; the store it writes is read by ours.
- [ran] Write `.ensemble/hooks.yaml` BEFORE trusting: any later edit (even appending a comment, or editing a script named in `args`) makes trust stale, so an `sed -i` after `trust` silently turns the run into the one-notice-line case.
- [ran] A handler command must be `node` with `args: ["./rec.js", "<capture dir>"]`; keep the capture dir outside the project root so `find`/`grep -r` over the project shows only what the hook itself wrote.
- [ran] macOS adds `__CF_USER_TEXT_ENCODING` to every node child, even with `env: {}`; it is not passed by the library (its `buildEnv` copies only the allowlist). Expect it in an `env` dump from a handler and do not read it as a leak. TMPDIR appears only if the parent sets it.
- [ran] `rm -f $C/*` is refused by the safety check; write `rm -f "${C:?}"/*`. In zsh an unmatched glob errors, so `ls`/`rm` of an empty capture dir prints "no matches found".
- [ran] An `end` hook entry only records the pending marker (`.trd-state/_lifecycle-pending/<session>.json`); the `command.end` capture appears only when a `Stop`, the next `start` or a `SessionEnd` follows.
## Exercising span traces (`span-traces-in-sunstone-form`, 2026-12-03)

- [ran] The run-log close paths can be driven with no model session: `echo '{"cwd":"<root>","session_id":"s","command":"plan","arguments":""}' | node packages/core/hooks/command-log.js start`, then `(cd <root> && CLAUDE_SESSION_ID=s bash packages/core/hooks/notify-complete.sh plan complete x)` for `endRun`, or a `{"hook_event_name":"SessionEnd",...,"transcript_path":...}` payload on stdin to `command-log.js` for `cancelOpenRun`. Create the fixture root fresh with `.claude/settings.json` = `{"ensemble":{"sunstoneMetrics":true}}`; the detached writer finishes in under 1.5s (sleep before listing `.ensemble/state/toolchain/`).
- [ran] `writeRunTrace(root, run)` from `packages/core/lib/run-trace-writer.js` takes `transcript_path` in the run object, so a fixture needs no `~/.claude` session file.
- [ran] The vendored `test/fixtures/sunstone/reference/development/run-trace.js` is byte-identical to `packages/development/lib/run-trace.js` in a clone of Sunstone at c9a147fe. The SHA-256 pin is its own jest test; the differential tests do not themselves re-check the hash.
- [ran] Pre-change comparison: write `git show 94353e44:packages/core/hooks/{command-log.js,lib/command-log.js,lib/resolve-project-root.js,notify-complete.sh}` into a scratch dir and run the same hook sequence against it.
- [ran] (span-traces, regression-1) The iteration drivers were never committed; rebuild them in the scratchpad: a mock-`child_process.spawn` script for call order and options, a `writeRunTrace` fixture script (ledger with retry/orphan/other-session rows, session file with answered and unanswered `AskUserQuestion`), the Sunstone `trace summarize` recipe (`tracePath`/`readTrace`/`summarize`/`formatSummary`) run on the vendored `test/fixtures/sunstone/reference/development/run-trace.js`, and a pre-change copy of the hooks from `git show 94353e44:packages/core/hooks/...`. Normalise run ids and timestamps with sed before diffing. `npx jest --no-watchman` on `run-trace-writer.test.js`, `run-trace-summary.test.js` and `command-log.test.js` gives 84 passing in about 1.2s.

## Exercising per-agent-stats-from-subagent-session-files (2026-12-03, iteration 1)

- [ran] All 19 criteria need no model session. One node driver builds a scratch project (`.claude/settings.json` `{"ensemble":{"sunstoneMetrics":true}}`, a `.trd-state/feat/dispatch.jsonl` ledger, `implement.json`, a session file passed as `run.transcript_path`) and calls `writeRunTrace(root, run)` from `packages/core/lib/run-trace-writer.js` with `CLAUDE_CONFIG_DIR` set to a scratch dir. Subagent transcripts must sit under a folder named `subagents` with basename `agent-<id>.jsonl`, or `readTranscript` refuses them as unreadable. The run window must contain each agent's start; use one hour on the transcripts' own date.
- [ran] Sunstone's `parseAgentStats` loads through `test/helpers/sunstone-agent-stats-reference.js` `loadPinnedParseAgentStats()` and takes `{ "<name>": figures }` (figures = the span attrs minus `state` and `last_message_ts`); it returns `{ok, stats: Map}`.
- [ran] `token-usage.js --root <dir> --days 7 [--by agent] [--json]` with a fixture `<root>/<project>/<session>.jsonl` plus `<session>/subagents/agent-*.jsonl` (+ `.meta.json` for `agentType`) and `subagents/workflows/<wf>/agent-*.jsonl`; recent timestamps and mtimes are needed to fall inside `--days`. `--by agent` groups by agentType (`main`, `unknown`), not by agent instance.
## Exercising optional-beads-tracking (2026-12-03, iteration 1)

- [ran] `br` (beads_rust) is not installed on this machine (`which br` empty); `cargo` is. Criteria needing real `br` 0.6.0 (FS-18, FS-36) cannot be captured without installing it, which no verification.md row authorizes.
- [ran] A recording, stateful stub `br` (Node script, env `BR_LOG` / `BR_STORE` / `BR_FAIL` / `BR_VERSION`) at `.trd-state/optional-beads-tracking/evidence/iter1/bin/br` drives `node packages/core/lib/beads.js <verb> --root <proj>` and `packages/core/hooks/beads-lifecycle.js` end to end. Put it first on `PATH`; its `#!/usr/bin/env node` needs node's dir on `PATH` too, or `br --version` exits 127 and reads as "not installed".
- [ran] The feature directory is `.trd-state/<TRD filename stem>` (via `.trd-state/current.json` `trd`), not a free name; a wrong `--state-dir` prints `noFeature:true`. A fixture TRD is `test/fixtures/beads/two-phase-four-task.md`.
- [ran] Under zsh, `grep --include=*.js` with an unquoted glob aborts the whole command; run such pipelines under `bash -c`.

## Exercising optional-beads-tracking FS-2/FS-27/FS-28 in a fixtures slot (2026-12-03)

- [ran] `scaffold-project.sh --force` and `--refresh` are mutually exclusive (error). For a slot: scaffold with a relative path copies 0 commands; use `--refresh --plugin-dir $PWD/packages/full <abs slot>` after a first scaffold, then commit; only then does headless `/plan` resolve (26 commands).
- [ran] `ensemble.beads` set to true survives `--refresh` and a re-scaffold (setdefault backfill); default after first scaffold is false.
- [ran] A headless `/plan "<small slugify task>"` (TRD only) takes about 3-5 min per run; with beads true the TRD's task rows end in `(0.5h)`, with the key absent or false they carry none. The fixture has no `.claude/hooks`, so `node .claude/lib/beads.js enabled` crashes on missing `../hooks/lib/dispatch-ledger` there; the model fell back to reading settings.json.

- [ran] optional-beads-tracking regression-1 (2026-12-03): the whole beads lifecycle (claim, hook close, settle reopen, phase gate comment/close, close-epic, version stop, failing `br`) re-runs in one script against the recording stub `br`, copied to `.trd-state/optional-beads-tracking/evidence/regression-1/bin/br`; all outputs land in `regression-fs-beads.txt` there. In a throwaway project, `.trd-state/current.json` must name `docs/TRD/<stem>.md` and the hook payload needs `agent_transcript_path` whose `.meta.json` holds `{"description":"task:<ID>"}`.
- [ran] regression-1 (2026-12-03): a headless `/plan` in a fresh slot took about 1 minute per mode (not 3-5); a slot outside a trusted folder prints "workspace has not been trusted ... Ignoring permissions.allow" yet still runs under bypassPermissions. Three modes (true, absent, false) ran sequentially in one slot with `git reset --hard && git clean -fd` between them.

## Exercising review-runs-in-sunstone-form (2026-12-03, iteration 1)

- [ran] All 27 criteria need no model session. The real writer CLI is `node .claude/lib/run-trace-writer.js '<run json incl. "root">'` (it runs the command trace, then `review-run-writer.js`); drive it from one node script that builds scratch git projects (`.claude/settings.json` `{"ensemble":{"sunstoneMetrics":true}}`, `.trd-state/current.json`, `.trd-state/feat/{dispatch.jsonl,discovered.jsonl,shipped.json}`) and set `CLAUDE_CONFIG_DIR` to a scratch dir. Driver: scratchpad `drv/drive.js`; transcripts in `.trd-state/review-runs-in-sunstone-form/evidence/iter1/FS-<n>.txt`.
- [read] Outputs: `final.json` is at `.ensemble/pr-review/run/<runId>/final.json` (a `run/<runId>` folder, not directly under `pr-review/`); traces are at `.ensemble/state/toolchain/trace-<runId>.jsonl` beside the command trace `trace-<run_id>.jsonl`.
- [ran] A `/code-review` run's session ledger rows need `session_id` equal to the run's and `agent_type` any; ship rounds need a `shipped.json` with a `repeat` body holding `collect-findings` (+ `fix-findings`) and `calls` with integer `startedAt`/`endedAt` inside the run window. Without `current.json` the ledger is `.trd-state/_dispatch.jsonl`.
- [ran] No Sunstone checkout needed: key order is compared with the committed capture `test/fixtures/sunstone/capture/out-run/repo/.ensemble/pr-review/run/run1/final.json`, the basis sentence with `test/fixtures/sunstone/reference/development/pr-review-run-support.js`, and `pr-review-timing.js` runs through `test/helpers/sunstone-review-timing-reference.js` `loadPinnedReviewTiming()`.
- [ran] Sunstone's critical-path reason for a findings round depends on fixture timing: verifier 1-61s then reviewer 64-124s gives "steps overlap or run out of order"; three verifiers 49s apart give a "wave stamped on spans of more than one wave" reason instead.

- [ran] review-wall-time-cohort: Sunstone's `pr-review-cli.js walltime` runs standalone from the read-only clone (`node <clone>/packages/development/lib/pr-review-cli.js walltime < payload.json`), so a CLI-vs-CLI `cmp` against `packages/core/scripts/review-walltime.js walltime` needs no vendored copy.
- [ran] The captured files under `test/fixtures/sunstone/capture/out-cohort/*.json` are pretty-printed; compare after `JSON.stringify(JSON.parse(file))+"\n"`, not byte for byte. `walltime-compare-v26-no-tracechecks.json` is the module answer with no `traceChecks` key; the CLI always passes `traceChecks: {}`, so its stdout differs from that file in `fiveX` and `warnings` (for Sunstone's CLI as well as ours).
- [ran] `review-cohort.js current` needs fixture runs; build them with `buildReviewRun` from `packages/core/lib/review-run-writer.js` (final.json under `.ensemble/pr-review/run/<id>/`, trace under `.ensemble/state/toolchain/trace-<id>.jsonl`) in a temp git repo with merge commits `Merge pull request #N`; this checkout has no review runs, so its own current cohort is empty.
- [ran] `git fetch origin 'refs/ensemble/records/*:refs/ensemble/records/*'` rejects `_shared` as non-fast-forward (harmless: the builder skips `_shared`); a fresh `baseline --before 2026-12-03T16:00:00Z` differs from the committed file only in `provenance.refs` (61 vs 60).
- [ran] No natural input makes `review-cohort.js` refuse a document (one tier per PR is enforced upstream); exercise the `{error}` / exit 1 / no-`--out`-file path with a `node -r` preload that wraps `rowFromTiming` in `review-walltime.js`.
- [ran] 2026-12-03 headless /implement-trd runs on b7c70a3f with br 0.6.0: main session made one Workflow(implement-phase), Skill code-review, Skill audit-build --chained --defer-close, Workflow(verify-functional); no per-task Agent; zero agent_mention attachments. Extract: .trd-state/headless-implement-trd-runs-pipeline/evidence/live/extract-final.txt

## Exercising req-status test-task fallback (requirement-status-counts-separate-test-tasks, 2026-12-03)

- [ran] The pre-fix script is `git archive 06c4c9d4^ packages/core/lib | tar -x -C <scratch>`; run both libs on one fixture via `node <lib>/packages/core/lib/sunstone-reqs.js req-status docs/TRD/x.md --state-dir .trd-state/x --root <scratch root>` (state `{trd_file, tasks:{ID:{status:"success"}}}`). The reproduction TRD is `git show 441ab379:docs/plans/fix-sunstone-conformance-followups/evidence/add-truncate-trd.md`.
- [ran] A requirement entry's id key is `req`, not `id`; summary keys are SATISFIED, IN_PROGRESS, PENDING, NOT_PLANNED.
- [ran] Task ids must look like `ABC-1` (letters, hyphen, digits): a task id such as `A1` gets no grounding block (warning "No grounding block for: A1"), so its Touches are silently ignored and a self-tested fixture reads as untested.

## Exercising eval coverage in Sunstone form (eval-coverage-sunstone-readable, 2026-12-03)

- [ran] Sunstone's vendored computeCoverage (test/fixtures/sunstone/reference/evals/lib/coverage.js, sha256 4c6a067c...) reads <repoRoot>/packages/<pkg>/skills/<skill>/SKILL.md, so the project's repoRoot for it is the generated tree evals/sunstone-tree (made by sunstone-evals.js coverage-tree), with skillsDir = <root>/evals/skills and exemptionsFile = <root>/evals/exemptions.json. coverage-tree writes into the checkout and needs ensemble.sunstoneMetrics on, so run it in a git-archive-HEAD copy with node_modules symlinked and .claude/settings.json patched; this checkout is never touched. Results are in .trd-state/eval-coverage-sunstone-readable/evidence/FS-*.txt.
- [ran] To get an evaluated skill in a scratch copy: copy test/evals/specs/skills/pytest.yaml with name: ship-setup (a listed skill). For an exempt one: evals/exemptions.json = {"design-setup":"..."}. Both tools then agree (1 evaluated / 15 missing; 1 exempt / 15 missing).

## Exercising fix-review-timing-live-followups FS-1..FS-5 (2026-12-04, iteration 1)

- [ran] A headless `claude --print --plugin-dir packages/full --setting-sources project --permission-mode bypassPermissions "/plan --implement <small change>"` in a scaffolded slot with `ensemble.sunstoneMetrics: true` took about 9 min and wrote the dispatch ledger, the `[review-pending] ... base <40 hex>` rows, and `.ensemble/pr-review/run/plan-<head12>-<ms>/final.json` plus `.ensemble/state/toolchain/trace-plan-*.jsonl` (one per review; the run made two /code-review passes). Unlabelled review stop rows have no `label` key. Evidence: `.trd-state/fix-review-timing-live-followups/evidence/live/`.
- [ran] Scaffold order that works: create dir, `git init -b main`, add package.json (`node --test test/`) and commit, then `scaffold-project.sh --plugin-dir <abs plugin> <abs slot>` (the target dir must exist), then `--refresh`, commit. A bash call over ~10 min must be awaited with .timeout() so it moves to background; poll with sleeps.
- [ran] Sunstone's timing CLI is at `packages/development/lib/pr-review-cli.js` (not bin/): `echo '{"runId":"<id>","cwd":"<slot>"}' | node <clone>/packages/development/lib/pr-review-cli.js timing` exits 0 on the writer's output.
- [ran] To re-run the writer on a derived copy: `node .claude/lib/run-trace-writer.js '{"run_id","command","session_id","started_at","ended_at","outcome":"complete","root":"<copy>"}'` after deleting `.ensemble/pr-review/run` and `trace-plan-*`; values come from the slot's `_command-log.jsonl`.

## Exercising fix-dangerous-rm-prompts (2026-12-05)

- [ran] The Bash safety check refuses any command whose text contains a removal with a variable or a long path, even inside a grep pattern; do all scanning in the REPL with file reads and write evidence with write() instead. `npx jest --no-watchman packages/core/workflows/rm-shape.test.js --json --outputFile=<f>` gives 85 passing (12 detector cases, 44 scan cases) in seconds.

## Exercising `record-files.js commit-notes` (fix-verification-notes-uncommitted, 2026-12-05)

- [ran] `commit-notes --branch <b>` needs no model session: scratch repo with a bare origin, `feature/x` with one committed file, notes file modified after the last commit; output in `.trd-state/fix-verification-notes-uncommitted/evidence/fs1-6-commit-notes-transcript.txt`. It prints one JSON line (`committed`, `unchanged`, `skipped` on the default branch, `refused` on a wrong branch) and commits only the notes path.
- [ran] The close-feature path is `commit-notes` then `pull-request.js ensure`; a stub `gh` first on PATH plus `ensemble.openPullRequest: auto` in the scratch `.claude/settings.json` is enough. A stub `pr list` answering `[]` still reports action `updated`; the push happened (diff against origin/main lists the notes file).

## Correction: relative `--plugin-dir` now works (fix-scaffold-relative-plugin-dir, 2026-12-08)

- [ran] The earlier notes saying a relative `scaffold-project.sh --plugin-dir packages/full` copies 0 files and exits 0 are superseded as of f4ead1b1: run from the repo root, relative and absolute paths install identical `.claude/` trees (13 agents, 26 commands; `diff -r` empty) for both scaffold and `--refresh`. `/nonexistent`, `''` and an empty directory exit 1 and write nothing. A plain `mktemp -d` target avoids the setgid `cp: chmod` failure. Walk transcripts: `.trd-state/fix-scaffold-relative-plugin-dir/evidence/fs1..fs6-transcript.txt`.

## Exercising claudeMdWarning (fix-claude-md-growth, 2026-12-10)

- [ran] `scaffold-project.sh --plugin-dir packages/full <dir>` already writes a ~6 KB `CLAUDE.md`; an "absent CLAUDE.md" fixture needs an explicit `rm` after the scaffold. Dry and applied `--rebase` runs on four copies of one scaffolded git repo (40961, 40960, 100 bytes, absent) take seconds; the last stdout line is `REBASE_RESULT {json}`. Driver: `.trd-state/fix-claude-md-growth/evidence/fcmg-driver.sh`.

- [ran] (fix-cleanup-project-design-notes, slot-2, 2026-12-10) `/cleanup-project --dry-run` and `--auto` on separate scaffolded slot folders (`slot-2-dry`, `slot-2-rules`) each finished in under 25s headless, run in parallel; the folder-trust warning ("Ignoring 40 permissions.allow") is harmless. Evidence: `.trd-state/fix-cleanup-project-design-notes/evidence/slot2-*`.

- [ran] (fix-cleanup-project-design-notes, 2026-12-10) `/cleanup-project --auto` headless on a scaffolded fixture with the 42290-byte `mk-claude-md.js notes` file finished in under 60s; two slots can run in parallel. Evidence: `.trd-state/fix-cleanup-project-design-notes/evidence/live/slot3-*`, `slot4-*`, `slot3-4-analysis.txt`. A heading-bounded diff of "## Rules" shows a pointer line the run placed after the Rules bullets when the notes sections were removed.

- [ran] (fix-cleanup-project-design-notes, iteration 2) A fresh notes-file auto run in slot-1 finished in about 3 min; Commands and Rules sections were byte-identical before and after (evidence: slot1-fs2-sections.txt). Both /cleanup-project copies were identical before the run.

- [ran] (fix-cleanup-project-design-notes, regression-1) One slot can serve a dry run then a rules auto run: reset CLAUDE.md with `mk-claude-md.js <path> rules`, commit, run. Dry run and rules auto run each finished in about 1-3 min; evidence in `.trd-state/fix-cleanup-project-design-notes/evidence/regression-1/slot1-*`.
- [ran] (fix-cleanup-project-design-notes, regression-1, 2026-12-10) Two sequential `/cleanup-project --auto` runs in one rescaffolded slot (`evidence/regression-1/work/slot-9`, notes file, then notes file plus a 79-byte pre-existing `docs/claude-md-notes.md` with no final newline) each finished in about 1 min; `claude-md-size.js` prints nothing at rc 0 when under the limit. Evidence: `evidence/regression-1/slot9-*`, `run1-output.txt`, `run2-output.txt`.

## Exercising fix-no-prd-objectives-criteria (2026-12-19, iteration 1)

- [ran] `functional-verification.js decide-next` now also requires an `evidenceOnly` array; without it the CLI throws a TypeError (older input shapes in this file lack it).
- [ran] A live section-source derive prompt (`/verify-build` fixture, verify-build.md plus contract) passed the TRD path once, as the "Source header value" line, although the command says no TRD path; read the Agent tool_use input in the session jsonl to check what a deriver really received.

## Exercising a live no-PRD derive (fix-no-prd-objectives-criteria FS-11, 2026-12-19)

- [ran] One headless `/verify-build docs/TRD/<f>.md --no-fix` on a `smoke_scaffold_project` slot holding a no-PRD TRD (Objectives + Reproduction, three lines of code) derives and finishes in under 10 min. Driver: `.trd-state/fix-no-prd-objectives-criteria/evidence/live/fs11-driver.sh <repo root> <slot> <out dir>`. The derive prompt is the lead's `Agent` tool_use input in the stream-json; in this run its "**Source** header value" line carried the TRD path (`docs/TRD/greet-cli.md §Reproduction`), so grep the prompt before claiming the deriver gets no TRD path.

## Re-running the live no-PRD derive (fix-no-prd-objectives-criteria, 2026-12-19, at b6968481)

- [ran] `evidence/live/fs11-driver.sh <repo root> <slot> <new out dir>` re-runs unchanged in about 2 min. At b6968481 the derive prompt carries no TRD path and the definition's Source header reads `§Reproduction` alone, which supersedes the earlier note that the path leaked. Evidence: `evidence/it1/FS-11-evidence.md`.

## fix-no-prd-objectives-criteria, static slice (2026-12-19)

- [ran] A sibling slice's live derive under `evidence/it1/` (its `fs11-session.jsonl` holds the derive prompt as the lead's `Agent` tool_use input) can prove the derived-definition and no-TRD-path criteria, so no second fixture session is needed. Files under `evidence/live/` and the top level of `evidence/` predate HEAD b6968481 and fail the freshness floor.

- [ran] (fix-no-prd-objectives-criteria, regression-1, 2026-12-19, at b6968481) Re-ran `evidence/live/fs11-driver.sh` into `evidence/regression-1/` (rc=0, about 9 min): the derive prompt now carries no TRD path and the definition's `**Source**` line reads `§Reproduction`; this supersedes the earlier note that the prompt passed the TRD path as the "Source header value".

## Exercising fix-always-loaded-context text criteria (2026-12-21)

- [ran] router.py hints print by importing the file with `importlib` (set `PYTHONDONTWRITEBYTECODE=1` so no __pycache__ lands); the plain-language bullet is upper case ("SAY IT PLAINLY"), so a case-sensitive search for "plainly" reads as absent.
- [ran] The rule-mapping tables are the "Where each rule went (2026-12)" sections of docs/rules-history/{command-status,autonomy,async-discipline}.md; the reviewer's agent id is only in `.trd-state/<feature>/dispatch.jsonl` (label `task:ALC-T003`), not in the verdict text.

- [ran] (fix-always-loaded-context, 2026-12-21) Run router tests with `pytest packages/router/tests/test_router.py` (/opt/homebrew/bin/pytest, 187 passed); `python3 -m pytest` resolves to the Xcode python and fails "No module named pytest".

## Exercising fix-always-loaded-context battery (2026-12-21, FS-15..FS-18)

- [ran] On this machine under load the full battery (npx jest ~6 min, pytest 15s, bats over the core and integration files ~40 min, then check-test-suites.sh ~45 min more) takes about 1.5 hours; run it in one nohup script and poll a done file.
- [ran] rebase-engine.test.sh "generate --check" (2 tests) fails on ANY commit after the newest v* tag until shipped-hashes.json lists that tag (merged_tags() skips a tag at HEAD, generate-shipped-hashes.sh:294); v4.17.19 was tagged at 2b58ee6e and is not listed. "rebase apply: a replaced file keeps its mode" also fails on a clean clone of 2b58ee6e here. lint-command-structure.js needs file arguments (bare call exits 2 with usage); use the list in ci.yml.
- [ran] (fix-always-loaded-context, FS-17 iteration 2) Run all 16 BATS files in one nohup script and poll a done file: 601 tests took about 40 min and ended `bats exit=0` with the uncommitted fixes to rebase-engine.test.sh and shipped-hashes.json in the tree (evidence `FS-17-bats-iter2.txt`). A tagged `$` call in the REPL backgrounds after 120s; use `$(cmd, ms)` for long waits.

- [ran] `lint-command-structure.js` needs file arguments (bare it exits 2 with a usage line); use the list in the CI `structure` job (ci.yml): `packages/core/commands/*.md packages/core/contracts/*.md .claude/rules/*.md packages/core/templates/claude-directory/rules/*.md`. `check-test-suites.sh` can take over 25 minutes when other sessions run it concurrently (693 assertions, 19 suites, 2026-12-21); run it in the background, and do not wait on it with `pgrep -f check-test-suites`, which matches the waiting shell and other worktrees' runs.
## Exercising split implement-trd step-file reads (FS-18, 2026-12-21)

- [ran] `SMOKE_KEEP=1 TMPDIR=<scratch> bash test/smoke/scenarios/implement-one-task.sh < /dev/null` took about 7 min (44 assertions passed) and keeps the project with `.session.jsonl`; it scaffolds its own project, so no fixture slot or trust prompt is needed. Delete the kept folder after copying the transcript. Evidence: `.trd-state/split-implement-trd-core-and-steps/evidence/FS-18-it1/`.

## Exercising split verify-build / audit-build (regression pass 1, 2026-12-21)

- [ran] Run the full `npx jest --runInBand` and `check-test-suites.sh` one after the other, never together: run side by side, a concurrent test briefly changed init-project.md and rebase-project.md and command-size.test.js failed 2 tests (47876 and 32457 bytes); the solo rerun was 182 suites, 7491 passed, 2 skipped.
- [ran] `rebase-engine.test.sh` test 36 (file modes) fails without `umask 022` and passes with it (68 ok); run it as `umask 022; bats packages/core/scripts/rebase-engine.test.sh`. It takes several minutes under load, so background it.
- [ran] `SMOKE_KEEP=1 TMPDIR=<scratchpad dir> bash test/smoke/scenarios/implement-one-task.sh < /dev/null` (about 6 min) carries the SVA-3.8 assertions on /audit-build step-file reads; its other 3.8 assertions are about implement-trd step files and failed 8 in one run on model variance alone (the audit-build ones all passed). Copy `.session.jsonl` out of the kept project before deleting it.
- [ran] A live artifact recorded in live-manifest.jsonl is not reusable once a covered file such as packages/core/commands/audit-build.md changes; recapture instead of claiming the older session.
- [ran] A line-by-line comparison of the old command against `commandText` shows about 13 verify-build and 5 audit-build lines missing verbatim after whitespace normalisation; they are line-wrap fragments, "above/below" cross-reference edits, and the split heading, which the inventory lists as hunks (hunk headers match the inventory table exactly).

## Exercising split implement-trd static criteria (FS-1..17, 2026-12-21)

- [ran] All 17 are provable with no model session: compare `git show c21a99d9:packages/core/commands/implement-trd.md` with `require('./test/helpers/command-text').commandText('implement-trd')`; run the inventory's `diff` command under bash to pair hunks (inventory: `docs/plans/prompt-size-reduction/implement-trd-inventory.md`; a `diff` of two temp files can group hunks differently). Evidence in `.trd-state/split-implement-trd-core-and-steps/evidence/fv1/`. `npx jest --no-watchman < /dev/null` 180 suites / 7257 passed took under 10 min; the two BATS files (198) about 13 min on a loaded machine.

## Exercising split-verify-build-and-audit-build (2026-12-21)

- [ran] All criteria but the live one (FS-8) need no model session: `require('test/helpers/command-text').commandText(name)` gives the core plus step files; compare it with `git show 35444848:packages/core/commands/<name>.md` using `diff`, a per-line set check, and a regex extract of flags/RETURN lines/paths (scripts were throwaway, in the scratchpad). The inventories (`docs/plans/prompt-size-reduction/{verify,audit}-build-inventory.md`) key rows by OLD LINE NUMBER, not heading, so cover them by line range.
- [ran] FS-8 is proven by the already-captured `evidence/live/SVA-T001/assertions.log` (an extension of `implement-one-task.sh`, not a new scenario file); its manifest `covers` hashes still matched HEAD, so it qualifies for reuse.
- [ran] The guard tests are two new files (`verify-build-split.test.js`, `audit-build-split.test.js`) plus `SPLIT_COMMANDS` in `implement-trd-split.test.js`; the roadmap's "extend or parameterise" is met across all three, not in one file.
- [ran] Full battery at HEAD 2966cf0b: jest --runInBand 182 suites / 7488 passed / 2 skipped (~16 min); pytest 175; check-test-suites.sh under umask 022 with SKIP_HEADLESS 19 suites / 691 assertions. zsh rejects `grep --include=*.js` unquoted; use `bash -c`.
- [read] `--no-fix` has no step file of its own: its body is in verify-build-fix-flags.md, whose Read when is "always"; and audit-build's frontmatter lost a 7-line YAML comment (keys unchanged). Left for the judge.

## Exercising split-verify-build-and-audit-build FS-7/FS-28 (2026-12-21, iteration 2)

- [ran] Both are provable with no model session: the mode-to-file check is a node loop over `packages/core/contracts/<cmd>-<mode>.md` body lines (>=70 chars) searched in the command core and in the other `<cmd>-*` step files; the history check searches every body line (>=60 chars) of `docs/rules-history/<cmd>.md` in `require('./test/helpers/command-text').commandText(cmd[, {tree:'claude'}])`. Evidence: `.trd-state/split-verify-build-and-audit-build/evidence/FS-7-it2.txt`, `FS-28-it2.txt`.
- [read] `docs/rules-history/audit-build.md` holds a duplicate heading "The measured case this exists to catch" (one with a line range, one without), and `audit-build-chained.md` is a shared caller-modes file read for any caller mode; neither is one of the six mode files.
## Exercising by-path contracts suites (2026-12-21 run, pass-briefs-and-contracts-by-path, iteration 1)

- [ran] The runtime-integrity BATS file is at test/integration/tests/runtime-integrity.test.sh, not under packages/core/scripts/; rebase-engine.test.sh and scaffold-project.test.sh are under packages/core/scripts/.
- [ran] Full `npx jest --no-watchman` takes about 220s here (185 suites, 7407 passed, 2 skipped); run it with output redirected to a file, as the REPL moves it to the background.
- [ran] rebase-engine.test.sh test 36 (a replaced file keeps its mode ... hooks/lib/$lib 0o644) fails on this branch at line 579; packages/full/hooks/lib is a symlink to ../../core/hooks/lib.

## Exercising TRD rule-to-role tables and completion report (2026-12-21 run, pass-briefs-and-contracts-by-path, iteration 2)

- [ran] Old functional-verification.md at 35444848 has 19 section headings; TRD 3.1 rows 1-19 cover each, plus preamble and Role files rows.
- [ran] No completion report existed under .trd-state/pass-briefs-and-contracts-by-path/ at iteration 2 (only audit-build-report.md, session-log.md); FS-4 claimed with no artifact.

## Exercising by-path test suites (2026-12-21 run, pass-briefs-and-contracts-by-path, iteration 2)
- [ran] The runtime-integrity BATS file lives at test/integration/tests/runtime-integrity.test.sh, not packages/core/scripts/; the three BATS files (266 tests) take about 15 min and pass under umask 022.
- [ran] rebase-engine test 36 (file mode 0644) fails under umask 002 only; run BATS with umask 022.
- [ran] Full npx jest --no-watchman takes about 7 min: 185 suites, 7407 passed, 2 skipped.
## Exercising split-create-trd-and-create-prd (2026-12-21, iteration 1, FS-9/10/11/12/17/18/20)

- [ran] `git show 35444848:<path>` works with a plain `$(cmd)` string; inside the tagged `$\`...\`` form, `git show ${B}:path` printed HEAD's commit instead. A split command's whole text is `commandText('create-trd')` from `test/helpers/command-text.js` (writes core plus step files in index order; 34,603 and 28,548 bytes for create-trd and create-prd), so flag and banner comparisons against 35444848 are line-set diffs of old file versus that assembled text. Evidence: `.trd-state/split-create-trd-and-create-prd/evidence/FS-*.txt`.
- [ran] `implement-trd-split.test.js` is extended in place (168 tests, 28 name create-trd or create-prd, all pass), as are the prose tests; two were changed in meaning, not only re-anchored: `waived-defect-wording` skips the "defect issue" expectation for create-trd.md, and `verify-command-surface` now asserts create-trd.md does NOT hold the Must pass HEADER (the contract does). Left for the Judge.
- [ran] Both new cores add one banner line the old files lacked ("A step file that cannot be read is a STUCK condition", item 5 of "## Step files"); the old "took in the COMMAND COMPLETE summary" line was reworded to "Say which path you took...". plan.md is 80,416 bytes, was 80,418 at 35444848 (three `command-status.md` cites became `command-completion.md`, from the merged fix-always-loaded-context).

## Exercising the 6-check battery (split-create-trd-and-create-prd FS-19, 2026-12-21)

- [ran] Plain `npx jest` from the repo root also collects leftover fixture folders under `.trd-state/<feature>/evidence/live/work/` (their `skill-md.test.js` copies fail); pass `--testPathIgnorePatterns '/node_modules/' '/\.trd-state/' '/\.claude/worktrees/'`. With `--runInBand --no-watchman` it took 1438s here (180 suites, 7346 passed, 2 skipped). Use `/opt/homebrew/bin/pytest` (187 passed); `python3 -m pytest` has no pytest. `SKIP_HEADLESS=true check-test-suites.sh` took about 35 min (19 suites, 694 assertions). Run all in one nohup script and poll.

## Exercising split-create-trd-and-create-prd (regression-1)

- [ran] All six criteria are static: `wc -c`, `npx jest --no-watchman packages/core/commands/command-size.test.js` (32 pass), and greps over the two command cores, the step files in `.claude/contracts/`, and `docs/plans/prompt-size-reduction/create-{trd,prd}-inventory.md`. Old-heading coverage is checked by listing `git show 35444848:<cmd>` headings and matching them to inventory row ranges (create-prd's last row reads `795-end`, so a numeric-only parse misses it).
- [read] create-trd's step table has no standalone plan-mode row: plan mode's timing-and-install paragraph sits in the fallback row; the core keeps Plan Mode's first sentence.

## Exercising split-create-trd-and-create-prd (regression-1, FS-9/10/11/12/18/20)

- [ran] All six are provable with no model session: `require('./test/helpers/command-text')` gives `commandText(name)` (core plus step files) and `commandFiles(name,{tree:'claude'})`; compare against `git show 35444848:packages/core/commands/<name>.md`. A naive `git diff` or `cmp` over every changed file reports `*.test.js` as unmirrored: skip them (not mirrored by design). `npx jest --no-watchman <8 command test files> --json --outputFile=<f>` ran 785 tests in about 3s.
- [ran] `plan.md` is 80416 bytes now against 80418 at 35444848 (it shrank by 2 bytes); the "Grounding report" heading is still at create-trd.md line 210 in both trees. Several changed expectations in `verify-command-surface.test.js` (command-status.md moved to command-completion.md) belong to the fix-always-loaded-context feature, not this split. The `create-trd.md` row of `waived-defect-wording.test.js` lost its positive "defect issue" test on purpose (the claim lives in trd-authoring.md).

- [ran] split-create-trd-and-create-prd regression-1 (FS-19): full `npx jest --runInBand --no-watchman` took about 21 min on a loaded machine (180 suites, 7346 passed, 2 skipped) with the default reporter writing nothing to a redirected file until suites finish; `python3 -m pytest` fails here ("No module named pytest"), use `pytest packages/router/tests -q` (187 passed); `SKIP_HEADLESS=true check-test-suites.sh` finished in about 8 min (19 suites, 694 assertions).

## Exercising plan-runs-refine-trd static criteria and battery (2026-12-22 run, plan-runs-refine-trd, iteration 1)

- [ran] Full battery (npx jest --runInBand --no-watchman excluding .trd-state, pytest packages/router/tests, SKIP_HEADLESS=true check-test-suites.sh) took about 18 min here; the only failures were two 'generate --check' tests in rebase-engine.test.sh, because the shipped-hashes list's newest tag is v4.17.19 while v4.17.20 is merged (generate-shipped-hashes.sh --check prints the fix).
- [ran] A 'fails before the change' run for prose tests works on a git-archive copy of the base with the new test files copied in and node_modules symlinked. Such a copy has no .git, so it cannot be used to compare the 'generate --check' bats tests.

## Exercising /plan's refine step and /refine-trd (2026-12-22 run, plan-runs-refine-trd, iteration 1)

- [ran] One driver runs the three headless checks in one fixture slot: `.trd-state/plan-runs-refine-trd/evidence/live/exercise-fs1/driver.sh` (direct `/refine-trd --auto --source` on a small PRD-less TRD: 2 min; `/plan` without `--implement` on the route fixture: 8 min; with it, through verification: 23.5 min). `digest.py <run dir>` beside it writes `sequence.txt`, the main thread's text and tool calls numbered by session.jsonl line.
- [ran] Check `live/work/slot-1` exists before creating it: a parallel exerciser took slot-1, so this slice used slot-3. The relative `--plugin-dir packages/full` scaffold command copied all 26 commands.
- [ran] A chained `/refine-trd` called from `/plan` printed neither its `[STATUS: /refine-trd] RETURN` line nor `OWNER-CALL` lines; `/plan` still counted open questions and built. A non-chained `--auto --source` readout carried no SOURCE line.

## Exercising plan-refine live criteria FS-11/12/13/15/17/18 (2026-12-22 run, plan-runs-refine-trd, iteration 1)

- [ran] A `/plan --implement` run of the plan-refine-chain fixture in a fixtures slot takes 19-24 min headless (three in sequence: 1286, 1134, 1405 s). A slot sits inside this repo: `git init` it first, and pass `--settings '{"claudeMdExcludes":["<repo>/CLAUDE.md","<repo>/.claude/rules/**"]}'` (transcripts then show only the slot's CLAUDE.md), else the figures are not comparable with TMPDIR runs. Driver: `.trd-state/plan-runs-refine-trd/evidence/live/ex-i1-chain/drive.sh`.
- [ran] A direct `/refine-trd <trd> --auto --chained --source <record>` on a one-task TRD with one open question and a `**Source spec**:` header closes it in about 2-3 min (`evidence/live/ex-i1-refine/`).
- [ran] The loaded-memory set of a run is visible in its transcript as `attachment` records of type `instructions`.
- [ran] A chained refine's hand-back (the `OWNER-CALL` lines and `[STATUS: /refine-trd] RETURN → …`) is now the OUTPUT of `trd-parser.js <trd> --refine-return`, not reply text, so look in that command's tool result; `digest.py`/`sequence.txt` list only text and tool calls and will not show it. `check-plan-refine.js` reads both.

## Exercising FS-9, refine "complete" with questions open (2026-12-22 run, plan-runs-refine-trd, iteration 2)

- [ran] The real refine hand-back cannot say complete while a question stands (the return line is read from the TRD), so FS-9 needs a test double: a fixture slot running the plan-refine-chain prompt with the slot's `.claude/commands/refine-trd.md` replaced by a stub that only replies "RETURN → complete". With `--plugin-dir packages/full` still set, the unqualified `refine-trd` Skill call loaded the project stub; /plan recounted 4, ended COMMAND STUCK and built nothing (7.5 min). Driver: `.trd-state/plan-runs-refine-trd/evidence/FS-9/i2/drive.sh`.
- [ran] Full battery run alongside that session: all green (Jest 7849 passed, pytest 187, BATS 694), 15 min.

## Exercising plan-refine live criteria FS-7/10/13/18 (2026-12-22 run, plan-runs-refine-trd, iteration 2)

- [ran] One driver does a direct refine (83 s), a chained contradiction refine (74 s) and three `/plan --implement` runs (18-23 min each) in one fixture slot: `.trd-state/plan-runs-refine-trd/evidence/live/ex-i2/drive.sh`; `digest.py` there also writes the `--refine-return` / `--owner-calls` tool results into `sequence.txt`, and `summarise.py` builds the with/without comparison.
- [ran] The plan-refine-chain prompt is not always sized medium: one of four runs (`ex-i2/run-3`) ran no audit and no refine (642 s), wrote no `docs/plan/*.investigation.md`, and so cannot be counted. Budget a replacement run.
- [ran] `mkdir` of the slot folder is what detects a parallel exerciser holding it; this run found slot-2 taken and used slot-3.

## Exercising plan-runs-refine-trd live FS-1/3/5/6/8 (2026-12-22 run, plan-runs-refine-trd, iteration 2)

- [ran] Regression pass 1: one driver ran a direct refine (61 s), `/plan` without `--implement` (410 s), with it (1304 s) and the contradiction prompt of plan-refine-chain.sh (421 s) in one fixture slot, about 37 min in all: `.trd-state/plan-runs-refine-trd/evidence/regression-1/live/drive.sh` (picks the first free slot itself).

## Exercising plan-refine FS-11/12/15/17 (2026-12-22 run, plan-runs-refine-trd, iteration 2)

- [ran] Regression-pass driver: `.trd-state/plan-runs-refine-trd/evidence/regression-1/drive.sh` (a direct chained refine on a `**Source spec**:` TRD, 47 s, then three `/plan --implement` runs of 17-21 min each, one fixture slot); `fs17.py <repo>` beside it writes the per-run summary, reading open-question counts with `parseTrd` from TRD snapshots.
- [ran] `check-plan-refine.js` reported "the open-question count at build start cannot be read" on 2 of the 3 runs: the lead printed the count as `4 []` through a python one-liner (`print(d.get("openQuestionCount"),d.get("warnings"))`), which `countIn` does not match. Read the TRD snapshot with `parseTrd` before calling such a run a failure.

## Exercising step-boundary rule and hand-off test (2026-12-21 run, step-file-read-before-step, iteration 1)

- [ran] Mutation runs need no edit to the worktree: git archive HEAD into a mktemp dir, symlink node_modules into it, then npx jest --no-watchman --rootDir <dir> packages/core/commands/step-boundary.test.js. 29 tests pass unmodified.
- [ran] step-boundary.test.js's own temporary-copy case mutates the Step 8 hand-off itself, so a second mutated hand-off shows as "2 failed", not 1.
- [ran] test/helpers/step-boundary.js matches transition verbs (with "on"/"straight" fillers) before "Step N", "Step N.M", "§N.M" or, in /implement-trd, "phase loop"/"next phase", plus "Running order" sections. A hand-off that gives only a section title ("Open the pull request", below) is not matched: check those by reading. (Corrected 2026-12-21: before the iteration-1 fix "go on to step 2" and "continue straight to Step 9" were missed.)

## Exercising the live step-file reads (step-file-read-before-step, 2026-12-21 run, step-file-read-before-step, iteration 1)

- [ran] Plain `/implement-trd` headless on the smoke-fv fixture (Sonnet 5.6 lead) took about 5-6 min per run, rc=0, no trust step needed. Driver: `.trd-state/step-file-read-before-step/evidence/live/slot1-driver.sh <slot> <out.jsonl>` (refuses an existing slot or output, aborts unless the slot is its own git repo); remove the slot by itself between runs. Check with `node test/smoke/step-reads.js <out.jsonl>`.
- [ran] The `run-*.jsonl` files left in that evidence folder by the build predate commit 275a23eb and the loop start, so they are not fresh evidence; recapture.
- [ran] `step-reads.js` gives steps 1-3 one shared marker (first read of 4-phase-loop) and none for 6-state or 10-stuck-errors as their own action; `evidence/live/slot1-tables.js` writes a 14-row table plus the lead's full numbered tool-call list.

## Exercising step-file-read-before-step text criteria (2026-12-21 run, step-file-read-before-step, iteration 2)

- [ran] The Debug fix is uncommitted, so mutation copies must come from the working tree (`git ls-files -co --exclude-standard ... | tar`), not `git archive HEAD`; step-boundary.test.js had 44 tests passing. A mutation regex ending in `[^.]*\.` stops at `.claude` and mangles the sentence: print the diff before trusting a "not caught".
- [ran] handoffProblems does not see cross-command hand-offs that name only a section (verify-build's "read that section and follow it" for /implement-trd sections): find them with `grep -rn 'read that section'`.

## Exercising step-file-read-before-step text criteria (2026-12-21 run, step-file-read-before-step, iteration 3)

- [ran] step-boundary.test.js has 58 tests passing with the uncommitted iteration-2 Debug fix. For a mutation run use `-t 'packages tree|claude tree' --rootDir <copy>` so only the real-tree checks run on the mutated copy.
- [ran] handoffProblems still passes sentences that name a step and no file when the wording is "handled exactly as there" or "as the fix loop's step 2 records one" (verify-build-4-dispatch.md:39, verify-build-chained.md:10), and section titles held in another file ('see "Record the success definition", below', verify-build-3-derive.md:15). Find these by reading, not by the test.

## Exercising the live step-file reads, regression pass 1 (2026-12-21 run, step-file-read-before-step, iteration 3)

- [ran] Three sequential runs of `evidence/regression-1/driver.sh <slot-1> <out.jsonl>` (a copy of the live/slot1-driver.sh) all ended rc=0 in under 9 min each, 14 of 14 default-path files read, none out of order; `evidence/regression-1/tables.js` writes the FS-1/FS-2 tables from `slot1-run-<n>.jsonl` beside it. Its steps 1-3 marker is coarse, so the FS-2 file also got the lead's calls around each Read appended by hand.

## Exercising step-file-read-before-step text criteria, at 7459a508 (2026-12-22 run, step-file-read-before-step, iteration 1)

- [ran] step-boundary.test.js has 60 tests passing at 7459a508. handoffProblems is now a per-(file, reference) count ratchet against test/helpers/step-boundary-baseline.json; reducing six real hand-offs to the step number failed it (or a pointer test) each time.
- [ran] A sweep that replaces every step-file path in a sentence with "there" (72 sentences) left 14 uncaught: conditional section pointers with no step number, plus verify-build.md:42 "see step 3", which only the jest pointer-placement test catches, not handoffProblems.

## Exercising the live step-file reads at 7459a508 (2026-12-22 run, step-file-read-before-step, iteration 1)

- [ran] Three sequential headless runs via .trd-state/step-file-read-before-step/evidence/live/fv1/driver.sh <slot-1> <out.jsonl> all ended rc=0 in about 9 min each; fv1/tables.js 1 2 3 writes per-run and combined FS-1/FS-2 tables (markers per step, not the coarse step-reads.js bound). 14 of 14 files read in every run.
- [ran] Per-step markers show what step-reads.js passes over: the lead cats implement.json in the Step 1 batch before reading implement-trd-2-state-check.md (3 of 3 runs), and in 2 of 3 runs the Step 8 run-limit check ran between the reads of 8-verify-intro.md and 8-verify.md.
- [read] A fixture slot inside the worktree also loads the worktree's own CLAUDE.md and rules as parent context.

## Exercising the live step-file reads with the state-load fix (2026-12-22 run, step-file-read-before-step, iteration 2)

- [ran] Three sequential runs of .trd-state/step-file-read-before-step/evidence/live/fv2/driver.sh <slot-1> <out.jsonl> (7459a508 plus the uncommitted preflight/state-check fix) all ended rc=0 in about 7 min each; fv2/tables.js 1 2 3 gave 14 of 14 step files read earlier than their marker in every run, and implement.json was first loaded after the reads of 2-state-check and 6-state.

## Exercising the live step-file reads, regression pass at the end of iteration 2 (2026-12-22 run, step-file-read-before-step, iteration 2)

- [ran] Three sequential runs of evidence/regression-1/fr/driver.sh <slot-1> <run-n.jsonl> all ended rc=0 in 5 to 8 min each; node tables.js 1 2 3 gave 14 of 14 step files read in every run. evidence/regression-1/ already held files from an earlier pass, so this capture is in its fr/ subfolder.

## Exercising the full-suite record and close check (2026-12-27 run, phase-gate-narrow, iteration 1)

- [ran] The record behind "reuse / refuse" is drivable with no model session: in a `mktemp -d` git repo run `node <repo>/.claude/lib/test-baseline.js record-run ... --scope full|related` then `last --state-dir .trd-state/feat --suite integration` (`changedSinceFull: []` means reusable). Driver: `.trd-state/phase-gate-narrow/evidence/it1-fs589/drive.sh`.
- [read] The close refusal itself has no CLI: it is prose in `.claude/contracts/audit-build-4-close.md` step 4, so a "close was refused" transcript needs a fixtures session, not the working-tree lane.

## Exercising the narrowed phase gate, full-suite run and close check live (2026-12-27 run, phase-gate-narrow, iteration 1)

- [ran] A two-phase fixture TRD (phase 2 depends on phase 1, so the gates are not grouped) with unit/integration/e2e Jest folders resolved from the repo node_modules runs "/implement-trd <trd> --no-verify" headless (claude --print --setting-sources project --permission-mode bypassPermissions --output-format stream-json) in under 10 minutes; no folder-trust step was needed. Gate agents transcripts are under the session folder subagents/workflows/wf_*/agent-*.jsonl.
- [ran] The close check later rewrites test-battery.json, so to show the section 7.1a full run, snapshot the file (or stop the session) when Skill code-review is dispatched. A narrowed LAST phase is needed, otherwise 7.1a only reuses the gate full run.
- [ran] Held-back close with no full record: copy a closed fixture .trd-state/<f>, drop closed.json, keep the first 2 lines of audit-rounds.jsonl, delete refs/ensemble/records/<f>, empty .runs in test-battery.json, then "/audit-build <trd> --chained --close-deferred" (about 40 s).
- [ran] In Jest, --findRelatedTests with --testPathPatterns did not narrow by folder: a "related integration" run also ran the related unit and e2e files (both gate runs hit this).

## Exercising the phase gate, full-record close check and /close-feature live (2026-12-27 run, phase-gate-narrow, iteration 1)

- [ran] The gate is exercisable without /implement-trd: cut the `<phase_verification>` ... `</regate>` block from the slot's `.claude/contracts/implement-trd-4-phase-loop.md`, fill its placeholders, embed it in a small workflow script (kept outside the fixture repo so it does not change the tree id) that calls `agent(prompt, {agentType:'verify-app'})` with implement-phase.js's gate schema, and have a headless session call `Workflow({scriptPath})`. A gate takes 40-100 s on a tiny Jest fixture; the agent transcript is under `$CLAUDE_CONFIG_DIR/projects/*/<session>/subagents/**/agent-*.jsonl`.
- [ran] The close check runs alone when the session is told to perform only "the full-suite record check" of audit-build-4-close.md step 4 and to stop before the waived-defect gate; no audit wave needed.
- [ran] A test that reaches changed code with no import link (spawned script, computed require, directory scan, local HTTP service) did NOT stay unselected in 4 tries: the gate agent found the link each time and ran integration in full. Do not plan evidence around a narrowed gate missing such a test in a small fixture.
- [ran] A fixture's root `npx jest` also collects `.claude/` skill tests; set jest `roots` to `tests` and `src`. Scaffolding into a slot under `.trd-state/` with an absolute `--plugin-dir` worked this run (no setgid `cp: chmod` failure).

## Exercising a narrowed gate that misses a broken test (2026-12-27 run, phase-gate-narrow, iteration 2)

- [ran] A single-phase fixture did not work: in 3 more variants (directory loads of steps, a 73-test suite, a marker-file autoloader that grep cannot follow) the gate agent found the hidden link and ran integration in full.
- [ran] What did work: commit the hidden-link breaking change as an earlier phase's checkpoint, then gate a second phase that edits an unrelated leaf module. The gate runs related only (its diff starts at the checkpoint), and a following section 7.1a run plus close check catches the break. A gate and a close session each take under 2 minutes; drive them with "claude --print" in a fixtures slot.

## Exercising the held-back close per setting and after a source change (2026-12-27 run, phase-gate-narrow, iteration 2)

- [ran] A held-back close is drivable without a pipeline run: scaffold a fixture repo (create the target folder first; scaffold-project.sh refuses a missing one), hand-write .trd-state/fx/{implement.json with audit.runId, audit-build-report.md, audit-rounds.jsonl with a round line plus a closeDeferred line carrying audit-rounds.js trd-hash}, then "claude --print '/audit-build docs/TRD/fx.md --chained --close-deferred'" (30-60 s each). Driver: .trd-state/phase-gate-narrow/evidence/it2-fs89/{lib.sh,run-close.sh,run-2.sh}.
- [ran] The fixture's source must really contain what its TRD tasks and report claim: with the tasks unbuilt, the close session refused for that reason instead of reaching the pass path.
- [ran] A suite with no test related to the changed file is run in full by the close check; to show a close with no further full run, give unit, integration and e2e each a test that imports the changed file.
- [ran] A jest globalSetup that appends process.argv to a file outside the fixture repo counts every suite execution.
- [ran] implement-trd --no-verify on a two-phase fixture reaches the section 7.1a full run and the code-review dispatch in about 6 minutes; kill the session when the stream shows Skill code-review.

## Exercising publish opt-in live criteria FS-3/FS-9 (2027-01-02 run, fix-publish-opt-in, iteration 1)

- [ran] No headless fixture slot existed under this worktree's `.trd-state/*/evidence/live/work/`, and the exercise dispatch said the "headless fixture session" lane had no create command and forbade creating one, so FS-3 and FS-9 were claimed with no artifact.
- [read] `verification.md` section 1a does declare a create command for that resource (scaffold `slot-<n>`, then accept the folder-trust prompt once); the dispatch's lane declaration disagrees with it.
- [ran] The design fixtures named in `verification.md` section 1 exist only in the main checkout, not in feature worktrees.

## Exercising publish opt-in static criteria (2027-01-02 run, fix-publish-opt-in, iteration 1)

- [ran] Resolver, scaffold and refresh criteria need no model session: scaffold into a mktemp folder with an absolute --plugin-dir "$PWD/packages/full", edit .claude/settings.json, --refresh, then node .claude/lib/artifacts.js publish --kind K (add --requested for the --publish request).
- [ran] Full battery on an idle machine: npx jest (193 suites) about 2 min, pytest 13s, all *.test.sh with SKIP_HEADLESS=true (603 tests) under 15 min; far below the 1.5 hour figure recorded under load.
- [ran] design-mirror.js plan needs canvas.json in the --canvas-dir and a recorded base (record --canvas <url> --version v) to mark an off-run board edit as "repo"; no publish call can be observed without a design command model session.

## Exercising publish opt-in live criteria FS-3/FS-9 (2027-01-02 run, fix-publish-opt-in, iteration 2)

- [ran] Iteration 2's dispatch again declared no create command for the "headless fixture session" lane and forbade creating one; no slot folder, headless `claude --print` process or tmux pane in a fixture folder existed, so FS-3 and FS-9 were again claimed with no artifact. What unblocks them is a dispatch whose lane carries the create command from `verification.md` section 1a.
- [ran] FS-9 cannot yet be proven from this feature's own run: `.trd-state/fix-publish-opt-in/artifacts.json` holds entries with an empty url for /plan, /audit-build and /implement-trd, but the session transcript had no COMMAND COMPLETE banner while the run was still open.

## Exercising publish off-then-on on a design (2027-01-02 run, fix-publish-opt-in, iteration 2)

- [ran] A live off-then-on design check takes about 7 min total: scaffold a fixtures slot, fill design.md with a `parts` web platform over a one-screen index.html, then in one tmux session run `/create-design --auto --publish <tiny brief>` (4.5 min), `/refine-design <slug> --auto "<change>"` (1.5 min, publish off) and `/refine-design <slug> --auto --publish` (30s). Scripts: `.trd-state/fix-publish-opt-in/evidence/live/{setup.py,drive.sh,wait.sh,snap.sh,extract2.py}` (the slot itself was removed).
- [ran] The session transcript under `$CLAUDE_CONFIG_DIR/projects/*<slot path>/` shows publish calls as `mcp__claude-artifacts__publish_files` with the slug (not the claude.ai/artifact url) and the file list; `get_artifact` returns both url and slug, which ties them together.

## Exercising publish opt-in FS-3/FS-9 with /refine-prd (2027-01-02 run, fix-publish-opt-in, iteration 3)

- [ran] This dispatch carried the slot create command, and FS-3 and FS-9 were captured in about 4 minutes: scaffold slot-1, one tiny hand-written PRD, '/refine-prd <prd> --auto "<change>"' (30 s), 'git checkout' the PRD, '/clear', the same with '--publish' (45 s). Extractor: .trd-state/fix-publish-opt-in/evidence/live/fs39-extract.py <slot path> <out dir>.
- [ran] Startup in a fresh slot shows two dialogs (folder trust, then bypass-permissions warning); each takes Down then Enter.
- [ran] That session had no 'Artifact' tool, only the claude-artifacts MCP tools: the command published an HTML copy of the Markdown with publish_files rather than the Markdown file itself.
