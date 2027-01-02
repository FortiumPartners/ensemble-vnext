<task>
  <id>AMEND-002</id>
  <description>Two rules for a design run with its kind off have no test: STATE says a recorded canvas was not updated, and canvas reads and hand-edit adoption stay allowed. Covered by FIX-002, whose grounding requires both; add assertions to the kind-off test in design-commands.test.js.</description>
</task>
<context>
  <trd_file>docs/TRD/fix-publish-opt-in.md</trd_file>
  <strategy>tdd</strategy>
  <completed_tasks>FIX-001, FIX-002, FIX-003</completed_tasks>
</context>
<grounding>
  <touches>`packages/core/contracts/design-commands.test.js`</touches>
  <evidence>packages/core/contracts/design-commands.md:214-215 holds both sentences; packages/core/contracts/design-commands.test.js:195-202 asserts neither. With both sentences deleted from the packages/core and .claude copies in a scratch checkout, Jest over packages/core/contracts, commands and lib still passed (6070 passed, 2 skipped).</evidence>
  <careful>packages/full symlinks the sources. Vendored .claude/ copies of any packages/core prompt you edit must be byte-identical (copy them). commands/refine-design.md must stay at or under 22175 bytes (packages/core/commands/command-size.test.js); trim wording to make room, do not raise the ceiling.</careful>
</grounding>
<objective>
Fix the finding and every instance of the same weakness across the feature's touched files (git diff --name-only 9e378344...HEAD), and list each one fixed. The added test must fail if the sentence it names is removed or reverted; show that it does.
</objective>
<skills><matched>jest</matched></skills>
<check_battery>
  <unit>npx jest packages/core/contracts packages/core/commands</unit>
  <instruction>Debug any failure yourself before returning. NEVER run a live model-spending check.</instruction>
</check_battery>
