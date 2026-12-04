'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const reqs = require('./sunstone-reqs');

const REPO = path.resolve(__dirname, '..', '..', '..');
const WIDGET = path.join(REPO, 'test', 'fixtures', 'ensemble-reqs', 'widget');
const CAPTURE = path.join(REPO, 'test', 'fixtures', 'sunstone', 'capture-reqs');
const CLI = path.join(__dirname, 'sunstone-reqs.js');

const roots = [];
afterAll(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

function tmpRoot() {
  const r = fs.mkdtempSync(path.join(os.tmpdir(), 'sunstone-reqs-'));
  roots.push(r);
  return r;
}

/** Copy a tree with plain reads and writes (cpSync chmods, which fails in setgid dirs). */
function copyTree(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const s = path.join(from, e.name);
    const d = path.join(to, e.name);
    if (e.isDirectory()) copyTree(s, d);
    else fs.writeFileSync(d, fs.readFileSync(s));
  }
}

function widgetRoot() {
  const r = tmpRoot();
  copyTree(WIDGET, r);
  return r;
}

function setStatus(root, slug, statuses) {
  const p = path.join(root, '.trd-state', slug, 'implement.json');
  const s = JSON.parse(fs.readFileSync(p, 'utf8'));
  for (const [id, status] of Object.entries(statuses)) s.tasks[id].status = status;
  fs.writeFileSync(p, JSON.stringify(s, null, 2));
}

/** process.env without the GIT_* variables a git hook sets, which would point git at the outer repo. */
function cleanEnv() {
  const e = { ...process.env };
  for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR', 'GIT_OBJECT_DIRECTORY']) delete e[k];
  return e;
}

