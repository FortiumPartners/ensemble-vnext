'use strict';
// Pins the vendored Sunstone run-trace reference (packages/development/lib at commit c9a147fe)
// by SHA-256 and proves it loads and reproduces Sunstone's captured summary output. Every
// comparison loads the reference through loadPinnedRunTrace, which throws when any vendored
// file differs from its pin, so an altered copy is never compared against.
const fs = require('fs');
const path = require('path');
const { REF, PINNED, sha256: sha, pinMismatches, loadPinnedRunTrace } = require('../../../test/helpers/sunstone-run-trace-reference');

const SAMPLES = path.resolve(__dirname, '../../../test/fixtures/sunstone/conformance-samples');

describe('vendored Sunstone run-trace reference', () => {
  test.each(Object.entries(PINNED))('%s matches the Sunstone commit byte for byte', (rel, hash) => {
    expect(sha(path.join(REF, rel))).toBe(hash);
  });

  test('a copy altered by one byte is refused before any comparison', () => {
    const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rts-pin-'));
    try {
      for (const rel of Object.keys(PINNED)) {
        fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
        fs.writeFileSync(path.join(dir, rel), fs.readFileSync(path.join(REF, rel)));
      }
      expect(pinMismatches(dir)).toEqual([]);
      fs.appendFileSync(path.join(dir, 'run-trace.js'), '\n');
      expect(pinMismatches(dir)).toHaveLength(1);
      expect(() => loadPinnedRunTrace(dir)).toThrow(/^refusing to compare .*\n {2}run-trace\.js: sha256 [0-9a-f]{64}, pinned 48668120/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test('summarize over trace-run-sample-1.jsonl reproduces the captured ---JSON block', () => {
    const rt = loadPinnedRunTrace();
    const out = fs.readFileSync(path.join(SAMPLES, 'trace-summary-outputs.txt'), 'utf8');
    const m = out.match(/---JSON\n([^\n]*)\n/);
    expect(m).not.toBeNull();
    const expected = JSON.parse(m[1]);
    const file = path.join(SAMPLES, 'trace-run-sample-1.jsonl');
    const trace = rt.readTrace(file);
    const summary = rt.summarize(trace);
    // The capture's CLI adds the file path and the read warnings; it also recorded the absolute path it was run from; substitute ours.
    const actual = JSON.parse(JSON.stringify({ ...summary, path: file, warnings: trace.warnings }));
    expect(actual).toEqual({ ...expected, path: file });
  });
});

// ---------------------------------------------------------------------------------------------
// Differential test: run-trace-summary.js against the vendored Sunstone module.
// ---------------------------------------------------------------------------------------------
const os = require('os');
const { spawnSync } = require('child_process');

const SCRIPT = path.resolve(__dirname, 'run-trace-summary.js');
const sunstone = () => loadPinnedRunTrace();

// The recipe of Sunstone's `toolchain-cli trace summarize`, run with the vendored module.
function sunstoneRecipe(root, runId, mode) {
  const rt = sunstone();
  const fs2 = fs;
  const out = { stdout: '', stderr: '', status: 0 };
  const fail = (reason) => {
    if (mode !== 'text') out.stdout += JSON.stringify({ trace: 'unavailable', reason }) + '\n';
    else out.stderr += `trace: unavailable (${reason})\n`;
    out.status = mode === 'brief' ? 0 : 1;
    return out;
  };
  const file = rt.tracePath(root, runId);
  let read;
  try {
    read = rt.readTrace(file);
  } catch (error) {
    let why = 'no span was recorded';
    try {
      fs2.accessSync(path.dirname(file), fs2.constants.W_OK);
    } catch (accessError) {
      why = `the trace dir is not writable (${accessError.code || accessError.message})`;
    }
    return fail(`cannot read ${file} (ENOENT): ${why}`);
  }
  const summary = rt.summarize(read, { path: file });
  summary.warnings = read.warnings;
  if (mode === 'brief') out.stdout = JSON.stringify(rt.briefSummary(summary, { path: file })) + '\n';
  else if (mode === 'json') out.stdout = JSON.stringify(summary) + '\n';
  else out.stdout = rt.formatSummary(summary) + '\n';
  return out;
}

function ours(root, runId, mode) {
  const args = ['--run-id', runId, '--project-root', root];
  if (mode === 'json') args.push('--json');
  if (mode === 'brief') args.push('--brief');
  const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  return { stdout: r.stdout, stderr: r.stderr, status: r.status };
}

const T0 = Date.parse('2026-12-02T10:00:00.000Z');
const iso = (ms) => new Date(T0 + ms).toISOString();
const start = (id, parent, name, kind, at, mono = T0 + at) =>
  JSON.stringify({ type: 'span_start', run_id: 'r1', span_id: id, parent_id: parent, name, kind, start_ts: iso(at), mono_ms: mono, attrs: { agent: 'a' }, pid: 1 });
const end = (id, at, status = 'ok', mono = T0 + at) =>
  JSON.stringify({ type: 'span_end', run_id: 'r1', span_id: id, end_ts: iso(at), mono_ms: mono, status, attrs: {} });

const TRICKY = [
  start('root', null, 'implement-trd', 'phase', 0),
  start('p1', 'root', 'phase', 'phase', 100),
  start('round1', 'p1', 'round', 'phase', 150),
  start('sub1', 'round1', 'subagent', 'agent', 200),
  end('sub1', 900),
  start('sub2', 'round1', 'subagent', 'agent', 250),
  end('sub2', 700),
  end('round1', 950),
  start('w', 'p1', 'human-wait.ask-user-question', 'human-wait', 960),
  end('w', 1500),
  end('p1', 1600),
  '{"type":"span_start","run_id":"r1","span_id":"partial',
  'not json at all',
  JSON.stringify({ type: 'span_end', run_id: 'r1', span_id: 'ghost', end_ts: iso(5), mono_ms: 1 }),
  start('orph', 'nowhere', 'task', 'phase', 1700),
  end('orph', 1900),
  start('skew', 'root', 'gate', 'gate', 2000),
  end('skew', 2100, 'ok', T0 + 2000 + 90000),
  start('open', 'root', 'task', 'phase', 2200),
  end('root', 2300, 'error'),
  ''
].join('\n');

describe('run-trace-summary.js differential against the vendored Sunstone module', () => {
  let tmp;
  const put = (runId, text) => {
    const dir = path.join(tmp, '.ensemble', 'state', 'toolchain');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `trace-${runId}.jsonl`), text);
  };
  beforeAll(() => {
    // Refuse to compare at all when the vendored reference differs from its pin: this throws,
    // and every test in this block then fails without running a comparison.
    loadPinnedRunTrace();
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rts-'));
    put('sample', fs.readFileSync(path.join(SAMPLES, 'trace-run-sample-1.jsonl'), 'utf8'));
    put('tricky', TRICKY);
  });
  afterAll(() => tmp && fs.rmSync(tmp, { recursive: true, force: true }));

  const SUMMARY_KEYS = [
    'run_id', 'path', 'wall_start', 'wall_end', 'wall_ms', 'phases', 'unaccounted_ms', 'unaccounted_pct',
    'largest_gaps', 'human_wait_ms', 'machine_ms', 'span_count', 'unfinished', 'orphan_spans',
    'clock_anomalies', 'inclusive', 'critical_path', 'top_spans', 'slowest_subagent_per_round', 'warnings'
  ];

  describe.each(['sample', 'tricky'])('trace %s', (runId) => {
    test.each(['json', 'brief', 'text'])('%s stdout equals Sunstone byte for byte, exit 0', (mode) => {
      const a = ours(tmp, runId, mode);
      const b = sunstoneRecipe(tmp, runId, mode);
      expect(a.stdout).toBe(b.stdout);
      expect(a.stderr).toBe('');
      expect(a.status).toBe(0);
    });

    test('JSON has exactly Sunstone keys in Sunstone order and no health key', () => {
      const parsed = JSON.parse(ours(tmp, runId, 'json').stdout);
      expect(Object.keys(parsed)).toEqual(SUMMARY_KEYS);
      expect(parsed).not.toHaveProperty('health');
    });
  });

  test('the tricky trace exercises the shapes it names', () => {
    const s = JSON.parse(ours(tmp, 'tricky', 'json').stdout);
    expect(s.warnings.length).toBeGreaterThanOrEqual(3);
    expect(s.orphan_spans).toBe(1);
    expect(s.unfinished).toBeGreaterThanOrEqual(1);
    expect(s.clock_anomalies).toBeGreaterThanOrEqual(1);
    expect(s.slowest_subagent_per_round).toHaveLength(1);
  });

  test('summary function key order is pinned (rename, reorder or add fails)', () => {
    const rts = require('./run-trace-summary');
    const s = rts.summarize(rts.readTrace(path.join(SAMPLES, 'trace-run-sample-1.jsonl')), { path: 'p' });
    expect(Object.keys(s)).toEqual(SUMMARY_KEYS.filter((k) => k !== 'warnings'));
    expect(Object.keys(rts.briefSummary(s))).toEqual(['path', 'wall_ms', 'phases', 'unaccounted_ms', 'human_wait_ms', 'machine_ms', 'unfinished']);
  });

  describe('missing trace', () => {
    test.each([
      ['present trace directory', () => tmp, 'no span was recorded'],
      ['absent trace directory', () => path.join(tmp, 'nowhere'), 'the trace dir is not writable (ENOENT)']
    ])('%s', (_n, rootFn, why) => {
      const root = rootFn();
      for (const mode of ['json', 'brief', 'text']) {
        const a = ours(root, 'absent', mode);
        const b = sunstoneRecipe(root, 'absent', mode);
        expect(a.stdout).toBe(b.stdout);
        expect(a.stderr).toBe(b.stderr);
        expect(a.status).toBe(b.status);
        expect(a.status).toBe(mode === 'brief' ? 0 : 1);
        expect(a.stdout + a.stderr).toContain(`(ENOENT): ${why}`);
      }
    });
  });

  test('required run id, invalid run id and bad flags fail as Sunstone does', () => {
    const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
    const missing = run(['--json']);
    expect(missing.stdout).toBe('{"trace":"unavailable","reason":"--run-id is required"}\n');
    expect(missing.status).toBe(1);
    const bad = run(['--run-id', '../x']);
    expect(bad.stderr).toMatch(/^trace: unavailable \(runId "\.\.\/x" is invalid: run ids must start/);
    expect(bad.status).toBe(1);
    const noValue = run(['--run-id', '--json']);
    expect(noValue.stdout).toBe('{"trace":"unavailable","reason":"--run-id requires a value (got \\"--json\\")"}\n');
    expect(noValue.status).toBe(1);
  });

  test('default project root is the working directory', () => {
    const r = spawnSync(process.execPath, [SCRIPT, '--run-id', 'sample', '--brief'], { encoding: 'utf8', cwd: tmp });
    expect(r.stdout).toBe(sunstoneRecipe(fs.realpathSync(tmp), 'sample', 'brief').stdout);
  });
});
