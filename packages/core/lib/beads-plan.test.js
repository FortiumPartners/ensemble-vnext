/**
 * beads-plan.js test suite. Pure module: no `br`, no filesystem writes.
 *
 * Run with: npx jest packages/core/lib/beads-plan.test.js
 *
 * `TITLE_RE` below is copied from Sunstone (Apache-2.0, Copyright 2026 Sunstone Partners),
 * packages/development/lib/bead-refs.js at commit c9a147fe, where it is declared but not
 * exported.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { parseTrd } = require('./trd-parser');
const { buildPlan, operations, clampTitle, buildReferencesBlock, extractTitle, extractSummary } = require('./beads-plan');
const { compareForm } = require('../../../test/helpers/sunstone-form');

const REPO = path.resolve(__dirname, '..', '..', '..');
const FIXTURE_TRD = path.join(REPO, 'test', 'fixtures', 'beads', 'two-phase-four-task.md');
const SUNSTONE_FIXTURE = path.join(REPO, 'test', 'fixtures', 'sunstone', 'beads', 'cli-plan_scaffold_plan.json');
const TRD_PATH = 'docs/TRD/two-phase-four-task.md';
const PRD_PATH = 'docs/PRD/two-phase-four-task.md';
const SLUG = 'two-phase-four-task';

const TITLE_RE = /^\s*\[trd:([^:\]]+)(?::(?:(pr|phase):(\d+)|task:([^\]]+)))?\]/;

const fixtureMarkdown = fs.readFileSync(FIXTURE_TRD, 'utf8');

function plan(markdown = fixtureMarkdown, prdPath = PRD_PATH, trdPath = TRD_PATH) {
  const parsed = parseTrd(markdown, { path: trdPath });
  return buildPlan({ parsed, markdown, trdPath, prdPath });
}

/** A TRD with one phase heading (or none) and the given [id, description, dependencies] rows. */
function trdWith(rows, { phaseHeading = '### 4.1 Phase 1: Only phase' } = {}) {
  const lines = ['# TRD: Variant', '', '## 4. Master Task List', ''];
  if (phaseHeading) lines.push(phaseHeading, '');
  lines.push('| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |');
  lines.push('|---------|-------------|--------|--------|--------------|---------------------|');
  for (const [id, desc, deps = 'None'] of rows) lines.push(`| ${id} | ${desc} | AC-1 | | ${deps} | Done |`);
  return lines.join('\n') + '\n';
}