function cli(root, args) {
  const r = spawnSync(process.execPath, [CLI, ...args, '--root', root], { encoding: 'utf8', env: cleanEnv() });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

const inputsOf = (root, slug = 'widget') =>
  reqs.loadInputs({ root, trdPath: `docs/TRD/${slug}.md` });

const rowOf = (result, req) => result.chain.find((c) => c.req_id === req);
const statusOf = (inputs, req) => reqs.requirementStatus(inputs).requirements.find((r) => r.req === req);

/** A TRD with Objectives O1..O3 and tasks that carry their own tests (no -TEST tasks, no PRD). */
function selfTestedRoot({ t1 = 'success', t2 = 'success', index } = {}) {
  const r = tmpRoot();
  fs.mkdirSync(path.join(r, 'docs', 'TRD'), { recursive: true });
  fs.mkdirSync(path.join(r, '.trd-state', 'self'), { recursive: true });
  fs.mkdirSync(path.join(r, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(r, '.claude', 'settings.json'), JSON.stringify({ ensemble: { sunstoneMetrics: true } }));
  fs.writeFileSync(path.join(r, 'docs', 'TRD', 'self.md'), [
    '# TRD: Self', '', '**Source PRD**: None', '',
    '## Objectives', '',
    '| ID | Objective | Source | Must pass |',
    '|----|-----------|--------|-----------|',
    '| O1 | First | x | yes |',
    '| O2 | Second | x | yes |',
    '| O3 | Third | x | yes |', '',
    '## Master Task List', '',
    '| Task ID | Description | Serves | Dependencies | Acceptance Criteria |',
    '|---------|-------------|--------|--------------|---------------------|',
    '| T-1 | Build a with tests | O1 | None | works |',
    '| T-2 | Build b | O2 | None | works |', '',
    '## Task Grounding', '',
    '### T-1', '- **Touches:** `a.js`, `a.test.js`', '',
    '### T-2', '- **Touches:** `b.js`', '',
  ].join('\n'));
  fs.writeFileSync(path.join(r, '.trd-state', 'self', 'implement.json'), JSON.stringify({
    tasks: { 'T-1': { status: t1 }, 'T-2': { status: t2 } },
  }));
  if (index) fs.writeFileSync(path.join(r, '.trd-state', 'self', 'audit-index.json'), JSON.stringify(index));
  return r;
}

describe('widget fixture, table form', () => {
  test('req-status CLI output equals Sunstone capture byte for byte', () => {
    const r = cli(WIDGET, ['req-status', 'docs/TRD/widget.md']);
    expect(r.code).toBe(0);
    expect(r.out).toBe(fs.readFileSync(path.join(CAPTURE, 'req-status.real.json'), 'utf8'));
  });

  test('renderVerifyReport equals the capture apart from the Generated line', () => {
    const inputs = inputsOf(WIDGET);
    const md = reqs.renderVerifyReport(reqs.buildChain(inputs), {
      slug: inputs.slug, modeEffective: 'checkbox', prdPath: inputs.prdPath,
    });
    const strip = (t) => t.split('\n').filter((l) => !l.startsWith('Generated: '));
    const want = fs.readFileSync(path.join(CAPTURE, 'widget-2026-12-02.md'), 'utf8');
    expect(strip(md)).toEqual(strip(want));
    expect(md).toMatch(/^Generated: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/m);
    expect(md.endsWith('```\n')).toBe(true);
  });

  test('flipping TRD-002 alone keeps REQ-002 PENDING with row PARTIAL', () => {
    const root = widgetRoot();
    setStatus(root, 'widget', { 'TRD-002': 'success' });
    const inputs = inputsOf(root);
    expect(statusOf(inputs, 'REQ-002').status).toBe('PENDING');
    expect(rowOf(reqs.buildChain(inputs), 'REQ-002').status_icon).toBe('PARTIAL');
  });

  test('flipping TRD-002 and TRD-002-TEST makes REQ-002 SATISFIED', () => {
    const root = widgetRoot();
    setStatus(root, 'widget', { 'TRD-002': 'success', 'TRD-002-TEST': 'success' });
    expect(statusOf(inputsOf(root), 'REQ-002').status).toBe('SATISFIED');
  });

  test('a test task in progress makes the requirement IN_PROGRESS; failed and blocked read as open', () => {
    const root = widgetRoot();
    setStatus(root, 'widget', { 'TRD-002-TEST': 'in_progress' });
    expect(statusOf(inputsOf(root), 'REQ-002')).toMatchObject({ status: 'IN_PROGRESS', tests: [{ id: 'TRD-002-TEST', state: 'in_progress' }] });
    setStatus(root, 'widget', { 'TRD-002-TEST': 'failed' });
    expect(statusOf(inputsOf(root), 'REQ-002')).toMatchObject({ status: 'PENDING', tests: [{ id: 'TRD-002-TEST', state: 'open' }] });
  });

  test('a task absent from implement.json is open', () => {
    const root = widgetRoot();
    const p = path.join(root, '.trd-state', 'widget', 'implement.json');
    const s = JSON.parse(fs.readFileSync(p, 'utf8'));
    delete s.tasks['TRD-001-TEST'];
    fs.writeFileSync(p, JSON.stringify(s));
    expect(statusOf(inputsOf(root), 'REQ-001').status).toBe('PENDING');
  });

  test('without runTests even an all-done widget is PARTIAL, never COMPLETE', () => {
    const root = widgetRoot();
    setStatus(root, 'widget', { 'TRD-002': 'success', 'TRD-002-TEST': 'success' });
    const inputs = inputsOf(root);
    expect(reqs.buildChain(inputs).verdict).toBe('PARTIAL');
  });
});

describe('self-tested tasks, no PRD', () => {
  test('O1 gets the task as its test, and the row names it as Impl and Test', () => {
    const inputs = inputsOf(selfTestedRoot(), 'self');
    expect(inputs.prd).toBeNull();
    expect(statusOf(inputs, 'O1')).toMatchObject({
      req: 'O1', title: 'First', status: 'SATISFIED', acs: [], tests: [{ id: 'T-1', state: 'closed' }],
    });
    const row = rowOf(reqs.buildChain(inputs), 'O1');
    expect(row).toMatchObject({ primary_impl_task_id: 'T-1', primary_test_task_id: 'T-1', status_icon: 'PARTIAL', target_files: ['a.js', 'a.test.js'] });
    expect(reqs.renderVerifyReport(reqs.buildChain(inputs), { slug: 'self', modeEffective: 'checkbox', prdPath: null }))
      .toContain('| O1 | PARTIAL | T-1 | T-1 | 2 | 0 | not_run |');
  });

  test('O2 is NOT_PLANNED, its row PARTIAL when the task is done and IN PROGRESS when not', () => {
    const done = inputsOf(selfTestedRoot({ t2: 'success' }), 'self');
    expect(statusOf(done, 'O2').status).toBe('NOT_PLANNED');
    expect(rowOf(reqs.buildChain(done), 'O2')).toMatchObject({ status_icon: 'PARTIAL', primary_test_task_id: null });
    const open = inputsOf(selfTestedRoot({ t2: 'pending' }), 'self');
    expect(statusOf(open, 'O2').status).toBe('NOT_PLANNED');
    expect(rowOf(reqs.buildChain(open), 'O2').status_icon).toBe('IN PROGRESS');
  });

  test('O3, served by no task, is NOT_PLANNED and NOT PLANNED, never ORPHAN', () => {
    const inputs = inputsOf(selfTestedRoot(), 'self');
    expect(statusOf(inputs, 'O3').status).toBe('NOT_PLANNED');
    expect(rowOf(reqs.buildChain(inputs), 'O3')).toMatchObject({ status_icon: 'NOT PLANNED', verdict: 'not_planned', primary_impl_task_id: null });
  });

  test('a task without Touches is not self-tested; a test file under __tests__ or test_*.py is', () => {
    const inputs = inputsOf(selfTestedRoot(), 'self');
    expect(reqs.isSelfTested(inputs, 'T-2')).toBe(false);
    const withGrounding = (touches) => ({ parsed: { grounding: { 'X-1': { touches } } } });
    expect(reqs.isSelfTested(withGrounding(['pkg/__tests__/a.js']), 'X-1')).toBe(true);
    expect(reqs.isSelfTested(withGrounding(['tests/test_a.py']), 'X-1')).toBe(true);
    expect(reqs.isSelfTested(withGrounding(['a_test.go']), 'X-1')).toBe(true);
    expect(reqs.isSelfTested(withGrounding(['a.js']), 'X-1')).toBe(false);
    expect(reqs.isSelfTested(withGrounding(['a.test.js']), 'X-1-TEST')).toBe(false);
  });

  test('requirement ids keep their own shape and sort as strings', () => {
    const inputs = inputsOf(selfTestedRoot(), 'self');
    expect(reqs.requirementStatus(inputs).requirements.map((r) => r.req)).toEqual(['O1', 'O2', 'O3']);
  });
});

/** A TRD (no PRD) built from task specs `{id, serves, deps, touches}`; statuses map task id to its implement.json status. */
function dependentRoot(specs, statuses, objectives = ['O1', 'O2', 'O3', 'O4']) {
  const r = tmpRoot();
  fs.mkdirSync(path.join(r, 'docs', 'TRD'), { recursive: true });
  fs.mkdirSync(path.join(r, '.trd-state', 'dep'), { recursive: true });
  fs.mkdirSync(path.join(r, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(r, '.claude', 'settings.json'), JSON.stringify({ ensemble: { sunstoneMetrics: true } }));
  fs.writeFileSync(path.join(r, 'docs', 'TRD', 'dep.md'), [
    '# TRD: Dep', '', '**Source PRD**: None', '',
    '## Objectives', '',
    '| ID | Objective | Source | Must pass |',
    '|----|-----------|--------|-----------|',
    ...objectives.map((o) => `| ${o} | Objective ${o} | x | yes |`), '',
    '## Master Task List', '',
    '| Task ID | Description | Serves | Dependencies | Acceptance Criteria |',
    '|---------|-------------|--------|--------------|---------------------|',
    ...specs.map((s) => `| ${s.id} | Do ${s.id} | ${s.serves.join(', ')} | ${(s.deps || []).join(', ') || 'None'} | works |`), '',
    '## Task Grounding', '',
    ...specs.flatMap((s) => [`### ${s.id}`, `- **Touches:** ${s.touches.map((p) => '\`' + p + '\`').join(', ')}`, '']),
  ].join('\n'));
  fs.writeFileSync(path.join(r, '.trd-state', 'dep', 'implement.json'), JSON.stringify({
    tasks: Object.fromEntries(specs.map((s) => [s.id, { status: statuses[s.id] || 'success' }])),
  }));
  return r;
}

// The add-truncate shape: FIX-001 serves O1-O3 with no test; FIX-002 depends on it, holds the tests, serves O4.
const truncateSpecs = (over = {}) => [
  { id: 'FIX-001', serves: ['O1', 'O2', 'O3'], deps: [], touches: ['src/text.js'] },
  { id: 'FIX-002', serves: ['O4'], deps: ['FIX-001'], touches: ['test/text.test.js'], ...over },
];
const depStatus = (specs, statuses, req) => statusOf(inputsOf(dependentRoot(specs, statuses), 'dep'), req);

describe('a dependent task that holds the tests', () => {
  test('add-truncate: O1-O3 list FIX-002 as their test and the summary is SATISFIED 4', () => {
    const result = reqs.requirementStatus(inputsOf(dependentRoot(truncateSpecs(), {}), 'dep'));
    expect(result.summary).toEqual({ SATISFIED: 4, IN_PROGRESS: 0, PENDING: 0, NOT_PLANNED: 0 });
    for (const req of ['O1', 'O2', 'O3']) {
      const r = result.requirements.find((x) => x.req === req);
      expect(r.status).toBe('SATISFIED');
      expect(r.tests).toEqual([{ id: 'FIX-002', state: 'closed' }]);
    }
  });

  test('FIX-002 pending: O1-O3 read PENDING; FIX-002 in_progress: IN_PROGRESS', () => {
    for (const [status, want] of [['pending', 'PENDING'], ['in_progress', 'IN_PROGRESS']]) {
      for (const req of ['O1', 'O2', 'O3']) {
        expect(depStatus(truncateSpecs(), { 'FIX-002': status }, req).status).toBe(want);
      }
    }
  });

  test('NOT_PLANNED when the dependent touches no test file, or does not depend on the task', () => {
    for (const specs of [truncateSpecs({ touches: ['test/text.js'] }), truncateSpecs({ deps: [] })]) {
      const r = depStatus(specs, {}, 'O1');
      expect(r.status).toBe('NOT_PLANNED');
      expect(r.tests).toEqual([]);
    }
  });

  test('a transitive-only dependent does not count', () => {
    const specs = [
      { id: 'A-1', serves: ['O1'], deps: [], touches: ['a.js'] },
      { id: 'B-1', serves: ['O2'], deps: ['A-1'], touches: ['b.js'] },
      { id: 'C-1', serves: ['O3'], deps: ['B-1'], touches: ['c.test.js'] },
    ];
    expect(depStatus(specs, {}, 'O1').tests).toEqual([]);
    expect(depStatus(specs, {}, 'O2').tests).toEqual([{ id: 'C-1', state: 'closed' }]);
  });

  test('a self-tested task and a task with a -TEST sibling contribute only today\'s tests', () => {
    const specs = [
      { id: 'S-1', serves: ['O1'], deps: [], touches: ['s.js', 's.test.js'] },
      { id: 'P-1', serves: ['O2'], deps: [], touches: ['p.js'] },
      { id: 'P-1-TEST', serves: ['O2'], deps: ['P-1'], touches: ['p.js'] },
      { id: 'D-1', serves: ['O3'], deps: ['S-1', 'P-1'], touches: ['d.test.js'] },
    ];
    expect(depStatus(specs, {}, 'O1').tests).toEqual([{ id: 'S-1', state: 'closed' }]);
    expect(depStatus(specs, {}, 'O2').tests).toEqual([{ id: 'P-1-TEST', state: 'closed' }]);
  });

  test('per task: tested A (done) and untested B whose dependent C is pending list A and C, IN_PROGRESS', () => {
    const specs = [
      { id: 'A-1', serves: ['O1'], deps: [], touches: ['a.js', 'a.test.js'] },
      { id: 'B-1', serves: ['O1'], deps: [], touches: ['b.js'] },
      { id: 'C-1', serves: ['O2'], deps: ['B-1'], touches: ['c.test.js'] },
    ];
    const r = depStatus(specs, { 'C-1': 'pending' }, 'O1');
    expect(r.tests).toEqual([{ id: 'A-1', state: 'closed' }, { id: 'C-1', state: 'open' }]);
    expect(r.status).toBe('IN_PROGRESS');
    expect(depStatus(specs, {}, 'O1').status).toBe('SATISFIED');
  });

  test('a -TEST dependent that touches a test file counts, one that touches none does not', () => {
    const specs = (touches) => [
      { id: 'X-1', serves: ['O1'], deps: [], touches: ['x.js'] },
      { id: 'Y-TEST', serves: ['O2'], deps: ['X-1'], touches },
    ];
    expect(depStatus(specs(['y.test.js']), {}, 'O1').tests).toEqual([{ id: 'Y-TEST', state: 'closed' }]);
    expect(depStatus(specs(['y.js']), {}, 'O1').tests).toEqual([]);
  });

  test('top-level and per-requirement keys keep Sunstone\'s order', () => {
    const result = reqs.requirementStatus(inputsOf(dependentRoot(truncateSpecs(), {}), 'dep'));
    expect(Object.keys(result)).toEqual(['checklist', 'requirements', 'summary', 'evidence', 'totalRequirements']);
    expect(Object.keys(result.requirements[0])).toEqual(['req', 'title', 'status', 'note', 'tests', 'acs', 'acsProven', 'evidence']);
    expect(Object.keys(result.summary)).toEqual(['SATISFIED', 'IN_PROGRESS', 'PENDING', 'NOT_PLANNED']);
  });
});

describe('promoted amendment rows', () => {
  test('a Serves cell holding prose, not an id, declares no requirement', () => {
    const inputs = inputsOf(selfTestedRoot(), 'self');
    inputs.parsed.tasks.push({ id: 'AMEND-001', phase: 1, serves: ['amendment — no objective recorded'], deps: [] });
    const status = reqs.requirementStatus(inputs);
    expect(status.requirements.map((r) => r.req)).toEqual(['O1', 'O2', 'O3']);
    expect(status.totalRequirements).toBe(3);
    expect(reqs.buildChain(inputs).chain.map((c) => c.req_id)).not.toContain('amendment — no objective recorded');
  });
});

describe('the audit index', () => {
  test('an undeclared id adds no requirement; served_by from a declared id to an existing task is used', () => {
    const index = { requirements: [
      { id: 'X-9', statement: 'invented', served_by: ['T-1'] },
      { id: 'O3', statement: 'third', served_by: ['T-1', 'T-404'] },
    ] };
    const inputs = inputsOf(selfTestedRoot({ index }), 'self');
    const status = reqs.requirementStatus(inputs);
    expect(status.totalRequirements).toBe(3);
    expect(status.requirements.map((r) => r.req)).toEqual(['O1', 'O2', 'O3']);
    expect(status.requirements.find((r) => r.req === 'O3')).toMatchObject({ status: 'SATISFIED', tests: [{ id: 'T-1', state: 'closed' }] });
    const chain = reqs.buildChain(inputs);
    expect(chain.chain.map((c) => c.req_id)).toEqual(['O1', 'O2', 'O3']);
    expect(rowOf(chain, 'O3')).toMatchObject({ impl_task_ids: ['T-1'], primary_test_task_id: 'T-1' });
  });

  test('an index keyed by requirement id is read the same way', () => {
    const inputs = inputsOf(selfTestedRoot({ index: { requirements: { O3: { served_by: ['T-1'] } } } }), 'self');
    expect(statusOf(inputs, 'O3').status).toBe('SATISFIED');
  });

  test('an unreadable index is ignored', () => {
    const root = selfTestedRoot();
    fs.writeFileSync(path.join(root, '.trd-state', 'self', 'audit-index.json'), '{not json');
    expect(inputsOf(root, 'self').index).toBeNull();
  });
});

describe('percentages and states', () => {
  const empty = { parsed: { tasks: [], phases: {}, grounding: {}, warnings: [] }, objectives: [], prd: null, state: { tasks: {} }, index: null };

  test('an empty task list gives pct null, not 0', () => {
    expect(reqs.requirementStatus(empty)).toMatchObject({ checklist: { total: 0, done: 0, pct: null, phases: [] }, totalRequirements: 0 });
    expect(reqs.buildChain(Object.assign({ slug: 's', root: os.tmpdir() }, empty)).verdict).toBe('EMPTY');
  });

  test('pct rounds to one decimal', () => {
    expect(reqs.pct(1, 3)).toBe(33.3);
    expect(reqs.pct(2, 3)).toBe(66.7);
    expect(reqs.pct(0, 0)).toBeNull();
  });

  test('summary always carries the four keys in a fixed order', () => {
    expect(Object.keys(reqs.requirementStatus(empty).summary)).toEqual(['SATISFIED', 'IN_PROGRESS', 'PENDING', 'NOT_PLANNED']);
  });

  test('a TRD with no phase headings has one phase titled Implementation', () => {
    const inputs = inputsOf(selfTestedRoot(), 'self');
    expect(reqs.requirementStatus(inputs).checklist.phases).toEqual([{ n: 1, title: 'Implementation', total: 2, done: 2, pct: 100 }]);
  });
});

describe('inputs', () => {
  test('deriveSlug is the lowercased filename stem with non-alphanumeric runs as one hyphen', () => {
    expect(reqs.deriveSlug('docs/TRD/My_Feature v2.md')).toBe('my-feature-v2');
  });

  test('a missing implement.json is an error, never all open', () => {
    const root = widgetRoot();
    fs.rmSync(path.join(root, '.trd-state'), { recursive: true });
    expect(() => inputsOf(root)).toThrow(/cannot load \.trd-state\/widget\/implement\.json/);
    const r = cli(root, ['req-status', 'docs/TRD/widget.md']);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).error).toMatch(/implement\.json/);
  });

  test('the PRD resolves from the root, then from the TRD directory; None and unresolvable give null', () => {
    const root = widgetRoot();
    expect(inputsOf(root)).toMatchObject({ prdPath: 'docs/PRD/widget.md', prdRef: 'docs/PRD/widget.md' });
    const trd = path.join(root, 'docs', 'TRD', 'widget.md');
    const text = fs.readFileSync(trd, 'utf8');
    fs.writeFileSync(trd, text.replace('docs/PRD/widget.md\n', '../PRD/widget.md\n'));
    expect(inputsOf(root).prdPath).toBe('docs/PRD/widget.md');
    fs.writeFileSync(trd, text.replace('**Source PRD**: docs/PRD/widget.md', '**Source PRD**: docs/PRD/gone.md'));
    expect(inputsOf(root)).toMatchObject({ prd: null, prdPath: null, prdRef: 'docs/PRD/gone.md' });
    fs.writeFileSync(trd, text.replace('**Source PRD**: docs/PRD/widget.md', '**Source PRD**: None - small change'));
    expect(inputsOf(root)).toMatchObject({ prd: null, prdRef: null });
  });

  test('an empty Source PRD line never reads the next line as the reference', () => {
    const root = widgetRoot();
    const trd = path.join(root, 'docs', 'TRD', 'widget.md');
    fs.writeFileSync(trd, fs.readFileSync(trd, 'utf8').replace('**Source PRD**: docs/PRD/widget.md', '**Source PRD**:\n'));
    expect(inputsOf(root)).toMatchObject({ prd: null, prdRef: null });
  });

  test('the default state folder is the TRD filename stem, as /implement-trd names it, before the slug', () => {
    const root = widgetRoot();
    fs.renameSync(path.join(root, 'docs', 'TRD', 'widget.md'), path.join(root, 'docs', 'TRD', 'Wid_get.md'));
    fs.renameSync(path.join(root, '.trd-state', 'widget'), path.join(root, '.trd-state', 'Wid_get'));
    const inputs = reqs.loadInputs({ root, trdPath: 'docs/TRD/Wid_get.md' });
    expect(inputs.slug).toBe('wid-get');
    expect(Object.keys(inputs.state.tasks).length).toBeGreaterThan(0);
  });

  test('extractReqPriorities reads inline tags and Priority lines', () => {
    const md = ['### REQ-001: A (must)', 'x', '### REQ-002: B', '**Priority:** Should', '## Next', '### REQ-003: C'].join('\n');
    expect(reqs.extractReqPriorities(md)).toEqual([
      { id: 'REQ-001', priority: 'Must' }, { id: 'REQ-002', priority: 'Should' }, { id: 'REQ-003', priority: null },
    ]);
    expect(reqs.extractReqPriorities(fs.readFileSync(path.join(WIDGET, 'docs', 'PRD', 'widget.md'), 'utf8')).every((r) => r.priority === null)).toBe(true);
  });
});

describe('--run-tests', () => {
  test('runs npx --no-install jest over the primary test task files, after --, with a timeout', () => {
    const calls = [];
    const result = reqs.buildChain(inputsOf(selfTestedRoot(), 'self'), { runTests: true, exec: (cmd, args, opts) => { calls.push([cmd, args, opts]); } });
    expect(calls.map((c) => c[0])).toEqual(['npx', 'npx']);
    expect(calls[0][1]).toEqual(['--no-install', 'jest', '--listTests', '--', 'a.test.js']);
    expect(calls[1][1]).toEqual(['--no-install', 'jest', '--silent', '--', 'a.test.js']);
    expect(calls[1][2].timeout).toBe(600000);
    expect(rowOf(result, 'O1')).toMatchObject({ test_result: 'pass', status_icon: 'VERIFIED' });
  });

  test('a throwing run is fail; no declared test file is no_test_files_declared', () => {
    const failing = reqs.buildChain(inputsOf(selfTestedRoot(), 'self'), { runTests: true, exec: () => { throw new Error('red'); } });
    expect(rowOf(failing, 'O1')).toMatchObject({ test_result: 'fail', status_icon: 'PARTIAL' });
    const none = reqs.buildChain(inputsOf(WIDGET), { runTests: true, exec: () => { throw new Error('unreached'); } });
    expect(rowOf(none, 'REQ-001').test_result).toBe('no_test_files_declared');
  });

  test('COMPLETE: every requirement verified by a passing run', () => {
    const root = selfTestedRoot({ index: { requirements: [{ id: 'O2', served_by: ['T-1'] }, { id: 'O3', served_by: ['T-1'] }] } });
    const result = reqs.buildChain(inputsOf(root, 'self'), { runTests: true, exec: () => {} });
    expect(result.chain.map((c) => c.verdict)).toEqual(['verified', 'verified', 'verified']);
    expect(result.verdict).toBe('COMPLETE');
  });

  test('NO_CHAIN: every requirement is not_planned', () => {
    const root = selfTestedRoot();
    const trd = path.join(root, 'docs', 'TRD', 'self.md');
    fs.writeFileSync(trd, fs.readFileSync(trd, 'utf8').replace('| O1 | None', '|  | None').replace('| O2 | None', '|  | None'));
    const result = reqs.buildChain(inputsOf(root, 'self'));
    expect(result.chain.length).toBeGreaterThan(0);
    expect(result.chain.every((c) => c.verdict === 'not_planned')).toBe(true);
    expect(result.verdict).toBe('NO_CHAIN');
  });

  test('MISSING FILE and UNKNOWN: a done task whose test files are not runnable by jest', () => {
    const root = selfTestedRoot();
    const trd = path.join(root, 'docs', 'TRD', 'self.md');
    fs.writeFileSync(trd, fs.readFileSync(trd, 'utf8').replace('`a.js`, `a.test.js`', '`a.js`, `test_a.py`'));
    const run = () => reqs.buildChain(inputsOf(root, 'self'), { runTests: true, exec: () => { throw new Error('unreached'); } });
    expect(rowOf(run(), 'O1')).toMatchObject({ test_result: 'no_test_files_declared', verdict: 'missing_file', status_icon: 'MISSING FILE' });
    fs.writeFileSync(path.join(root, 'a.js'), '');
    fs.writeFileSync(path.join(root, 'test_a.py'), '');
    expect(rowOf(run(), 'O1')).toMatchObject({ test_result: 'no_test_files_declared', verdict: 'unknown', status_icon: 'UNKNOWN' });
  });

  test('a primary test task shared by several rows is run once', () => {
    const root = selfTestedRoot({ index: { requirements: [{ id: 'O3', served_by: ['T-1'] }] } });
    const calls = [];
    const result = reqs.buildChain(inputsOf(root, 'self'), { runTests: true, exec: (cmd, args) => { calls.push(args); } });
    expect(rowOf(result, 'O1').primary_test_task_id).toBe('T-1');
    expect(rowOf(result, 'O3')).toMatchObject({ primary_test_task_id: 'T-1', test_result: 'pass' });
    expect(calls).toHaveLength(2);
  });

  test('a self-tested impl is its own primary test, ahead of another test task', () => {
    const root = selfTestedRoot({ index: { requirements: [{ id: 'O1', served_by: ['T-1', 'T-2'] }] } });
    const result = reqs.buildChain(inputsOf(root, 'self'));
    expect(rowOf(result, 'O1')).toMatchObject({ impl_task_ids: ['T-1', 'T-2'], test_task_ids: ['T-1'], primary_impl_task_id: 'T-1', primary_test_task_id: 'T-1' });
  });
});

describe('testTasksFor: one rule for requirement status and the chain', () => {
  const specs = [
    { id: 'FIX-001', serves: ['O1', 'O2'], deps: [], touches: ['src/text.js'] },
    { id: 'FIX-002', serves: ['O3'], deps: ['FIX-001'], touches: ['test/text.test.js'] },
  ];
  const objs = ['O1', 'O2', 'O3'];

  test('the chain names the dependent test task as primary test for every requirement', () => {
    const result = reqs.buildChain(inputsOf(dependentRoot(specs, {}, objs), 'dep'));
    for (const o of objs) expect(rowOf(result, o)).toMatchObject({ primary_test_task_id: 'FIX-002', test_task_ids: ['FIX-002'] });
  });

  test('wherever requirementStatus finds tests, the chain row lists test tasks', () => {
    const inputs = inputsOf(dependentRoot(specs, {}, objs), 'dep');
    const chain = reqs.buildChain(inputs);
    for (const r of reqs.requirementStatus(inputs).requirements.filter((x) => x.tests.length > 0)) {
      expect(rowOf(chain, r.req).test_task_ids.length).toBeGreaterThan(0);
    }
  });

  test('a -TEST task that does not list the requirement still counts, and replaces the self-tested impl', () => {
    const s = [
      { id: 'T-1', serves: ['O1'], deps: [], touches: ['src/a.js', 'test/a.test.js'] },
      { id: 'T-1-TEST', serves: [], deps: ['T-1'], touches: ['test/a.test.js'] },
    ];
    const inputs = inputsOf(dependentRoot(s, {}, ['O1']), 'dep');
    expect(rowOf(reqs.buildChain(inputs), 'O1').test_task_ids).toEqual(['T-1-TEST']);
  });

  test('returns ids in TRD order', () => {
    const inputs = inputsOf(dependentRoot(specs, {}, objs), 'dep');
    const serves = new Map(inputs.parsed.tasks.map((t) => [t.id, new Set(['O1'])]));
    expect(reqs.testTasksFor(inputs, serves, 'O1')).toEqual(['FIX-002']);
    serves.get('FIX-002').delete('O1');
    serves.get('FIX-001').delete('O1');
    expect(reqs.testTasksFor(inputs, serves, 'O1')).toEqual([]);
  });

  test('node --test project, both tasks done: --run-tests shows all three rows VERIFIED', () => {
    const root = dependentRoot(specs, {}, objs);
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ scripts: { test: 'node --test test/' } }));
    const out = JSON.parse(cli(root, ['write', '--trd', 'docs/TRD/dep.md', '--run-tests', '--state-dir', '.trd-state/dep', '--date', '2026-12-03', '--suite-result', 'PASS', '--suite-command', 'npm test']).out);
    const md = fs.readFileSync(path.join(root, out.traceability), 'utf8');
    for (const o of objs) expect(md.split('\n').find((l) => l.startsWith(`| ${o} |`))).toMatch(/VERIFIED/);
  });
});

