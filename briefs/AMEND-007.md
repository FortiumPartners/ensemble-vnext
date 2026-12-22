<task>
  <id>AMEND-007</id>
  <description>[test-gap] The checker bounds 1-preflight, 3-parse, 3-delegation, 3-derive and 3-environment only by the first read of the phase-loop file, not by each step's own first action. Per-step markers exist only in an evidence script outside the test suite. 2-state-check and 6-state do have their own marker. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/smoke/step-reads.js:24 and :105-110; the stricter markers are in .trd-state/step-file-read-before-step/evidence/live/fv2/tables.js, whose FS-2-order.txt shows 14 of 14 read earlier in all 3 runs.)</description>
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
  <touches>test/smoke/step-reads.js
test/smoke/step-reads.test.js</touches>
  <reuse>the per-step markers in `.trd-state/step-file-read-before-step/evidence/live/fv2/tables.js`</reuse>
  <careful>the recorded transcripts are under `.trd-state/step-file-read-before-step/evidence/`; re-run the checker on the final-wording ones and report the result</careful>
  <decision>Add one boundary rule to each core's step-file rules ("before anything else in this step, Read its file(s)") and make each hand-off name the next file. Rule 1's pinned wording stays; the rule is appended, not renumbered. NOT a new rule number: other text cites rules 3 and 4. Compaction-recovery sentences name no files (a file table beside them does).</decision>
</grounding>

<open_question>
  <id>OQ-1</id>
  <question>Does a whole-file shell cat count as a read in the live proof?</question>
  <assumed>Yes, listed apart, never failed</assumed>
</open_question>

<scope_boundaries>
  <non_goals>Reducing bytes read; double reads inside a run. Live runs of the other four commands.</non_goals>
</scope_boundaries>

<objective>
[test-gap] The checker bounds 1-preflight, 3-parse, 3-delegation, 3-derive and 3-environment only by the first read of the phase-loop file, not by each step's own first action. Per-step markers exist only in an evidence script outside the test suite. 2-state-check and 6-state do have their own marker. no longer holds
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
      node -e 'require("./.claude/lib/discovered").record(".trd-state/step-file-read-before-step", {kind:"gap", foundBy:"AMEND-007", phase:1, summary:"one line", file:"path", evidence:"how you know"})'
  </instruction>
</discovered>
