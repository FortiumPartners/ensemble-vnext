<task>
  <id>AMEND-001</id>
  <description>Add tests to packages/core/contracts/functional-verification.test.js that pin each functional-verification heading to the role file that holds it (audit finding on O3). Today's tests run on the joined text, so a rule could move to the wrong role's file and every test would still pass.</description>
</task>

<context>
  <trd_file>docs/TRD/pass-briefs-and-contracts-by-path.md</trd_file>
  <strategy>tdd</strategy>
  <quality_gates><unit_coverage>60%</unit_coverage><integration_coverage>50%</integration_coverage></quality_gates>
  <completed_tasks>BYPATH-B001, BYPATH-B002, BYPATH-B003, BYPATH-B004, BYPATH-B005, BYPATH-B006, BYPATH-B007, BYPATH-B008, BYPATH-B009, BYPATH-B010, BYPATH-D001, BYPATH-T001</completed_tasks>
</context>

<grounding>
<touches>packages/core/contracts/functional-verification.test.js</touches>
<reuse>`contractFiles('functional-verification')` and `contractText` from test/helpers/command-text.js; the existing heading-uniqueness test near line 396-402 and the D14 existence-and-parity tests B006 added in the same file [read]</reuse>
<follow>the D14 tests in the same file</follow>
<decision>size: about 42 files touched in packages/, docs/ and test/ (10 new, 32 edited), plus about 19 .claude/ mirrors.

Pass the contracts, the notes and the rules by path; split both contracts so each role reads only its own files; a mixed-version install stops with a message naming /rebase-project. Task briefs are written under .trd-state/<feature>/briefs/. Owner rulings travel in their own file. The notes file is searched by section, never pruned here. The TRD body holds the full decisions (D1 onward).

predecessor: the implement-trd core and step files split (PR #287) already provides: the flat contract folder, test/helpers/command-text.js, command-size.test.js - reused, not rebuilt.
absorbed: the v4.17.19 entry missing from shipped-hashes.json - two shell tests fail on main without it  [BLOCKS]
not absorbed: the design workflows that still paste design text - this works without it</decision>
<careful>Add tests only: delete or loosen nothing. Read each of the five files separately (packages/core/contracts/functional-verification{,-derive,-evidence,-exercise,-debug}.md) and pin, per file, the level-2 headings TRD §3.1 assigns it: the core keeps rows 0, 1, 11, 15, 16, 17 (S-1, the credential rule, stays in the core); S-3 and the stack-hint rows go to the exercise file; the cause vocabulary, cause keys and the debugger's brief to the debug file; the deriving section to the derive file; check criteria to the evidence file. Take the real assignment from the files as they are on disk and from TRD §3.1, and report any heading that is not where §3.1 puts it instead of moving it. A test must fail if a heading moves to another file. Do not edit the contract files. Do not commit.</careful>
</grounding>

<scope_boundaries>
<non_goals>
| ID | Non-Goal | Rationale |
|----|----------|-----------|
| NG1 | Pruning or restructuring the content of .claude/verification-notes.md | Roadmap fence and item 4 decision (owner call, 2026-12-21); investigation "not absorbed" |
| NG2 | Passing the `checks` argument (verification skills' SKILL.md text) by path | Investigation "not absorbed": not a contract, notes or rules file, and already sliced per criterion |
| NG3 | Giving the Judge the owner rulings, or any contract text | Investigation "not absorbed" and OQ-1: it would change what a verdict is |
| NG4 | The always-loaded rules, CLAUDE.md and the router hint | Roadmap fence; covered by docs/plans/fix-always-loaded-context/ |
| NG5 | Splitting any command file, including verify-build.md and audit-build.md | Roadmap fence and item 2 |
| NG6 | Any change to a command's steps, flags, gates, banners or defaults beyond O5's refusal | Roadmap fence (O11) |
| NG7 | Measuring bytes loaded per feature across the whole pipeline | Roadmap item 5 |
| NG8 | Changes to constitution.md, stack.md, verification.md, ship.md or design.md | Roadmap fence: owner-governed files |
| NG9 | Lowering ordinary implementer start tokens | Roadmap item 4 brief: that floor is rules, tools and skills, which this feature does not touch |
| NG10 | Passing the design workflows' inputs by path: `create-design.js`, `audit-design.js` and `sync-design.js` still paste rules, conventions, rubric and capture text (args such as `designRules`, `conventions`, `rubric`, `capture`) [read]. No new source test is added for them | Adversarial review of this TRD, decision 3 (2026-12-21); roadmap item 4 names the verification workflow, `implement-phase.js` and the derive dispatches only |
</non_goals>
<instruction>
    If the task requirements or your implementation approach would address any
    non-goal item, STOP and report the scope conflict. Do not proceed with
    work that falls outside the defined scope.
  </instruction>
</scope_boundaries>

<objective>
For each of the five contract files a test lists the exact level-2 headings it must hold and asserts those headings are present in that file and in no other of the five (the credential rule S-1 pinned to the core). Mutation check: show that moving one heading to another file fails a test. No existing test is deleted or weakened; npx jest packages/core/contracts/functional-verification.test.js passes.
</objective>

<skills>
<matched>jest</matched>
</skills>

<strategy_instructions>
Strategy is: tdd — write the failing test and the minimal fix within this task; do not add beyond what the test requires, and do not refactor. No separate RED stage runs: write the failing test yourself first.
</strategy_instructions>

<deliverables>
1. Implementation complete per objective
2. Every file changed, with paths
3. Tests written
4. Brief outcome summary
5. Anything deleted under <replaces> (empty here)
6. Any [inferred] grounding you checked, and what you found
7. Scope compliance confirmation
8. Skills used and rules applied
</deliverables>

<check_battery>
  <unit>npx jest packages/core/contracts/functional-verification.test.js</unit>
  <instruction>Run the command above. On failure, debug it yourself (5 Whys, fix, re-run) before returning; report "failed" only if still red after a real attempt. No existing test may be deleted or weakened. NEVER run a live, model-spending check (anything that starts claude sessions).</instruction>
</check_battery>

<discovered>
<instruction>If you find work this task does not cover, RECORD it and carry on; do not fix it: node -e 'require("./.claude/lib/discovered").record(".trd-state/pass-briefs-and-contracts-by-path",{kind:"bug|scope-conflict|stale-grounding|gap|risk",foundBy:"AMEND-001",phase:3,summary:"one line",file:"path",evidence:"how you know"})'</instruction>
</discovered>