describe('declared runner (--run-tests through the CLI)', () => {
  const runnerRoot = (scripts) => {
    const r = selfTestedRoot();
    if (scripts) fs.writeFileSync(path.join(r, 'package.json'), JSON.stringify({ scripts }));
    return r;
  };
  const W2 = (extra) => ['write', '--trd', 'docs/TRD/self.md', '--run-tests', '--state-dir', '.trd-state/self', '--date', '2026-12-03', ...extra];
  const traceOf = (root, out) => fs.readFileSync(path.join(root, out.traceability), 'utf8');
  const rowText = (md, req) => md.split('\n').find((l) => l.startsWith(`| ${req} |`));
  // a node_modules-free root: an npx jest call would fail, so a pass proves none was made
  test('node --test with --suite-result PASS: the row is pass, naming the whole declared suite', () => {
    const root = runnerRoot({ test: 'node --test test/' });
    const out = JSON.parse(cli(root, W2(['--suite-result', 'PASS', '--suite-command', 'npm test'])).out);
    const md = traceOf(root, out);
    expect(rowText(md, 'O1')).toMatch(/\| pass \|$/);
    expect(md).toContain('Tests run: the whole declared suite, `npm test`, result PASS');
  });
  test('FAIL reads fail, NONE reads not_run', () => {
    const root = runnerRoot({ test: 'node --test test/' });
    const f = traceOf(root, JSON.parse(cli(root, W2(['--suite-result', 'FAIL', '--suite-command', 'npm test'])).out));
    expect(rowText(f, 'O1')).toMatch(/\| fail \|$/);
    const n = traceOf(root, JSON.parse(cli(root, W2(['--suite-result', 'NONE', '--suite-command', 'npm test'])).out));
    expect(rowText(n, 'O1')).toMatch(/\| not_run \|$/);
  });
  test('no command and no test script: not_run and a not-run line with the reason', () => {
    for (const scripts of [null, { test: 'echo "Error: no test specified" && exit 1' }]) {
      const root = runnerRoot(scripts);
      const md = traceOf(root, JSON.parse(cli(root, W2(['--suite-result', 'PASS'])).out));
      expect(rowText(md, 'O1')).toMatch(/\| not_run \|$/);
      expect(md).toMatch(/Tests run: not run: no test command declared/);
    }
  });
  test('a declared Jest command keeps the per-file jest run', () => {
    const calls = [];
    const inputs = inputsOf(selfTestedRoot(), 'self');
    for (const [scripts, cmd] of [[null, 'npx jest'], [{ test: 'jest', smoke: 'node smoke.js' }, 'npm run smoke']]) {
      const root = runnerRoot(scripts);
      expect(reqs.resolveRunner(root, cmd)).toMatchObject({ kind: 'jest' });
    }
    const result = reqs.buildChain(inputs, { runTests: true, runner: { kind: 'jest' }, exec: (c, a) => { calls.push(a); } });
    expect(calls[1]).toEqual(['--no-install', 'jest', '--silent', '--', 'a.test.js']);
    expect(result.tests_run).toBe("the task's own test files, with Jest");
  });
  test('resolveRunner resolves npm/yarn/pnpm commands through scripts', () => {
    const root = runnerRoot({ test: 'node --test test/', ci: 'jest --ci' });
    expect(reqs.resolveRunner(root, 'npm run ci')).toMatchObject({ kind: 'jest' });
    expect(reqs.resolveRunner(root, 'yarn ci')).toMatchObject({ kind: 'jest' });
    expect(reqs.resolveRunner(root, 'pnpm ci')).toMatchObject({ kind: 'jest' });
    expect(reqs.resolveRunner(root, undefined)).toMatchObject({ kind: 'suite', command: 'npm test' });
  });
  test('a script name with trailing arguments still resolves, and the rest of the command is still read', () => {
    const root = runnerRoot({ test: 'node --test test/', ci: 'jest --ci', lint: 'eslint .' });
    expect(reqs.resolveRunner(root, 'npm run ci -- --runInBand')).toMatchObject({ kind: 'jest' });
    expect(reqs.resolveRunner(root, 'npm run lint && npx jest')).toMatchObject({ kind: 'jest' });
  });
  test('jest only as a word inside another name (a config file, a reporter) is not a Jest runner', () => {
    for (const test of ['node --test --config jest.config.js', 'mocha --reporter jest-junit']) {
      expect(reqs.resolveRunner(runnerRoot({ test }), 'npm test')).toMatchObject({ kind: 'suite' });
    }
    for (const test of ['cross-env CI=1 jest', 'node node_modules/jest/bin/jest.js', 'npx jest@29 --ci']) {
      expect(reqs.resolveRunner(runnerRoot({ test }), 'npm test')).toMatchObject({ kind: 'jest' });
    }
  });
});

