<task>
  <id>AMEND-001</id>
  <description>/refine-design's new path creates a canvas and, through design contract section 1 step 3, must record it in the map's canvases[], but the command still forbids any design-map.json write except brief_items and the Core set. Allow the new canvases[] entry in the must-not-do list and in the 'one map write besides brief_items' sentence, and add a prose test. The file is 5 bytes under its 22175-byte ceiling, so offset what is added.</description>
</task>
<context>
  <trd_file>docs/TRD/fix-publish-opt-in.md</trd_file>
  <strategy>tdd</strategy>
  <completed_tasks>FIX-001, FIX-002, FIX-003</completed_tasks>
</context>
<grounding>
  <touches>`packages/core/commands/refine-design.md`, `.claude/commands/refine-design.md`, `packages/core/commands/refine-design-prose.test.js`</touches>
  <evidence>packages/core/commands/refine-design.md:143-144 (creates the canvas if publishing is on) against :211 and :316-317 (only brief_items and the Core set may be written); packages/core/contracts/design-commands.md:39-41 (create it and record it in canvases[]); packages/core/lib/design-mirror.js main() throws 'no matching canvas in the design map' when the entry is absent. The .claude/ copies are identical. Found by reading, not by a live run.</evidence>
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
