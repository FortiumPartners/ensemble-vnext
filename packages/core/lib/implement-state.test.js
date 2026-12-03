'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const { reconcile,
  CYCLE_ORDER,
  load,
  save,
  advance,
  recordResult,
  markDispatched,
  checkpoint,
  normalizeCoverage,
} = require('./implement-state');

const FIXTURE_PATH = path.join(__dirname, '__fixtures__/implement-trd-rework/implement.json');

// NOTE on test doubles: these tests use a real temp directory (`fs.mkdtempSync`) for file I/O
// and `jest.spyOn` on the real `fs` module to simulate a mid-write crash.

/** Deep-clone a plain JSON-shaped object. */
function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

let tmpDir;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'implement-state-test-'));
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('CYCLE_ORDER', () => {
  it('matches the four-position collapse specified in TRD §3.3', () => {
    expect(CYCLE_ORDER).toEqual(['implement', 'checks', 'debug', 'complete']);
  });
});

describe('load()', () => {
  it('parses the real fixture (__fixtures__/implement-trd-rework/implement.json)', () => {
    const state = load(FIXTURE_PATH);
    expect(state.trd_file).toBe('docs/TRD/implement-trd-rework.md');
    expect(state.tasks).toBeDefined();
    expect(Object.keys(state.tasks).length).toBeGreaterThanOrEqual(19);
    expect(state.tasks['ITR-B001'].status).toBe('success');
  });

  it('parses a well-formed state file', () => {
    const filePath = path.join(tmpDir, 'implement.json');
    fs.writeFileSync(filePath, JSON.stringify({ version: '1.0.0', tasks: {} }));
    const state = load(filePath);
    expect(state.version).toBe('1.0.0');
  });

  it('throws (does not swallow) when the file does not exist', () => {
    const filePath = path.join(tmpDir, 'missing.json');
    expect(() => load(filePath)).toThrow(/ENOENT/);
  });

  it('throws when the file is not valid JSON', () => {
    const filePath = path.join(tmpDir, 'implement.json');
    fs.writeFileSync(filePath, 'not json {');
    expect(() => load(filePath)).toThrow(SyntaxError);
  });
});