describe('CLI', () => {
  test('with the setting off prints the error and exits 1, reading nothing else', () => {
    const root = widgetRoot();
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ ensemble: { sunstoneMetrics: false } }));
    for (const settings of [JSON.stringify({ ensemble: { sunstoneMetrics: 'true' } }), JSON.stringify({ ensemble: { sunstoneMetrics: false } }), null]) {
      if (settings === null) fs.rmSync(path.join(root, '.claude', 'settings.json'));
      else fs.writeFileSync(path.join(root, '.claude', 'settings.json'), settings);
      const r = cli(root, ['req-status', 'docs/TRD/widget.md']);
      expect(r.out).toBe('{"error":"sunstoneMetrics is off"}\n');
      expect(r.code).toBe(1);
    }
  });

  test('off wins even when the TRD does not exist', () => {
    const r = cli(tmpRoot(), ['req-status', 'docs/TRD/none.md']);
    expect(r.out).toBe('{"error":"sunstoneMetrics is off"}\n');
  });

  test('any other error prints {"error":...} and exits 1', () => {
    const r = cli(WIDGET, ['req-status', 'docs/TRD/none.md']);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).error).toMatch(/none\.md/);
  });

  test('--state-dir points at another state folder', () => {
    const root = widgetRoot();
    fs.renameSync(path.join(root, '.trd-state', 'widget'), path.join(root, 'elsewhere'));
    const r = cli(root, ['req-status', 'docs/TRD/widget.md', '--state-dir', 'elsewhere']);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).requirements[0].status).toBe('SATISFIED');
  });

  test('an unknown verb is a usage error, exit 2', () => {
    const r = cli(WIDGET, ['nope']);
    expect(r.code).toBe(2);
    expect(r.out).toBe('');
  });
});

