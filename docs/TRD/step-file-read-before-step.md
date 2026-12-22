# TRD: step-file-read-before-step

**Source PRD**: None — defect (brief in the /plan invocation, 2026-12-21)

## Objectives

| ID | Objective | Source | Must pass |
|----|-----------|--------|-----------|
| O1 | Each of the five split commands tells the run, at the start of every step, to Read that step's file(s) before anything else in the step, even if the step seems familiar | the brief's Actual and cause sections, 2026-12-21 | yes |
| O2 | Every hand-off from one step to another names the file to open next | the brief, 2026-12-21 | yes |
| O3 | A test fails when a core lacks the boundary rule or a hand-off names a step but no file | the brief, 2026-12-21 | yes |
| O4 | Plain `/implement-trd` reads all 14 default-path step files, each before its step's marker action, in 3 live headless fixture runs | the brief, 2026-12-21 | yes |

## Reproduction

### Steps
Run plain `/implement-trd` headless on a fixture TRD; list the `contracts/` files the lead read, in order.

### Actual
3 of 14 runs in the 4.17.20 comparison ran a step (verification, or a checkpoint commit) without reading its file. Root cause [read]: the core says to open a file "only when its step first starts" but nothing marks where a step starts, and hand-offs in the step files name a step number, never the file.

### Expected
All 14 default-path files read, each before its step's first action.

## Decision

Add one boundary rule to each core's step-file rules ("before anything else in this step, Read its file(s)") and make each hand-off name the next file. Rule 1's pinned wording stays; the rule is appended, not renumbered. NOT a new rule number: other text cites rules 3 and 4. Compaction-recovery sentences name no files (a file table beside them does).

## Non-Goals

Reducing bytes read; double reads inside a run. Live runs of the other four commands.

## Verification Artifacts

None apply — a prompt-text change checked by a static test and live transcripts.

## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-1 | Does a whole-file shell cat count as a read in the live proof? | Yes, listed apart, never failed | owner-only |

## Master Task List

