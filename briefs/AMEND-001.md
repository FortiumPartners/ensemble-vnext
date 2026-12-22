<task>
  <id>AMEND-001</id>
  <description>Name the file in each step-to-step hand-off that lacks one.</description>
</task>

<context>
  <trd_file>docs/TRD/step-file-read-before-step.md</trd_file>
  <strategy>bug-fix</strategy>
  <quality_gates><unit_coverage>60%</unit_coverage><integration_coverage>50%</integration_coverage></quality_gates>
  <completed_tasks>FIX-001, FIX-002, FIX-003 (delivered in commit 275a23eb)</completed_tasks>
</context>

<grounding>
  <touches>the six packages/core/contracts/ files named above and their .claude/contracts/ copies</touches>
  <follow>Mirror every edit under packages/core/ into its .claude/ copy (byte-identical; mirror tests enforce it). [read]</follow>
  <careful>packages/core/commands/implement-trd.md and create-trd.md sit within bytes of the 20000-byte limit; packages/core/commands/implement-trd-split.test.js pins rule 1's sentences and the compaction-recovery sentences; capital "Step" vs lowercase "step" separates the command's steps from the fix loop's. Read the existing test helpers (test/helpers/step-boundary.js, test/helpers/command-text.js) first.</careful>
  <decision>Each hand-off from one step to another names the file to open next. The boundary rule already in each core stays as worded. Compaction-recovery sentences name no files (a file table beside them does).</decision>
</grounding>

<scope_boundaries><non_goals>Reducing bytes read; preventing double reads inside a run; live runs of the other four commands.</non_goals></scope_boundaries>

<objective>
Each of these names the file to open (as a path, in the same sentence), in packages/core/contracts/ and the .claude/contracts/ copy:
- verify-build-3-derive.md:15 'record it (see "Record the success definition", below)' — that section is in verify-build-3-checks-lanes.md
- verify-build-chained.md:10 and verify-build-2-preflight-inputs.md:20-21 'as the fix loop's step 2 records one' — in verify-build-fix-loop.md; say to read only that step, since a --chained run does not otherwise open the fix loop (check the core's Read-when table and rule 1 are not contradicted)
- verify-build-4-dispatch.md:38-39 'the step 1b refusal, handled exactly as there' — in verify-build-1-resolve.md
- verify-build-5-report.md:66-67 'as in step 1b' — same file
- implement-trd-1-preflight.md:97 'see that step's Error Handling' — in implement-trd-10-stuck-errors.md (verify which file holds that Error Handling before naming it)
Line numbers may be off by a few; locate by the quoted text. Existing tests stay green.
</objective>

<skills><matched>none</matched></skills>

<strategy_instructions>Strategy is: bug-fix — reproduce, write or tighten the failing test that captures it, apply the minimal fix.</strategy_instructions>

<deliverables>
1. Implementation complete per objective
2. Every file changed, with paths
3. Tests written
4. Brief outcome summary
7. Scope compliance confirmation
</deliverables>

<check_battery>
  <unit>npx jest packages/core/commands/ test/smoke/step-reads.test.js</unit>
  <instruction>Run against your changes; on failure debug it yourself before returning. NEVER run a live model-spending check (claude -p, test/smoke/run-smoke.sh).</instruction>
</check_battery>

<discovered><instruction>If you find work outside this task, record it, do not fix it: node -e 'require("./.claude/lib/discovered").record(".trd-state/step-file-read-before-step",{kind:"gap",foundBy:"AMEND-001",phase:1,summary:"..."})'</instruction></discovered>
