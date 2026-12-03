## Reproduction

### Steps

The fixture TRD is in commit `441ab379` (local `main`, not on this branch), so read it with git.
This command writes nothing and is safe to repeat:

```bash
git show 441ab379:docs/plans/fix-sunstone-conformance-followups/evidence/add-truncate-trd.md | node -e 'const p=require("./packages/core/lib/trd-parser.js"),b=require("./packages/core/lib/beads-plan.js");const md=require("fs").readFileSync(0,"utf8");for(const t of b.buildPlan({parsed:p.parseTrd(md),markdown:md,trdPath:"docs/TRD/add-truncate.md",prdPath:null}).plan.tasks)console.log(t.title)'
```

### Actual

[ran 2026-12-03]

```text
[trd:add-truncate:task:FIX-001] - [ ] **FIX-001**: Add truncate(text, max) to src/text.js and export it (1h)
[trd:add-truncate:task:FIX-002] - [ ] **FIX-002**: Add node:test tests for truncate to test/text.test.js (1h)
```

Root cause [ran]: `parseTrd` keeps only the description after `stripMarkup`
(`packages/core/lib/trd-parser.js:416-420`), and `buildPlan` makes the title from it
(`packages/core/lib/beads-plan.js:247`).

### Expected

```text
[trd:add-truncate:task:FIX-001] - [ ] **FIX-001**: Add `truncate(text, max)` to `src/text.js` and export it (1h)
[trd:add-truncate:task:FIX-002] - [ ] **FIX-002**: Add node:test tests for `truncate` to `test/text.test.js` (1h)
```
