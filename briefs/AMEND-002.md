<task>
  <id>AMEND-002</id>
  <description>Replace the verb-list hand-off check with the opposite rule.</description>
</task>

<context>
  <trd_file>docs/TRD/step-file-read-before-step.md</trd_file>
  <strategy>bug-fix</strategy>
  <quality_gates><unit_coverage>60%</unit_coverage><integration_coverage>50%</integration_coverage></quality_gates>
  <completed_tasks>FIX-001, FIX-002, FIX-003 (delivered in commit 275a23eb), AMEND-001</completed_tasks>
</context>

<grounding>
  <touches>test/helpers/step-boundary.js, packages/core/commands/step-boundary.test.js, plus any step file the new rule flags (and its .claude/ copy)</touches>
  <follow>Mirror every edit under packages/core/ into its .claude/ copy (byte-identical; mirror tests enforce it). [read]</follow>
  <careful>packages/core/commands/implement-trd.md and create-trd.md sit within bytes of the 20000-byte limit; packages/core/commands/implement-trd-split.test.js pins rule 1's sentences and the compaction-recovery sentences; capital "Step" vs lowercase "step" separates the command's steps from the fix loop's. Read the existing test helpers (test/helpers/step-boundary.js, test/helpers/command-text.js) first.</careful>
  <decision>Each hand-off from one step to another names the file to open next. The boundary rule already in each core stays as worded. Compaction-recovery sentences name no files (a file table beside them does).</decision>
</grounding>

<scope_boundaries><non_goals>Reducing bytes read; preventing double reads inside a run; live runs of the other four commands.</non_goals></scope_boundaries>

<objective>
The orchestrator's decision, replacing the earlier "every sentence must name the file" rule (which flags ~287 sentences, mostly mere mentions): a RATCHET on file-less references, with no verb list.
In test/helpers/step-boundary.js: find every reference in the split commands' cores and step files to a step, § section or titled section held in ANOTHER file, where the same sentence does not name that file. Count them per (source file, reference token). Commit those counts as a baseline (a small data file beside the helper, e.g. test/helpers/step-boundary-baseline.json, or a constant). The test fails when any count exceeds its baseline (or a new pair appears), and the failure message prints the offending sentences and says: name the file, or, if it is not a hand-off (a value mention or a TRD section citation), update the baseline. Also fail when a baseline entry is higher than the current count (so it only shrinks), with a one-line regenerate instruction. This replaces the verb-list match; delete the old verb-pattern code and its now-dead tests. Keep the missing-boundary-rule test.
Before committing the baseline, review its entries: any that DIRECTS the reader to go to or follow another file's step or section (a real hand-off) gets the file named instead (packages/core and the .claude/ copy) rather than being baselined. Value mentions ("Step 9's ISSUES") stay baselined and unedited.
Prove on throwaway copies that each of these fails, naming the sentence: removing the file name from "§3.6a (.claude/contracts/implement-trd-3-environment.md)" at implement-trd-3-derive.md:7; reducing "exactly as the fix loop's step 2 records one" (verify-build-chained.md) to file-less form; same for "the step 1b refusal" (verify-build-4-dispatch.md); adding a brand new wording such as "carry on from §8.3" to a step file that does not hold it. The unmodified tree passes. The baseline must not be shipped as part of any command or contract.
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

<discovered><instruction>If you find work outside this task, record it, do not fix it: node -e 'require("./.claude/lib/discovered").record(".trd-state/step-file-read-before-step",{kind:"gap",foundBy:"AMEND-002",phase:1,summary:"..."})'</instruction></discovered>
