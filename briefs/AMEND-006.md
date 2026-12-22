<task>
  <id>AMEND-006</id>
  <description>[test-gap] The transcript checker has no order check for the 10-stuck-errors file, so a late read of it is not reported. Covering task: FIX-003. The live runs did read it before the first implement-phase workflow. — promoted from a gap discovery found by audit-build — find and fix every instance of this weakness across the feature's touched files, and list each one fixed (observed: test/smoke/step-reads.js:93-112 has no 10-stuck-errors entry. Probe: moving that read to just before the COMMAND COMPLETE banner in evidence/regression-1/fr/run-1.jsonl still returned ok: true with nothing out of order.)</description>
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
[test-gap] The transcript checker has no order check for the 10-stuck-errors file, so a late read of it is not reported. Covering task: FIX-003. The live runs did read it before the first implement-phase workflow. no longer holds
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
      node -e 'require("./.claude/lib/discovered").record(".trd-state/step-file-read-before-step", {kind:"gap", foundBy:"AMEND-006", phase:1, summary:"one line", file:"path", evidence:"how you know"})'
  </instruction>
</discovered>
