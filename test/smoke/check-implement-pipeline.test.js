'use strict';

const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const path = require('path');
const { readRecords, checkRecords } = require('./check-implement-pipeline');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'implement-trd-skipped-pipeline.jsonl');
const CLI = path.join(__dirname, 'check-implement-pipeline.js');
const BANNER = '═══ COMMAND COMPLETE: /implement-trd ═══';

const text = (t) => ({ type: 'assistant', message: { content: [{ type: 'text', text: t }] } });
const tool = (name, input, parent) => ({
  type: 'assistant',
  ...(parent ? { parent_tool_use_id: parent } : {}),
  message: { content: [{ type: 'tool_use', id: 'x', name, input }] },
});

describe('check-implement-pipeline', () => {
  it('flags the recorded headless run that skipped its pipeline', () => {
    const v = checkRecords(readRecords(fs.readFileSync(FIXTURE, 'utf8')));
    expect(v.applies).toBe(true);
    expect(v.ok).toBe(false);
    expect(v.problems.join('\n')).toMatch(/Workflow\(implement-phase\)/);
    expect(v.problems.join('\n')).toMatch(/implement\.json write/);
    expect(v.problems.join('\n')).toMatch(/agent-implementer/);
  });

  it('passes a log with the start script and a phase workflow', () => {
    const v = checkRecords([
      tool('Bash', { command: 'node .claude/lib/implement-start.js --trd docs/TRD/x.md' }),
      tool('Workflow', { name: 'ensemble-vnext:implement-phase' }),
      text(BANNER),
    ]);
    expect(v).toEqual({ applies: true, ok: true, problems: [] });
  });

  it('accepts a scriptPath ending implement-phase.js and a Write of implement.json', () => {
    const v = checkRecords([
      tool('Write', { file_path: '/w/.trd-state/x/implement.json' }),
      tool('Workflow', { scriptPath: '/w/.claude/workflows/implement-phase.js' }),
      text(BANNER),
    ]);
    expect(v.ok).toBe(true);
  });

  it('does not apply when the log does not end COMMAND COMPLETE: /implement-trd', () => {
    expect(checkRecords([text('working on it')])).toEqual({ applies: false, ok: true, problems: [] });
  });

  it('does not count a cat of implement.json as a write', () => {
    const v = checkRecords([
      tool('Bash', { command: 'cat .trd-state/x/implement.json 2>&1' }),
      tool('Workflow', { name: 'implement-phase' }),
      text(BANNER),
    ]);
    expect(v.ok).toBe(false);
    expect(v.problems.join()).toMatch(/implement\.json write/);
  });

  it.each([
    'cat .trd-state/x/implement.json > /dev/null 2>>err.log',
    'cat .claude/lib/implement-start.js',
    'node .claude/lib/implement-start.js',
    'node -e \'const { load } = require("./.claude/lib/implement-state"); [load("implement.json")].map((s) => s)\'',
  ])('does not count %s as a write', (command) => {
    const v = checkRecords([tool('Bash', { command }), tool('Workflow', { name: 'implement-phase' }), text(BANNER)]);
    expect(v.problems.join()).toMatch(/implement\.json write/);
  });

  it('counts a save through the state library as a write', () => {
    const command = 'node -e \'const { save } = require("./.claude/lib/implement-state"); save("implement.json", {})\'';
    const v = checkRecords([tool('Bash', { command }), tool('Workflow', { name: 'implement-phase' }), text(BANNER)]);
    expect(v.ok).toBe(true);
  });

  it('counts a redirect into implement.json as a write', () => {
    const v = checkRecords([
      tool('Bash', { command: "echo '{}' > .trd-state/x/implement.json" }),
      tool('Workflow', { name: 'implement-phase' }),
      text(BANNER),
    ]);
    expect(v.ok).toBe(true);
  });

  it('ignores tool calls made inside a subagent', () => {
    const v = checkRecords([
      tool('Workflow', { name: 'implement-phase' }, 'toolu_sub'),
      tool('Bash', { command: 'node .claude/lib/implement-start.js' }, 'toolu_sub'),
      text(BANNER),
    ]);
    expect(v.ok).toBe(false);
    expect(v.problems).toHaveLength(2);
  });

  it('skips lines that are not JSON', () => {
    expect(readRecords('garbage\n{"type":"assistant"}\n{bad')).toHaveLength(1);
  });
});

describe('check-implement-pipeline command', () => {
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cip-')); });
  afterEach(() => { fs.rmSync(dir, { recursive: true, force: true }); });
  const logFile = (records) => {
    const f = path.join(dir, 'session.jsonl');
    fs.writeFileSync(f, records.map((r) => JSON.stringify(r)).join('\n') + '\n');
    return f;
  };

  it('exits 1 on the recorded log and prints the verdict', () => {
    const r = run(FIXTURE);
    expect(r.status).toBe(1);
    const v = JSON.parse(r.stdout);
    expect(v).toMatchObject({ applies: true, ok: false });
    expect(v.problems.join('\n')).toMatch(/Workflow\(implement-phase\)[\s\S]*implement\.json write[\s\S]*agent-implementer/);
  });

  it('exits 0 on a log with the start script and a phase workflow', () => {
    const f = logFile([
      tool('Bash', { command: 'node .claude/lib/implement-start.js --trd docs/TRD/x.md' }),
      tool('Workflow', { name: 'ensemble-vnext:implement-phase' }),
      text(BANNER),
    ]);
    const r = run(f);
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ applies: true, ok: true, problems: [] });
  });

  it('exits 0 with applies false when the log does not end COMMAND COMPLETE', () => {
    const r = run(logFile([text('working on it')]));
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout).applies).toBe(false);
  });

  it('exits 2 with no argument', () => {
    const r = run();
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/^usage:/);
  });
});