describe('save()', () => {
  describe('functional_verification.runs merge (implement.json only)', () => {
    const run = (n, finished) => ({ n, finished_at: finished ? '2026-11-16T00:00:00Z' : null });
    const onDisk = (name, obj) => {
      const f = path.join(tmpDir, name);
      fs.writeFileSync(f, JSON.stringify(obj));
      return f;
    };
    const written = (f) => JSON.parse(fs.readFileSync(f, 'utf-8'));

    it('keeps disk runs when the incoming object has no functional_verification', () => {
      const f = onDisk('implement.json', { functional_verification: { runs: [run(1, true), run(2, true)] } });
      save(f, { version: '1.0.0' });
      expect(written(f).functional_verification.runs).toHaveLength(2);
    });

    it('restores a stale shorter list to the longer disk list', () => {
      const f = onDisk('implement.json', { functional_verification: { runs: [run(1, true), run(2, true)] } });
      save(f, { functional_verification: { prd_resolved: true, runs: [run(1, true)] } });
      const out = written(f).functional_verification;
      expect(out.runs.map((r) => r.n)).toEqual([1, 2]);
      expect(out.prd_resolved).toBe(true);
    });

    it('keeps the finished entry when the same n differs', () => {
      const f = onDisk('implement.json', { functional_verification: { runs: [run(1, true), run(2, true)] } });
      save(f, { functional_verification: { runs: [run(1, true), run(2, false)] } });
      expect(written(f).functional_verification.runs[1].finished_at).not.toBeNull();
    });

    it('keeps the incoming finished entry over an unfinished disk one', () => {
      const f = onDisk('implement.json', { functional_verification: { runs: [run(1, false)] } });
      save(f, { functional_verification: { runs: [run(1, true)] } });
      expect(written(f).functional_verification.runs[0].finished_at).not.toBeNull();
    });

    it('keeps a longer incoming list', () => {
      const f = onDisk('implement.json', { functional_verification: { runs: [run(1, true), run(2, true)] } });
      save(f, { functional_verification: { runs: [run(3, false), run(1, true), run(2, true)] } });
      expect(written(f).functional_verification.runs.map((r) => r.n)).toEqual([1, 2, 3]);
    });

    it('writes the incoming object as is when the disk file is absent or unparseable', () => {
      const f = path.join(tmpDir, 'implement.json');
      save(f, { a: 1 });
      expect(written(f)).toEqual({ a: 1 });
      fs.writeFileSync(f, 'not json {');
      save(f, { b: 2 });
      expect(written(f)).toEqual({ b: 2 });
    });

    it('merges no other key: the incoming tasks entry wins', () => {
      const f = onDisk('implement.json', { tasks: { T: { status: 'pending' }, U: {} }, functional_verification: { runs: [run(1, true)] } });
      save(f, { tasks: { T: { status: 'success' } } });
      const out = written(f);
      expect(out.tasks).toEqual({ T: { status: 'success' } });
      expect(out.functional_verification.runs).toHaveLength(1);
    });

    it('does not add functional_verification when the disk has no runs array', () => {
      const f = onDisk('implement.json', { functional_verification: { prd_resolved: true } });
      save(f, { tasks: {} });
      expect(written(f)).toEqual({ tasks: {} });
    });

    it('reads nothing from disk for a file not named implement.json', () => {
      const f = onDisk('verification-state.json', { functional_verification: { runs: [run(1, true)] } });
      const incoming = { outcome: null };
      save(f, incoming);
      expect(fs.readFileSync(f, 'utf-8')).toBe(JSON.stringify(incoming, null, 2));
    });

    it('does not mutate the incoming object', () => {
      const f = onDisk('implement.json', { functional_verification: { runs: [run(1, true)] } });
      const incoming = { functional_verification: { runs: [] } };
      const snapshot = JSON.stringify(incoming);
      save(f, incoming);
      expect(JSON.stringify(incoming)).toBe(snapshot);
    });
  });

  it('writes JSON that round-trips through load()', () => {
    const filePath = path.join(tmpDir, 'implement.json');
    const state = { version: '1.0.0', tasks: { 'T-1': { status: 'pending' } } };
    save(filePath, state);

    const reloaded = load(filePath);
    expect(reloaded).toEqual(state);
  });

  it('creates a missing parent folder on the first save', () => {
    const filePath = path.join(tmpDir, 'new-slug', 'nested', 'implement.json');
    save(filePath, { version: '1.0.0' });
    expect(load(filePath)).toEqual({ version: '1.0.0' });
  });

  it('leaves no .tmp file behind on a successful write', () => {
    const filePath = path.join(tmpDir, 'implement.json');
    save(filePath, { version: '1.0.0' });
    expect(fs.existsSync(filePath + '.tmp')).toBe(false);
    expect(fs.existsSync(filePath)).toBe(true);
  });

  it('is atomic: a throw mid-rename leaves the original file intact and no .tmp behind', () => {
    const filePath = path.join(tmpDir, 'implement.json');
    const original = { version: '1.0.0', tasks: { 'T-1': { status: 'success' } } };
    fs.writeFileSync(filePath, JSON.stringify(original, null, 2), 'utf-8');

    // Force the rename step to throw, simulating a crash between the temp write landing on
    // disk and the rename that makes it durable — the step most worth proving safe, since
    // that's where a torn write would otherwise happen.
    const renameSpy = jest.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw new Error('simulated crash during rename');
    });

    expect(() => save(filePath, { version: '2.0.0', tasks: {} })).toThrow(
      'simulated crash during rename'
    );

    renameSpy.mockRestore();

    // Original file survives untouched.
    const survived = load(filePath);
    expect(survived).toEqual(original);

    // No .tmp file left behind — save() cleans up on throw.
    expect(fs.existsSync(filePath + '.tmp')).toBe(false);
  });

  it('is atomic: a throw during the temp-file write also leaves the original intact', () => {
    const filePath = path.join(tmpDir, 'implement.json');
    const original = { version: '1.0.0', tasks: { 'T-1': { status: 'success' } } };
    fs.writeFileSync(filePath, JSON.stringify(original, null, 2), 'utf-8');

    const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => {
      throw new Error('simulated disk-full during temp write');
    });

    expect(() => save(filePath, { version: '2.0.0' })).toThrow(
      'simulated disk-full during temp write'
    );

    writeSpy.mockRestore();

    const survived = load(filePath);
    expect(survived).toEqual(original);
    expect(fs.existsSync(filePath + '.tmp')).toBe(false);
  });
});

describe('advance()', () => {
  function baseState() {
    return {
      tasks: {
        'T-1': { status: 'in_progress', cycle_position: 'implement', retry_count: 0, current_problem: null },
        'T-2': { status: 'pending', cycle_position: null },
      },
    };
  }

  it('advances implement -> checks', () => {
    const state = baseState();
    const result = advance(state, 'T-1');
    expect(result).toEqual({ state, from: 'implement', to: 'checks' });
    expect(state.tasks['T-1'].cycle_position).toBe('checks');
    expect(state.tasks['T-1'].last_advanced).toBeDefined();
  });

  it('advances debug -> complete (the recovery path)', () => {
    const state = baseState();
    state.tasks['T-1'].cycle_position = 'debug';
    const result = advance(state, 'T-1');
    expect(result).toEqual({ state, from: 'debug', to: 'complete' });
  });

  it('returns null at the terminal position (complete)', () => {
    const state = baseState();
    state.tasks['T-1'].cycle_position = 'complete';
    expect(advance(state, 'T-1')).toBeNull();
  });

  it('returns null when the task is not in_progress (re-scoped single-active guard)', () => {
    const state = baseState();
    expect(advance(state, 'T-2')).toBeNull();
  });

  it('does not require global exactly-one-in_progress — parallel waves are legitimate', () => {
    const state = baseState();
    state.tasks['T-2'].status = 'in_progress';
    state.tasks['T-2'].cycle_position = 'implement';
    // Both T-1 and T-2 in_progress simultaneously (a parallel wave). Advancing one must not
    // be blocked by the other also being active — the old status.js global guard would have
    // refused this.
    expect(advance(state, 'T-1')).toEqual({ state, from: 'implement', to: 'checks' });
    expect(advance(state, 'T-2')).toEqual({ state, from: 'implement', to: 'checks' });
  });

  it('skips (returns null) when mid-debug retry and NOT at the debug position', () => {
    const state = baseState();
    state.tasks['T-1'].cycle_position = 'implement';
    state.tasks['T-1'].retry_count = 1;
    expect(advance(state, 'T-1')).toBeNull();
  });

  it('skips when current_problem is set and not at debug', () => {
    const state = baseState();
    state.tasks['T-1'].cycle_position = 'checks';
    state.tasks['T-1'].current_problem = 'flaky test';
    expect(advance(state, 'T-1')).toBeNull();
  });

  it('does NOT skip when at debug, even with retry_count > 0 (debug -> complete must be reachable)', () => {
    const state = baseState();
    state.tasks['T-1'].cycle_position = 'debug';
    state.tasks['T-1'].retry_count = 2;
    state.tasks['T-1'].current_problem = 'was failing, now fixed';
    const result = advance(state, 'T-1');
    expect(result).toEqual({ state, from: 'debug', to: 'complete' });
  });

  it('records a migration warning instead of throwing on an unknown cycle_position', () => {
    const state = baseState();
    state.tasks['T-1'].cycle_position = 'verify_red'; // pre-migration value
    const result = advance(state, 'T-1');
    expect(result).toBeNull();
    expect(state.warnings).toHaveLength(1);
    expect(state.warnings[0]).toMatch(/unrecognized cycle_position/);
    expect(state.warnings[0]).toMatch(/verify_red/);
  });

  it('throws on an unknown taskId (programmer error, not a migration case)', () => {
    const state = baseState();
    expect(() => advance(state, 'NOPE')).toThrow(/unknown task/);
  });
});