describe('buildPlan on the two-phase, four-task fixture', () => {
  const result = plan();
  const p = result.plan;

  test('returns Sunstone\'s scaffold-plan envelope and key order', () => {
    expect(result.ok).toBe(true);
    expect(result.slug).toBe(SLUG);
    expect(Object.keys(result)).toEqual(['ok', 'slug', 'plan']);
    expect(Object.keys(p)).toEqual(['label', 'epic', 'stories', 'tasks', 'synthesizedTests', 'deps', 'warnings']);
    expect(p.label).toBe(SLUG);
    expect(p.synthesizedTests).toEqual([]);
    expect(p.warnings).toEqual([]);
  });

  test('one epic, two stories, four tasks with the exact titles (AC-F2.2 to F2.4)', () => {
    expect(p.stories).toHaveLength(2);
    expect(p.tasks).toHaveLength(4);
    expect(p.epic.title).toBe(`[trd:${SLUG}] Implement TRD: TRD: Two-Phase Four-Task Fixture`);
    expect(p.stories.map((s) => s.title)).toEqual([
      `[trd:${SLUG}:phase:1] Phase 1: Build the core`,
      `[trd:${SLUG}:phase:2] Phase 2: Wire it in`,
    ]);
    expect(p.tasks.map((t) => t.title)).toEqual([
      `[trd:${SLUG}:task:FX-B001] - [ ] **FX-B001**: Write the parser module (2h)`,
      `[trd:${SLUG}:task:FX-B002] - [ ] **FX-B002**: Write the planner module (3h)`,
      `[trd:${SLUG}:task:FX-B003] - [ ] **FX-B003**: Wire the planner into the command (1.5h)`,
      `[trd:${SLUG}:task:FX-B004] - [ ] **FX-B004**: Document the command (1h)`,
    ]);
  });

  test('types, labels, key order and the phase of each task', () => {
    expect(p.epic.type).toBe('epic');
    expect(p.stories.every((s) => s.type === 'feature')).toBe(true);
    expect(p.tasks.every((t) => t.type === 'task')).toBe(true);
    for (const e of [p.epic, ...p.stories, ...p.tasks]) {
      expect(e.labels).toEqual([SLUG]);
      expect(e.priority).toBe(2);
    }
    expect(Object.keys(p.epic)).toEqual(['titlePrefix', 'title', 'type', 'labels', 'priority', 'description', 'externalRef']);
    expect(Object.keys(p.stories[0])).toEqual([
      'phaseN', 'titlePrefix', 'title', 'type', 'labels', 'priority', 'description', 'externalRef', 'shippableState',
    ]);
    expect(Object.keys(p.tasks[0])).toEqual([
      'id', 'phaseN', 'titlePrefix', 'title', 'type', 'labels', 'priority', 'description', 'externalRef', 'isTest', 'dependsOn',
    ]);
    expect(p.tasks.map((t) => t.phaseN)).toEqual([1, 1, 2, 2]);
    expect(p.tasks.map((t) => t.dependsOn)).toEqual([[], ['FX-B001'], ['FX-B002'], []]);
    expect(p.tasks[1].externalRef).toBe(`${TRD_PATH}#fx-b002`);
    expect(p.epic.externalRef).toBe(TRD_PATH);
  });

  test('every story\'s shippableState is null (phase-format stories)', () => {
    expect(p.stories.map((s) => s.shippableState)).toEqual([null, null]);
  });

  test('edges: story-blocks-epic x2, task-blocks-story x4, one task-depends per dependency', () => {
    const epic = `[trd:${SLUG}]`;
    const ph = (n) => `[trd:${SLUG}:phase:${n}]`;
    const tk = (id) => `[trd:${SLUG}:task:${id}]`;
    expect(p.deps).toEqual([
      { type: 'story-blocks-epic', blockerId: ph(1), blockedId: epic },
      { type: 'story-blocks-epic', blockerId: ph(2), blockedId: epic },
      { type: 'task-blocks-story', blockerId: tk('FX-B001'), blockedId: ph(1) },
      { type: 'task-blocks-story', blockerId: tk('FX-B002'), blockedId: ph(1) },
      { type: 'task-blocks-story', blockerId: tk('FX-B003'), blockedId: ph(2) },
      { type: 'task-blocks-story', blockerId: tk('FX-B004'), blockedId: ph(2) },
      { type: 'task-depends', blockerId: tk('FX-B001'), blockedId: tk('FX-B002') },
      { type: 'task-depends', blockerId: tk('FX-B002'), blockedId: tk('FX-B003') },
    ]);
  });

  test('every title starts with a prefix Sunstone\'s TITLE_RE reads, with the right kind', () => {
    const epic = TITLE_RE.exec(p.epic.title);
    expect(epic.slice(1, 5)).toEqual([SLUG, undefined, undefined, undefined]);
    p.stories.forEach((s, i) => expect(TITLE_RE.exec(s.title).slice(1, 4)).toEqual([SLUG, 'phase', String(i + 1)]));
    p.tasks.forEach((t) => {
      const m = TITLE_RE.exec(t.title);
      expect(m[1]).toBe(SLUG);
      expect(m[4]).toBe(t.id);
    });
  });

  test('each task title ends in the same (Nh) as its description, once (AC-F5.2)', () => {
    const parsed = parseTrd(fixtureMarkdown, { path: TRD_PATH });
    for (const t of p.tasks) {
      const src = parsed.tasks.find((x) => x.id === t.id).description;
      const est = /\((\d+(?:\.\d+)?h)\)$/.exec(src)[0];
      expect(t.title.endsWith(est)).toBe(true);
      expect(t.title.split(est)).toHaveLength(2);
    }
  });

  test('epic and phase descriptions carry the References block and the phase sentence (AC-F2.8)', () => {
    expect(p.epic.description.startsWith(
      `## References\nTRD: ${TRD_PATH}\nPRD: ${PRD_PATH}\nRead-first: `,
    )).toBe(true);
    expect(p.stories[0].description).toContain(`Parent Epic: [trd:${SLUG}]`);
    expect(p.stories[0].description.endsWith('\n\nPhase 1 of TRD: TRD: Two-Phase Four-Task Fixture. Contains 2 tasks.')).toBe(true);
    expect(p.stories[1].description.endsWith('Phase 2 of TRD: TRD: Two-Phase Four-Task Fixture. Contains 2 tasks.')).toBe(true);
  });

  test('a task description follows Sunstone\'s section order (D7)', () => {
    expect(p.tasks[1].description).toBe([
      '## Task: FX-B002',
      '## References',
      `TRD: ${TRD_PATH}`,
      `TRD Task: ${TRD_PATH}#fx-b002`,
      `PRD: ${PRD_PATH}`,
      'PRD ACs: AC-F1.2',
      `Parent Epic: [trd:${SLUG}]`,
      'Read-first: read the TRD, TRD Task section, PRD and PRD Requirement above before any work on this bead.',
      '',
      'Satisfies: AC-F1.2',
      'Target File: packages/core/lib/planner.js',
      'Actions:',
      '',
      'Implementation AC:',
      '- [ ] Planner returns a plan',
      'Dependencies: FX-B001',
    ].join('\n'));
    // Serves ids that are not AC- ids stay out of "PRD ACs" but stay in Satisfies.
    expect(p.tasks[0].description).toContain('PRD ACs: AC-F1.1\n');
    expect(p.tasks[0].description).toContain('Satisfies: AC-F1.1, D1\n');
    expect(p.tasks[0].description).not.toContain('PRD Requirement:');
  });

  test('is the same form as Sunstone\'s own scaffold-plan capture (AC-F7.1)', () => {
    const fixtureText = fs.readFileSync(SUNSTONE_FIXTURE, 'utf8');
    const wrapped = `${JSON.stringify({ exitCode: 0, json: result }, null, 2)}\n`;
    const report = compareForm(wrapped, fixtureText, { nullable: ['json.plan.stories[].shippableState'] });
    expect(report.problems).toEqual([]);
    expect(report.ok).toBe(true);
  });

  test('without the nullable allowance the null shippableState is reported', () => {
    const fixtureText = fs.readFileSync(SUNSTONE_FIXTURE, 'utf8');
    const wrapped = `${JSON.stringify({ exitCode: 0, json: result }, null, 2)}\n`;
    expect(compareForm(wrapped, fixtureText).ok).toBe(false);
  });

  test('without a PRD path no PRD line is written', () => {
    const r = plan(fixtureMarkdown, null);
    expect(r.plan.epic.description).not.toContain('PRD:');
    expect(r.plan.tasks[0].description).not.toMatch(/^PRD: /m);
  });
});

