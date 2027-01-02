<task>
  <id>AMEND-003</id>
  <description>Design contract section 3's new 'No system page recorded' rule makes the first `/design-system --publish` after an unpublished build skip the canvas install (O5). Step 6 publishes the system page, step 7 installs under section 3 while the map still has no url, and step 8 only then records the url. Make the rule apply only when no system page is recorded AND this run published none, so that step 7 installs from the page step 6 just published. Keep the packages/core and .claude copies identical and add a prose test for that order, not only for the rule's wording.</description>
</task>
<context><trd_file>docs/TRD/fix-publish-opt-in.md</trd_file><strategy>tdd</strategy></context>
<grounding>
  <touches>`packages/core/contracts/design-commands.md`, `.claude/contracts/design-commands.md`, `packages/core/contracts/design-commands.test.js`</touches>
  <evidence>packages/core/contracts/design-commands.md:174-177 (install nothing when design_system has no url; put `/design-system --publish` first in NEXT); packages/core/commands/design-system.md:73 (step 6 publishes), :92-95 (step 7 installs per contract section 3), :96 (step 8 sets design_system.url). packages/core/contracts/design-commands.test.js asserts only the rule's text. Introduced in c1757937. Found by reading, no live run. Also reported as FIX-002-AC by the traceability verifier: same defect.</evidence>
  <careful>Vendored .claude/ copies byte-identical to packages/core. Command files have byte ceilings (packages/core/commands/command-size.test.js).</careful>
</grounding>
<objective>
Fix the finding and any other instance of the same ordering weakness (a rule that tests recorded state before the step that records it) in the design commands and contract for this publish-off change; list each. The test must fail when the fix is reverted, and must cover the order, not only wording.
</objective>
<check_battery><unit>npx jest packages/core/contracts packages/core/commands</unit><instruction>Debug failures before returning. Never run a live model-spending check. Do not mutate files to prove tests outside your own temporary copy.</instruction></check_battery>