describe('recordResult()', () => {
  function baseState() {
    return { tasks: { 'T-1': { status: 'in_progress', cycle_position: 'checks', retry_count: 0 } } };
  }

  it('records a failure: increments retry_count and sets current_problem', () => {
    const state = baseState();
    recordResult(state, 'T-1', { status: 'failed', error: 'assertion mismatch' });
    expect(state.tasks['T-1'].status).toBe('failed');
    expect(state.tasks['T-1'].retry_count).toBe(1);
    expect(state.tasks['T-1'].current_problem).toBe('assertion mismatch');
  });

  it('increments retry_count again on a second consecutive failure', () => {
    const state = baseState();
    recordResult(state, 'T-1', { status: 'failed', error: 'first' });
    recordResult(state, 'T-1', { status: 'failed', error: 'second' });
    expect(state.tasks['T-1'].retry_count).toBe(2);
    expect(state.tasks['T-1'].current_problem).toBe('second');
  });

  it('records a success: clears current_problem and stamps completed_at', () => {
    const state = baseState();
    state.tasks['T-1'].current_problem = 'stale problem text';
    recordResult(state, 'T-1', { status: 'success' });
    expect(state.tasks['T-1'].status).toBe('success');
    expect(state.tasks['T-1'].current_problem).toBeNull();
    expect(state.tasks['T-1'].completed_at).toBeDefined();
  });

  it('records filesChanged when provided', () => {
    const state = baseState();
    recordResult(state, 'T-1', { status: 'success', filesChanged: ['a.js', 'b.js'] });
    expect(state.tasks['T-1'].files_changed).toEqual(['a.js', 'b.js']);
  });

  it('throws on an unknown taskId', () => {
    const state = baseState();
    expect(() => recordResult(state, 'NOPE', { status: 'success' })).toThrow(/unknown task/);
  });

  it('records an arbitrary status verbatim (e.g. "blocked") along with an error note', () => {
    const state = baseState();
    recordResult(state, 'T-1', { status: 'blocked', error: 'waiting on external API key' });
    expect(state.tasks['T-1'].status).toBe('blocked');
    expect(state.tasks['T-1'].current_problem).toBe('waiting on external API key');
  });

  it('leaves status/current_problem untouched when neither status nor error is given', () => {
    const state = baseState();
    state.tasks['T-1'].current_problem = 'pre-existing';
    recordResult(state, 'T-1', { filesChanged: ['only-files.js'] });
    expect(state.tasks['T-1'].status).toBe('in_progress');
    expect(state.tasks['T-1'].current_problem).toBe('pre-existing');
    expect(state.tasks['T-1'].files_changed).toEqual(['only-files.js']);
  });
});

describe('checkpoint()', () => {
  it('appends a checkpoint entry and updates the recovery marker', () => {
    const state = { checkpoints: [] };
    checkpoint(state, 2, { commit: 'abc123', review: { findings: 0 } });

    expect(state.checkpoints).toHaveLength(1);
    expect(state.checkpoints[0]).toMatchObject({ phase: 2, commit: 'abc123', review: { findings: 0 } });
    expect(state.checkpoints[0].timestamp).toBeDefined();

    expect(state.recovery.last_healthy_checkpoint).toBe('abc123');
    expect(state.recovery.interrupted).toBe(false);
    expect(state.recovery.interrupt_reason).toBeNull();
  });

  it('creates state.checkpoints when absent', () => {
    const state = {};
    checkpoint(state, 1, { commit: 'sha1' });
    expect(state.checkpoints).toHaveLength(1);
  });

  it('preserves the previous last_healthy_checkpoint when no commit is given', () => {
    const state = { recovery: { last_healthy_checkpoint: 'previous-sha' } };
    checkpoint(state, 3, {});
    expect(state.recovery.last_healthy_checkpoint).toBe('previous-sha');
  });

  it('throws when state is missing', () => {
    expect(() => checkpoint(null, 1, { commit: 'sha1' })).toThrow(/state is required/);
  });

  it('defaults details to {} when omitted', () => {
    const state = {};
    expect(() => checkpoint(state, 1)).not.toThrow();
    expect(state.checkpoints[0].commit).toBeNull();
  });
});