describe('clamp (AC-F2.5)', () => {
  test('a description over the clamp gives a 480-code-point title ending in an ellipsis and a Full title prefix', () => {
    const long = 'x'.repeat(700);
    const { plan: p } = plan(trdWith([['FX-B001', `${long} (2h)`]]));
    const t = p.tasks[0];
    expect(Array.from(t.title)).toHaveLength(480);
    expect(t.title.endsWith('…')).toBe(true);
    expect(t.description.startsWith(`Full title: - [ ] **FX-B001**: ${long} (2h)\n\n## Task: FX-B001`)).toBe(true);
  });

  test('a title that fits is untouched and gets no Full title prefix', () => {
    const { plan: p } = plan(trdWith([['FX-B001', 'Short (1h)']]));
    expect(p.tasks[0].description.startsWith('## Task: FX-B001')).toBe(true);
  });

  test('clampTitle cuts on a word boundary and counts code points', () => {
    expect(clampTitle('[p]', 'hello world')).toBe('[p] hello world');
    const words = Array.from({ length: 200 }, () => 'word').join(' ');
    const out = clampTitle('[p]', words);
    expect(Array.from(out).length).toBeLessThanOrEqual(480);
    expect(out.endsWith('word…')).toBe(true);
    const astral = '😀'.repeat(600);
    const clipped = clampTitle('[p]', astral);
    expect(Array.from(clipped)).toHaveLength(480);
    expect(clipped).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});

describe('phases', () => {
  test('a TRD with no Phase heading gives "Phase 1: Implementation"', () => {
    const { plan: p } = plan(trdWith([['FX-B001', 'One (1h)']], { phaseHeading: '' }));
    expect(p.stories).toHaveLength(1);
    expect(p.stories[0].title).toBe(`[trd:${SLUG}:phase:1] Phase 1: Implementation`);
  });

  test('an explicit phase heading with no name renders "Phase N" with no colon', () => {
    const { plan: p } = plan(trdWith([['FX-B001', 'One (1h)']], { phaseHeading: '### 4.1 Phase 1' }));
    expect(p.stories[0].title).toBe(`[trd:${SLUG}:phase:1] Phase 1`);
  });
});

describe('warnings (AC-F2.6, PRD R5)', () => {
  test('a range dependency and an unknown id each give one warning and no edge', () => {
    const md = trdWith([
      ['FX-B001', 'One (1h)'],
      ['FX-B002', 'Two (1h)', 'FX-B001, FX-P001..P004, FX-B999'],
    ]);
    const { plan: p } = plan(md);
    const dependsEdges = p.deps.filter((d) => d.type === 'task-depends');
    expect(dependsEdges).toEqual([
      { type: 'task-depends', blockerId: `[trd:${SLUG}:task:FX-B001]`, blockedId: `[trd:${SLUG}:task:FX-B002]` },
    ]);
    expect(p.warnings).toHaveLength(2);
    expect(p.warnings.filter((w) => w.includes('FX-P001..P004'))).toHaveLength(1);
    expect(p.warnings.filter((w) => w.includes('FX-B999'))).toHaveLength(1);
  });

  test('a task title keeps the description exactly as the TRD cell has it, backticks included', () => {
    const cell = 'Add `truncate(text, max)` to `src/text.js` and export it (1h)';
    const { plan: p } = plan(trdWith([['FX-B001', cell]]));
    expect(p.tasks[0].title).toBe(`[trd:${SLUG}:task:FX-B001] - [ ] **FX-B001**: ${cell}`);
    expect(p.warnings).toEqual([]);
  });

  test('a description with two hour figures gives a warning naming the task', () => {
    const { plan: p } = plan(trdWith([['FX-B001', 'Rework the (2h) spike first (3h)']]));
    expect(p.warnings).toHaveLength(1);
    expect(p.warnings[0]).toMatch(/FX-B001/);
    expect(p.warnings[0]).toMatch(/hour/);
  });

  test('one hour figure gives no warning', () => {
    expect(plan(trdWith([['FX-B001', 'Fine (2h)']])).plan.warnings).toEqual([]);
  });
});

describe('operations', () => {
  const { plan: p } = plan();
  const prefixes = [p.epic, ...p.stories, ...p.tasks].map((e) => e.titlePrefix);

  test('with an empty store: create everything in order, wire every edge, label everything', () => {
    const ops = operations(p, new Map());
    expect(ops.creates.map((e) => e.titlePrefix)).toEqual(prefixes);
    expect(ops.edges).toHaveLength(8);
    expect(ops.edges[0]).toEqual({ blockedPrefix: `[trd:${SLUG}]`, blockerPrefix: `[trd:${SLUG}:phase:1]` });
    expect(ops.labelPrefixes).toEqual(prefixes);
  });

  test('with every bead present and labelled: nothing to create or label, edges stay (idempotent adds)', () => {
    const existing = new Map(prefixes.map((x, i) => [x, { id: `bd-${i}`, status: 'open', labels: [SLUG] }]));
    const ops = operations(p, existing);
    expect(ops.creates).toEqual([]);
    expect(ops.labelPrefixes).toEqual([]);
    expect(ops.edges).toHaveLength(8);
  });

  test('an existing bead without the label is labelled and not re-created', () => {
    const existing = new Map([[prefixes[0], { id: 'bd-0', status: 'open', labels: [] }]]);
    const ops = operations(p, existing);
    expect(ops.creates.map((e) => e.titlePrefix)).toEqual(prefixes.slice(1));
    expect(ops.labelPrefixes).toEqual(prefixes);
  });
});

describe('ported helpers', () => {
  test('buildReferencesBlock reproduces Sunstone\'s block', () => {
    expect(buildReferencesBlock({
      trdPath: 'docs\\TRD\\a.md', trdTaskId: 'T-1', prdPath: 'docs/PRD/a.md', acIds: ['AC-1', 'AC-2'], parentEpicPrefix: '[trd:a]',
    })).toBe([
      '## References', 'TRD: docs/TRD/a.md', 'TRD Task: docs/TRD/a.md#t-1', 'PRD: docs/PRD/a.md', 'PRD ACs: AC-1, AC-2',
      'Parent Epic: [trd:a]',
      'Read-first: read the TRD, TRD Task section, PRD and PRD Requirement above before any work on this bead.',
    ].join('\n'));
  });

  test('extractTitle takes the first H1; extractSummary skips PRD lines, quotes and rules', () => {
    const lines = ['intro', '# TRD: Foo ', '', 'Based on PRD: x', '> quote', '---', 'The summary.', 'more'];
    expect(extractTitle(lines)).toBe('TRD: Foo');
    expect(extractSummary(lines)).toBe('The summary.');
    expect(extractSummary(['# T', '## Next'])).toBe('');
    expect(extractTitle(['no heading'])).toBe('');
    expect(extractSummary(['no heading'])).toBe('');
    expect(extractSummary(['# T', 'x'.repeat(600)])).toHaveLength(500);
  });
});

describe('vendoring (AC-N3)', () => {
  const src = path.join(__dirname, 'beads-plan.js');
  test('the .claude copy equals the source', () => {
    expect(fs.readFileSync(path.join(REPO, '.claude', 'lib', 'beads-plan.js'), 'utf8')).toBe(fs.readFileSync(src, 'utf8'));
  });
  test('packages/full links to the source', () => {
    expect(fs.readlinkSync(path.join(REPO, 'packages', 'full', 'lib', 'beads-plan.js'))).toBe('../../core/lib/beads-plan.js');
  });
  test('the Sunstone fixture is the clone\'s file byte for byte (sha256)', () => {
    const crypto = require('crypto');
    const hash = crypto.createHash('sha256').update(fs.readFileSync(SUNSTONE_FIXTURE)).digest('hex');
    expect(hash).toBe('44812d77511918b421f7258d23a21c9785da3b4ef25479fb23add53d9085bc4a');
  });
  test('the header names each Sunstone source file', () => {
    const head = fs.readFileSync(src, 'utf8').slice(0, 3000);
    for (const f of ['scaffold-planner.js', 'bead-refs.js', 'trd-parser.js', 'estimate-actual.js']) {
      expect(head).toContain(f);
    }
    expect(head).toContain('Apache License');
    expect(head).toContain('Copyright 2026 Sunstone Partners');
  });
});

describe('vendored copy', () => {
  test('.claude/lib/beads-plan.js is byte-identical to its source', () => {
    expect(fs.readFileSync(path.join(REPO, '.claude/lib/beads-plan.js')).equals(fs.readFileSync(path.join(__dirname, 'beads-plan.js')))).toBe(true);
  });
});