// ---------------------------------------------------------------------------
// FIX-002: completion report, quality gate, write and gate verbs
// ---------------------------------------------------------------------------

const VERDICT_RE = /^\*\*VERDICT:\s*(COMPLETE|INCOMPLETE)\s*\(\s*(\d+)\s+gaps?(?:\s+found)?\s*\)\*\*$/;
const lastLineOf = (md) => md.split('\n').filter(Boolean).pop();
const GAP_HEADINGS = ['PARSE-FAILURE', 'REQ-PRIORITY-UNPARSED', 'TASK-OPEN', 'TEST-GAP', 'REQ-UNSATISFIED', 'TEST-SUITE-FAILURE'];
const report = (inputs, suite) => reqs.completionReport(inputs, { date: '2026-12-03', trdPath: inputs.trdPath, suite });

/** The widget with a PRD that carries MoSCoW priorities; all four tasks get `statuses`. */
function prioritisedWidget(statuses) {
  const root = widgetRoot();
  fs.writeFileSync(path.join(root, 'docs', 'PRD', 'widget.md'), [
    '# PRD: Widget', '',
    '### REQ-001: Create widgets', '**Priority:** Must', '- AC-001-1: stored.', '',
    '### REQ-002: Delete widgets', '**Priority:** Should', '- AC-002-1: gone.', '',
    '### REQ-003: Rename widgets', '**Priority:** Could', '',
  ].join('\n'));
  setStatus(root, 'widget', statuses);
  return root;
}
const ALL_CLOSED = { 'TRD-001': 'success', 'TRD-001-TEST': 'success', 'TRD-002': 'success', 'TRD-002-TEST': 'success' };

