'use strict';
/**
 * Seam test for Sunstone-form command lifecycle delivery (LCE-T001).
 *
 * What is real: notify-complete.sh, the command-log.js entry, lib/sunstone-lifecycle.js, the run
 * log, the trust store (under a temp HOME) and Sunstone's own committed bundle
 * (test/fixtures/sunstone/reference/lifecycle/lifecycle.cjs, vendored unchanged, pinned by SHA-256).
 * What is stubbed: nothing; the handler is a recording `node ./rec.js`. No `script`, no TTY, no
 * model session, no real ~/.ensemble.
 *
 * Run with: npx jest packages/core/hooks/lifecycle.seam.test.js
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { expectSameForm } = require('../../../test/helpers/sunstone-form');
const lc = require('./lib/sunstone-lifecycle');

const REPO = path.resolve(__dirname, '..', '..', '..');
const ENTRY = path.join(__dirname, 'command-log.js');
const NOTIFY = path.join(__dirname, 'notify-complete.sh');
const REF_DIR = path.join(REPO, 'test', 'fixtures', 'sunstone', 'reference', 'lifecycle');
const BUNDLE = path.join(REF_DIR, 'lifecycle.cjs');
const BUNDLE_SHA256 = '6de121314c515fcce684cbd0187d4f271d28966953fcea5fdfd82519b3f911b7';
const SAMPLE = path.join(REPO, 'test', 'fixtures', 'sunstone', 'conformance-samples', 'lifecycle-events.jsonl');
const SESSION_ENDED = 'No completion signal was received before the session ended.';

const tmps = [];
function tmpDir(prefix) {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  tmps.push(d);
  return d;
}
afterAll(() => tmps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

/** A project with the setting on and a recording-handler hooks file selecting ensemble:create-prd. */
function makeProject() {
  const dir = tmpDir('lc-seam-proj-');
  fs.mkdirSync(path.join(dir, '.claude'));
  fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify({ ensemble: { sunstoneMetrics: true } }));
  fs.mkdirSync(path.join(dir, '.ensemble'));
  fs.writeFileSync(
    path.join(dir, '.ensemble', 'hooks.yaml'),
    [
      'version: 1',
      'hooks:',
      '  rec:',
      '    type: shell',
      '    command: node',
      '    args: ["./rec.js"]',
      '    on_error: continue',
      'commands:',
      '  ensemble:create-prd:',
      '    start: [rec]',
      '    end: [rec]',
      '',
    ].join('\n')
  );
  fs.writeFileSync(
    path.join(dir, 'rec.js'),
    [
      "const fs = require('fs'), path = require('path');",
      "let s = '';",
      "process.stdin.setEncoding('utf8');",
      "process.stdin.on('data', (c) => (s += c));",
      "process.stdin.on('end', () => fs.appendFileSync(path.join(process.env.ENSEMBLE_PROJECT_ROOT, 'log.jsonl'), s.replace(/\\n$/, '') + '\\n'));",
      '',
    ].join('\n')
  );
  return dir;
}

function trust(project, home) {
  const loaded = lc.loadHooksConfig(project);
  expect(loaded.status).toBe('valid');
  lc.recordTrust(project, lc.computeHooksDigest(project, loaded.config), { homeDir: home });
}

function cleanEnv(home, extra = {}) {
  const e = { ...process.env, HOME: home, ...extra };
  for (const k of ['CLAUDE_PROJECT_DIR', 'CLAUDE_SESSION_ID', 'NOTIFY_ON_COMPLETE', 'ENSEMBLE_NOTIFY_COMPLETE_DEBUG']) {
    if (!(k in extra)) delete e[k];
  }
  return e;
}

function entry(args, project, home, payload, env = {}) {
  return spawnSync('node', [ENTRY, ...args], {
    cwd: project,
    input: JSON.stringify(payload),
    encoding: 'utf8',
    env: cleanEnv(home, env),
  });
}
const start = (project, home, session, argText, extra = {}) =>
  entry(['start'], project, home, { cwd: project, session_id: session, command: '/create-prd', arguments: argText, ...extra }, {});
const notify = (project, home, session, status, summary) =>
  spawnSync('bash', [NOTIFY, 'create-prd', status, summary], {
    cwd: project,
    encoding: 'utf8',
    env: cleanEnv(home, { CLAUDE_SESSION_ID: session }),
  });
