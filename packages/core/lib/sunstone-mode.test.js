'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const M = require('./sunstone-mode');
const REPO = path.resolve(__dirname, '..', '..', '..');

const roots = [];
function mkRoot(setting) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sunstone-mode-'));
  roots.push(root);
  if (setting !== undefined) {
    fs.mkdirSync(path.join(root, '.claude'));
    const eco = setting === '__absent__' ? {} : { sunstoneMetrics: setting };
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ ensemble: eco }));
  }
  return root;
}
afterAll(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));

const mode = (p) => fs.statSync(p).mode & 0o777;

describe('template settings', () => {
  test.each([
    'packages/core/templates/claude-directory/settings.json',
    'packages/full/.claude/settings.json',
  ])('%s has sunstoneMetrics false', (f) => {
    const s = JSON.parse(fs.readFileSync(path.join(REPO, f), 'utf8'));
    expect(s.ensemble.sunstoneMetrics).toBe(false);
  });

  test.each([
    'packages/core/templates/claude-directory/settings.json',
    'packages/full/.claude/settings.json',
  ])('%s has beads false', (f) => {
    const s = JSON.parse(fs.readFileSync(path.join(REPO, f), 'utf8'));
    expect(s.ensemble.beads).toBe(false);
  });
});

describe('reader', () => {
  test('true reads on', () => expect(M.sunstoneEnabled(mkRoot(true))).toBe(true));
  test.each([['absent', '__absent__'], ['false', false], ['"true"', 'true'], ['1', 1]])(
    '%s reads off', (_n, v) => expect(M.sunstoneEnabled(mkRoot(v))).toBe(false));
  test('missing file reads off', () => expect(M.sunstoneEnabled(mkRoot())).toBe(false));
  test('malformed JSON reads off', () => {
    const root = mkRoot();
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), '{nope');
    expect(M.sunstoneEnabled(root)).toBe(false);
    expect(M.readSunstoneSetting(path.join(root, '.claude', 'settings.json'))).toBeUndefined();
  });
  test('readSunstoneSetting returns the raw value', () => {
    const root = mkRoot('true');
    expect(M.readSunstoneSetting(path.join(root, '.claude', 'settings.json'))).toBe('true');
  });
});

describe('resolveHookProjectRoot', () => {
  const cwd = '/c';
  test('env first', () =>
    expect(M.resolveHookProjectRoot({ env: { CLAUDE_PROJECT_DIR: '/e' }, payload: { cwd: '/p' }, cwd })).toBe('/e'));
  test('payload next, skipping empty env', () =>
    expect(M.resolveHookProjectRoot({ env: { CLAUDE_PROJECT_DIR: '' }, payload: { cwd: '/p' }, cwd })).toBe('/p'));
  test('cwd last, skipping empty payload', () =>
    expect(M.resolveHookProjectRoot({ env: {}, payload: { cwd: '' }, cwd })).toBe('/c'));
  test('process.cwd() when nothing else is given', () => {
    expect(M.resolveHookProjectRoot({ env: {}, payload: {} })).toBe(process.cwd());
    expect(M.resolveHookProjectRoot({ env: null, payload: null })).toBe(process.cwd());
  });
  test('resolves relative values', () =>
    expect(M.resolveHookProjectRoot({ env: {}, payload: {}, cwd: 'rel' })).toBe(path.resolve('rel')));
});

