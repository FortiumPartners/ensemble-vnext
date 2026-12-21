# Roadmap: Smaller command prompts and subagent starts

Plan: prompt-size-reduction | Command: /plan-feature | Version: 1 | Date: 2026-12-21

## Source spec

- Split implement-trd, verify-build, create-trd, audit-build and create-prd each into a core of 20 KB or less plus step files read at the step that needs them and re-read after compaction, implement-trd first -- source: conversation: "Split each of those commands into a core file of 20 KB or less plus step reference files the command reads at the step that needs them (and re-reads after compaction)"
- Remove retired steps kept only for their reasoning; their history belongs in CHANGELOG or docs/rules-history -- source: conversation: "removing retired steps kept \"for the reasoning\""; probe: packages/core/commands/implement-trd.md:1375, :1395, :1858
- A size test fails any command core over budget -- source: conversation: "with a size test in packages/core/commands/ that fails any command core over budget"
- Check the claim that Claude Code re-attaches an invoked skill cut to 20,000 characters after compaction -- source: conversation: "that is unverified, so include a check of it"; probe: `invoked_skills` attachments in 430 local transcripts (241 compactions) show a cut at 60,000 characters on Claude Code 2.1.347 to 2.1.353. implement-trd (214,364 characters) and plan (80,023) come back cut; audit-build (about 47,900) comes back whole
- Subagents get briefs and contracts by path, each role only its slice -- source: conversation: "write task briefs and contracts to files and pass paths, giving each role only its slice"; probe: packages/core/workflows/verify-functional.js:715-717 and :1287-1289 paste the contract, the notes and the stack hints
- Every flag path and every existing test keeps working, and .claude/ stays in sync with packages/ -- source: conversation: "Every flag path and every existing test must keep working"; probe: test/integration/tests/runtime-integrity.test.sh:226 compares the copies
- Measure bytes loaded per feature and subagent start tokens before and after -- source: conversation: "Measure before and after"; probe: packages/core/hooks/dispatch-ledger.js records no token counts, so start tokens come from the subagent transcripts

### What the probes changed

- **Pasted contracts are not why most subagents start large.** Over 702 subagents in 30 days, those with a prompt under 3,000 characters still started at a median of 78,296 tokens. That floor is project rules, tool descriptions and skill descriptions. Passing files by path helps the verification stages (median 121,316 tokens when the prompt exceeds 50,000 characters) and does little for ordinary implementers.
- **The largest pasted file is the verification notes, not a contract.** .claude/verification-notes.md is 306,208 bytes, and is about three quarters of a typical 400,000-character Exercise or Debug prompt.
- **Step files belong in packages/core/contracts/.** The ship-primitive files there already work this way, and the scaffold, hash, rebase and drift checks already cover the folder (packages/core/scripts/scaffold-project.sh:478).

## Out-of-scope fence

- The always-loaded rules, CLAUDE.md and the router hint (improvement 2 in the comparison) -- reason: the request names improvements 1 and 3 only, and a separate plan written the same day, docs/plans/fix-always-loaded-context/, covers it; source: conversation, "(improvements 1 and 3 ...)"; probe, that plan's brief.md
- Splitting the other commands over 20,000 bytes: plan (80,418), init-project (47,704), rebase-project (32,285), refine-verification (23,781), refine-design (22,175), ship-build (21,437) -- reason: the request lists five commands; the size test stops these from growing; source: conversation, "Split each of those commands"
- Pruning the content of .claude/verification-notes.md -- reason: it is project knowledge the verification runs write, and choosing what to drop is a separate job (no command prunes it today); source: probe, packages/core/commands/cleanup-project.md handles CLAUDE.md design notes only
- Any change to what a command does: its steps, flags, gates, banners or defaults -- reason: the request is to cut size "without losing behaviour"; source: conversation
- Improvements 4 to 10 of the comparison (review triage, model escalation, trace check and the rest) -- reason: not requested; source: conversation
- Changes to constitution.md, stack.md, verification.md, ship.md or design.md -- reason: owner-governed files; source: CLAUDE.md, "Approval Requirements"

## Items

### 1. Split implement-trd into a core and step files

