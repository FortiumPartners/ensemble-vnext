<task>
  <id>AMEND-005</id>
  <description>[defect] The hand-off test is a per-file, per-reference count that accepts 466 existing file-less references with no reasons, not the 'fails unless it names the file, short exception list with reasons' rule the task requires. Real file-less hand-offs pass it, so objective O3 is not fully met. The count approach is recorded as an OWNER-CALL; the owner may accept it by changing the task, but the bar — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/helpers/step-boundary.js ratchetProblems; test/helpers/step-boundary-baseline.json (counts sum to 466). Probe on a temporary copy: appending 'Now go to 3a and derive it.' to verify-build-2-preflight-inputs.md gave 0 problems; replacing one Step 9 mention in implement-trd-8-verify.md with 'Now continue to Step 9.' gave 0 problems. OWNER-CALL in .trd-state/step-file-read-before-step/discovered.)</description>
</task>

<context>
  <trd_file>docs/TRD/step-file-read-before-step.md</trd_file>
  <strategy>bug-fix</strategy>
  <quality_gates>
    <unit_coverage>60%</unit_coverage>
    <integration_coverage>50%</integration_coverage>
  </quality_gates>
  <completed_tasks>FIX-001, FIX-002, FIX-003, AMEND-001, AMEND-002</completed_tasks>
</context>

<grounding>
  <touches>test/helpers/step-boundary.js
test/helpers/step-boundary-baseline.json
packages/core/commands/step-boundary.test.js</touches>
  <careful>keep the stored-baseline approach (the recorded OWNER-CALL; the literal rule flags about 287 sentences). Close both probed misses: a new bare sub-step reference such as "Now go to 3a and derive it." must fail, and so must swapping one file-less reference for another (for example by storing the referring sentences, not counts). Add a test for each probe.</careful>
  <decision>Add one boundary rule to each core's step-file rules ("before anything else in this step, Read its file(s)") and make each hand-off name the next file. Rule 1's pinned wording stays; the rule is appended, not renumbered. NOT a new rule number: other text cites rules 3 and 4. Compaction-recovery sentences name no files (a file table beside them does).</decision>
</grounding>

<scope_boundaries>
  <non_goals>Reducing bytes read; double reads inside a run. Live runs of the other four commands.</non_goals>
</scope_boundaries>

<objective>
[defect] The hand-off test is a per-file, per-reference count that accepts 466 existing file-less references with no reasons, not the 'fails unless it names the file, short exception list with reasons' rule the task requires. Real file-less hand-offs pass it, so objective O3 is not fully met. The count approach is recorded as an OWNER-CALL; the owner may accept it by changing the task, but the bar no longer holds
</objective>

<skills>
  <matched>jest</matched>
</skills>

<strategy_instructions>
Strategy is: bug-fix. REPRODUCE the bug, write or extend a failing test that captures it, then apply the minimal fix. Command and step files under packages/core/ are mirrored into .claude/ (a mirror test enforces it).
</strategy_instructions>

<deliverables>
1. Implementation complete per objective
2. Every file changed, with paths, and every instance of the weakness you fixed
3. Tests written
4. Brief outcome summary
5. Scope compliance confirmation
</deliverables>

<check_battery>
  <unit>npx jest packages/core/commands test/smoke/step-reads.test.js</unit>
  <instruction>
    Run the commands above against files you changed. On failure, debug it yourself (5 Whys, fix, re-run) before returning. Only report "failed" if the battery is still red after you've genuinely tried. No separate debugging agent is spawned.
    NEVER run a live, model-spending check — anything that starts `claude` sessions. Report such a check "not run".
    Do not commit; the orchestrator commits.
  </instruction>
</check_battery>

<discovered>
  <instruction>
    If you find work this task does not cover, RECORD it and carry on. Do not fix it or spawn an agent:
      node -e 'require("./.claude/lib/discovered").record(".trd-state/step-file-read-before-step", {kind:"gap", foundBy:"AMEND-005", phase:1, summary:"one line", file:"path", evidence:"how you know"})'
  </instruction>
</discovered>