describe('checkpoint() coverage', () => {
  const cov = (c) => {
    const state = {};
    checkpoint(state, 1, c === undefined ? {} : { coverage: c });
    return state.checkpoints[0].coverage;
  };

  it('stores reported numbers as given', () => {
    expect(cov({ unit: 87.5, integration: 62, reason: null })).toEqual({ unit: 87.5, integration: 62, reason: null });
  });
  it('keeps the reason given with null values', () => {
    expect(cov({ unit: null, integration: null, reason: 'no coverage tool' })).toEqual({
      unit: null, integration: null, reason: 'no coverage tool',
    });
  });
  it('records nulls and the default reason when coverage is absent', () => {
    expect(cov(undefined)).toEqual({ unit: null, integration: null, reason: 'no coverage reported' });
  });
  it('treats an empty reason as missing', () => {
    expect(cov({ unit: null, integration: 40, reason: '' })).toEqual({
      unit: null, integration: 40, reason: 'no coverage reported',
    });
  });
  it('keeps 0 and nulls out-of-range or non-numeric values with a reason', () => {
    expect(cov({ unit: 0, integration: 0 })).toEqual({ unit: 0, integration: 0, reason: null });
    for (const bad of [-1, 101, '87%', NaN, Infinity]) {
      const c = cov({ unit: bad, integration: 50 });
      expect(c.unit).toBeNull();
      expect(c.reason).toBeTruthy();
    }
  });
  it('treats a whitespace-only reason as missing', () => {
    expect(cov({ unit: null, integration: null, reason: '   ' }).reason).toBe('no coverage reported');
  });
  it('keeps a given reason when both values are numbers', () => {
    expect(normalizeCoverage({ unit: 1, integration: 2, reason: 'note' }).reason).toBe('note');
  });
  it('does not throw on malformed coverage', () => {
    expect(() => cov('oops')).not.toThrow();
    expect(cov(null).unit).toBeNull();
  });
  it('leaves old checkpoints untouched and loads pre-change state', () => {
    const file = path.join(__dirname, '__fixtures__', 'implement-trd-rework', 'implement.json');
    const state = load(file);
    const before = JSON.stringify(state.checkpoints || []);
    checkpoint(state, 9, { commit: 'x', coverage: { unit: 70, integration: 55 } });
    const cps = state.checkpoints;
    expect(JSON.stringify(cps.slice(0, -1))).toBe(before);
    expect(cps[cps.length - 1].coverage).toEqual({ unit: 70, integration: 55, reason: null });
  });
});

describe('end-to-end: load -> advance -> recordResult -> save round trip', () => {
  it('persists a full implement -> checks -> success cycle atomically', () => {
    const filePath = path.join(tmpDir, 'implement.json');
    const initial = clone({
      version: '3.1.0',
      tasks: {
        'ITR-X001': { status: 'in_progress', cycle_position: 'implement', retry_count: 0, current_problem: null },
      },
    });
    fs.writeFileSync(filePath, JSON.stringify(initial, null, 2), 'utf-8');
    // The claimed file must actually exist: recordResult attests a success claim against
    // disk (added 2026-09-20), and a fixture claiming success for a file that was never
    // written is exactly the phantom-task shape that check exists to catch. The fixture was
    // asserting a state that should not be reachable.
    fs.writeFileSync(path.join(tmpDir, 'x.js'), '// written by the task\n', 'utf-8');

    const state = load(filePath);
    advance(state, 'ITR-X001'); // implement -> checks
    recordResult(state, 'ITR-X001', { status: 'success', filesChanged: ['x.js'] },
      { projectRoot: tmpDir });
    // Caller (command) explicitly skips debug on a passing check — see the documented
    // ambiguity in recordResult()'s JSDoc; this module does not do it implicitly.
    state.tasks['ITR-X001'].cycle_position = 'complete';
    save(filePath, state);

    const reloaded = load(filePath);
    expect(reloaded.tasks['ITR-X001'].cycle_position).toBe('complete');
    expect(reloaded.tasks['ITR-X001'].status).toBe('success');
    expect(reloaded.tasks['ITR-X001'].files_changed).toEqual(['x.js']);
    expect(fs.existsSync(filePath + '.tmp')).toBe(false);
  });
});

