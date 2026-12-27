'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const recordRef = require('./record-ref');
const { start, STEPS } = require('./implement-start');

const TRD = [
  '# TRD: demo',
  '',
  '## Master Task List',
  '',
  '| Task ID | Description | Dependencies |',
  '|---------|-------------|--------------|',
  '| D-001 | First thing | None |',
  '| D-002 | Second thing | D-001 |',
  '',
].join('\n');

let root;
const stateFile = () => path.join(root, '.trd-state', 'demo', 'implement.json');
const readState = () => JSON.parse(fs.readFileSync(stateFile(), 'utf8'));

beforeEach(() => {
  root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'impl-start-')));
  spawnSync('git', ['init', '-q', '-b', 'feature/demo/x'], { cwd: root });
  fs.mkdirSync(path.join(root, 'docs', 'TRD'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs', 'TRD', 'demo.md'), TRD);
});
afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

const run = (extra = {}) => start({ trd: 'docs/TRD/demo.md', cwd: root, ...extra });

describe('implement-start', () => {
  test('fresh feature: writes every parsed task pending and prints created, stateFile, steps', () => {
    const r = run();
    expect(r.created).toBe(true);
    expect(r.stateFile).toBe('.trd-state/demo/implement.json');
    expect(r.steps).toEqual(STEPS);
    const s = readState();
    expect(s).toMatchObject({
      version: '4.0.0',
      trd_file: 'docs/TRD/demo.md',
      branch: 'feature/demo/x',
      strategy: null,
      phase_cursor: 1,
      checkpoints: [],
    });
    expect(s.trd_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(Object.keys(s.tasks)).toEqual(['D-001', 'D-002']);
    expect(s.tasks['D-001']).toMatchObject({ status: 'pending', phase: 1 });
  });

  test('a file holding a non-pending task is left byte-identical', () => {
    run();
    const s = readState();
    s.tasks['D-001'].status = 'success';
    fs.writeFileSync(stateFile(), JSON.stringify(s));
    const before = fs.readFileSync(stateFile());
    const r = run();
    expect(r.created).toBe(false);
    expect(fs.readFileSync(stateFile()).equals(before)).toBe(true);
  });

  test('a file with a checkpoint is left byte-identical', () => {
    run();
    const s = readState();
    s.checkpoints = [{ phase: 1, commit: 'abc' }];
    fs.writeFileSync(stateFile(), JSON.stringify(s));
    const before = fs.readFileSync(stateFile());
    run();
    expect(fs.readFileSync(stateFile()).equals(before)).toBe(true);
  });

  test('an all-pending file is rebuilt from the edited TRD and current branch, keeping functional_verification', () => {
    run();
    const s = readState();
    s.branch = 'old';
    s.functional_verification = { runs: [{ n: 1 }] };
    fs.writeFileSync(stateFile(), JSON.stringify(s));
    fs.writeFileSync(path.join(root, 'docs', 'TRD', 'demo.md'), TRD + '| D-003 | Third | None |\n');
    const r = run();
    expect(r).toMatchObject({ created: true, rebuilt: true });
    const after = readState();
    expect(Object.keys(after.tasks)).toEqual(['D-001', 'D-002', 'D-003']);
    expect(after.branch).toBe('feature/demo/x');
    expect(after.functional_verification.runs).toEqual([{ n: 1 }]);
  });

  test('a stub holding only functional_verification keeps it and gains tasks', () => {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify({ functional_verification: { runs: [{ n: 1 }] } }));
    const r = run();
    expect(r.created).toBe(true);
    const s = readState();
    expect(s.functional_verification.runs).toEqual([{ n: 1 }]);
    expect(Object.keys(s.tasks)).toHaveLength(2);
  });

  test.each(['mismatch', 'failed', 'refused'])('ensure %s: nothing is written and the outcome is printed', (outcome) => {
    jest.spyOn(recordRef, 'ensure').mockReturnValue({ ok: false, outcome, reason: 'why' });
    const r = run();
    expect(r).toMatchObject({ created: false, outcome, reason: 'why' });
    expect(fs.existsSync(stateFile())).toBe(false);
  });

  test('ensure runs before anything is created', () => {
    jest.spyOn(recordRef, 'ensure').mockImplementation(() => {
      expect(fs.existsSync(path.join(root, '.trd-state'))).toBe(false);
      return { ok: true, outcome: 'no-record' };
    });
    expect(run().created).toBe(true);
  });

  test('records restored by ensure are not overwritten', () => {
    jest.spyOn(recordRef, 'ensure').mockImplementation(({ stateDir, cwd }) => {
      const f = path.join(cwd, stateDir, 'implement.json');
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, JSON.stringify({ tasks: { 'D-001': { status: 'success' } }, checkpoints: [] }));
      return { ok: true, outcome: 'restored' };
    });
    const r = run();
    expect(r.created).toBe(false);
    expect(readState().tasks['D-001'].status).toBe('success');
  });

  test('closed.json: nothing is written and closed is true', () => {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(path.join(path.dirname(stateFile()), 'closed.json'), '{}');
    const r = run();
    expect(r).toMatchObject({ closed: true, created: false });
    expect(fs.existsSync(stateFile())).toBe(false);
  });

  test('reset replaces an implement.json that ensure restores from the ref', () => {
    jest.spyOn(recordRef, 'ensure').mockImplementation(({ stateDir, cwd }) => {
      const f = path.join(cwd, stateDir, 'implement.json');
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, JSON.stringify({
        tasks: { 'D-001': { status: 'success' } },
        checkpoints: [{ phase: 1 }],
        functional_verification: { runs: [{ n: 1 }] },
      }));
      return { ok: true, outcome: 'restored' };
    });
    expect(run({ reset: true }).created).toBe(true);
    const s = readState();
    expect(s.tasks['D-001'].status).toBe('pending');
    expect(s.checkpoints).toEqual([]);
    expect(s.functional_verification).toBeUndefined();
  });

  test.each([{ kind: 'task' }, { checkpoints: [{ phase: 1 }] }])('%j with no tasks is left alone', (prior) => {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify(prior));
    expect(run().created).toBe(false);
    expect(readState()).toEqual(prior);
  });

  test('a rebuild keeps the audit record and a reopened task\'s retry count', () => {
    run();
    const s = readState();
    s.audit = { rounds: [1] };
    s.tasks['D-001'].retry_count = 2;
    fs.writeFileSync(stateFile(), JSON.stringify(s));
    run();
    expect(readState().audit).toEqual({ rounds: [1] });
    expect(readState().tasks['D-001'].retry_count).toBe(2);
  });

  test('an absolute, dotted or symlinked TRD path is recorded relative to the root', () => {
    const link = root + '-link';
    fs.symlinkSync(root, link);
    try {
      for (const trd of [path.join(root, 'docs/TRD/demo.md'), './docs/TRD/demo.md', path.join(link, 'docs/TRD/demo.md')]) {
        expect(run({ trd }).created).toBe(true);
        expect(readState().trd_file).toBe('docs/TRD/demo.md');
      }
    } finally {
      fs.unlinkSync(link);
    }
  });

  test('a missing TRD writes nothing and prints error', () => {
    const r = start({ trd: 'docs/TRD/none.md', cwd: root });
    expect(r.error).toMatch(/cannot read/);
    expect(fs.existsSync(path.join(root, '.trd-state', 'none'))).toBe(false);
  });

  test('a TRD with no parsable tasks writes nothing and prints error', () => {
    fs.writeFileSync(path.join(root, 'docs', 'TRD', 'demo.md'), '# nothing here\n');
    const r = run();
    expect(r.error).toBeTruthy();
    expect(fs.existsSync(stateFile())).toBe(false);
  });

  test('a path outside the project root is refused', () => {
    const r = start({ trd: '../elsewhere/demo.md', cwd: root });
    expect(r.error).toMatch(/outside/);
    expect(fs.existsSync(path.join(root, '.trd-state'))).toBe(false);
  });

  test('the steps list the full-suite run before the code review', () => {
    const step = STEPS.find((s) => s.startsWith('Step 7:'));
    expect(step.indexOf('§7.1a')).toBeGreaterThan(0);
    expect(step.indexOf('§7.1a')).toBeLessThan(step.indexOf('Skill(code-review)'));
  });

  test('no --trd prints the steps and writes nothing', () => {
    expect(start({ cwd: root })).toEqual({ steps: STEPS });
    expect(fs.existsSync(path.join(root, '.trd-state'))).toBe(false);
  });
});

describe('implement-start CLI', () => {
  test('prints one JSON object and exits 0, also on a bad TRD', () => {
    const script = path.join(__dirname, 'implement-start.js');
    const ok = spawnSync('node', [script, '--trd', 'docs/TRD/demo.md'], { cwd: root, encoding: 'utf8' });
    expect(ok.status).toBe(0);
    expect(JSON.parse(ok.stdout)).toMatchObject({ created: true, feature: 'demo' });
    const bad = spawnSync('node', [script, '--trd', 'docs/TRD/nope.md'], { cwd: root, encoding: 'utf8' });
    expect(bad.status).toBe(0);
    expect(JSON.parse(bad.stdout).error).toBeTruthy();
  });
});
