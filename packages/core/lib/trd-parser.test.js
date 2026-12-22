/**
 * trd-parser.js test suite.
 *
 * Run with: npx jest packages/core/lib/trd-parser.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const {
  parseTrd, parseDecidedQuestions, ownerCallLines, refineReturnLines,
  normalizeLineEndings, findSection, findTables, splitRowCells,
} = require('./trd-parser');

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

// Resolve a repo doc at its live path OR under docs/TRD/completed/. Archiving a
// finished TRD is a normal lifecycle step (process.md's Artifact Flow ends with
// `mv docs/TRD/<f> docs/TRD/completed/`), and hard-coding the live path made two
// suites fail the moment this TRD was archived -- a test breaking on a documented
// workflow step, not on a code change.
function readRepoDoc(relPath) {
  const candidates = [relPath, relPath.replace('docs/TRD/', 'docs/TRD/completed/')];
  for (const c of candidates) {
    const p = path.join(REPO_ROOT, c);
    if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
  }
  throw new Error(`readRepoDoc: not found at any of ${candidates.join(', ')}`);
}

// ---------------------------------------------------------------------------
// Synthetic fixtures — one per documented format fact
// ---------------------------------------------------------------------------

const SIX_COLUMN_TRD = `# TRD: Example

## 4. Master Task List

### 4.2 Phase 1: Evidence and the deterministic library

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-P001 | Probe something | AC-1 | | None | Probe runs clean |
| EX-B001 | Build the endpoint [LIVE] | AC-2, D1 | \`developing-with-python\` | EX-P001 | 200 OK returned |

### 4.3 Phase 2: Consumer rework

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B002 | Wire the consumer | AC-3 | | EX-B001 (API contract only) | Consumer compiles |
| ~~EX-B003~~ | ~~retired~~ | | | | **RETIRED.** Folded into EX-B002. |
`;

const FIVE_COLUMN_TRD = `# TRD: Example Five Column

## 4. Master Task List

### 4.1 Phase 1 — Resolve the mechanics

| ID | Task | Description | Dependencies | Assignee |
|----|------|-------------|--------------|----------|
| EX-P001 | Probe hook composition | Register two hooks on one event | None | backend-implementer |
| EX-P002 | Probe payload | Capture the payload shape | EX-P001 | backend-implementer |
`;

// Mirrors test/smoke/lib/project.sh's smoke_write_trd(): a BULLET-LIST "## 4. Master Task
// List" (not a table) plus a phase heading that lives under "## 5. Execution Plan" instead of
// under Master Task List at all. Per §3.1, a bullet-list Master Task List yields zero tasks —
// ITR-B015 fixes the fixture, not the parser — so this fixture asserts that documented
// behavior rather than a table-parsing success.
const SMOKE_FIXTURE_SHAPE_TRD = `# TRD: Example Smoke Shape

## 4. Master Task List

- [ ] **EX-T001**: Create src/greet.js exporting greet()

## 5. Execution Plan

### 5.1 Phase 1 — Single task

Single task, single phase.
`;

const PHASE_UNDER_TABLE_TRD = `# TRD: Example Under Execution Plan Table

## 4. Master Task List

### 5.1 Phase 1 — Single task

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-T001 | Do the one thing | AC-1 | | None | It works |
`;

const NO_MASTER_TASK_LIST_TRD = `# TRD: No Tasks Here

## 5. Execution Plan

Nothing to see.
`;

const MALFORMED_ROW_TRD = `# TRD: Malformed Row

## 4. Master Task List

### 4.2 Phase 1: Only Phase

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B001 | Good row | AC-1 | | None | Fine |
| EX-B002 | Bad row missing a column | AC-2 | None | Nope |
`;

const DUPLICATE_ID_TRD = `# TRD: Duplicate IDs

## 4. Master Task List

### 4.2 Phase 1: Only Phase

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B001 | First occurrence | AC-1 | | None | Fine |
| EX-B001 | Second occurrence, should be ignored | AC-9 | | None | Ignored |
`;

const UNKNOWN_DEPENDENCY_TRD = `# TRD: Unknown Dependency

## 4. Master Task List

### 4.2 Phase 1: Only Phase

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B001 | Depends on a ghost | AC-1 | | EX-GHOST999 | Fine |
`;

const GROUNDING_AND_QUESTIONS_TRD = `# TRD: Grounding And Questions

## 4. Master Task List

### 4.2 Phase 1: Only Phase

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B001 | Build the thing | AC-1 | | None | Fine |

## 9. Task Grounding

### EX-B001 — \`packages/example/thing.js\`

- **Touches:** \`packages/example/thing.js\` (new), \`packages/example/thing.test.js\` (new)
- **Reuse:** \`withRetry()\` in \`packages/lib/retry.js\` — do not reimplement backoff
- **Careful:**
  1. First fact to watch for.
  2. Second fact to watch for.

## Open Questions

| ID | Question | Why only the owner can settle it | The default that ships meanwhile |
|----|----------|-----------------------------------|-----------------------------------|
| OQ-1 | Should we do X? | Owner-only call, business impact | Default: no |

## Could Not Verify

| Claim | Why this audit did not settle it, and how to settle it |
|-------|----------------------------------------------------------|
| The service scales to 10x load | Out of scope: requires a load test |
`;

// ---------------------------------------------------------------------------
// Line-ending normalization
// ---------------------------------------------------------------------------

describe('normalizeLineEndings', () => {
  it('converts CRLF to LF', () => {
    expect(normalizeLineEndings('a\r\nb\r\nc')).toBe('a\nb\nc');
  });

  it('converts lone CR to LF', () => {
    expect(normalizeLineEndings('a\rb\rc')).toBe('a\nb\nc');
  });

  it('parses a CRLF-encoded TRD identically to its LF equivalent', () => {
    const crlf = SIX_COLUMN_TRD.replace(/\n/g, '\r\n');
    const lf = parseTrd(SIX_COLUMN_TRD);
    const crlfResult = parseTrd(crlf);
    expect(crlfResult.tasks.map((t) => t.id)).toEqual(lf.tasks.map((t) => t.id));
  });
});

// ---------------------------------------------------------------------------
// Heading / section matching
// ---------------------------------------------------------------------------

describe('findSection', () => {
  it('matches loosely: any level, with or without a leading number', () => {
    const lines = ['## 10. Could Not Verify', 'content', '## Next'];
    const section = findSection(lines, 'Could Not Verify');
    expect(section).not.toBeNull();
    expect(section.text).toBe('10. Could Not Verify');
  });

  it('returns null when no heading matches', () => {
    const lines = ['## Something Else', 'content'];
    expect(findSection(lines, 'Could Not Verify')).toBeNull();
  });

  it('with strategy "last", prefers the final matching heading over an earlier accidental one', () => {
    const lines = [
      '## Open Questions` surfacing. The',
      'prose that is not really a section',
      '## 4. Master Task List',
      '| ID |',
      '## Open Questions',
      '| ID | Question |',
      '|----|----------|',
      '| OQ-1 | Real one |',
    ];
    const last = findSection(lines, 'Open Questions', { strategy: 'last' });
    const first = findSection(lines, 'Open Questions', { strategy: 'first' });
    expect(first.headingIndex).toBe(0);
    expect(last.headingIndex).toBe(4);
  });
});

// ---------------------------------------------------------------------------
// Table splitting
// ---------------------------------------------------------------------------

describe('splitRowCells', () => {
  it('splits a pipe-delimited row into trimmed cells', () => {
    expect(splitRowCells('| a | b | c |')).toEqual(['a', 'b', 'c']);
  });

  it('honors escaped pipes inside a cell', () => {
    expect(splitRowCells('| a\\|b | c |')).toEqual(['a|b', 'c']);
  });
});

// ---------------------------------------------------------------------------
// Master Task List: error handling
// ---------------------------------------------------------------------------

describe('parseTrd — Master Task List error handling', () => {
  it('throws when there is no Master Task List section, naming the file path', () => {
    expect(() => parseTrd(NO_MASTER_TASK_LIST_TRD, { path: 'docs/TRD/no-tasks.md' })).toThrow(
      /Master Task List.*docs\/TRD\/no-tasks\.md/
    );
  });

  it('throws without a path when opts.path is omitted', () => {
    expect(() => parseTrd(NO_MASTER_TASK_LIST_TRD)).toThrow(/Master Task List/);
  });

  it('records a malformed (wrong column count) row as a warning and skips it, without throwing', () => {
    const result = parseTrd(MALFORMED_ROW_TRD);
    expect(result.tasks.map((t) => t.id)).toEqual(['EX-B001']);
    expect(result.warnings.some((w) => /Malformed table row/.test(w))).toBe(true);
  });

  it('records an unknown dependency id as a warning rather than throwing', () => {
    const result = parseTrd(UNKNOWN_DEPENDENCY_TRD);
    expect(result.tasks).toHaveLength(1);
    expect(result.warnings.some((w) => /unknown task id: EX-GHOST999/.test(w))).toBe(true);
  });

  it('keeps the first occurrence of a duplicate task id and warns about the rest', () => {
    const result = parseTrd(DUPLICATE_ID_TRD);
    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].description).toMatch(/First occurrence/);
    expect(result.warnings.some((w) => /Duplicate task id: EX-B001/.test(w))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Column-count independence (5 vs 6 columns) and phase-heading formats
// ---------------------------------------------------------------------------

describe('parseTrd — column schemas and phase-heading formats', () => {
  it('parses a six-column table (Task ID | Description | Serves | Skills | Dependencies | AC)', () => {
    const result = parseTrd(SIX_COLUMN_TRD);
    const ids = result.tasks.map((t) => t.id);
    expect(ids).toEqual(['EX-P001', 'EX-B001', 'EX-B002']);
    // Scoped to what this test covers — column parsing. It used to assert NO
    // warnings at all, which broke when absent grounding started warning: this
    // fixture has tasks and no Task Grounding section, which is exactly the
    // silent-loss case now worth flagging.
    expect(result.warnings.filter((w) => /Malformed|zero tasks/.test(w))).toEqual([]);
  });

  it('parses a five-column table (ID | Task | Description | Dependencies | Assignee) without warning on every row', () => {
    const result = parseTrd(FIVE_COLUMN_TRD);
    expect(result.tasks).toHaveLength(2);
    expect(result.warnings.filter((w) => /Malformed/.test(w))).toEqual([]);
    const p1 = result.tasks[0];
    expect(p1.id).toBe('EX-P001');
    // "Task" + "Description" columns are combined into one description string.
    expect(p1.description).toMatch(/Probe hook composition/);
    expect(p1.description).toMatch(/Register two hooks on one event/);
  });

  it('excludes struck-through (retired) rows from tasks', () => {
    const result = parseTrd(SIX_COLUMN_TRD);
    expect(result.tasks.map((t) => t.id)).not.toContain('EX-B003');
  });

  it('sets live=true only when the description carries the [LIVE] marker', () => {
    const result = parseTrd(SIX_COLUMN_TRD);
    const live = result.tasks.find((t) => t.id === 'EX-B001');
    const notLive = result.tasks.find((t) => t.id === 'EX-P001');
    expect(live.live).toBe(true);
    expect(notLive.live).toBe(false);
  });

  it('keeps the task id clean and sets live when [LIVE] is written in the ID cell', () => {
    const trd = [
      '## 4. Master Task List',
      '',
      '### 4.1 Phase 1: Test',
      '',
      '| Task ID | Description | Dependencies |',
      '|---------|-------------|--------------|',
      '| EX-L001 [LIVE] | Do a thing | None |',
      '',
    ].join('\n');
    const result = parseTrd(trd);
    expect(result.tasks.map((t) => t.id)).toEqual(['EX-L001']);
    expect(result.tasks[0].live).toBe(true);
  });

  it('extracts dependency ids from a cell with parenthetical annotation', () => {
    const result = parseTrd(SIX_COLUMN_TRD);
    const consumer = result.tasks.find((t) => t.id === 'EX-B002');
    expect(consumer.dependencies).toEqual(['EX-B001']);
  });

  it('treats a "None" dependency cell as an empty array', () => {
    const result = parseTrd(SIX_COLUMN_TRD);
    const first = result.tasks.find((t) => t.id === 'EX-P001');
    expect(first.dependencies).toEqual([]);
  });

  it('matches "### 4.2 Phase 1: Name" (colon separator)', () => {
    const result = parseTrd(SIX_COLUMN_TRD);
    expect(result.phases[1]).toBe('Evidence and the deterministic library');
    expect(result.phases[2]).toBe('Consumer rework');
  });

  it('matches "### 4.1 Phase 1 — Name" (em-dash separator)', () => {
    const result = parseTrd(FIVE_COLUMN_TRD);
    expect(result.phases[1]).toBe('Resolve the mechanics');
  });

  it('matches a phase heading by text even when its own section number ("5.1") does not match the outer Master Task List number ("4.")', () => {
    const result = parseTrd(PHASE_UNDER_TABLE_TRD);
    expect(result.tasks.map((t) => t.id)).toEqual(['EX-T001']);
    expect(result.phases[1]).toBe('Single task');
  });

  it('yields zero tasks (not a throw) for a bullet-list Master Task List, per §3.1 — ITR-B015 fixes the fixture, not the parser', () => {
    const result = parseTrd(SMOKE_FIXTURE_SHAPE_TRD);
    expect(result.tasks).toEqual([]);
    expect(result.warnings.some((w) => /zero tasks were parsed/.test(w))).toBe(true);
  });

  it('builds description from the Task-title column alone when a table has no separate Description column', () => {
    const taskOnly = `# TRD

## 4. Master Task List

### 4.2 Phase 1: Only Phase

| Task ID | Task | Serves | Dependencies |
|---------|------|--------|--------------|
| EX-B001 | Just a title, no description column | AC-1 | None |
`;
    const result = parseTrd(taskOnly);
    expect(result.tasks[0].description).toBe('Just a title, no description column');
  });

  describe('rawDescription keeps the cell markup that description strips', () => {
    const tableWith = (header, row) => `# TRD

## 4. Master Task List

### 4.2 Phase 1: Only Phase

${header}
|${header.split('|').slice(1, -1).map(() => '---').join('|')}|
${row}
`;

    it('with a Description column alone', () => {
      const t = parseTrd(tableWith('| Task ID | Description | Dependencies |', '| EX-B001 | Add `f(x)` and **export** it (1h) | None |')).tasks[0];
      expect(t.rawDescription).toBe('Add `f(x)` and **export** it (1h)');
      expect(t.description).toBe('Add f(x) and export it (1h)');
    });

    it('with a title column alone', () => {
      const t = parseTrd(tableWith('| Task ID | Task | Dependencies |', '| EX-B001 | Add `f(x)` and **export** it | None |')).tasks[0];
      expect(t.rawDescription).toBe('Add `f(x)` and **export** it');
      expect(t.description).toBe('Add f(x) and export it');
    });

    it('with both columns, joined as "title: description"', () => {
      const t = parseTrd(tableWith('| Task ID | Task | Description | Dependencies |', '| EX-B001 | **Add** `f` | Export `f` from `a.js` | None |')).tasks[0];
      expect(t.rawDescription).toBe('**Add** `f`: Export `f` from `a.js`');
      expect(t.description).toBe('Add f: Export f from a.js');
    });
  });

  it('stops a phase span at the next heading of level <= the phase heading, even when it is not itself a Phase heading', () => {
    const twoPhasesWithInterloper = `# TRD

## 4. Master Task List

### 4.2 Phase 1: First

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B001 | In phase 1 | AC-1 | | None | Fine |

### Some non-phase sub-heading that ends the span above

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B002 | Should NOT be counted (outside any phase span) | AC-2 | | None | Fine |
`;
    const result = parseTrd(twoPhasesWithInterloper);
    expect(result.tasks.map((t) => t.id)).toEqual(['EX-B001']);
  });
});

// ---------------------------------------------------------------------------
// Grounding, Open Questions, Could Not Verify
// ---------------------------------------------------------------------------

describe('parseTrd — Task Grounding', () => {
  const result = parseTrd(GROUNDING_AND_QUESTIONS_TRD);

  it('keys grounding blocks by task id', () => {
    expect(Object.keys(result.grounding)).toEqual(['EX-B001']);
  });

  it('parses Touches as backtick-quoted file paths', () => {
    expect(result.grounding['EX-B001'].touches).toEqual([
      'packages/example/thing.js',
      'packages/example/thing.test.js',
    ]);
  });

  it('parses Reuse as a single-element array when it has no numbered sub-list', () => {
    expect(result.grounding['EX-B001'].reuse).toHaveLength(1);
    expect(result.grounding['EX-B001'].reuse[0]).toMatch(/withRetry/);
  });

  it('splits Careful into its numbered sub-items', () => {
    expect(result.grounding['EX-B001'].careful).toEqual([
      'First fact to watch for.',
      'Second fact to watch for.',
    ]);
  });

  it('omits a grounding[id] entry entirely for a task with no grounding block', () => {
    // EX-P001 exists in SIX_COLUMN_TRD but that fixture has no "## 9. Task Grounding" section.
    const noGrounding = parseTrd(SIX_COLUMN_TRD);
    expect(noGrounding.grounding).toEqual({});
  });

  it('warns when a grounding block is missing its mandatory Touches field', () => {
    const missingTouches = `# TRD

## 4. Master Task List

### 4.2 Phase 1: Only Phase

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B001 | Build the thing | AC-1 | | None | Fine |

## 9. Task Grounding

### EX-B001 — nothing to touch

- **Reuse:** nothing in particular
`;
    const r = parseTrd(missingTouches);
    expect(r.grounding['EX-B001'].touches).toEqual([]);
    expect(r.warnings.some((w) => /missing the mandatory Touches field/.test(w))).toBe(true);
  });

  it('finds the real Task Grounding section when an earlier prose heading also names it', () => {
    const trd = `# TRD

## 2. How Task Grounding works

Prose only, no per-task blocks.

## 4. Master Task List

### 4.2 Phase 1: Only Phase

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B001 | Build the thing | AC-1 | | None | Fine |

## 9. Task Grounding

### EX-B001 — the thing

- **Touches:** \`src/a.js\`
`;
    const r = parseTrd(trd);
    expect(r.grounding['EX-B001'].touches).toEqual(['src/a.js']);
  });
});

describe('parseTrd — Open Questions', () => {
  const result = parseTrd(GROUNDING_AND_QUESTIONS_TRD);

  it('parses id, question and assumed default', () => {
    expect(result.openQuestions).toHaveLength(1);
    expect(result.openQuestions[0]).toMatchObject({
      id: 'OQ-1',
      question: 'Should we do X?',
      assumed: 'Default: no',
    });
  });

  it('reads the assumed value from a "What I assumed" header', () => {
    const trd = `## Open Questions

| ID | Question | What I assumed | Owner-only |
|----|----------|----------------|------------|
| OQ-9 | Which store? | Postgres | no |

## Master Task List

### Phase 1

| ID | Task | Description | Serves | Skills | Dependencies | Acceptance |
|----|------|-------------|--------|--------|--------------|------------|
| EX-001 | a | b | c | d | none | e |
`;
    expect(parseTrd(trd).openQuestions[0]).toMatchObject({ id: 'OQ-9', assumed: 'Postgres' });
  });

  it('marks ownerOnly true when the row text carries an "Owner-only" marker', () => {
    expect(result.openQuestions[0].ownerOnly).toBe(true);
  });

  it('does not mark a question owner-only with no such marker', () => {
    const noMarker = GROUNDING_AND_QUESTIONS_TRD.replace('Owner-only call, business impact', 'Just a design call');
    const r = parseTrd(noMarker);
    expect(r.openQuestions[0].ownerOnly).toBe(false);
  });
});

describe('parseTrd — Could Not Verify', () => {
  const result = parseTrd(GROUNDING_AND_QUESTIONS_TRD);

  it('parses claim/check pairs', () => {
    expect(result.couldNotVerify).toEqual([
      {
        claim: 'The service scales to 10x load',
        check: 'Out of scope: requires a load test',
      },
    ]);
  });

  it('is empty when the document has no Could Not Verify section', () => {
    const r = parseTrd(SIX_COLUMN_TRD);
    expect(r.couldNotVerify).toEqual([]);
  });

  it('records a malformed (wrong column count) Could Not Verify row as a warning and skips it', () => {
    const malformed = `# TRD

## 4. Master Task List

### 4.2 Phase 1: Only Phase

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|---------------------|
| EX-B001 | Build the thing | AC-1 | | None | Fine |

## Could Not Verify

| Claim | Why this audit did not settle it, and how to settle it |
|-------|----------------------------------------------------------|
| Good row | Settled by reading |
| Bad row with an extra | pipe | in it |
`;
    const r = parseTrd(malformed);
    expect(r.couldNotVerify).toEqual([{ claim: 'Good row', check: 'Settled by reading' }]);
    expect(r.warnings.some((w) => /Malformed Could Not Verify row/.test(w))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Real TRDs on disk — the acceptance criterion this task lives or dies by.
// A parser that only passes on synthetic fixtures and returns zero on a real file is exactly
// the failure ITR-P001 found in the Sunstone reference (docs/modernization/runs/item8/sunstone-read.md).
// ---------------------------------------------------------------------------

  it('excludes non-path backticked tokens from Touches (symbols, shell commands)', () => {
    // Regression: grounding prose puts evidence markers and symbol names in code spans
    // alongside real paths. Extracting every span made `cmp` and `smoke_write_trd()` into
    // "files", which fabricates conflict edges in task-graph.js and silently serializes
    // tasks that share nothing.
    const md = [
      '# TRD: Touches filter',
      '',
      '## 4. Master Task List',
      '',
      '### 4.2 Phase 1: Only',
      '',
      '| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |',
      '|---------|-------------|--------|--------|--------------|---------------------|',
      '| AAA-B001 | Does a thing | G1 | | None | It works |',
      '',
      '## 9. Task Grounding',
      '',
      '### AAA-B001',
      '- **Touches:** `packages/core/lib/a.js` `[read]`, `cmp`, `smoke_write_trd()`,',
      '  `package.json`, `test/smoke/lib/project.sh`',
      '',
    ].join('\n');
    const r = parseTrd(md);
    expect(r.grounding['AAA-B001'].touches).toEqual([
      'packages/core/lib/a.js',
      'package.json',
      'test/smoke/lib/project.sh',
    ]);
  });

describe('parseTrd — real TRDs in this repository', () => {
  it('parses docs/TRD/implement-trd-rework.md (six-column, struck rows, 19 live tasks)', () => {
    const markdown = readRepoDoc('docs/TRD/implement-trd-rework.md');
    const result = parseTrd(markdown, { path: 'docs/TRD/implement-trd-rework.md' });

    expect(result.tasks.length).toBe(19);
    expect(result.tasks.map((t) => t.id)).not.toEqual(
      expect.arrayContaining(['ITR-B007', 'ITR-B009', 'ITR-B013'])
    );
    expect(Object.keys(result.phases)).toEqual(['1', '2', '3', '4']);
    expect(Object.keys(result.grounding).length).toBeGreaterThan(0);
    expect(result.openQuestions.length).toBeGreaterThan(0);
    expect(result.couldNotVerify.length).toBeGreaterThan(0);
      // This parser FOUND a real defect on first run: OQ-5's row carried one extra column
      // against its own 4-column header, introduced when that row was rewritten to mark the
      // question superseded. The document was fixed rather than the finding suppressed, so
      // the real file must parse clean. Malformed-row BEHAVIOUR stays covered synthetically
      // (MALFORMED_ROW_TRD, and the Could Not Verify case) -- pinning a behavioural assertion
      // to a live document's defect makes fixing the document break the test.
      expect(result.warnings).toEqual([]);
  });

  it('parses docs/TRD/discipline-judgment.md (five-column, em-dash phase headings) with no per-row warnings', () => {
    const markdown = readRepoDoc('docs/TRD/discipline-judgment.md');
    const result = parseTrd(markdown, { path: 'docs/TRD/discipline-judgment.md' });

    expect(result.tasks.length).toBeGreaterThan(0);
    expect(result.warnings.filter((w) => /Malformed table row/.test(w))).toEqual([]);
    expect(Object.keys(result.phases)).toEqual(['1', '2', '3', '4']);
  });

  it('parses docs/TRD/_workflow-test-stop-hook.md without throwing and extracts real tasks', () => {
    const markdown = readRepoDoc('docs/TRD/_workflow-test-stop-hook.md');
    const result = parseTrd(markdown, { path: 'docs/TRD/_workflow-test-stop-hook.md' });

    expect(result.tasks.length).toBeGreaterThan(0);
    expect(Object.keys(result.grounding).length).toBeGreaterThan(0);
  });
});

describe('parseTrd — Session Details agent assignment', () => {
  const withSessions = (body) => `## 4. Master Task List

### 4.1 Phase 1

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|
| AA-B001 | Build the thing | AC-1 | | None | works |
| AA-B002 | Build the other thing | AC-2 | | None | works |
| AA-F001 | Build the UI | AC-3 | | None | works |

## 5. Execution Plan

### 5.2 Session Details

${body}
`;

  it('assigns the declared agent to every task in the session block', () => {
    const r = parseTrd(
      withSessions(`**Session 1A: API**
- Tasks: AA-B001, AA-B002
- Agent: @backend-implementer

**Session 1B: UI**
- Tasks: AA-F001
- Agent: @frontend-implementer`)
    );
    const byId = Object.fromEntries(r.tasks.map((t) => [t.id, t.agent]));
    expect(byId['AA-B001']).toBe('backend-implementer');
    expect(byId['AA-B002']).toBe('backend-implementer');
    expect(byId['AA-F001']).toBe('frontend-implementer');
    expect(r.sessionAgents['AA-B001']).toBe('backend-implementer');
  });

  it('tolerates a missing @ and bold labels', () => {
    const r = parseTrd(
      withSessions(`**Session 1A: API**
- **Tasks:** AA-B001
- **Agent:** backend-implementer`)
    );
    expect(r.tasks.find((t) => t.id === 'AA-B001').agent).toBe('backend-implementer');
  });

  // The failure this guards: a session block whose Agent: line is missing must not
  // leak its task ids into the NEXT block's agent, silently assigning the wrong
  // specialist to work nobody routed there.
  it('does not leak unpaired task ids into the next session block', () => {
    const r = parseTrd(
      withSessions(`**Session 1A: orphaned, no agent line**
- Tasks: AA-B001

**Session 1B: UI**
- Tasks: AA-F001
- Agent: @frontend-implementer`)
    );
    expect(r.tasks.find((t) => t.id === 'AA-B001').agent).toBeUndefined();
    expect(r.tasks.find((t) => t.id === 'AA-F001').agent).toBe('frontend-implementer');
  });

  it('ignores ids that are not real tasks rather than inventing an assignment', () => {
    const r = parseTrd(
      withSessions(`**Session 1A**
- Tasks: AA-B001, ZZ-B999
- Agent: @backend-implementer`)
    );
    expect(r.sessionAgents['ZZ-B999']).toBeUndefined();
    expect(r.sessionAgents['AA-B001']).toBe('backend-implementer');
  });

  it('warns and keeps the first when one task is assigned twice', () => {
    const r = parseTrd(
      withSessions(`**Session 1A**
- Tasks: AA-B001
- Agent: @backend-implementer

**Session 1B**
- Tasks: AA-B001
- Agent: @frontend-implementer`)
    );
    expect(r.sessionAgents['AA-B001']).toBe('backend-implementer');
    expect(r.warnings.some((w) => /assigned to both/.test(w))).toBe(true);
  });

  // With no "Session Details" heading the scan widens to the whole Execution Plan,
  // where prose bullets like "- Agents: 3 in parallel" live. Without a shape check
  // that yields the agentType "3" — and task.agent OUTRANKS the keyword fallback,
  // so a junk value replaces a sane default rather than degrading to one.
  it('ignores an Agent: value that is not shaped like an agent name', () => {
    const r = parseTrd(`## 4. Master Task List

### 4.1 Phase 1

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|
| AA-B001 | Build the thing | AC-1 | | None | works |

## 5. Execution Plan

- Tasks: AA-B001
- Agents: 3 in parallel
`);
    expect(r.sessionAgents['AA-B001']).toBeUndefined();
    expect(r.tasks[0].agent).toBeUndefined();
    expect(r.warnings.some((w) => /not shaped like an agent name/.test(w))).toBe(true);
  });

  // The unpaired-ids guard must not depend on the next block listing Tasks before
  // Agent — a block written Agent-first would otherwise absorb the orphan's ids.
  it('does not leak unpaired ids into a block whose Agent: line precedes its Tasks:', () => {
    const r = parseTrd(
      withSessions(`**Session 1A: orphaned, no agent line**
- Tasks: AA-B001

**Session 1B: UI, reversed field order**
- Agent: @frontend-implementer
- Tasks: AA-F001`)
    );
    expect(r.sessionAgents['AA-B001']).toBeUndefined();
  });

  it('returns no assignments when the TRD has no Execution Plan', () => {
    const r = parseTrd(`## 4. Master Task List

### 4.1 Phase 1

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---|---|---|---|---|---|
| AA-B001 | Build the thing | AC-1 | | None | works |
`);
    expect(r.sessionAgents).toEqual({});
    expect(r.tasks[0].agent).toBeUndefined();
  });

  it('recovers assignments from this repository real TRD', () => {
    const fs = require('fs');
    const path = require('path');
    const p = path.join(__dirname, '..', '..', '..', 'docs', 'TRD', 'implement-trd-rework.md');
    if (!fs.existsSync(p)) return;
    const r = parseTrd(fs.readFileSync(p, 'utf8'));
    const assigned = r.tasks.filter((t) => t.agent);
    expect(assigned.length).toBeGreaterThan(10);
    expect(r.sessionAgents['ITR-T001']).toBe('verify-app');
  });
});

describe('fenced code blocks are illustration, not structure (GLS-001)', () => {
  // Until 2026-08-23 the parser read fenced content as structure. Cost, measured:
  // docs/TRD/ensemble-vnext.md — this project's own primary TRD — parsed to ZERO
  // tasks, because line 701 has a "## Master Task List" inside a ```markdown
  // template example and findSection's strategy:'first' picked it. The real
  // section at line 1263 was never read. 110 tasks were invisible.
  //
  // Fixtures are BUILT FROM JOINED STRINGS, never written as literal fenced
  // headings — otherwise this test file trips the defect it is testing.
  const H2 = (t) => '#'.repeat(2) + ' ' + t;
  const H3 = (t) => '#'.repeat(3) + ' ' + t;
  const FENCE = '`'.repeat(3);
  const HDR = '| Task ID | Description | Serves | Dependencies | Acceptance Criteria |';
  const SEP = '|---|---|---|---|---|';
  const row = (id, d) => `| ${id} | ${d} | O1 | None | y |`;

  test('a task table inside a fence is not the Master Task List', () => {
    const md = [
      '# T', '', '**Source PRD**: None', '',
      H2('Example'), '', FENCE + 'markdown',
      H2('Master Task List'), '', HDR, SEP, row('FAKE-001', 'inside a fence'),
      FENCE, '',
      H2('Master Task List'), '', HDR, SEP, row('REAL-001', 'the actual task'), '',
    ].join('\n');
    expect(parseTrd(md, { path: 't.md' }).tasks.map((t) => t.id)).toEqual(['REAL-001']);
  });

  test('a fenced heading cannot capture a section from the real one below it', () => {
    // The ensemble-vnext.md case: a fenced TEMPLATE listing section names.
    const md = [
      '# T', '', '**Source PRD**: None', '',
      H2('Document shape'), '', FENCE + 'markdown',
      H2('Master Task List'), '  - Task IDs: TRD-XXX format',
      FENCE, '',
      H2('Master Task List'), '', HDR, SEP, row('REAL-001', 'x'), '',
    ].join('\n');
    const p = parseTrd(md, { path: 't.md' });
    expect(p.tasks).toHaveLength(1);
    expect(p.tasks[0].id).toBe('REAL-001');
  });

  test('a grounding block inside a fence is not grounding', () => {
    const md = [
      '# T', '', '**Source PRD**: None', '',
      H2('Master Task List'), '', HDR, SEP, row('REAL-001', 'x'), '',
      H2('Task Grounding'), '',
      H3('REAL-001'), '- **Touches:** `src/real.ts`', '',
      H2('Example'), '', FENCE + 'markdown',
      H3('FAKE-001'), '- **Touches:** `src/fake.ts`',
      FENCE, '',
    ].join('\n');
    const p = parseTrd(md, { path: 't.md' });
    expect(Object.keys(p.grounding)).toEqual(['REAL-001']);
    expect(p.grounding['REAL-001'].touches).toEqual(['src/real.ts']);
  });

  test('a longer fence may contain shorter ones — length is tracked, not presence', () => {
    // A length-blind toggle reads the inner opener as the outer closer, which
    // un-masks the rest of the example. lint-command-structure.js had exactly
    // this bug and reported a false positive on a real document.
    const md = [
      '# T', '', '**Source PRD**: None', '',
      H2('Example'), '', '`'.repeat(4),
      FENCE + 'markdown',
      H2('Master Task List'), '', HDR, SEP, row('FAKE-001', 'nested'),
      FENCE,
      '`'.repeat(4), '',
      H2('Master Task List'), '', HDR, SEP, row('REAL-001', 'x'), '',
    ].join('\n');
    expect(parseTrd(md, { path: 't.md' }).tasks.map((t) => t.id)).toEqual(['REAL-001']);
  });

  test('prose that MENTIONS a section name is untouched — only fences are masked', () => {
    // The premise this investigation started from, and it was false: a prose
    // mention never mattered, because headingContains checks headings only.
    const md = [
      '# T', '', '**Source PRD**: None', '',
      H2('Decision'), '', 'we changed the Task Grounding format', '',
      H2('Master Task List'), '', HDR, SEP, row('REAL-001', 'x'), '',
      H2('Task Grounding'), '', H3('REAL-001'), '- **Touches:** `src/a.ts`', '',
    ].join('\n');
    const p = parseTrd(md, { path: 't.md' });
    expect(p.grounding['REAL-001'].touches).toEqual(['src/a.ts']);
  });

  test('a Decision section that QUOTES code keeps the code in its text', () => {
    // Structure comes from the masked copy; prose text from the original.
    const md = [
      '# T', '', '**Source PRD**: None', '',
      H2('Decision'), '', 'Emit this:', '', FENCE, 'console.log("{}")', FENCE, '',
      H2('Master Task List'), '', HDR, SEP, row('REAL-001', 'x'), '',
    ].join('\n');
    expect(parseTrd(md, { path: 't.md' }).decision).toMatch(/console\.log/);
  });
});

describe('absent grounding is warned, never silent', () => {
  const H2 = (t) => '#'.repeat(2) + ' ' + t;
  const H3 = (t) => '#'.repeat(3) + ' ' + t;
  const HDR = '| Task ID | Description | Serves | Dependencies | Acceptance Criteria |';
  const SEP = '|---|---|---|---|---|';
  const row = (id) => `| ${id} | x | O1 | None | y |`;
  const build = (taskIds, groundingIds) => [
    '# T', '', '**Source PRD**: None', '',
    H2('Master Task List'), '', HDR, SEP, ...taskIds.map(row), '',
    H2('Task Grounding'), '',
    ...groundingIds.flatMap((id) => [H3(id), '- **Touches:** `src/a.ts`', '']),
  ].join('\n');

  test('a task with no block is named in a warning', () => {
    const p = parseTrd(build(['FIX-001', 'FIX-002'], ['FIX-001']), { path: 't.md' });
    expect(p.warnings.join(' ')).toMatch(/No grounding block for: FIX-002/);
  });

  test('zero blocks gets a diagnostic naming the likely cause', () => {
    // The three routes all land here, and all were silent: an omitted section, a
    // hyphen-less id the block regex cannot match, or a heading that captured it.
    const p = parseTrd(build(['FIX-001'], []), { path: 't.md' });
    expect(p.warnings.join(' ')).toMatch(/No grounding block matched any task/);
    expect(p.warnings.join(' ')).toMatch(/FIX-001/);
  });

  test('a hyphen-less task id is now visible rather than silent', () => {
    const p = parseTrd(build(['T1'], ['T1']), { path: 't.md' });
    expect(p.warnings.join(' ')).toMatch(/No grounding block matched any task/);
  });

  test('fully grounded tasks warn about nothing', () => {
    const p = parseTrd(build(['FIX-001', 'FIX-002'], ['FIX-001', 'FIX-002']), { path: 't.md' });
    expect(p.warnings.filter((w) => /grounding/i.test(w))).toEqual([]);
  });

  test('it is a warning, not an error — parsing still succeeds', () => {
    const p = parseTrd(build(['FIX-001'], []), { path: 't.md' });
    expect(p.tasks).toHaveLength(1);
  });
});

describe('parseTrd — deferred by design', () => {
  const TASKS = [
    '## Master Task List', '',
    '| Task ID | Description | Serves | Dependencies | Acceptance Criteria |',
    '|---|---|---|---|---|',
    '| F-B001 | build it | O1 | None | works |',
    '| F-B016 | delete the drained consumer | O1 | F-B001 | gone |', '',
  ];
  const parse = (extra = []) => parseTrd([...TASKS, ...extra].join('\n'), { path: 't.md' });

  it('is empty when the section is absent — most TRDs defer nothing', () => {
    const p = parse();
    expect(p.deferred).toEqual([]);
    expect(p.tasks.every((t) => !t.deferred)).toBe(true);
  });

  it('reads the table and flags the task itself', () => {
    // Flagging the task avoids every consumer re-deriving it from a parallel array —
    // which is how `task.live` ended up computed with no reader anywhere.
    const p = parse([
      '## Deferred by design', '',
      '| Task ID | Why it cannot run now |', '|---|---|',
      '| F-B016 | runs one deploy cycle after F-B001 reaches the environment |', '',
    ]);
    expect(p.deferred).toEqual([
      { id: 'F-B016', why: 'runs one deploy cycle after F-B001 reaches the environment' },
    ]);
    expect(p.tasks.find((t) => t.id === 'F-B016').deferred).toBe(true);
    expect(p.tasks.find((t) => t.id === 'F-B001').deferred).toBeUndefined();
  });

  it('warns on a malformed row rather than silently dropping it', () => {
    const p = parse([
      '## Deferred by design', '',
      '| Task ID | Why it cannot run now |', '|---|---|',
      '| F-B016 |', '',
    ]);
    expect(p.warnings.join(' ')).toMatch(/Malformed Deferred by design row/);
  });
});

describe('(Nh) estimate suffixes on Description cells (AC-F5.4)', () => {
  const withSuffixes = fs.readFileSync(path.join(REPO_ROOT, 'test', 'fixtures', 'beads', 'two-phase-four-task.md'), 'utf8');
  // The same TRD with every ` (<N>h)` removed from the task table rows.
  const withoutSuffixes = withSuffixes.replace(/ \(\d+(?:\.\d+)?h\) \|/g, ' |');

  it('the fixture carries a suffix on every task and the stripped copy none', () => {
    expect(withSuffixes.match(/ \(\d+(?:\.\d+)?h\) \|/g)).toHaveLength(4);
    expect(withoutSuffixes).not.toMatch(/\(\d+(?:\.\d+)?h\)/);
  });

  it('parses to the same tasks, phases and fields apart from description', () => {
    const a = parseTrd(withSuffixes, { path: 'docs/TRD/x.md' });
    const b = parseTrd(withoutSuffixes, { path: 'docs/TRD/x.md' });
    expect(a.tasks).toHaveLength(4);
    expect(a.phases).toEqual(b.phases);
    expect({ ...a, tasks: undefined }).toEqual({ ...b, tasks: undefined });
    const strip = (t) => ({ ...t, description: undefined, rawDescription: undefined });
    expect(a.tasks.map(strip)).toEqual(b.tasks.map(strip));
    a.tasks.forEach((t, i) => {
      expect(t.description).toMatch(/ \(\d+(?:\.\d+)?h\)$/);
      expect(t.description.replace(/ \(\d+(?:\.\d+)?h\)$/, '')).toBe(b.tasks[i].description);
      expect(t.rawDescription).toMatch(/ \(\d+(?:\.\d+)?h\)$/);
      expect(t.rawDescription.replace(/ \(\d+(?:\.\d+)?h\)$/, '')).toBe(b.tasks[i].rawDescription);
    });
  });
});

// plan-runs-refine-trd: a chained /refine-trd hands back lines printed from the TRD. Typed ones
// were dropped in live runs, and a typed readout lost the ids.
describe('Decided Questions and the lines printed from it', () => {
  const HEAD = '| ID | Question | Decision | Reasoning | Verdict |\n|---|---|---|---|---|\n';
  const ROWS = '| OQ-1 | What is `code`? | `INTERNAL_ERROR` | No source names one. | OWNER-CALL |\n' +
    '| OQ-2 | Order? | In parallel | No shared file | default |\n';
  const trd = ({ rows = ROWS, open = 'none' } = {}) =>
    `# T\n\n## Master Task List\n\n- [ ] **SMP-B001**: do it\n\n## Decided Questions\n\n${HEAD}${rows}\n## Open Questions\n\n${open}\n`;
  const last = (md) => refineReturnLines(md).pop();

  it('reads the rows, and reports a short row by line instead of dropping it', () => {
    const { rows, malformed } = parseDecidedQuestions(trd({ rows: ROWS + '| OQ-3 | short | OWNER-CALL |\n' }));
    expect(rows.map((r) => [r.id, r.verdict])).toEqual([['OQ-1', 'OWNER-CALL'], ['OQ-2', 'default']]);
    expect(malformed).toEqual([13]);
    expect(ownerCallLines(trd({ rows: '| OQ-3 | short | OWNER-CALL |\n' })).join()).toMatch(/row at line 11 is malformed/);
  });

  it('opens each owner-call line with its id, and leaves other verdicts out', () => {
    expect(ownerCallLines(trd())).toEqual([
      'Taken for you (OQ-1): What is code? → INTERNAL_ERROR. Why: No source names one.',
    ]);
    expect(ownerCallLines('# T\n')).toEqual([]);
  });

  it('returns complete, after one OWNER-CALL line per such row', () => {
    expect(refineReturnLines(trd())).toEqual([
      'OWNER-CALL What is code? (OQ-1): INTERNAL_ERROR. Why: No source names one.',
      '[STATUS: /refine-trd] RETURN → complete, 2 questions closed, 1 OWNER-CALL',
    ]);
  });

  it.each([
    ['an open row, in its own words', '| ID | Question |\n|---|---|\n| OQ-4 | O1 and O2 cannot both hold |', /STUCK: OQ-4: O1 and O2 cannot both hold$/],
    ['a malformed row', '| ID | Question |\n|---|---|\n| OQ-4 |', /STUCK: Malformed Open Questions row/],
    ['questions written as bullets', '- which code?', /STUCK: .*cannot be counted/],
    ['a table with no ID column', '| Question |\n|---|\n| which? |', /STUCK: .*cannot be counted/],
  ])('returns STUCK on %s', (_name, open, expected) => {
    expect(last(trd({ open }))).toMatch(expected);
  });

  it('returns STUCK, and does not throw, on a TRD it cannot read', () => {
    expect(last('# T\n')).toMatch(/RETURN → STUCK: the TRD cannot be read/);
  });

  it('the command prints the lines, and refuses an unknown flag', () => {
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'trd-parser-'));
    const f = path.join(dir, 'x.md');
    fs.writeFileSync(f, trd());
    const cli = (...args) => spawnSync('node', [path.join(__dirname, 'trd-parser.js'), f, ...args], { encoding: 'utf8' });
    expect(cli('--refine-return').stdout).toBe(refineReturnLines(trd()).join('\n') + '\n');
    expect(cli('--owner-calls').stdout).toBe(ownerCallLines(trd()).join('\n') + '\n');
    expect(JSON.parse(cli().stdout).openQuestionCount).toBe(0);
    expect(cli('--bogus').status).toBe(1);
    fs.rmSync(dir, { recursive: true });
  });
});
