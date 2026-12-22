<task>
  <id>AMEND-008</id>
  <description>Repeat the live proof on the CURRENT step-file wording: run plain /implement-trd 3 times headless in fixture repos and check each transcript with test/smoke/step-reads.js. Covering task: FIX-003.</description>
</task>
<context>
  <trd_file>docs/TRD/step-file-read-before-step.md</trd_file>
  <strategy>bug-fix</strategy>
  <quality_gates><unit_coverage>60%</unit_coverage><integration_coverage>50%</integration_coverage></quality_gates>
  <completed_tasks>FIX-001..FIX-003, AMEND-001..AMEND-007</completed_tasks>
</context>
<grounding>
  <touches>none: this task changes no source file. Evidence only, under .trd-state/step-file-read-before-step/evidence/live/AMEND-008/</touches>
  <reuse>The driver of the last live round: .trd-state/step-file-read-before-step/evidence/regression-1/fr/driver.sh (and tables.js beside it); test/smoke/lib/project.sh; the fixtures row of .claude/rules/verification.md (slot folders under .trd-state/step-file-read-before-step/evidence/live/work/slot-<n>, create with packages/core/scripts/scaffold-project.sh --plugin-dir packages/full, or --refresh an existing slot so it holds the CURRENT files).</reuse>
  <careful>The fixture branch must be named feature/<trd>/<session> or plain /implement-trd stops on "no TRD resolves". Old transcripts must not be reused or overwritten. Refresh the slot from packages/full at HEAD before each capture and confirm the slot's .claude/contracts match packages/core/contracts.</careful>
</grounding>
<objective>
3 new headless runs of plain /implement-trd on the current step files; test/smoke/step-reads.js on each reports 0 missing and 0 out of order (FIX-003's acceptance). Report each run's checker output verbatim, including anything it lists as unchecked. A run that fails the checker is a finding: report status "failed" with the output. Do not edit source, do not rerun until it passes, do not discard a failing run.
</objective>
<skills><matched>none</matched></skills>
<deliverables>
1. Transcripts and checker output saved under .trd-state/step-file-read-before-step/evidence/live/AMEND-008/
2. Those file paths returned as your changed files
3. The commit the runs exercised, and one line per run: reads found, missing, out of order
</deliverables>
<check_battery>
  <instruction>The live headless runs ARE this task's deliverable, asked for by the TRD: run them (the usual "never run a live check" rule does not apply to these 3 runs; start no others beyond replacing a run that died for an environment reason, which you must report). A run can exceed the 600 s Bash limit: use Bash run_in_background with a timeout above the runtime and wait with Monitor. Do not end your turn before all 3 have finished.</instruction>
</check_battery>
<live_evidence>
  <instruction>Record each transcript: node .claude/lib/live-evidence.js record --state-dir .trd-state/step-file-read-before-step --task AMEND-008 --artifact <path> --covers <comma-separated .claude/contracts/implement-trd-*.md files the run read, plus packages/core/commands/implement-trd.md> --shows "<one line>" --environment fixtures</instruction>
</live_evidence>
<discovered><instruction>Work outside this task: record it with .claude/lib/discovered.js record(".trd-state/step-file-read-before-step", {kind, foundBy:"AMEND-008", phase:1, summary, evidence}); do not fix it.</instruction></discovered>