describe('off: nothing is written', () => {
  const calls = {
    appendLine: (r, o) => M.appendLine(r, '.ensemble/t/x.jsonl', 'a', o),
    writeText: (r, o) => M.writeText(r, '.ensemble/t/x.txt', 'a', o),
    writeAtomic: (r, o) => M.writeAtomic(r, '.ensemble/t/x.json', 'a', 0o600, o),
    mkdirp: (r, o) => M.mkdirp(r, '.ensemble/t', 0o700, o),
    writeOnce: (r, o) => M.writeOnce(r, '.ensemble/t/x.txt', 'a', o),
    ensureStateDir: (r, o) => M.ensureStateDir(r, '.ensemble/state', o),
    ensureLifecycleStateDir: (r, o) => M.ensureLifecycleStateDir(r, o),
  };
  for (const [name, fn] of Object.entries(calls)) {
    test.each([['absent', '__absent__'], ['false', false], ['no file', undefined]])(
      `${name} with setting %s`, (_n, v) => {
        const root = mkRoot(v);
        const r = fn(root);
        expect(r).toEqual({ written: false, reason: 'sunstoneMetrics is off' });
        expect(fs.existsSync(path.join(root, '.ensemble'))).toBe(false);
      });
    test(`${name} writes with allow: true while setting off`, () => {
      const root = mkRoot(false);
      const r = fn(root, { allow: true });
      expect(r.written).toBe(true);
      expect(fs.existsSync(path.join(root, '.ensemble'))).toBe(true);
    });
  }
  test('a non-boolean allow ("0", "false", 1) refuses', () => {
    for (const allow of ['0', 'false', 1]) {
      const root = mkRoot(false);
      expect(M.appendLine(root, '.ensemble/x', 'a', { allow }).written).toBe(false);
      expect(fs.existsSync(path.join(root, '.ensemble'))).toBe(false);
    }
  });
  test('allow: false refuses even when setting is on', () => {
    const root = mkRoot(true);
    expect(M.appendLine(root, '.ensemble/x', 'a', { allow: false }).written).toBe(false);
    expect(fs.existsSync(path.join(root, '.ensemble'))).toBe(false);
  });
});

describe('on', () => {
  test('state .gitignore is "*\\n" and not overwritten', () => {
    const root = mkRoot(true);
    const gi = path.join(root, '.ensemble', 'state', '.gitignore');
    expect(M.ensureStateDir(root, '.ensemble/state/sub').written).toBe(true);
    expect(fs.readFileSync(gi, 'utf8')).toBe('*\n');
    fs.writeFileSync(gi, 'custom\n');
    expect(M.ensureStateDir(root, '.ensemble/state/sub').written).toBe(true);
    expect(fs.readFileSync(gi, 'utf8')).toBe('custom\n');
  });
  test('lifecycle-state .gitignore is "*\\n" and is overwritten', () => {
    const root = mkRoot(true);
    const gi = path.join(root, '.ensemble', 'lifecycle-state', '.gitignore');
    expect(M.ensureLifecycleStateDir(root).written).toBe(true);
    fs.writeFileSync(gi, 'custom\n');
    M.ensureLifecycleStateDir(root);
    expect(fs.readFileSync(gi, 'utf8')).toBe('*\n');
  });
  test('writeAtomic modes, content and no temp left', () => {
    const old = process.umask(0o022);
    try {
      const root = mkRoot(true);
      const r = M.writeAtomic(root, '.ensemble/review/run.json', '{"a":1}', 0o600);
      expect(r.written).toBe(true);
      expect(r.path).toBe(path.join(root, '.ensemble', 'review', 'run.json'));
      expect(mode(r.path)).toBe(0o600);
      expect(mode(path.join(root, '.ensemble', 'review'))).toBe(0o700);
      expect(fs.readFileSync(r.path, 'utf8')).toBe('{"a":1}');
      expect(fs.readdirSync(path.join(root, '.ensemble', 'review'))).toEqual(['run.json']);
    } finally { process.umask(old); }
  });
  test('mkdirp creates 0700 dirs', () => {
    const old = process.umask(0o022);
    try {
      const root = mkRoot(true);
      expect(M.mkdirp(root, '.ensemble/a/b', 0o700).written).toBe(true);
      expect(mode(path.join(root, '.ensemble', 'a', 'b'))).toBe(0o700);
    } finally { process.umask(old); }
  });
  test('writeAtomic leaves no temp when rename fails', () => {
    const root = mkRoot(true);
    fs.mkdirSync(path.join(root, '.ensemble', 'd', 'target'), { recursive: true });
    expect(() => M.writeAtomic(root, '.ensemble/d/target', 'x', 0o600)).toThrow();
    expect(fs.readdirSync(path.join(root, '.ensemble', 'd'))).toEqual(['target']);
  });
  test('appendLine twice gives two lines', () => {
    const root = mkRoot(true);
    M.appendLine(root, '.ensemble/telemetry/a.jsonl', '{"n":1}');
    M.appendLine(root, '.ensemble/telemetry/a.jsonl', '{"n":2}');
    expect(fs.readFileSync(path.join(root, '.ensemble/telemetry/a.jsonl'), 'utf8')).toBe('{"n":1}\n{"n":2}\n');
  });
  test('writeText adds no newline', () => {
    const root = mkRoot(true);
    M.writeText(root, '.ensemble/lifecycle-state/p.json', 'abc');
    expect(fs.readFileSync(path.join(root, '.ensemble/lifecycle-state/p.json'), 'utf8')).toBe('abc');
  });
});

