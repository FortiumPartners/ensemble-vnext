<task>
  <id>AMEND-004</id>
  <description>[defect] Two more hand-offs name no file: /implement-trd section 8.4 carries results 'into Step 9' on the normal verification path without naming implement-trd-9-completion.md, and the /verify-build fix loop's step 6 says to emit the readout without naming verify-build-readout.md. Covering task: FIX-001. The 6 live runs on the final wording did read implement-trd-9-completion.md. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: packages/core/contracts/implement-trd-8-verify.md:547 and :588; that file names implement-trd-9-completion.md only at lines 19, 54 and 80, all not-run or resume exits. packages/core/contracts/verify-build-fix-loop.md:126-129 mentions 'the Readout' with no file.)</description>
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
  <touches>packages/core/contracts/implement-trd-8-verify.md
.claude/contracts/implement-trd-8-verify.md
packages/core/contracts/verify-build-fix-loop.md
.claude/contracts/verify-build-fix-loop.md</touches>
  <careful>step-boundary.test.js compares a stored baseline; update it only for sentences this task changes</careful>
  <decision>Add one boundary rule to each core's step-file rules ("before anything else in this step, Read its file(s)") and make each hand-off name the next file. Rule 1's pinned wording stays; the rule is appended, not renumbered. NOT a new rule number: other text cites rules 3 and 4. Compaction-recovery sentences name no files (a file table beside them does).</decision>
</grounding>

<scope_boundaries>
  <non_goals>Reducing bytes read; double reads inside a run. Live runs of the other four commands.</non_goals>
</scope_boundaries>

<objective>
[defect] Two more hand-offs name no file: /implement-trd section 8.4 carries results 'into Step 9' on the normal verification path without naming implement-trd-9-completion.md, and the /verify-build fix loop's step 6 says to emit the readout without naming verify-build-readout.md. Covering task: FIX-001. The 6 live runs on the final wording did read implement-trd-9-completion.md. no longer holds
</objective>

<skills>
  <matched>none</matched>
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
      node -e 'require("./.claude/lib/discovered").record(".trd-state/step-file-read-before-step", {kind:"gap", foundBy:"AMEND-004", phase:1, summary:"one line", file:"path", evidence:"how you know"})'
  </instruction>
</discovered>
