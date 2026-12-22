# Pass briefs and contracts by path: measurements

Written by BYPATH-T001 on 2026-12-21 for the pass-briefs-and-contracts-by-path feature (TRD
`docs/TRD/pass-briefs-and-contracts-by-path.md`, decisions D16 and D17). Roadmap item 5 reads
its before and after figures from here.

Evidence for every figure is in `.trd-state/pass-briefs-and-contracts-by-path/evidence/live/BYPATH-T001/`
(listed in the live manifest). Reproduce with `test/smoke/scenarios/implement-by-path.sh`
(`BYPATH_MODE=after|before|probe`).

## 1. Which copy a bare `Workflow({ name })` runs (OQ-2)

**The project's copy, `.claude/workflows/verify-functional.js`, ran; the `--plugin-dir` copy did not.**

How it was measured: a copy of `packages/full` made with `cp -RL` (repository untouched) and the
scaffolded slot's `.claude/workflows/verify-functional.js` were made to differ only by a marker
appended to the first argument guard's message: `(plugin copy)` and `(slot copy)`. A headless
session started with the marked copy as `--plugin-dir`, in the marked slot, called
`Workflow({ name: "verify-functional", args: {} })`. The error the guard threw ends
`args.criteria is required and must be an array (possibly empty) (slot copy)`, and the script text
the runtime saved for that run holds the slot marker and not the plugin one
(`probe-run-record-*.json`, `probe-result.txt`).

Two things the probe showed that the TRD did not assume:

- The Workflow tool starts the run in the background, so the error is not in the tool result; it is
  in the run record the runtime writes at `<session>/workflows/wf_*.json`. The scenario reads it there.
- The probe used its own scaffolded slot (slot-3) rather than restoring slot-1's copy, so the main
  run's slot was never marked.

This closes OQ-2 and TR4: `workflow-inputs.js` checking `.claude/workflows/` (D12) checks the copy
that runs. Two probe run records are saved because the first attempt's slot was rebuilt after a
scenario fix; both name the slot copy.

## 2. Prompt length of the Exercise and Debug prompts

Method: the same harness the TRD's B008 test uses (`packages/core/workflows/test-harness.js`
running `verify-functional.js` with a stub `agent`, eight criteria, one Debug, two Exercise passes),
once with the inputs-by-path workflow and the real paths, once with the workflow at 35444848 given
the real text (the contract `functional-verification.md`, 52,269 characters; this repository's
`.claude/verification-notes.md`, 307,053; stack hints `stack.md`, `CLAUDE.md` and `verification.md`
together, 32,984). Script: the harness call in this file's method, run from the repository root.

| Prompt | Before, investigation figure at 35444848 | Before, reproduced here | After (paths) |
|---|---|---|---|
| Exercise (first pass) | 396,514 characters | 396,060 | 4,650 |
| Exercise (second pass) | not given | 395,283 | 3,873 |
| Debug | 396,408 | 396,375 | 4,848 |

The reproduced before figures differ from the investigation's by under 0.2% because the notes file
and stack hints have grown since it was measured. After, each prompt is about 1.2% of its before
length and no longer grows with the notes file.

## 3. Starting and peak input tokens per agent type (live runs)

Method: `node packages/core/scripts/token-usage.js --starts --json --root <folder holding one
symlink to the slot's project folder>`. Starting tokens are the first assistant message's input
(input + cache write + cache read); peak is the largest such sum over the transcript. Both runs
used the same two-task fixture, PRD and `verification.md` and default flags, in separate slots, one
run each: the before run with `--plugin-dir` at a worktree of 35444848, the after run with this
branch. One run each, so a median of three or fewer agents is a small sample.

| Agent type | Agents (before / after) | Starting tokens, median (before / after) | Peak input tokens, median (before / after) | Peak input tokens, max (before / after) | Prompt characters, median (before / after) | Prompt characters, max (before / after) |
|---|---|---|---|---|---|---|
| backend-implementer | 3 / 3 | 97,998 / 96,915 | 103,739 / 106,609 | 104,434 / 107,248 | 3,661 / 832 | 3,695 / 2,346 |
| verify-app | 2 / 2 | 99,662.5 / 99,650.5 | 114,867 / 109,215 | 125,075 / 113,874 | 3,357.5 / 3,277 | 4,800 / 4,885 |
| workflow-subagent | 7 / 7 | 94,026 / 94,029 | 100,407 / 100,715 | 111,139 / 109,713 | 3,421 / 3,421 | 20,036 / 20,072 |
| product-manager | 1 / 1 | 95,477 / 95,379 | 127,750 / 118,088 | 127,750 / 118,088 | 741 / 333 | 741 / 333 |
| general-purpose | 1 / 1 | 97,995 / 98,024 | 110,040 / 110,497 | 110,040 / 110,497 | 7,753 / 7,787 | 7,753 / 7,787 |

Reading it honestly:

- **Starting tokens did not move** (94,000 to 100,000 in both runs for every agent type). That floor
  is the always-loaded rules, tools and skills, which this feature does not touch (NG9).
- **Prompt length fell for implementers and the deriver**: implementer median 3,661 to 832 characters
  (the task text moved to `.trd-state/<feature>/briefs/<id>.md`), deriver 741 to 333.
- **Peak input tokens did not fall for implementers**: median 103,739 before, 106,609 after (+2,870).
  An agent that is handed paths reads the files, and the contents arrive as tool results in its
  context, so the tokens move from the first message to later turns. The saving by path is in what an
  agent that does not need a section never loads, and in the lead's context (below), not in a
  single implementer's peak.
- **The before run did not paste the contract.** The lead's own `verify-functional` arguments in the
  before transcript carry a 235-character `contract` (a sentence telling the agent to read
  `.claude/contracts/functional-verification.md`), an empty `notes` and a 294-character
  `stackHints`, not the 52,269 characters of contract text the old command's instructions describe.
  So the live before run's Exercise prompt (4,800 characters) is NOT the pasted prompt of section 2;
  the live before figures for verification agents describe what this model chose to pass that
  time, and only section 2 measures the pasted prompt. The implementer difference (task text pasted in
  the before run) is real: the before `implement-phase` arguments were 8,644 characters, after 1,878.
- The Judge prompt (the 20,000-character `workflow-subagent` row's maximum) is unchanged, as NG3
  intends.
- The after run had no Debug agent: the two criteria were met on the first pass, so Debug's by-path
  assertion is exercised by the harness test only.

## 4. Assertions of 3.10 on the after run

All 21 assertions passed on one run (`assertions.txt`): COMMAND COMPLETE banner, the
`verify-functional` Workflow call and report; both implementers named their brief and
`task-implementer.md` and both briefs exist; the Exercise first message named its three role files
and the notes; the deriver named the core and both of its role files; no implementer, deriver or
Exercise first message shared a 120-character run with its role's contract files, the rules or
CLAUDE.md (exempting KS-1, KS-2 and the scratch-folder sentence); `--starts` printed a row per agent
type. Limits of the window check on this run: the fixture project had no
`.claude/verification-notes.md` (a new project has none), so the notes were not sampled in the live
check and are covered by the harness test only.