describe('recordResult: a success claim is attested against disk', () => {
  // A task agent self-reports status and filesChanged. Until 2026-09-20 nothing checked.
  // Measured consequence in a live project: four tasks sat as status:"success" with no code
  // behind them (engine/transports.ts, engine/acquire.ts never written), found later by
  // /audit-build. And --resume SKIPS anything already marked success, so re-running could
  // not repair them -- they had to be re-entered as new tasks by hand.
  const mk = () => ({ tasks: { A: { status: 'pending' } } });

  test('FAILS a success claim when none of the claimed files exist', () => {
    const s = recordResult(mk(), 'A', {
      status: 'success', filesChanged: ['engine/transports.ts', 'engine/acquire.ts'],
    });
    expect(s.tasks.A.status).toBe('failed');
    expect(s.tasks.A.current_problem).toMatch(/NONE of the 2 claimed file\(s\) exist/);
    expect(s.tasks.A.retry_count).toBe(1);
  });

  test('names the deletion case in the error, so a legitimate one is diagnosable', () => {
    const s = recordResult(mk(), 'A', { status: 'success', filesChanged: ['gone.ts'] });
    expect(s.tasks.A.current_problem).toMatch(/if this task's work was deletion/i);
  });

  test('ACCEPTS success when at least one claimed file exists, recording the rest', () => {
    // One missing file among several is ordinary -- a rename, a path typo in the report.
    // Only zero-of-N is the phantom signature.
    const s = recordResult(mk(), 'A', {
      status: 'success', filesChanged: ['package.json', 'nope.ts'],
    });
    expect(s.tasks.A.status).toBe('success');
    expect(s.tasks.A.files_missing).toEqual(['nope.ts']);
  });

  test('leaves a clean success untouched', () => {
    const s = recordResult(mk(), 'A', { status: 'success', filesChanged: ['package.json'] });
    expect(s.tasks.A.status).toBe('success');
    expect(s.tasks.A.files_missing).toBeUndefined();
  });

  test('does not fire when no files were reported at all', () => {
    const s = recordResult(mk(), 'A', { status: 'success' });
    expect(s.tasks.A.status).toBe('success');
  });

  test('does not fire on a failure claim', () => {
    const s = recordResult(mk(), 'A', { status: 'failed', filesChanged: ['nope.ts'], error: 'boom' });
    expect(s.tasks.A.status).toBe('failed');
    expect(s.tasks.A.current_problem).toBe('boom');
  });

  test('resolves against opts.projectRoot when given', () => {
    const s = recordResult(mk(), 'A', { status: 'success', filesChanged: ['package.json'] },
      { projectRoot: process.cwd() });
    expect(s.tasks.A.status).toBe('success');
  });
});

describe('reconcile: disbelieve a success claim that disk contradicts', () => {
  // --resume re-dispatches anything not "success", so a FALSELY successful task is skipped
  // and the run reports clean over a hole. That is the lightning-lane-dining failure:
  // four tasks marked success with no code, unrepairable by re-running.
  let dir;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'recon-')); });

  const st = () => ({
    tasks: {
      real: { status: 'success', files_changed: ['exists.ts'] },
      phantom: { status: 'success', files_changed: ['engine/transports.ts', 'engine/acquire.ts'] },
      partial: { status: 'success', files_changed: ['exists.ts', 'gone.ts'] },
      noclaim: { status: 'success' },
      pending: { status: 'pending' },
    },
  });

  test('reopens a task whose every claimed file is absent', () => {
    fs.writeFileSync(path.join(dir, 'exists.ts'), 'x', 'utf-8');
    const state = st();
    const r = reconcile(state, { projectRoot: dir });
    expect(r.reopened).toEqual(['phantom']);
    expect(state.tasks.phantom.status).toBe('pending');
    expect(state.tasks.phantom.cycle_position).toBe('implement');
    expect(state.tasks.phantom.completed_at).toBeNull();
    expect(state.tasks.phantom.current_problem).toMatch(/none of its 2 claimed file/i);
  });

  test('leaves a genuine success alone', () => {
    fs.writeFileSync(path.join(dir, 'exists.ts'), 'x', 'utf-8');
    const state = st();
    reconcile(state, { projectRoot: dir });
    expect(state.tasks.real.status).toBe('success');
  });

  test('leaves a PARTIAL miss alone — a rename is not a phantom', () => {
    fs.writeFileSync(path.join(dir, 'exists.ts'), 'x', 'utf-8');
    const state = st();
    reconcile(state, { projectRoot: dir });
    expect(state.tasks.partial.status).toBe('success');
  });

  test('ignores a success that claimed no files, and anything not success', () => {
    const state = st();
    const r = reconcile(state, { projectRoot: dir });
    expect(state.tasks.noclaim.status).toBe('success');
    expect(state.tasks.pending.status).toBe('pending');
    expect(r.checked).toBe(3); // real, phantom, partial — not noclaim, not pending
  });

  test('is safe on an empty or malformed state', () => {
    expect(reconcile(null).reopened).toEqual([]);
    expect(reconcile({}).reopened).toEqual([]);
    expect(reconcile({ tasks: {} }).checked).toBe(0);
  });

  test('reopens a crashed run stuck at in_progress/cycle_position=complete', () => {
    const state = {
      tasks: {
        crashed: { status: 'in_progress', cycle_position: 'complete', retry_count: 0 },
      },
    };
    const r = reconcile(state, { projectRoot: dir });
    expect(r.reopened).toEqual(['crashed']);
    expect(state.tasks.crashed.status).toBe('pending');
    expect(state.tasks.crashed.cycle_position).toBe('implement');
    expect(state.tasks.crashed.completed_at).toBeNull();
    expect(state.tasks.crashed.current_problem).toMatch(/cycle reached "complete"/i);
  });

  test('does not touch a task still legitimately in progress', () => {
    const state = {
      tasks: {
        running: { status: 'in_progress', cycle_position: 'checks', retry_count: 0 },
      },
    };
    const r = reconcile(state, { projectRoot: dir });
    expect(r.reopened).toEqual([]);
    expect(state.tasks.running.status).toBe('in_progress');
    expect(state.tasks.running.cycle_position).toBe('checks');
  });
});