- Brief: Make /implement-trd cheap to load and able to survive compaction, for every project that runs it. Today packages/core/commands/implement-trd.md is 215,682 bytes, all loaded at invocation, and after a compaction Claude Code keeps only its first 60,000 characters (72% is lost). Split it into a core command file of 20,000 bytes or less plus one reference file per step. The core holds the step order, the rules that apply to every step, the flag table and, for each step, the instruction to read that step's file when the step starts and to read it again after a compaction or a resume; it tells the session how to find its current step from implement.json. Put the step files in packages/core/contracts/ as flat files named after the command and step, as the ship-primitive files already are: that folder is already vendored, hashed, rebased and checked for drift, whereas a file in a subfolder of .claude/commands would register as a slash command. A step file that a flag or setting makes unnecessary is not read (for example the beads, chained and resume text). Remove retired steps kept only for their reasoning (Step 7.1, the removed reviewPrompt text and the "Historical, kept for the reasoning" passage in Step 4.3, and similar), moving the history to docs/rules-history/implement-trd.md. This feature also sets the pattern the other splits reuse: a shared test helper that returns a command's core and step files joined in step order, so the existing prose tests check the same rules at their new place, and a size test in packages/core/commands/ that fails any command core over budget. A separate plan, fix-always-loaded-context, trims the always-loaded rules at about the same time: it moves some rule sections to a new file in packages/core/contracts/ and repoints the commands that cite them. If it has merged, carry its new citations into the core and step files; if it has not, keep today's citations.
  - Acceptance:
    - implement-trd.md is 20,000 bytes or less and every step file it names exists in packages/core/contracts/ and in .claude/contracts/.
    - A written inventory accounts for every instruction in the old file: in the core, in a named step file, or moved to history because its step no longer exists. None is dropped silently.
    - Every flag path (resume, continue, reconcile, verify, no-verify, include-deferred, reset-state, chained) reaches the same instructions as before.
    - The size test fails when a command core exceeds 20,000 bytes. The commands not yet split are listed by name with their size at this commit as a ceiling they may not exceed; later features remove their own names from that list.
    - No existing test is deleted or weakened; the Jest, pytest and BATS suites pass, including the test that .claude/ matches packages/.
    - A headless fixture run of /implement-trd on a small TRD completes, and its transcript shows each step file read at its step.
  - Decisions: Budget unit: 20,000 bytes, measured with wc -c: default taken under auto, owner may change it (owner call, 2026-12-21).
  - Decisions: The six other commands over budget (plan, init-project, rebase-project, refine-verification, refine-design, ship-build) are held at their current size and not split by this plan: default taken under auto (owner call, 2026-12-21).
- Dependencies: none
- How it will be checked: `npx jest packages/core/commands packages/core/contracts`, `bats test/integration/tests/runtime-integrity.test.sh packages/core/scripts/scaffold-project.test.sh`, `wc -c packages/core/commands/implement-trd.md`, and one headless fixture run whose transcript shows the step-file reads
- Route: plan
- Design items: none
- Route rigor: standard
- Deferred checks: none
- Dates: none

### 2. Split verify-build and audit-build

- Brief: Apply the core-plus-step-files split to packages/core/commands/verify-build.md (77,496 bytes; its fix loop section alone is about 12 KB) and packages/core/commands/audit-build.md (49,160 bytes; the section after the workflow returns is about 16 KB). Each becomes a core of 20,000 bytes or less with step files in packages/core/contracts/, read at the step and again after a compaction. Text that only one mode needs (criteria, chained, defer-close, close-deferred, no-fix, the fix loop) goes in a file read only in that mode. Where verify-build and /implement-trd's verification step give the same instruction, share one step file rather than keeping two copies, but only where the two are truly the same. Move history to docs/rules-history/.
  - Acceptance:
    - verify-build.md and audit-build.md are each 20,000 bytes or less and their names are gone from the size test's ceiling list.
    - A written inventory accounts for every instruction in the two old files.
    - Every mode and flag of both commands reaches the same instructions as before, including when /implement-trd or /verify-build invokes them chained.
    - No existing test is deleted or weakened; all suites pass and .claude/ matches packages/.
  - Related: Pass subagent briefs and contracts by path: it changes the arguments verify-build passes to the verification workflow; whichever merges second keeps both changes.