describe('writeOnce', () => {
  test('creates the file once (0600 by default, directories 0700) and leaves an existing one alone', () => {
    const root = mkRoot(true);
    const file = path.join(root, '.ensemble', 'pr-review', '.gitignore');
    const first = M.writeOnce(root, '.ensemble/pr-review/.gitignore', '*\n');
    expect(first).toEqual({ written: true, path: file });
    expect(fs.readFileSync(file, 'utf8')).toBe('*\n');
    expect(mode(file)).toBe(0o600);
    expect(mode(path.dirname(file))).toBe(0o700);
    fs.writeFileSync(file, 'custom\n');
    expect(M.writeOnce(root, '.ensemble/pr-review/.gitignore', '*\n')).toEqual({ written: false, reason: 'exists' });
    expect(fs.readFileSync(file, 'utf8')).toBe('custom\n');
  });
  test('opts.mode sets the file mode', () => {
    const root = mkRoot(true);
    M.writeOnce(root, '.ensemble/pr-review/x', 'a', { mode: 0o640 });
    expect(mode(path.join(root, '.ensemble', 'pr-review', 'x'))).toBe(0o640);
  });
  test('refuses a path outside .ensemble/, a symlinked directory and a symlinked file', () => {
    const root = mkRoot(true);
    expect(M.writeOnce(root, 'x.txt', 'a').reason).toMatch(/outside/);
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'sunstone-elsewhere-'));
    roots.push(elsewhere);
    fs.mkdirSync(path.join(root, '.ensemble'));
    fs.symlinkSync(elsewhere, path.join(root, '.ensemble', 'pr-review'));
    expect(M.writeOnce(root, '.ensemble/pr-review/.gitignore', '*\n').reason).toMatch(/symlink/);
    expect(fs.readdirSync(elsewhere)).toEqual([]);
    fs.rmSync(path.join(root, '.ensemble', 'pr-review'));
    fs.mkdirSync(path.join(root, '.ensemble', 'pr-review'));
    fs.symlinkSync(path.join(elsewhere, 'target'), path.join(root, '.ensemble', 'pr-review', '.gitignore'));
    expect(M.writeOnce(root, '.ensemble/pr-review/.gitignore', '*\n').reason).toMatch(/symlink/);
    expect(fs.readdirSync(elsewhere)).toEqual([]);
  });
});