describe('completionReport', () => {
  test('all closed, suite PASS: COMPLETE (0 gaps) as the last line, one newline, six headings in order', () => {
    const root = selfTestedRoot();
    const r = report(inputsOf(root, 'self'), { result: 'PASS', command: 'npx jest', summary: '12 passed' });
    expect(r.verdict).toBe('COMPLETE');
    expect(r.gapCount).toBe(0);
    expect(r.markdown.endsWith('\n')).toBe(true);
    expect(r.markdown.endsWith('\n\n')).toBe(false);
    const m = VERDICT_RE.exec(lastLineOf(r.markdown));
    expect(m && [m[1], Number(m[2])]).toEqual(['COMPLETE', 0]);
    const heads = r.markdown.split('\n').filter((l) => l.startsWith('### ')).map((l) => l.replace(/^### | \(\d+\)$/g, ''));
    expect(heads).toEqual(GAP_HEADINGS);
    expect(r.markdown).toContain('### TASK-OPEN (0)');
    expect(r.markdown).toContain('PASS — `npx jest` — 12 passed');
    expect(r.markdown).toContain('Tracking mode: checkbox');
    expect(r.markdown).not.toContain('## Requirement Coverage');
  });

  test('suite NONE: INCOMPLETE with one TEST-SUITE-FAILURE', () => {
    const r = report(inputsOf(selfTestedRoot(), 'self'), { result: 'NONE' });
    expect(r.verdict).toBe('INCOMPLETE');
    expect(r.gapCount).toBe(1);
    expect(r.markdown).toContain('### TEST-SUITE-FAILURE (1)');
    expect(r.markdown).toContain('FAIL — (none) — no project-wide test command resolved; nothing was run');
    const m = VERDICT_RE.exec(lastLineOf(r.markdown));
    expect(m && [m[1], Number(m[2])]).toEqual(['INCOMPLETE', 1]);
  });

  test('suite FAIL counts one TEST-SUITE-FAILURE carrying the summary', () => {
    const r = report(inputsOf(selfTestedRoot(), 'self'), { result: 'FAIL', command: 'npx jest', summary: 'a.test.js failed' });
    expect(r.gapCount).toBe(1);
    expect(r.markdown).toContain('- a.test.js failed');
  });

  test('an open task and its open -TEST pair count TASK-OPEN and TEST-GAP each', () => {
    const root = widgetRoot();
    const r = report(inputsOf(root), { result: 'PASS', command: 'x', summary: 'ok' });
    // widget fixture: TRD-002 and TRD-002-TEST pending; the PRD has no priorities, but Source PRD resolves
    expect(r.markdown).toContain('### TASK-OPEN (1)\n- TRD-002: still open');
    expect(r.markdown).toContain('### TEST-GAP (1)\n- TRD-002-TEST not closed (TRD-002 is open)');
    expect(r.markdown).toContain('### REQ-PRIORITY-UNPARSED (1)');
    expect(r.gapCount).toBe(3);
    expect(Number(VERDICT_RE.exec(lastLineOf(r.markdown))[2])).toBe(r.gapCount);
  });

  test('a closed task whose -TEST is open reads "closed without"', () => {
    const root = prioritisedWidget({ ...ALL_CLOSED, 'TRD-001-TEST': 'pending' });
    const r = report(inputsOf(root), { result: 'PASS', command: 'x' });
    expect(r.markdown).toContain('- TRD-001 closed without TRD-001-TEST closed');
    expect(r.gapCount).toBe(1);
  });

  test('Requirement Coverage appears with a resolvable PRD, priorities from MoSCoW tags', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    const r = report(inputsOf(root), { result: 'PASS', command: 'x' });
    expect(r.gapCount).toBe(0);
    expect(r.markdown).toContain('| REQ-001 | Must | TRD-001, TRD-001-TEST | SATISFIED |');
    expect(r.markdown).toContain('| REQ-003 | Could | (none) | informational only |');
  });

  test('an objective no task serves reads NOT PLANNED in the completion report as in the traceability report, and is no gap', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    const trd = path.join(root, 'docs', 'TRD', 'widget.md');
    fs.writeFileSync(trd, fs.readFileSync(trd, 'utf8').replace(
      '| REQ-002 | Delete widgets | docs/PRD/widget.md | yes |',
      '| REQ-002 | Delete widgets | docs/PRD/widget.md | yes |\n| O3 | Export widgets | x | |'));
    const inputs = inputsOf(root);
    const r = report(inputs, { result: 'PASS', command: 'x' });
    expect(r.markdown).toContain('| O3 | - | (none) | NOT PLANNED |');
    expect(r.markdown).toContain('| REQ-003 | Could | (none) | informational only |');
    expect(r.markdown.indexOf('| REQ-003 |')).toBeLessThan(r.markdown.indexOf('| O3 |'));
    expect(r.gapCount).toBe(0);
    expect(r.verdict).toBe('COMPLETE');
    expect(reqs.renderVerifyReport(reqs.buildChain(inputs), { slug: 'widget', modeEffective: 'checkbox', prdPath: inputs.prdPath }))
      .toContain('| O3 | NOT PLANNED |');
  });

  test('a Must requirement with no closed serving task is REQ-UNSATISFIED', () => {
    const root = prioritisedWidget({ ...ALL_CLOSED, 'TRD-001': 'pending', 'TRD-001-TEST': 'pending' });
    const md = report(inputsOf(root), { result: 'PASS', command: 'x' }).markdown;
    expect(md).toContain('- REQ-001 (Must): no closed satisfying task');
    expect(md).toContain('| REQ-001 | Must | TRD-001, TRD-001-TEST | SATISFIED |'.replace('SATISFIED', 'UNSATISFIED'));
  });

  test('an unresolvable Source PRD is one REQ-UNSATISFIED gap and no coverage section', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    fs.rmSync(path.join(root, 'docs', 'PRD', 'widget.md'));
    const r = report(inputsOf(root), { result: 'PASS', command: 'x' });
    expect(r.markdown).toContain("- PRD reference 'docs/PRD/widget.md' could not be resolved to a file");
    expect(r.markdown).not.toContain('## Requirement Coverage');
    expect(r.gapCount).toBe(1);
  });

  test('a Malformed table row warning is PARSE-FAILURE and skips the other checks', () => {
    const root = selfTestedRoot({ t1: 'pending' });
    const f = path.join(root, 'docs', 'TRD', 'self.md');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('| T-2 | Build b | O2 | None | works |', '| T-2 | Build b | O2 |'));
    const r = report(inputsOf(root, 'self'), { result: 'NONE' });
    expect(r.markdown).toMatch(/### PARSE-FAILURE \(1\)\n- parser warning: 'Malformed table row/);
    expect(r.markdown).toContain('### TASK-OPEN (0)');
    expect(r.markdown).toContain('### TEST-SUITE-FAILURE (0)');
    expect(r.gapCount).toBe(1);
    expect(r.verdict).toBe('INCOMPLETE');
  });

  test('table cells escape pipes', () => {
    const root = selfTestedRoot();
    const inputs = inputsOf(root, 'self');
    inputs.parsed.tasks[0].description = 'a | b';
    expect(report(inputs, { result: 'PASS' }).markdown).toContain('| T-1 | a \\| b | closed |');
  });
});

