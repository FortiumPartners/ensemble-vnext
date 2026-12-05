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

  describe('extract branches: outcome equals the vendored record.js for the same payload', () => {
    const post = (tool_name, tool_input) => (cwd) => ({ hook_event_name: 'PostToolUse', session_id: 'sess-1', cwd, tool_name, tool_input });
    const prompt = (text) => (cwd) => ({ hook_event_name: 'UserPromptSubmit', session_id: 'sess-1', cwd, prompt: text });
    const long = 'a'.repeat(101);
    const cases = [
      ['Task with subagent_type records an agent', post('Task', { subagent_type: 'backend-implementer' }), { kind: 'agent', name: 'backend-implementer' }],
      ['Skill with only tool_input.name records a skill', post('Skill', { name: 'pytest' }), { kind: 'skill', name: 'pytest' }],
      ['Skill with both skill and name: skill wins', post('Skill', { skill: 'jest', name: 'pytest' }), { kind: 'skill', name: 'jest' }],
      ['Skill with invalid skill falls back to a valid name', post('Skill', { skill: '../x', name: 'pytest' }), { kind: 'skill', name: 'pytest' }],
      ['Skill with neither skill nor name writes nothing', post('Skill', {}), null],
      ['Skill with invalid skill and invalid name writes nothing', post('Skill', { skill: '../x', name: '-bad' }), null],
      ['Skill with non-string skill and name writes nothing', post('Skill', { skill: 5, name: ['x'] }), null],
      ['Skill name of 101 chars writes nothing', post('Skill', { skill: long }), null],
      ['Skill name of 100 chars is kept', post('Skill', { skill: 'a'.repeat(100) }), { kind: 'skill', name: 'a'.repeat(100) }],
      ['Task with invalid subagent_type writes nothing', post('Task', { subagent_type: 'bad name!' }), null],
      ['Agent with invalid subagent_type writes nothing', post('Agent', { subagent_type: '../x' }), null],
      ['Task with no subagent_type writes nothing', post('Task', { description: 'x' }), null],
      ['Agent with non-string subagent_type writes nothing', post('Agent', { subagent_type: 7 }), null],
      ['Task ignores a skill-style name field', post('Task', { name: 'pytest' }), null],
      ['Skill with null tool_input writes nothing', post('Skill', null), null],
      ['Task with string tool_input writes nothing', post('Task', 'backend'), null],
      ['Skill with missing tool_input writes nothing', (cwd) => ({ hook_event_name: 'PostToolUse', cwd, tool_name: 'Skill' }), null],
      ['unknown hook_event_name writes nothing', (cwd) => ({ hook_event_name: 'Stop', cwd, tool_name: 'Skill', tool_input: { skill: 'jest' } }), null],
      ['missing hook_event_name writes nothing', (cwd) => ({ cwd, tool_name: 'Skill', tool_input: { skill: 'jest' } }), null],
      ['command with leading whitespace records a command', prompt('   /plan do it'), { kind: 'command', name: 'plan' }],
      ['command keeps only the first word', prompt('/ensemble:create-prd some text'), { kind: 'command', name: 'ensemble:create-prd' }],
      ['prompt without a leading slash writes nothing', prompt('please /plan'), null],
      ['non-string prompt writes nothing', (cwd) => ({ hook_event_name: 'UserPromptSubmit', cwd, prompt: 12 }), null],
      ['missing prompt writes nothing', (cwd) => ({ hook_event_name: 'UserPromptSubmit', cwd }), null],
      ['bare slash writes nothing', prompt('/'), null],
    ];
    test.each(cases)('%s', (_n, make, expected) => {
      const a = tmpProject();
      const b = tmpProject();
      const mine = run(HOOK, a, JSON.stringify(make(a)), { ENSEMBLE_TELEMETRY: '1' });
      const ref = run(REF_RECORD, b, JSON.stringify(make(b)), { ENSEMBLE_TELEMETRY: '1' });
      expect(mine.status).toBe(0);
      expect(mine.stdout).toBe('');
      expect(ref.status).toBe(0);
      if (expected === null) {
        expect(fs.existsSync(path.join(a, USAGE))).toBe(false);
        expect(fs.existsSync(path.join(b, USAGE))).toBe(false);
        return;
      }
      expect(lines(a)).toHaveLength(1);
      const [x] = lines(a);
      const [y] = lines(b);
      expect({ ...x, ts: 'T' }).toEqual({ ...y, ts: 'T' });
      expect({ ...x, ts: 'T' }).toEqual({ ts: 'T', session_id: make(a).session_id || '', ...expected });
      expect(Object.keys(x)).toEqual(['ts', 'session_id', 'kind', 'name']);
    });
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

  describe('telemetry folder .gitignore', () => {
    const IGNORE = path.join('.ensemble', 'telemetry', '.gitignore');
    const go = (dir) => run(HOOK, dir, JSON.stringify(payloadFor.skill(dir)), { ENSEMBLE_TELEMETRY: '1' });

    test('the first recorded line creates .gitignore = "*\\n" beside usage.jsonl', () => {
      const dir = tmpProject();
      go(dir);
      expect(fs.readFileSync(path.join(dir, IGNORE), 'utf8')).toBe('*\n');
      expect(fs.existsSync(path.join(dir, USAGE))).toBe(true);
    });
    test('a folder already holding usage.jsonl but no ignore file gains one on the next line', () => {
      const dir = tmpProject();
      fs.mkdirSync(path.join(dir, '.ensemble', 'telemetry'), { recursive: true });
      fs.writeFileSync(path.join(dir, USAGE), '{}\n');
      go(dir);
      expect(fs.readFileSync(path.join(dir, IGNORE), 'utf8')).toBe('*\n');
    });
    test('guard: an existing .gitignore is left unchanged', () => {
      const dir = tmpProject();
      fs.mkdirSync(path.join(dir, '.ensemble', 'telemetry'), { recursive: true });
      fs.writeFileSync(path.join(dir, IGNORE), 'custom\n');
      go(dir);
      expect(fs.readFileSync(path.join(dir, IGNORE), 'utf8')).toBe('custom\n');
      expect(lines(dir)).toHaveLength(1);
    });
    test('guard: a symlinked .ensemble/telemetry writes nothing in the target, silent, exit 0', () => {
      const dir = tmpProject();
      const target = tmpProject();
      fs.mkdirSync(path.join(dir, '.ensemble'));
      fs.symlinkSync(target, path.join(dir, '.ensemble', 'telemetry'));
      const r = go(dir);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('');
      expect(fs.readdirSync(target)).toEqual([]);
    });
    test('guard: a symlinked .ensemble writes nothing in the target, silent, exit 0', () => {
      const dir = tmpProject();
      const target = tmpProject();
      const before = fs.readdirSync(target);
      fs.symlinkSync(target, path.join(dir, '.ensemble'));
      const r = go(dir);
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('');
      expect(fs.readdirSync(target)).toEqual(before);
    });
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