const hook = (project, home, event, session) => entry([], project, home, { hook_event_name: event, session_id: session, cwd: project });
const events = (project) => {
  const f = path.join(project, 'log.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
};

describe('lifecycle seam: notify-complete.sh -> command-log.js -> sunstone-lifecycle.js', () => {
  test('(a) succeeded, cancelled and failed recordings match the Sunstone fixture form and carry the right reasons', () => {
    const home = tmpDir('lc-seam-home-');
    const proj = makeProject();
    trust(proj, home);

    // start + succeeded (COMPLETE, delivered at Stop)
    expect(start(proj, home, 'sess-1', 'checkout redesign password=hunter2').status).toBe(0);
    expect(notify(proj, home, 'sess-1', 'complete', 'all done').status).toBe(0);
    expect(hook(proj, home, 'Stop', 'sess-1').status).toBe(0);

    // start + cancelled (the session ends with the run open)
    expect(start(proj, home, 'sess-3', 'again').status).toBe(0);
    expect(hook(proj, home, 'SessionEnd', 'sess-3').status).toBe(0);

    // start + failed (STUCK, delivered at Stop)
    expect(start(proj, home, 'sess-2', 'x').status).toBe(0);
    expect(notify(proj, home, 'sess-2', 'stuck', 'blocked on a missing decision').status).toBe(0);
    expect(hook(proj, home, 'Stop', 'sess-2').status).toBe(0);

    const text = fs.readFileSync(path.join(proj, 'log.jsonl'), 'utf8');
    expectSameForm(text, fs.readFileSync(SAMPLE, 'utf8'));

    const ends = events(proj).filter((e) => e.event === 'command.end');
    expect(ends).toHaveLength(3);
    const bySession = Object.fromEntries(ends.map((e) => [e.session_id, e]));
    expect(bySession['sess-1'].outcome).toBe('succeeded');
    expect('reason' in bySession['sess-1']).toBe(false);
    expect(bySession['sess-3'].outcome).toBe('cancelled');
    expect(bySession['sess-3'].reason).toBe(SESSION_ENDED);
    expect(bySession['sess-2'].outcome).toBe('failed');
    expect(bySession['sess-2'].reason).toBe('blocked on a missing decision');
    // the credential is redacted in both start and end
    expect(text).not.toContain('hunter2');
  });

  test('(b) a store written by our recordTrust makes the vendored Sunstone bundle deliver', () => {
    const home = tmpDir('lc-seam-home-');
    const proj = makeProject();
    trust(proj, home);
    const r = spawnSync('node', [BUNDLE], {
      cwd: proj,
      input: JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        session_id: 'sess-1',
        cwd: proj,
        prompt: '/ensemble:create-prd build x',
      }),
      encoding: 'utf8',
      env: cleanEnv(home, { CLAUDE_PROJECT_DIR: proj }),
    });
    expect(r.status).toBe(0);
    const got = events(proj);
    expect(got).toHaveLength(1);
    expect(got[0].event).toBe('command.start');
    expect(got[0].command).toBe('ensemble:create-prd');
  });

  test('(c) our start payload equals the bundle start payload once run_id, timestamp and cwd are masked', () => {
    const home = tmpDir('lc-seam-home-');
    const mine = makeProject();
    const ref = makeProject();
    trust(mine, home);
    trust(ref, home);
    expect(start(mine, home, 'sess-1', 'build x password=abc123').status).toBe(0);
    const r = spawnSync('node', [BUNDLE], {
      cwd: ref,
      input: JSON.stringify({
        hook_event_name: 'UserPromptSubmit',
        session_id: 'sess-1',
        cwd: ref,
        prompt: '/ensemble:create-prd build x password=abc123',
      }),
      encoding: 'utf8',
      env: cleanEnv(home, { CLAUDE_PROJECT_DIR: ref }),
    });
    expect(r.status).toBe(0);
    const [a] = events(mine);
    const [b] = events(ref);
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    const mask = (e) => ({ ...e, run_id: 'R', timestamp: 'T', cwd: 'C' });
    expect(mask(a)).toEqual(mask(b));
    expect(Object.keys(a)).toEqual(Object.keys(b));
  });

  test('(d) an untrusted project runs no handler and prints exactly one systemMessage line', () => {
    const home = tmpDir('lc-seam-home-');
    const proj = makeProject();
    const r = start(proj, home, 'sess-1', 'x');
    expect(r.status).toBe(0);
    expect(events(proj)).toEqual([]);
    const reply = JSON.parse(r.stdout);
    expect(Object.keys(reply)).toEqual(['systemMessage']);
    expect(reply.systemMessage.split('\n')).toHaveLength(1);
    expect(reply.systemMessage).toContain('did not run for ensemble:create-prd');
  });

  test('(e) the vendored bundle is pinned by SHA-256 and the js-yaml licence sits beside it', () => {
    const sha = crypto.createHash('sha256').update(fs.readFileSync(BUNDLE)).digest('hex');
    expect(sha).toBe(BUNDLE_SHA256);
    const licence = fs.readFileSync(path.join(REF_DIR, 'js-yaml.LICENSE'), 'utf8');
    expect(licence.startsWith('(The MIT License)')).toBe(true);
  });
});