/* Deletion attestation — finding 6, /code-review 2026-09-20.
 * Before this, a deletion-only task could never pass: it reported removed paths as
 * filesChanged, failed zero-of-N, and reconcile() re-opened it on every run. */
describe('deletion is attested by absence', () => {
  const mkState = () => ({ tasks: { 'T-1': { status: 'pending', retry_count: 0 } } });

  it('a task that really deleted its files succeeds', () => {
    const s = recordResult(mkState(), 'T-1',
      { status: 'success', filesDeleted: ['gone/never-existed.js'] }, { projectRoot: os.tmpdir() });
    expect(s.tasks['T-1'].status).toBe('success');
    expect(s.tasks['T-1'].files_deleted).toEqual(['gone/never-existed.js']);
  });

  it('a task claiming a deletion that did not happen fails', () => {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'del-'));
    fs.writeFileSync(path.join(d, 'still-here.js'), 'x');
    const s = recordResult(mkState(), 'T-1',
      { status: 'success', filesDeleted: ['still-here.js'] }, { projectRoot: d });
    expect(s.tasks['T-1'].status).toBe('failed');
    expect(s.tasks['T-1'].current_problem).toMatch(/claims to have deleted are gone/);
  });

  it('reconcile does not re-open a completed deletion task', () => {
    const state = { tasks: { 'T-1': {
      status: 'success', files_changed: ['removed.js'], files_deleted: ['removed.js'],
    } } };
    expect(reconcile(state, { projectRoot: os.tmpdir() }).reopened).toEqual([]);
    expect(state.tasks['T-1'].status).toBe('success');
  });

  it('but still re-opens a genuine phantom task', () => {
    const state = { tasks: { 'T-1': { status: 'success', files_changed: ['never-written.js'] } } };
    expect(reconcile(state, { projectRoot: os.tmpdir() }).reopened).toEqual(['T-1']);
  });
});

describe('load(): falls back to the records ref', () => {
  const RECORD_REF = path.join(__dirname, 'record-ref.js');
  let repo;
  const git = (args) => spawnSync('git', args, { cwd: repo, encoding: 'utf8' });

  beforeEach(() => {
    repo = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'is-ref-')));
    git(['init', '-q', '-b', 'feat']);
    git(['config', 'user.name', 'T']);
    git(['config', 'user.email', 't@example.com']);
    git(['config', 'commit.gpgsign', 'false']);
    fs.writeFileSync(path.join(repo, 'README.md'), 'x\n');
    git(['add', '.']);
    git(['commit', '-q', '-m', 'init']);
  });
  afterEach(() => fs.rmSync(repo, { recursive: true, force: true }));

  const stateFile = () => path.join(repo, '.trd-state', 'demo', 'implement.json');

  it('resumes from the ref after the folder is deleted, and save round-trips', () => {
    const dir = path.dirname(stateFile());
    fs.mkdirSync(path.join(dir, 'prompts'), { recursive: true });
    const state = { version: '1.0.0', tasks: { T1: { status: 'success' }, T2: { status: 'pending' } } };
    fs.writeFileSync(stateFile(), JSON.stringify(state));
    fs.writeFileSync(path.join(dir, 'prompts', 'T2.md'), 'prompt');
    const w = spawnSync(process.execPath, [RECORD_REF, 'write', '--state-dir', '.trd-state/demo', '--command', 'implement-trd', '--step', 'test', '--no-push'], { cwd: repo, encoding: 'utf8' });
    expect(w.status).toBe(0);
    fs.rmSync(dir, { recursive: true });

    const loaded = load(stateFile(), { local: true });
    expect(Object.keys(loaded.tasks)).toEqual(['T1', 'T2']);
    expect(loaded.tasks.T1.status).toBe('success');
    expect(fs.existsSync(path.join(dir, 'prompts', 'T2.md'))).toBe(true);
    save(stateFile(), loaded);
    expect(load(stateFile())).toEqual(loaded);
  });

  it('treats a ref owned by a different feature as no record: ENOENT, nothing materialised', () => {
    const dir = path.dirname(stateFile());
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(stateFile(), JSON.stringify({ version: '1.0.0', tasks: { T1: { status: 'success' } } }));
    const w = spawnSync(process.execPath, [RECORD_REF, 'write', '--state-dir', '.trd-state/demo', '--command', 'implement-trd', '--step', 'test', '--no-push'], { cwd: repo, encoding: 'utf8', env: { ...process.env, FORGE_FEATURE_ID: '' } });
    expect(w.status).toBe(0);
    fs.rmSync(dir, { recursive: true });
    // the same positive setup as the resume test, but this session is a different feature (branch)
    git(['checkout', '-q', '-b', 'other-feature']);

    let err;
    try { load(stateFile(), { local: true }); } catch (e) { err = e; }
    expect(err && err.code).toBe('ENOENT');
    expect(fs.existsSync(dir)).toBe(false);
  });

  it('throws the original ENOENT when neither folder nor ref exists', () => {
    let err;
    try { load(stateFile(), { local: true }); } catch (e) { err = e; }
    expect(err.code).toBe('ENOENT');
    expect(err.message).toBe(`ENOENT: no such file or directory, open '${stateFile()}'`);
  });

  it('does not fall back on malformed JSON in the worktree', () => {
    fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
    fs.writeFileSync(stateFile(), '{nope');
    expect(() => load(stateFile(), { local: true })).toThrow(SyntaxError);
  });

  it('makes no git call for a path outside .trd-state/', () => {
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'is-nogit-'));
    try {
      let err;
      try { load(path.join(outside, 'implement.json')); } catch (e) { err = e; }
      expect(err.code).toBe('ENOENT');
      expect(fs.readdirSync(outside)).toEqual([]);
    } finally {
      fs.rmSync(outside, { recursive: true, force: true });
    }
  });
});

