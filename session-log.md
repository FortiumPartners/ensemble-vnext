
## Compaction checkpoint — 2026-12-05T09:07:35.373Z

**Trigger:** auto
**TRD:** docs/TRD/fix-dangerous-rm-prompts.md
**Phase:** 1
**Strategy:** bug-fix
**Branch:** feature/20-fix-dangerous-rm-prompts

**Recently completed (last 5):**
- `FIX-003` — /implement-trd delegation: add a fixed <scratch_folders> element carrying the shape sentence to the per-task prompt in task-delegation.md (before <deliverables>), and a §3.5 bullet in implement-trd.md saying it is emitted verbatim in every task prompt, quoting the shape; copy both to .claude/
- `FIX-004` — sweep.js: add the shape sentence to fixPrompt; copy to .claude/workflows/sweep.js
- `FIX-005` — Six agents (backend-, frontend-, mobile-, agent-implementer, verify-app, app-debugger): add a ## Scratch folders section holding the sentence immediately before ## Context Awareness, in packages/full/agents-lib/ and the same insertion in .claude/agents/
- `FIX-006` — Design commands: widen the existing no-rm rule in design-commands.md (§2 line 165 and §8 line 291), create-design.js:516, audit-design.js:293, refine-design.md:180 to also say a removal is never inside bash -c or in the same command as a heredoc, keeping every phrase design-no-rm-prose.test.js asserts; copy all to .claude/
- `FIX-007` — New packages/core/workflows/rm-shape.test.js: scans every non-test .js under packages/core/workflows/ for the three shapes, and every fenced bash/sh block in packages/core/commands/*.md for those plus chaining and an unguarded variable target (heredoc checked across the whole block), with its own fixtures, and asserts the shape sentence is present at every O2 site

**Decisions & rationale (model: fill on resume):**
- _Why was the in-flight approach chosen? Anything tried and rejected? Open questions?_

**Transcript:** `/Users/dart/.claude/projects/-private-tmp-ensemble-vnext-feature-20-fix-dangerous-rm-prompts/251383a9-04d3-45cd-b279-9d5226aaa09c.jsonl`

---
