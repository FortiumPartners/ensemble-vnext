## Step 3: Parse the TRD and Build the Task Graph

This step replaces v3.2.0's prose-driven "Expand Tasks to TaskTools" (Section 3), "Cross-Task
Dependencies" (Section 3.3) and "Concurrency and File Conflict Detection". All three described,
in prose, exactly what `packages/core/lib/trd-parser.js` and `packages/core/lib/task-graph.js`
now compute deterministically. Call them; do not re-derive their output by reading the TRD text
directly.

### 3.1 Parse

```bash
node -e '
  const { parseTrd } = require("./.claude/lib/trd-parser");
  const { buildGraph, renderWaveProfile, phaseGroups } = require("./.claude/lib/task-graph");
  const fs = require("fs");
  const trdPath = process.argv[1];
  const markdown = fs.readFileSync(trdPath, "utf8");
  const parsed = parseTrd(markdown, { path: trdPath });
  const graph = buildGraph(parsed.tasks, parsed.grounding);
  console.log(JSON.stringify({ ...parsed, ...graph, waveProfile: renderWaveProfile(graph), phaseGroups: phaseGroups(parsed.tasks, graph) }, null, 2));
' "$TRD_PATH"
```

Read the result as one object carrying: `tasks[]`, `phases{}`, `grounding{}`,
`couldNotVerify[]`, `openQuestions[]`, `warnings[]` (from `trd-parser.js`), and `nodes[]`,
`edges[]`, `waves[][]`, `criticalPath[]`, `cycles[][]`, `partition{}` (from `task-graph.js`).

**Report `waveProfile` in the first DISPATCHED banner, verbatim.** It is one line — each
wave's width as a comma-separated list, then how many tasks, how many waves, the average
width, how many waves are single-task — plus, when the plan is close to serial (avg width
below 2), which edge kind actually dominates it (declared dependencies or shared files, with
that kind's count against the total number of ordering constraints), the critical path as a
task-ID chain when there is one, and — only when shared files are the dominant kind — the
files doing the serializing.

This is not decoration. Wave width decides how long the run takes and it is fixed at
AUTHORING time: a real 17-task TRD decomposed into 10 waves averaging 1.70 wide, six of them
a single task, and ran at 0.69x parallelism — below serial. Nobody saw that until the session
log was measured afterwards. A narrow profile printed BEFORE the run is the owner's chance to
send it back to `/refine-trd` instead of paying six hours to discover it.

**Error Handling:**
- `tasks.length === 0` (parser's own warning: "zero tasks were parsed") — STUCK. Report the
  file path and suggest checking the Master Task List is a table, per
  `packages/core/contracts/trd-authoring.md`.
- `cycles.length > 0` — STUCK, naming every participating task ID from `cycles`. This is
  AC-F1.6: report, do not loop trying to resolve it.
- Non-empty `warnings` that are genuine defects (malformed rows, unknown dependency IDs,
  a grounding block missing the mandatory `Touches` field) — report them in the DISPATCHED
  banner for the affected phase; they are not individually fatal.