describe('markDispatched + ledger-measured times', () => {
  const ledgerFile = () => path.join(tmpDir, '.trd-state', '_dispatch.jsonl');
  const writeRows = (rows) => {
    fs.mkdirSync(path.join(tmpDir, '.trd-state'), { recursive: true });
    fs.writeFileSync(ledgerFile(), rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  };
  const mk = (ids) => ({ tasks: Object.fromEntries(ids.map((i) => [i, { status: 'pending' }])) });
  const ok = { status: 'success' };

  it('gives two dispatched tasks their own distinct stamps', () => {
    const state = mk(['A', 'B']);
    markDispatched(state, ['A', 'B']);
    const since = state.tasks.A.dispatched_at;
    const t = (n) => new Date(Date.parse(since) + n * 1000).toISOString();
    writeRows([
      { ts: t(1), event: 'start', agent_id: 'a1', label: 'task:A' },
      { ts: t(5), event: 'stop', agent_id: 'a1', label: 'task:A' },
      { ts: t(2), event: 'start', agent_id: 'b1', label: 'task:B' },
      { ts: t(9), event: 'stop', agent_id: 'b1', label: 'task:B' },
    ]);
    recordResult(state, 'A', ok, { projectRoot: tmpDir });
    recordResult(state, 'B', ok, { projectRoot: tmpDir });
    expect(state.tasks.A.started_at).toBe(t(1));
    expect(state.tasks.A.completed_at).toBe(t(5));
    expect(state.tasks.B.started_at).toBe(t(2));
    expect(state.tasks.B.completed_at).toBe(t(9));
    expect(state.tasks.A.started_at < state.tasks.A.completed_at).toBe(true);
  });

  it('yields nulls for a dispatched task with no ledger row', () => {
    const state = mk(['A']);
    markDispatched(state, 'A');
    recordResult(state, 'A', ok, { projectRoot: tmpDir });
    expect(state.tasks.A.status).toBe('success');
    expect(state.tasks.A.started_at).toBeNull();
    expect(state.tasks.A.completed_at).toBeNull();
  });

  it('ignores a stop row older than dispatched_at', () => {
    const state = mk(['A']);
    markDispatched(state, 'A');
    const old = new Date(Date.parse(state.tasks.A.dispatched_at) - 60000).toISOString();
    writeRows([
      { ts: old, event: 'start', agent_id: 'a0', label: 'task:A' },
      { ts: old, event: 'stop', agent_id: 'a0', label: 'task:A' },
    ]);
    recordResult(state, 'A', ok, { projectRoot: tmpDir });
    expect(state.tasks.A.started_at).toBeNull();
    expect(state.tasks.A.completed_at).toBeNull();
  });

  it('records started_at only on a failed result', () => {
    const state = mk(['A']);
    markDispatched(state, 'A');
    const since = state.tasks.A.dispatched_at;
    const ts = new Date(Date.parse(since) + 1000).toISOString();
    writeRows([
      { ts, event: 'start', agent_id: 'a1', label: 'task:A' },
      { ts, event: 'stop', agent_id: 'a1', label: 'task:A' },
    ]);
    recordResult(state, 'A', { status: 'failed', error: 'x' }, { projectRoot: tmpDir });
    expect(state.tasks.A.started_at).toBe(ts);
    expect(state.tasks.A.completed_at).toBeNull();
  });

  it('markDispatched nulls a prior started_at and completed_at', () => {
    const state = mk(['A']);
    state.tasks.A.started_at = 'old';
    state.tasks.A.completed_at = 'old';
    markDispatched(state, ['A']);
    expect(state.tasks.A).toMatchObject({
      status: 'in_progress', cycle_position: 'implement', started_at: null, completed_at: null,
    });
    expect(typeof state.tasks.A.dispatched_at).toBe('string');
  });

  it('keeps a hand-set started_at and stamps completed_at = now without dispatched_at', () => {
    const state = mk(['A']);
    state.tasks.A.started_at = '2026-01-01T00:00:00.000Z';
    recordResult(state, 'A', ok, { projectRoot: tmpDir });
    expect(state.tasks.A.started_at).toBe('2026-01-01T00:00:00.000Z');
    expect(Date.now() - Date.parse(state.tasks.A.completed_at)).toBeLessThan(5000);
  });

  it('loads the pre-change fixture and records a success without any ledger lookup', () => {
    const state = load(FIXTURE_PATH);
    const id = Object.keys(state.tasks)[0];
    expect(state.tasks[id].dispatched_at).toBeUndefined();
    state.tasks[id].status = 'in_progress';
    state.tasks[id].started_at = '2026-01-01T00:00:00.000Z';
    const before = Date.now();
    const taskTimes = jest.fn(() => ({ started_at: 'LEDGER', completed_at: 'LEDGER' }));
    // recordResult requires the ledger lazily, so the call must run inside isolateModules
    // while the mock is registered; called after it, a lookup would hit the real module
    // and the not-called assertion below would pass vacuously.
    jest.isolateModules(() => {
      jest.doMock('../hooks/lib/dispatch-ledger', () => ({ taskTimes }));
      require('./implement-state').recordResult(state, id, { status: 'success' }, { projectRoot: tmpDir });
    });
    jest.dontMock('../hooks/lib/dispatch-ledger');
    expect(taskTimes).not.toHaveBeenCalled();
    expect(state.tasks[id].status).toBe('success');
    expect(state.tasks[id].started_at).toBe('2026-01-01T00:00:00.000Z');
    const c = state.tasks[id].completed_at;
    expect(new Date(c).toISOString()).toBe(c);
    expect(Date.parse(c)).toBeGreaterThanOrEqual(before);
    expect(Date.parse(c)).toBeLessThanOrEqual(Date.now());
  });

  it('records a failed result on the pre-change fixture: retry_count up, times untouched', () => {
    const state = load(FIXTURE_PATH);
    const id = Object.keys(state.tasks)[0];
    const prev = state.tasks[id].retry_count || 0;
    const { started_at, completed_at } = state.tasks[id];
    recordResult(state, id, { status: 'failed', error: 'x' }, { projectRoot: tmpDir });
    expect(state.tasks[id].status).toBe('failed');
    expect(state.tasks[id].retry_count).toBe(prev + 1);
    expect(state.tasks[id].current_problem).toBeTruthy();
    expect(state.tasks[id].started_at).toBe(started_at);
    expect(state.tasks[id].completed_at).toBe(completed_at);
  });
});

describe('ledgerTimes degrade-to-nulls guard', () => {
  const LEDGER = '../hooks/lib/dispatch-ledger';
  afterEach(() => {
    jest.dontMock(LEDGER);
    jest.resetModules();
  });

  function runWith(mockFactory) {
    let out;
    jest.isolateModules(() => {
      if (mockFactory) jest.doMock(LEDGER, mockFactory, { virtual: false });
      const { markDispatched: md, recordResult: rr } = require('./implement-state');
      const state = { tasks: { A: { status: 'pending' } } };
      md(state, 'A');
      expect(() => rr(state, 'A', { status: 'success' }, { projectRoot: tmpDir })).not.toThrow();
      out = state.tasks.A;
    });
    return out;
  }

  function expectNulls(t) {
    expect(t.status).toBe('success');
    expect(t.started_at).toBeNull();
    expect(t.completed_at).toBeNull();
  }

  it('(a) ledger module fails to load', () => {
    expectNulls(runWith(() => { throw new Error('Cannot find module'); }));
  });

  it('(b) taskTimes is not a function', () => {
    expectNulls(runWith(() => ({ taskTimes: 'nope' })));
  });

  it('(b2) ledger module exports nothing usable', () => {
    expectNulls(runWith(() => null));
  });

  it('(c) taskTimes throws', () => {
    const taskTimes = jest.fn(() => { throw new Error('boom'); });
    expectNulls(runWith(() => ({ taskTimes })));
    expect(taskTimes).toHaveBeenCalledTimes(1);
  });

  it('passes the task id and dispatched_at to taskTimes and uses its values', () => {
    const taskTimes = jest.fn(() => ({ started_at: 'S', completed_at: 'C' }));
    const t = runWith(() => ({ taskTimes }));
    expect(taskTimes).toHaveBeenCalledWith(tmpDir, 'A', { since: t.dispatched_at });
    expect(t.started_at).toBe('S');
    expect(t.completed_at).toBe('C');
  });
});

describe('checkpoint() quality_gate', () => {
  const KEYS = ['phase', 'commit', 'review', 'coverage', 'timestamp'];

  it('stores quality_gate after coverage when a non-blank string is given', () => {
    const state = { checkpoints: [] };
    checkpoint(state, 1, { commit: 'abc', coverage: { unit: 80, integration: 60 }, qualityGate: 'Quality gate result: PASS' });
    expect(state.checkpoints[0].quality_gate).toBe('Quality gate result: PASS');
    expect(Object.keys(state.checkpoints[0])).toEqual(['phase', 'commit', 'review', 'coverage', 'quality_gate', 'timestamp']);
  });

  it.each([[undefined], [''], ['   '], [null], [42]])('omits quality_gate when qualityGate is %p', (qualityGate) => {
    const state = { checkpoints: [] };
    checkpoint(state, 1, { commit: 'abc', qualityGate });
    expect(Object.keys(state.checkpoints[0])).toEqual(KEYS);
  });
});