- Dependencies: Split implement-trd into a core and step files (code_or_schema)
- How it will be checked: `npx jest packages/core/commands packages/core/contracts packages/core/workflows`, `bats test/integration/tests/runtime-integrity.test.sh`, `wc -c` on both files, and one headless fixture run of /audit-build
- Route: plan
- Design items: none
- Route rigor: standard
- Deferred checks: none
- Dates: none

### 3. Split create-trd and create-prd

- Brief: Apply the core-plus-step-files split to packages/core/commands/create-trd.md (61,773 bytes) and packages/core/commands/create-prd.md (39,052 bytes). Much of both files is the document template and writing rules, which the author agent already reads from packages/core/contracts/trd-authoring.md and prd-authoring.md; the main session does not need a second copy. Where the command and the contract state the same rule, keep it once, in the contract. Where they differ, keep both meanings and record the difference; do not pick one silently. What the main session needs only on one path (design input, plan mode, the fallback path when the workflow is unavailable, the session fidelity check) goes in a step file read on that path. Move history to docs/rules-history/.
  - Acceptance:
    - create-trd.md and create-prd.md are each 20,000 bytes or less and their names are gone from the size test's ceiling list.
    - A written inventory accounts for every instruction in the two old files, naming the contract section for each one kept there.
    - The author agents still receive every rule they receive today.
    - No existing test is deleted or weakened; all suites pass and .claude/ matches packages/.
    - A headless fixture run of each command produces a document that the project's TRD parser and the existing audits accept.
- Dependencies: Split implement-trd into a core and step files (code_or_schema)
- How it will be checked: `npx jest packages/core/commands packages/core/contracts packages/core/workflows`, `bats test/integration/tests/runtime-integrity.test.sh`, `wc -c` on both files, and a headless fixture run of each command, with its TRD parsed by `packages/core/lib/trd-parser.js`
- Route: plan
- Design items: none
- Route rigor: standard
- Deferred checks: none
- Dates: none

### 4. Pass subagent briefs and contracts by path

- Brief: Stop pasting files into subagent prompts; write briefs to files, pass paths, and give each role only its part. Measured on this repository's transcripts from 2026-11-28 to 2026-12-19, the large prompts are the verification workflow's Exercise and Debug stages: on 2026-12-19 nearly every one was about 400,000 characters, of which about 308,000 was .claude/verification-notes.md and about 54,000 the verification contract, and prompts over 50,000 characters start at a median of 121,316 tokens. Ordinary task prompts are small (median 3,000 to 6,000 characters) and starts under 3,000 characters still cost 78,296 tokens, so do not expect ordinary implementer starts to fall much; that floor is rules, tools and skills, which this feature does not touch. Three changes. First, packages/core/workflows/verify-functional.js takes paths, not text, for the contract, the notes and the stack hints; packages/core/contracts/functional-verification.md is divided so that Exercise and Debug each read only their own part, and every rule the deriver and Judge rely on stays reachable. The notes file is too large to read whole, so tell each agent how to find the entries that matter to its criteria. The owner rulings that /verify-build adds to the notes argument are not in the notes file: they must still reach the agents. Second, /implement-trd's Step 3.5 writes each task's filled brief to a file under .trd-state/<feature>/ and packages/core/workflows/implement-phase.js dispatches a short prompt naming that path; the fixed text of packages/core/contracts/task-delegation.md is split into what the orchestrator needs and what the implementer needs. Third, the background success-definition dispatch in /implement-trd and /verify-build passes the contract by path. A brief that cannot be read is a failed task with a stated reason, never a guess. Add a report of starting tokens and prompt size per agent type to packages/core/scripts/token-usage.js, read from the transcripts, because dispatch.jsonl records no tokens.
  - Acceptance:
    - No Exercise, Debug, deriver or implementer prompt contains the text of a contract, the notes file or a rules file; each names paths.
    - Exercise and Debug prompt length no longer depends on the size of the contract, the notes file or the rules files; the before (about 406,000 characters at the longest) and after are recorded.
    - Every rule in the old task-delegation and functional-verification contracts is still read by the role it governs; a written table maps rule to role to file.
    - Owner rulings still reach the agents.
    - A project that has the new workflows but an old command file, or the reverse, fails with a clear message rather than running without its contract.
    - token-usage.js prints starting tokens and prompt size per agent type, with tests.
    - No existing test is deleted or weakened; all suites pass and .claude/ matches packages/.
    - A headless fixture run of /implement-trd, including its verification loop, completes with prompts passed by path.
  - Related: Split verify-build and audit-build: both edit the step where /verify-build dispatches the verification workflow; whichever merges second keeps both changes.
  - Decisions: .claude/verification-notes.md is passed by path but its content is not pruned here: default taken under auto (owner call, 2026-12-21).
