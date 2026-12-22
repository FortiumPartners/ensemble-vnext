<task>
  <id>AMEND-008</id>
  <description>RETRY. Objective O4 failed on the current wording: in .trd-state/step-file-read-before-step/evidence/live/AMEND-008b/run-3.jsonl the lead read implement-trd-8-verify-intro.md, ran "verification-runs.js check" (which that intro asks for "First"), and only then read implement-trd-8-verify.md, because the intro's "read it now, before anything else in this step" sentence sits AFTER the run-limit check. Fix that, then repeat the 3 live runs.</description>
</task>
<context>
  <trd_file>docs/TRD/step-file-read-before-step.md</trd_file>
  <strategy>bug-fix</strategy>
  <quality_gates><unit_coverage>60%</unit_coverage><integration_coverage>50%</integration_coverage></quality_gates>
  <completed_tasks>FIX-001..FIX-003, AMEND-001..AMEND-007</completed_tasks>
</context>
<grounding>
  <touches>packages/core/contracts/implement-trd-8-verify-intro.md, .claude/contracts/implement-trd-8-verify-intro.md (identical mirror), packages/core/commands/step-boundary.test.js, test/helpers/step-boundary-baseline.json (only if the test requires); evidence under .trd-state/step-file-read-before-step/evidence/live/AMEND-008c/</touches>
  <reuse>The driver of the last live round: .trd-state/step-file-read-before-step/evidence/regression-1/fr/driver.sh (and tables.js beside it); test/smoke/lib/project.sh; the fixtures row of .claude/rules/verification.md (slot folders under .trd-state/step-file-read-before-step/evidence/live/work/slot-<n>, create with packages/core/scripts/scaffold-project.sh --plugin-dir packages/full, or --refresh an existing slot so it holds the CURRENT files).</reuse>
  <careful>The fixture branch must be named feature/<trd>/<session> or plain /implement-trd stops on "no TRD resolves". Old transcripts must not be reused or overwritten. Refresh the slot from packages/full at HEAD before each capture and confirm the slot's .claude/contracts match packages/core/contracts.</careful>
</grounding>
<objective>
1. In the intro file, the instruction to Read .claude/contracts/implement-trd-8-verify.md (keeping its "unless --no-verify or --chained" condition and the boundary wording "before anything else in this step") comes BEFORE the run-limit check and says the check waits for it. Keep the change minimal; keep §8.1a/§8.3 running-order text.
2. A Jest test that fails when that read instruction comes after the run-limit check (show it fails on the current text first). npx jest packages/core/commands test/smoke/step-reads.test.js passes.
3. Commit nothing. Then 3 NEW headless runs (new slot folders, output under evidence/live/AMEND-008c/, driver.sh in evidence/live/AMEND-008b/; the scaffold must pick up your edited file) with 0 missing and 0 out of order. If a run fails the checker, report status "failed" with its output; do not edit again or rerun.
</objective>
<skills><matched>none</matched></skills>
<deliverables>
1. Transcripts and checker output saved under .trd-state/step-file-read-before-step/evidence/live/AMEND-008c/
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