describe('refusals', () => {
  test.each(['x.txt', '../x.txt', '.ensemble/../x.txt', '.ensemble-x/x.txt', '.ensemble', '/etc/x'])(
    'path %s is outside .ensemble/', (p) => {
      const root = mkRoot(true);
      const r = M.writeText(root, p, 'a');
      expect(r.written).toBe(false);
      expect(r.reason).toMatch(/outside/);
      expect(fs.existsSync(path.join(root, 'x.txt'))).toBe(false);
      expect(fs.existsSync(path.join(root, '.ensemble-x'))).toBe(false);
    });
  test('symlinked .ensemble is refused', () => {
    const root = mkRoot(true);
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'sunstone-elsewhere-'));
    roots.push(elsewhere);
    fs.symlinkSync(elsewhere, path.join(root, '.ensemble'));
    for (const r of [M.appendLine(root, '.ensemble/x', 'a'), M.writeAtomic(root, '.ensemble/x', 'a', 0o600),
      M.mkdirp(root, '.ensemble/d', 0o700), M.ensureLifecycleStateDir(root)]) {
      expect(r.written).toBe(false);
      expect(r.reason).toMatch(/symlink/);
    }
    expect(fs.readdirSync(elsewhere)).toEqual([]);
  });
  test('a symlinked lifecycle-state .gitignore is refused, not written through', () => {
    const root = mkRoot(true);
    const outside = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sunstone-elsewhere-')), 'victim');
    roots.push(path.dirname(outside));
    fs.writeFileSync(outside, 'keep\n');
    fs.mkdirSync(path.join(root, '.ensemble', 'lifecycle-state'), { recursive: true });
    fs.symlinkSync(outside, path.join(root, '.ensemble', 'lifecycle-state', '.gitignore'));
    const r = M.ensureLifecycleStateDir(root);
    expect(r.written).toBe(false);
    expect(r.reason).toMatch(/symlink/);
    expect(fs.readFileSync(outside, 'utf8')).toBe('keep\n');
  });
  test('symlinked subdirectory is refused', () => {
    const root = mkRoot(true);
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'sunstone-elsewhere-'));
    roots.push(elsewhere);
    fs.mkdirSync(path.join(root, '.ensemble'));
    fs.symlinkSync(elsewhere, path.join(root, '.ensemble', 'sub'));
    const r = M.writeText(root, '.ensemble/sub/f.txt', 'a');
    expect(r.written).toBe(false);
    expect(r.reason).toMatch(/symlink/);
    expect(M.ensureStateDir(root, '.ensemble/sub/deeper').written).toBe(false);
    expect(fs.readdirSync(elsewhere)).toEqual([]);
  });
});

describe('CLI and packaging', () => {
  const cli = path.join(__dirname, 'sunstone-mode.js');
  const run = (args) => spawnSync('node', [cli, ...args], { encoding: 'utf8' });
  test('prints on', () => {
    const r = run(['enabled', '--root', mkRoot(true)]);
    expect(r.stdout.trim()).toBe('sunstoneMetrics: on');
  });
  test('prints off with a reason', () => {
    const r = run(['enabled', '--root', mkRoot(false)]);
    expect(r.stdout.trim()).toMatch(/^sunstoneMetrics: off \(.+\)$/);
  });
  test('--root with no value is a usage error, not a silent fallback to cwd', () => {
    const r = run(['enabled', '--root']);
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('');
  });
  test('header names Sunstone, Apache-2.0 and the commit', () => {
    const head = fs.readFileSync(cli, 'utf8').split('\n').slice(0, 40).join('\n');
    expect(head).toMatch(/Sunstone Partners/);
    expect(head).toMatch(/Apache License, Version 2\.0/);
    expect(head).toContain('https://www.apache.org/licenses/LICENSE-2.0');
    expect(head).toContain('c9a147fe');
    expect(head).toMatch(/modified/i);
  });
  test('copies are byte-identical to the source', () => {
    const src = fs.readFileSync(cli);
    expect(fs.readFileSync(path.join(REPO, 'packages/full/lib/sunstone-mode.js')).equals(src)).toBe(true);
    expect(fs.readFileSync(path.join(REPO, '.claude/lib/sunstone-mode.js')).equals(src)).toBe(true);
    expect(fs.readlinkSync(path.join(REPO, 'packages/full/lib/sunstone-mode.js'))).toBe('../../core/lib/sunstone-mode.js');
  });
});