describe('qualityGate', () => {
  const base = { phase: 2, coverage: { unit: 87.5, integration: 62 }, strategy: 'tdd', floors: { unit: 60, integration: 50 }, batteryGreen: true };

  test('passing gate gives Sunstone\'s result line and commit message', () => {
    expect(reqs.qualityGate(base)).toEqual({
      passed: true,
      line: 'Quality gate result: PASS | unit: 87.5% | integration: 62% | strategy: tdd',
      commitMessage: 'chore(phase 2): checkpoint (tests pass; unit 87.5%, int 62%)',
    });
  });

  test('unit below its floor is FAIL with no commit message', () => {
    const g = reqs.qualityGate({ ...base, coverage: { unit: 40, integration: 62 } });
    expect(g.passed).toBe(false);
    expect(g.line).toBe('Quality gate result: FAIL | unit: 40% | integration: 62% | strategy: tdd');
    expect(g.commitMessage).toBeNull();
  });

  test('integration below its floor is FAIL', () => {
    expect(reqs.qualityGate({ ...base, coverage: { unit: 90, integration: 10 } }).passed).toBe(false);
  });

  test('a null figure prints n/a and is not compared', () => {
    const g = reqs.qualityGate({ ...base, coverage: { unit: 87.5, integration: null } });
    expect(g.passed).toBe(true);
    expect(g.line).toContain('integration: n/a');
    expect(g.commitMessage).toBe('chore(phase 2): checkpoint (tests pass; unit 87.5%, int n/a)');
  });

  test('an unreadable floor is not compared', () => {
    expect(reqs.qualityGate({ ...base, coverage: { unit: 1, integration: 1 }, floors: { unit: null, integration: 'x' } }).passed).toBe(true);
    expect(reqs.qualityGate({ ...base, coverage: { unit: 1, integration: 1 }, floors: undefined }).passed).toBe(true);
  });

  test('characterization and flexible pass whatever the figures', () => {
    for (const strategy of ['characterization', 'flexible']) {
      const g = reqs.qualityGate({ ...base, strategy, coverage: { unit: 1, integration: 1 } });
      expect(g.passed).toBe(true);
      expect(g.line).toContain(`strategy: ${strategy}`);
    }
  });

  test('a battery that was not green never gets a commit message', () => {
    const g = reqs.qualityGate({ ...base, batteryGreen: false });
    expect(g.passed).toBe(true);
    expect(g.commitMessage).toBeNull();
  });

  test('no strategy prints tdd', () => {
    expect(reqs.qualityGate({ ...base, strategy: undefined }).line).toMatch(/strategy: tdd$/);
    expect(reqs.qualityGate({ ...base, strategy: '  ' }).line).toMatch(/strategy: tdd$/);
  });

  test('a missing coverage report is n/a and not compared', () => {
    expect(reqs.qualityGate({ ...base, coverage: undefined }).line).toBe('Quality gate result: PASS | unit: n/a | integration: n/a | strategy: tdd');
  });
});

describe('write verb', () => {
  const W = ['write', '--trd', 'docs/TRD/widget.md', '--suite-result', 'PASS', '--suite-command', 'npx jest', '--suite-summary', 'ok', '--date', '2026-12-03'];

  test('with the setting on creates exactly the two files at Sunstone\'s paths', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    const r = cli(root, W);
    expect(r.code).toBe(0);
    const out = JSON.parse(r.out);
    expect(out).toMatchObject({
      written: true,
      traceability: 'docs/req-traceability/widget-2026-12-03.md',
      completion: 'docs/reports/widget-completion-2026-12-03.md',
      verdict: 'PARTIAL',
      completionVerdict: 'COMPLETE',
      gapCount: 0,
    });
    expect(fs.readdirSync(path.join(root, 'docs', 'req-traceability'))).toEqual(['widget-2026-12-03.md']);
    expect(fs.readdirSync(path.join(root, 'docs', 'reports'))).toEqual(['widget-completion-2026-12-03.md']);
    expect(fs.readFileSync(path.join(root, out.completion), 'utf8')).toMatch(/\*\*VERDICT: COMPLETE \(0 gaps\)\*\*\n$/);
    expect(fs.readFileSync(path.join(root, out.traceability), 'utf8')).toMatch(/^# Requirement Traceability: widget\n/);
    expect(fs.readdirSync(path.join(root, 'docs')).sort()).toEqual(['PRD', 'TRD', 'reports', 'req-traceability']);
  });

  test('the same day overwrites the same two files', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    cli(root, W);
    expect(JSON.parse(cli(root, W).out).written).toBe(true);
    expect(fs.readdirSync(path.join(root, 'docs', 'reports'))).toHaveLength(1);
  });

  test('with the setting off creates nothing, not even docs/', () => {
    const root = tmpRoot();
    const r = cli(root, W);
    expect(r.code).toBe(0);
    expect(r.out).toBe('{"written":false,"reason":"sunstoneMetrics is off"}\n');
    expect(fs.readdirSync(root)).toEqual([]);
  });

  test('refuses a symlinked docs/reports and writes nothing', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    const elsewhere = tmpRoot();
    fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
    fs.symlinkSync(elsewhere, path.join(root, 'docs', 'reports'));
    const r = cli(root, W);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).error).toMatch(/docs\/reports is a symlink/);
    expect(fs.readdirSync(elsewhere)).toEqual([]);
    expect(fs.existsSync(path.join(root, 'docs', 'req-traceability'))).toBe(false);
  });

  test('refuses a symlinked docs/req-traceability and a symlinked docs', () => {
    const a = prioritisedWidget(ALL_CLOSED);
    const elsewhere = tmpRoot();
    fs.symlinkSync(elsewhere, path.join(a, 'docs', 'req-traceability'));
    expect(cli(a, W).code).toBe(1);
    expect(fs.readdirSync(elsewhere)).toEqual([]);

    const b = tmpRoot();
    fs.mkdirSync(path.join(b, '.claude'));
    fs.writeFileSync(path.join(b, '.claude', 'settings.json'), JSON.stringify({ ensemble: { sunstoneMetrics: true } }));
    fs.symlinkSync(elsewhere, path.join(b, 'docs'));
    expect(cli(b, W).code).toBe(1);
    expect(fs.readdirSync(elsewhere)).toEqual([]);
  });

  test('without --suite-result (or with a bad one) exits 2 and writes nothing', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    const before = fs.readdirSync(path.join(root, 'docs')).sort();
    for (const args of [['write', '--trd', 'docs/TRD/widget.md'], ['write', '--trd', 'docs/TRD/widget.md', '--suite-result', 'MAYBE'], ['write', '--suite-result', 'PASS']]) {
      const r = cli(root, args);
      expect(r.code).toBe(2);
      expect(r.out).toBe('');
    }
    expect(fs.readdirSync(path.join(root, 'docs')).sort()).toEqual(before);
  });

  test('a malformed --date is a usage error', () => {
    expect(cli(prioritisedWidget(ALL_CLOSED), [...W.slice(0, -2), '--date', '../x']).code).toBe(2);
  });

  test('a missing implement.json is an error, nothing written', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    fs.rmSync(path.join(root, '.trd-state'), { recursive: true });
    const r = cli(root, W);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).error).toMatch(/implement\.json/);
    expect(fs.existsSync(path.join(root, 'docs', 'reports'))).toBe(false);
  });

  test('a TRD the parser rejects still gets a completion report, with a PARSE-FAILURE gap', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    const trd = path.join(root, 'docs', 'TRD', 'widget.md');
    fs.writeFileSync(trd, fs.readFileSync(trd, 'utf8').replace(/Master Task List/g, 'Task Table'));
    const r = cli(root, W);
    expect(r.code).toBe(0);
    const out = JSON.parse(r.out);
    expect(out).toMatchObject({ written: true, completionVerdict: 'INCOMPLETE', gapCount: 1 });
    expect(fs.readFileSync(path.join(root, out.completion), 'utf8')).toMatch(/### PARSE-FAILURE \(1\)\n- parser error: 'No "Master Task List" heading found/);
    expect(() => inputsOf(root)).toThrow(/Master Task List/);
  });

  test('suite NONE writes an INCOMPLETE completion report', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    const out = JSON.parse(cli(root, ['write', '--trd', 'docs/TRD/widget.md', '--suite-result', 'NONE', '--date', '2026-12-03']).out);
    expect(out).toMatchObject({ completionVerdict: 'INCOMPLETE', gapCount: 1 });
  });
});