- Dependencies: Split implement-trd into a core and step files (code_or_schema), Split verify-build and audit-build (related)
- How it will be checked: `npx jest packages/core/workflows packages/core/contracts packages/core/commands packages/core/scripts`, `bats test/integration/tests/runtime-integrity.test.sh`, a harness test on prompt length with a 306 KB notes file, and one headless fixture run whose subagent transcripts show paths instead of pasted text
- Route: plan
- Design items: none
- Route rigor: standard
- Deferred checks: none
- Dates: none

### 5. Measure the prompt-size reduction

- Brief: Measure what the four features changed and report it; ship no code. Baseline, at commit 2b58ee6e: create-prd 39,052 bytes, create-trd 61,773, implement-trd 215,682, task-delegation 11,980 and audit-build 49,160 make 377,647 bytes of command prompts per typical feature, or 455,143 with verify-build's 77,496. Subagent starts over the 30 days to 2026-12-19, by pasted prompt size: under 3,000 characters 78,296 tokens median (215 agents); 3,000 to 8,000, 78,962 (261); 8,000 to 20,000, 82,528 (112); 20,000 to 50,000, 89,531 (59); over 50,000, 121,316 (55). Run one small feature from PRD to closed in a fixture project with the merged code. From its transcripts, count the command and step-file bytes that actually entered the main conversation, counting a re-read each time, and report starting tokens per agent type. A separate plan, fix-always-loaded-context, lowers the always-loaded rules and so also lowers subagent starts: say whether it had merged, and do not credit its effect to this plan. Then force a compaction in a fixture session in the middle of /implement-trd and check that the core comes back whole and that the session re-reads its current step file before going on. Claude Code 2.1.347 to 2.1.353 cut a re-attached skill at 60,000 characters in this machine's transcripts, not the 20,000 that Superpowers claims; record the limit for the version in use.
  - Acceptance:
    - A report gives before and after for bytes loaded per feature and for starting tokens by agent type, each with its sample size and how it was counted.
    - It compares the result with the comparison document's expectation of about 120 KB per feature, and says plainly if that was not reached and why.
    - It states what survived the forced compaction, with the Claude Code version and the transcript evidence.
    - Any instruction found skipped or lost is listed as a follow-up.
- Dependencies: Split verify-build and audit-build (code_or_schema), Split create-trd and create-prd (code_or_schema), Pass subagent briefs and contracts by path (code_or_schema)
- How it will be checked: the report exists with every baseline row filled in for "after", and its compaction finding quotes the transcript
- Route: task
- Design items: none
- Route rigor: solo
- Deferred checks: none
- Dates: none

## Open questions

- Should the six other commands over 20,000 bytes also be split? -- assumption: no, hold them at their current size; asked of: owner (owner's call, default taken under auto). /plan matters most: it is cut by a quarter after a compaction
- Is the budget 20,000 bytes or 20 KiB (20,480)? -- assumption: 20,000 bytes; asked of: owner (owner's call, default taken under auto)
- Do the always-loaded rules, part of every subagent's starting size, get cut too? -- assumption: yes, by the separate plan fix-always-loaded-context; asked of: none, settled by source docs/plans/fix-always-loaded-context/brief.md
- Should the 306 KB verification notes file be pruned? -- assumption: not here, only passed by path; asked of: owner (owner's call, default taken under auto)
