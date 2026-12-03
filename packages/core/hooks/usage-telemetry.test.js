'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { expectSameForm } = require('../../../test/helpers/sunstone-form');

const REPO = path.resolve(__dirname, '..', '..', '..');
const HOOK = path.join(__dirname, 'usage-telemetry.js');
const REF_DIR = path.join(REPO, 'test', 'fixtures', 'sunstone', 'reference', 'telemetry');
const REF_RECORD = path.join(REF_DIR, 'record.js');
const SAMPLE = path.join(REPO, 'test', 'fixtures', 'sunstone', 'conformance-samples', 'usage.jsonl');
const USAGE = path.join('.ensemble', 'telemetry', 'usage.jsonl');

const tmps = [];
function tmpProject(settings) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-tel-'));
  tmps.push(dir);
  if (settings !== undefined) {
    fs.mkdirSync(path.join(dir, '.claude'));
    fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify(settings));
  }
  return dir;
}
afterAll(() => tmps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function run(script, dir, stdin, env = {}) {
  const e = { ...process.env, ...env };
  delete e.CLAUDE_PROJECT_DIR;
  delete e.ENSEMBLE_TELEMETRY;
  Object.assign(e, env);
  return spawnSync('node', [script], { cwd: dir, input: stdin, encoding: 'utf8', env: e });
}
const payloadFor = {
  skill: (cwd) => ({ hook_event_name: 'PostToolUse', session_id: 'sess-1', cwd, tool_name: 'Skill', tool_input: { skill: 'jest' } }),
  agent: (cwd) => ({ hook_event_name: 'PostToolUse', session_id: 'sess-1', cwd, tool_name: 'Agent', tool_input: { subagent_type: 'backend-developer' } }),
  command: (cwd) => ({ hook_event_name: 'UserPromptSubmit', session_id: 'sess-1', cwd, prompt: '/ensemble:create-prd' }),
};
const lines = (dir) => fs.readFileSync(path.join(dir, USAGE), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

describe('usage-telemetry.js', () => {
  test.each(['skill', 'agent', 'command'])('%s line equals the vendored Sunstone record.js line', (kind) => {
    const a = tmpProject();
    const b = tmpProject();
    const mine = run(HOOK, a, JSON.stringify(payloadFor[kind](a)), { ENSEMBLE_TELEMETRY: '1' });
    const ref = run(REF_RECORD, b, JSON.stringify(payloadFor[kind](b)), { ENSEMBLE_TELEMETRY: '1' });
    expect(mine.status).toBe(0);
    expect(mine.stdout).toBe('');
    expect(ref.status).toBe(0);
    const [x] = lines(a);
    const [y] = lines(b);
    expect(lines(a)).toHaveLength(1);
    expect({ ...x, ts: 'T' }).toEqual({ ...y, ts: 'T' });
    expect(Object.keys(x)).toEqual(Object.keys(y));
  });

  test('file passes expectSameForm against the conformance sample', () => {
    const dir = tmpProject();
    for (const k of ['command', 'skill', 'agent']) run(HOOK, dir, JSON.stringify(payloadFor[k](dir)), { ENSEMBLE_TELEMETRY: '1' });
    expect(() => expectSameForm(fs.readFileSync(path.join(dir, USAGE), 'utf8'), fs.readFileSync(SAMPLE, 'utf8'))).not.toThrow();
  });

  test('session id is cut to 100 chars; missing or non-string gives ""', () => {
    const dir = tmpProject();
    const base = payloadFor.skill(dir);
    run(HOOK, dir, JSON.stringify({ ...base, session_id: 'x'.repeat(150) }), { ENSEMBLE_TELEMETRY: '1' });
    const { session_id, ...noSid } = base;
    run(HOOK, dir, JSON.stringify(noSid), { ENSEMBLE_TELEMETRY: '1' });
    run(HOOK, dir, JSON.stringify({ ...base, session_id: 42 }), { ENSEMBLE_TELEMETRY: '1' });
    expect(lines(dir).map((l) => l.session_id)).toEqual(['x'.repeat(100), '', '']);
  });

  test.each([
    ['bad name', (d) => JSON.stringify({ ...payloadFor.skill(d), tool_input: { skill: '../etc' } })],
    ['non-matching tool', (d) => JSON.stringify({ ...payloadFor.skill(d), tool_name: 'Bash' })],
    ['bad command word', (d) => JSON.stringify({ ...payloadFor.command(d), prompt: '/../x' })],
    ['malformed stdin', () => '{not json'],
    ['empty stdin', () => ''],
  ])('%s writes nothing, silent, exit 0', (_n, make) => {
    const dir = tmpProject();
    const r = run(HOOK, dir, make(dir), { ENSEMBLE_TELEMETRY: '1' });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    expect(fs.existsSync(path.join(dir, USAGE))).toBe(false);
  });

  describe('switches', () => {
    test('setting true alone turns it on', () => {
      const dir = tmpProject({ ensemble: { sunstoneMetrics: true } });
      run(HOOK, dir, JSON.stringify(payloadFor.skill(dir)));
      expect(lines(dir)).toHaveLength(1);
    });
    test('ENSEMBLE_TELEMETRY=1 alone turns it on', () => {
      const dir = tmpProject();
      run(HOOK, dir, JSON.stringify(payloadFor.skill(dir)), { ENSEMBLE_TELEMETRY: '1' });
      expect(lines(dir)).toHaveLength(1);
    });
    test('enabled file alone turns it on', () => {
      const dir = tmpProject();
      fs.mkdirSync(path.join(dir, '.ensemble', 'telemetry'), { recursive: true });
      fs.writeFileSync(path.join(dir, '.ensemble', 'telemetry', 'enabled'), '');
      run(HOOK, dir, JSON.stringify(payloadFor.skill(dir)));
      expect(lines(dir)).toHaveLength(1);
    });
    test.each([
      ['absent', undefined, {}],
      ['false', { ensemble: { sunstoneMetrics: false } }, {}],
      ['string "true"', { ensemble: { sunstoneMetrics: 'true' } }, {}],
      ['env 0', undefined, { ENSEMBLE_TELEMETRY: '0' }],
      ['env true', undefined, { ENSEMBLE_TELEMETRY: 'true' }],
    ])('off: %s writes nothing and creates no .ensemble', (_n, settings, env) => {
      const dir = tmpProject(settings);
      const r = run(HOOK, dir, JSON.stringify(payloadFor.skill(dir)), env);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('');
      expect(fs.existsSync(path.join(dir, '.ensemble'))).toBe(false);
    });
  });

  test('vendored Sunstone references match their pinned SHA-256', () => {
    expect(sha(REF_RECORD)).toBe('cd057d9c210ce3647de5f4e8a4c7b9bfd7051756687c9370c784d5f999771fc2');
    expect(sha(path.join(REF_DIR, 'ensemble-stats.js'))).toBe('4c4c5df5191d792e655b5a381f9629d103e07f9e1b233059c744b2c1329709a7');
  });

  describe('generated registration and vendored copy', () => {
    test('settings.json registers it on PostToolUse Skill|Task|Agent', () => {
      const s = JSON.parse(fs.readFileSync(path.join(REPO, '.claude', 'settings.json'), 'utf8'));
      const group = s.hooks.PostToolUse.find((g) => g.matcher === 'Skill|Task|Agent');
      expect(group.hooks[0].command).toContain('.claude/hooks/usage-telemetry.js');
    });
    test('.claude copy is byte-identical to the package copy', () => {
      expect(fs.readFileSync(path.join(REPO, '.claude', 'hooks', 'usage-telemetry.js'))).toEqual(fs.readFileSync(HOOK));
    });
    test('runs as the generated command does, and fails soft without the lib', () => {
      const dir = tmpProject();
      fs.mkdirSync(path.join(dir, '.claude', 'hooks'), { recursive: true });
      fs.mkdirSync(path.join(dir, '.claude', 'lib'));
      fs.copyFileSync(HOOK, path.join(dir, '.claude', 'hooks', 'usage-telemetry.js'));
      fs.chmodSync(path.join(dir, '.claude', 'hooks', 'usage-telemetry.js'), 0o755);
      const lib = path.join(dir, '.claude', 'lib', 'sunstone-mode.js');
      fs.copyFileSync(path.join(REPO, 'packages', 'core', 'lib', 'sunstone-mode.js'), lib);
      const go = () => spawnSync('bash', ['-c', `cd ${dir} && .claude/hooks/usage-telemetry.js`], {
        input: JSON.stringify(payloadFor.skill(dir)), encoding: 'utf8',
        env: { ...process.env, ENSEMBLE_TELEMETRY: '1', CLAUDE_PROJECT_DIR: '' },
      });
      expect(go().status).toBe(0);
      expect(lines(dir)).toHaveLength(1);
      fs.rmSync(path.join(dir, '.ensemble'), { recursive: true });
      fs.rmSync(lib);
      const r = go();
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('');
      expect(fs.existsSync(path.join(dir, USAGE))).toBe(false);
    });
  });
});