describe('gate verb', () => {
  const COV = JSON.stringify({ unit: 87.5, integration: 62 });

  test('prints the line and commit message', () => {
    const r = cli(WIDGET, ['gate', '--phase', '2', '--coverage', COV, '--strategy', 'tdd', '--unit-floor', '60', '--int-floor', '50', '--battery', 'green']);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out)).toEqual({
      enabled: true,
      passed: true,
      line: 'Quality gate result: PASS | unit: 87.5% | integration: 62% | strategy: tdd',
      commit: 'chore(phase 2): checkpoint (tests pass; unit 87.5%, int 62%)',
    });
  });

  test('a floor miss or a battery not green has a null commit', () => {
    const miss = JSON.parse(cli(WIDGET, ['gate', '--phase', '2', '--coverage', JSON.stringify({ unit: 40, integration: 62 }), '--unit-floor', '60', '--battery', 'green']).out);
    expect(miss).toMatchObject({ enabled: true, passed: false, commit: null });
    for (const battery of ['skipped', 'baseline']) {
      expect(JSON.parse(cli(WIDGET, ['gate', '--phase', '2', '--coverage', COV, '--battery', battery]).out).commit).toBeNull();
    }
  });

  test('a floor written with a percent sign is still enforced', () => {
    const miss = JSON.parse(cli(WIDGET, ['gate', '--phase', '2', '--coverage', JSON.stringify({ unit: 40, integration: 62 }), '--unit-floor', '60%', '--int-floor', '50 %', '--battery', 'green']).out);
    expect(miss).toMatchObject({ enabled: true, passed: false, commit: null });
  });

  test('setting off prints {"enabled":false}', () => {
    const r = cli(tmpRoot(), ['gate', '--phase', '2', '--coverage', COV]);
    expect(r.out).toBe('{"enabled":false}\n');
    expect(r.code).toBe(0);
  });

  test('missing --phase is exit 2; bad coverage JSON is exit 1', () => {
    expect(cli(WIDGET, ['gate', '--coverage', COV]).code).toBe(2);
    const r = cli(WIDGET, ['gate', '--phase', '1', '--coverage', '{nope']);
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).error).toMatch(/--coverage/);
  });
});

describe('Step 9.0 / 5.1 wiring, as the command runs it (no model session)', () => {
  const git = (cwd, args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8', env: cleanEnv() });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout;
  };
  const W = ['write', '--trd', 'docs/TRD/widget.md', '--run-tests', '--suite-result', 'PASS', '--suite-command', 'npx jest', '--state-dir', '.trd-state/widget', '--date', '2026-12-03'];

  test('committing the two reported paths by pathspec leaves no .trd-state/ path in the commit or the index', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    git(root, ['init', '-q']);
    git(root, ['add', '-A']);
    git(root, ['commit', '-q', '-m', 'base']);
    // run records changed after the base commit, as a run leaves them (tracked-and-modified plus untracked)
    fs.appendFileSync(path.join(root, '.trd-state', 'widget', 'implement.json'), '\n');
    fs.writeFileSync(path.join(root, '.trd-state', 'widget', 'closed.json'), '{}');

    const out = JSON.parse(cli(root, W).out);
    expect(out.written).toBe(true);
    git(root, ['add', '--', out.traceability, out.completion]);
    expect(git(root, ['diff', '--cached', '--name-only']).split('\n').filter(Boolean).sort()).toEqual([out.completion, out.traceability].sort());
    git(root, ['commit', '-q', '-m', 'docs(widget): requirement traceability and completion reports']);

    expect(git(root, ['show', '--name-only', '--format=', 'HEAD']).split('\n').filter(Boolean).sort()).toEqual([out.completion, out.traceability].sort());
    expect(git(root, ['diff', '--cached', '--name-only'])).toBe('');
    expect(git(root, ['show', '--name-only', '--format=', 'HEAD'])).not.toMatch(/\.trd-state/);
  });

  test('the write verb never creates or touches a .trd-state/ file', () => {
    const root = prioritisedWidget(ALL_CLOSED);
    const snap = (dir = path.join(root, '.trd-state')) => fs.readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((e) => (e.isDirectory() ? [e.name, snap(path.join(dir, e.name))] : [e.name, fs.readFileSync(path.join(dir, e.name), 'utf8')]));
    const before = snap();
    const r = cli(root, W);
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out).written).toBe(true);
    expect(snap()).toEqual(before);
  });

  test('the gate commit string is a usable git commit message on a passing phase', () => {
    const root = widgetRoot();
    git(root, ['init', '-q']);
    git(root, ['add', '-A']);
    git(root, ['commit', '-q', '-m', 'base']);
    fs.writeFileSync(path.join(root, 'product.txt'), 'x');
    const g = JSON.parse(cli(root, ['gate', '--phase', '1', '--coverage', JSON.stringify({ unit: 80, integration: 60 }), '--strategy', 'tdd', '--unit-floor', '60', '--int-floor', '50', '--battery', 'green']).out);
    expect(g.enabled).toBe(true);
    expect(g.commit).toBe('chore(phase 1): checkpoint (tests pass; unit 80%, int 60%)');
    git(root, ['add', '-A', '--', '.', ':(exclude).trd-state']);
    git(root, ['commit', '-q', '-m', g.commit]);
    expect(git(root, ['log', '-1', '--format=%s'])).toBe(g.commit + '\n');
    expect(git(root, ['show', '--name-only', '--format=', 'HEAD']).trim()).toBe('product.txt');
  });
});

describe('gateLine', () => {
  const { gateLine, qualityGate } = require('./sunstone-reqs');
  test('beads form: a null figure renders nothing, a blank strategy stays blank', () => {
    expect(gateLine({ passed: true, coverage: { unit: 87.5, integration: null }, strategy: 'tdd', missing: '' }))
      .toBe('Quality gate result: PASS | unit: 87.5% | integration:  | strategy: tdd');
    expect(gateLine({ passed: false, coverage: {}, missing: '' }))
      .toBe('Quality gate result: FAIL | unit:  | integration:  | strategy: ');
  });
  test('default missing is n/a, and qualityGate output is the same line', () => {
    expect(gateLine({ passed: true, coverage: {}, strategy: 'tdd' }))
      .toBe('Quality gate result: PASS | unit: n/a | integration: n/a | strategy: tdd');
    expect(qualityGate({ phase: 1, coverage: {} }).line)
      .toBe('Quality gate result: PASS | unit: n/a | integration: n/a | strategy: tdd');
  });
});