| Task ID | Description | Serves | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------------|---------------------|
| FIX-001 | Add the boundary rule to the five cores' step-file rules and name the next file in every hand-off, mirrored into .claude/ | O1, O2 | None | grep for "before anything else in this step" finds it in all five cores; the mirror tests pass |
| FIX-002 | Add the step-boundary helper and Jest test; shown failing on the HEAD tree, passing now | O3 | FIX-001 | the test fails on a copy of the pre-change tree and passes on this one |
| FIX-003 | Add the transcript extractor and its test; run plain /implement-trd three times headless | O4 | FIX-001 | extractor reports 0 missing and 0 out-of-order across 3 transcripts |
| AMEND-001 | B1: name the file in each hand-off that lacks one (verify-build-3-derive.md:15, verify-build-chained.md:10, verify-build-2-preflight-inputs.md:20-21 (read only that step), verify-build-4-dispatch.md:38-39, verify-build-5-report.md:66-67, implement-trd-1-preflight.md:97); mirror into .claude/ — promoted from a gap discovery found by verify-build --fix [plan:B1 @ 2026-12-22T07:51:00Z] | plan blocker B1 | None | B1: name the file in each hand-off that lacks one (verify-build-3-derive.md:15, verify-build-chained.md:10, verify-build-2-preflight-inputs.md:20-21 (read only that step), verify-build-4-dispatch.md:38-39, verify-build-5-report.md:66-67, implement-trd-1-preflight.md:97); mirror into .claude/ no longer holds |
| AMEND-002 | B2: replace verb-list match with: any sentence referring to a step/section held in another file fails unless it names that file; short explicit exception list with reasons; name the file in what it newly finds; show it fails when implement-trd-3-derive.md:7 loses its file name (`test/helpers/step-boundary.js`, `packages/core/commands/step-boundary.test.js`) — promoted from a gap discovery found by verify-build --fix [plan:B2 @ 2026-12-22T07:51:00Z] | plan blocker B2 | AMEND-001 | B2: replace verb-list match with: any sentence referring to a step/section held in another file fails unless it names that file; short explicit exception list with reasons; name the file in what it newly finds; show it fails when implement-trd-3-derive.md:7 loses its file name no longer holds |
| AMEND-003 | [defect] /verify-build's input-reading step hands off to the derive step with only 'See 3a.' and does not name verify-build-3-derive.md; verify-build-chained.md has the same bare '3a'. Name the file in both, in packages/core and .claude. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/verify-build-2-preflight-inputs.md:44-45 ('Absent -> DERIVE it, then proceed. See 3a.'); packages/core/contracts/verify-build-chained.md:15 ('the evidence step in 3a'); the 3a heading is packages/core/contracts/verify-build-3-derive.md:1.) | amendment — no objective recorded | None | [defect] /verify-build's input-reading step hands off to the derive step with only 'See 3a.' and does not name verify-build-3-derive.md; verify-build-chained.md has the same bare '3a'. Name the file in both, in packages/core and .claude. no longer holds |
| AMEND-004 | [defect] Two more hand-offs name no file: /implement-trd section 8.4 carries results 'into Step 9' on the normal verification path without naming implement-trd-9-completion.md, and the /verify-build fix loop's step 6 says to emit the readout without naming verify-build-readout.md. Covering task: FIX-001. The 6 live runs on the final wording did read implement-trd-9-completion.md. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/implement-trd-8-verify.md:547 and :588; that file names implement-trd-9-completion.md only at lines 19, 54 and 80, all not-run or resume exits. packages/core/contracts/verify-build-fix-loop.md:126-129 mentions 'the Readout' with no file.) | amendment — no objective recorded | None | [defect] Two more hand-offs name no file: /implement-trd section 8.4 carries results 'into Step 9' on the normal verification path without naming implement-trd-9-completion.md, and the /verify-build fix loop's step 6 says to emit the readout without naming verify-build-readout.md. Covering task: FIX-001. The 6 live runs on the final wording did read implement-trd-9-completion.md. no longer holds |
| AMEND-005 | [defect] The hand-off test is a per-file, per-reference count that accepts 466 existing file-less references with no reasons, not the 'fails unless it names the file, short exception list with reasons' rule the task requires. Real file-less hand-offs pass it, so objective O3 is not fully met. The count approach is recorded as an OWNER-CALL; the owner may accept it by changing the task, but the bar — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/helpers/step-boundary.js ratchetProblems; test/helpers/step-boundary-baseline.json (counts sum to 466). Probe on a temporary copy: appending 'Now go to 3a and derive it.' to verify-build-2-preflight-inputs.md gave 0 problems; replacing one Step 9 mention in implement-trd-8-verify.md with 'Now continue to Step 9.' gave 0 problems. OWNER-CALL in .trd-state/step-file-read-before-step/discovered.) | amendment — no objective recorded | AMEND-003, AMEND-004 | [defect] The hand-off test is a per-file, per-reference count that accepts 466 existing file-less references with no reasons, not the 'fails unless it names the file, short exception list with reasons' rule the task requires. Real file-less hand-offs pass it, so objective O3 is not fully met. The count approach is recorded as an OWNER-CALL; the owner may accept it by changing the task, but the bar no longer holds |
| AMEND-006 | [test-gap] The transcript checker has no order check for the 10-stuck-errors file, so a late read of it is not reported. Covering task: FIX-003. The live runs did read it before the first implement-phase workflow. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/smoke/step-reads.js:93-112 has no 10-stuck-errors entry. Probe: moving that read to just before the COMMAND COMPLETE banner in evidence/regression-1/fr/run-1.jsonl still returned ok: true with nothing out of order.) | amendment — no objective recorded | None | [test-gap] The transcript checker has no order check for the 10-stuck-errors file, so a late read of it is not reported. Covering task: FIX-003. The live runs did read it before the first implement-phase workflow. no longer holds |
| AMEND-007 | [test-gap] The checker bounds 1-preflight, 3-parse, 3-delegation, 3-derive and 3-environment only by the first read of the phase-loop file, not by each step's own first action. Per-step markers exist only in an evidence script outside the test suite. 2-state-check and 6-state do have their own marker. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/smoke/step-reads.js:24 and :105-110; the stricter markers are in .trd-state/step-file-read-before-step/evidence/live/fv2/tables.js, whose FS-2-order.txt shows 14 of 14 read earlier in all 3 runs.) | amendment — no objective recorded | AMEND-006 | [test-gap] The checker bounds 1-preflight, 3-parse, 3-delegation, 3-derive and 3-environment only by the first read of the phase-loop file, not by each step's own first action. Per-step markers exist only in an evidence script outside the test suite. 2-state-check and 6-state do have their own marker. no longer holds |
| AMEND-008 | [test-gap] The must-pass live proof (plain /implement-trd reads all 14 default-path step files, each before its step's marker action, in 3 live runs) has not been repeated on the current wording. Run plain /implement-trd 3 times headless on the current step files and check the transcripts with test/smoke/step-reads.js. Covering task: FIX-003. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: The step-file text read in 3 of the last 6 transcripts (evidence/live/fv2/run-1, evidence/regression-1/fr/run-1 and run-3) matches commit 059d9a10 line for line and lacks the later lines; none of the 6 contains the new hand-off phrases searched for. The newest run ended 2026-12-22T09:48:57Z; 4b933d09 (10:05Z) and 42db4e8c (10:14Z) then changed implement-trd-1-preflight, 3-environment, 7-review-aud) | amendment — no objective recorded | None | [test-gap] The must-pass live proof (plain /implement-trd reads all 14 default-path step files, each before its step's marker action, in 3 live runs) has not been repeated on the current wording. Run plain /implement-trd 3 times headless on the current step files and check the transcripts with test/smoke/step-reads.js. Covering task: FIX-003. no longer holds |

## Task Grounding

### FIX-001
- **Touches:** `packages/core/commands/implement-trd.md`, `packages/core/commands/verify-build.md`, `packages/core/commands/audit-build.md`, `packages/core/commands/create-trd.md`, `packages/core/commands/create-prd.md`, `packages/core/contracts/implement-trd-4-phase-loop.md`, `packages/core/contracts/implement-trd-7-review-audit.md`, `packages/core/contracts/implement-trd-8-verify-intro.md`, `packages/core/contracts/implement-trd-8-verify.md`
- **Reuse:** the existing "## Step files" rules [read]
- **Replaces:** nothing
- **Follow:** mirror every edit into `.claude/`; implement-trd.md and create-trd.md sit within bytes of the 20000 limit [ran]
- **Careful:** implement-trd-split.test.js pins rule 1's sentences and the compaction-recovery sentences [ran]

### FIX-002
- **Touches:** `test/helpers/step-boundary.js`, `packages/core/commands/step-boundary.test.js`
- **Reuse:** `stepIndex` and `commandFiles` in `test/helpers/command-text.js` [read]
- **Replaces:** nothing
- **Follow:** each check takes a root, as the existing split tests do [read]
- **Careful:** case of "Step"/"step" separates the fix loop's steps from the command's [ran]

### FIX-003
- **Touches:** `test/smoke/step-reads.js`, `test/smoke/step-reads.test.js`
- **Reuse:** `smoke_claude` in `test/smoke/lib/project.sh` [read]
- **Replaces:** nothing
- **Follow:** the fixtures row of verification.md [read]
- **Careful:** the fixture branch must be named `feature/<trd>/<session>` or plain /implement-trd stops on "no TRD resolves" [ran]

### AMEND-001

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

### AMEND-002

- **Touches:** `test/helpers/step-boundary.js`, `packages/core/commands/step-boundary.test.js`

### AMEND-003

- **Touches:** `packages/core/contracts/verify-build-2-preflight-inputs.md`, `.claude/contracts/verify-build-2-preflight-inputs.md`, `packages/core/contracts/verify-build-chained.md`, `.claude/contracts/verify-build-chained.md`
- **Careful:** step-boundary.test.js compares a stored baseline; update it only for sentences this task changes

### AMEND-004

- **Touches:** `packages/core/contracts/implement-trd-8-verify.md`, `.claude/contracts/implement-trd-8-verify.md`, `packages/core/contracts/verify-build-fix-loop.md`, `.claude/contracts/verify-build-fix-loop.md`
- **Careful:** step-boundary.test.js compares a stored baseline; update it only for sentences this task changes

### AMEND-005

- **Touches:** `test/helpers/step-boundary.js`, `test/helpers/step-boundary-baseline.json`, `packages/core/commands/step-boundary.test.js`
- **Careful:** keep the stored-baseline approach (the recorded OWNER-CALL; the literal rule flags about 287 sentences). Close both probed misses: a new bare sub-step reference such as "Now go to 3a and derive it." must fail, and so must swapping one file-less reference for another (for example by storing the referring sentences, not counts). Add a test for each probe.

### AMEND-006

- **Touches:** `test/smoke/step-reads.js`, `test/smoke/step-reads.test.js`
- **Careful:** the recorded transcripts are under `.trd-state/step-file-read-before-step/evidence/`; re-run the checker on the final-wording ones and report the result

### AMEND-007

- **Touches:** `test/smoke/step-reads.js`, `test/smoke/step-reads.test.js`
- **Reuse:** the per-step markers in `.trd-state/step-file-read-before-step/evidence/live/fv2/tables.js`
- **Careful:** the recorded transcripts are under `.trd-state/step-file-read-before-step/evidence/`; re-run the checker on the final-wording ones and report the result

### AMEND-008

- **Careful:** no `file` was recorded for this discovery, so no `Touches` field is written here — the file-conflict guard in `task-graph.js` cannot protect this task from a concurrent one until an owner fills in `Touches` by hand. Until then this task has no inferred conflict edges and may be scheduled alongside anything.

## Could Not Verify

- **How often the skip still happens in plain `/implement-trd`.** The 3 live runs on the final wording (commit 97feeb57) read all 14 files, none late by the checker (in one, the environment step's marker action never happened, so that one order was not checked). On the wording just before it (b767843c), 1 of 3 runs read the verification step file after the run-limit check; the verification intro was reworded to put the read first. The earlier skip rate was 3 of 14 runs, at which 3 clean runs in a row would happen by chance about half the time. So the skip is less likely, not ruled out.
- **Live behaviour of the other four split commands** (`/verify-build`, `/audit-build`, `/create-trd`, `/create-prd`). No live run was made or audited: Non-Goals excludes it. Their wording was checked by reading and by the static test only.
- **Whether every stored file-less sentence is harmless.** The hand-off test accepts a stored list of 471 references (311 different sentences) in `test/helpers/step-boundary-baseline.json`. The audit searched them for hand-off wording and read the matches; it did not read all of them.
- **Fit to product requirements.** No PRD exists for this defect fix, so the audit checked the code against this TRD only.
- **Anything outside the second audit's scope.** That audit checked only the first audit's defects and the files changed since commit 059d9a10. It did not re-check the rest.
