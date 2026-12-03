'use strict';

/*
 * Tests for lib/sunstone-lifecycle.js. Every test runs with a temp HOME (and `homeDir`
 * injected), so the real ~/.ensemble is never read or written. The temp HOME is a sibling
 * of the temp project, never inside it (the trust store must lie outside the project).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const lc = require('./lib/sunstone-lifecycle');

const REPO = path.resolve(__dirname, '..', '..', '..');
const LIB = path.join(__dirname, 'lib', 'sunstone-lifecycle.js');
const VENDORED = path.join(REPO, '.claude', 'hooks', 'lib', 'sunstone-lifecycle.js');

const bases = [];
let realHome;
let base;
let root;
let home;

beforeEach(() => {
  realHome = process.env.HOME;
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'lce-lib-')));
  bases.push(base);
  root = path.join(base, 'project');
  home = path.join(base, 'home');
  fs.mkdirSync(root);
  fs.mkdirSync(home);
  process.env.HOME = home;
});
afterEach(() => {
  process.env.HOME = realHome;
});
afterAll(() => bases.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function write(rel, text, mode) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  if (mode) fs.chmodSync(file, mode);
  return file;
}
function enable() {
  write('.claude/settings.json', JSON.stringify({ ensemble: { sunstoneMetrics: true } }));
}
function recFile() {
  return path.join(base, 'rec.jsonl');
}
/** A handler script that appends its stdin (one event per line) to rec.jsonl. */
function recorder(rel, extra = '') {
  write(rel, `#!/bin/sh\n${extra}\ncat >> "${recFile()}"\necho >> "${recFile()}"\n`, 0o755);
}
function recorded() {
  try {
    return fs
      .readFileSync(recFile(), 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}
function yamlFor(hooks, commands) {
  const h = Object.entries(hooks)
    .map(([n, v]) => `  ${n}:\n${Object.entries(v).map(([k, x]) => `    ${k}: ${x}`).join('\n')}`)
    .join('\n');
  const c = Object.entries(commands)
    .map(([n, v]) => `  ${n}:\n${Object.entries(v).map(([k, x]) => `    ${k}: [${x.join(', ')}]`).join('\n')}`)
    .join('\n');
  return `version: 1\nhooks:\n${h}\ncommands:\n${c}\n`;
}
const REC_HOOK = { rec: { type: 'shell', command: './rec.sh', on_error: 'continue' } };
/** Project with a recording handler on start and end of ensemble:plan, enabled and trusted. */
function project({ hooks = REC_HOOK, commands = { 'ensemble:plan': { start: ['rec'], end: ['rec'] } }, trust = true } = {}) {
  enable();
  recorder('rec.sh');
  write('fail.sh', '#!/bin/sh\nexit 1\n', 0o755);
  write('.ensemble/hooks.yaml', yamlFor(hooks, commands));
  if (trust) trustNow();
}
function trustNow() {
  const loaded = lc.loadHooksConfig(root);
  expect(loaded.status).toBe('valid');
  lc.recordTrust(root, lc.computeHooksDigest(root, loaded.config), { homeDir: home });
}
const SESSION = 'sess-1';
const FUTURE = () => Date.now() + 30000;

// ---------------------------------------------------------------------------
// (a) payload
// ---------------------------------------------------------------------------

describe('payload', () => {
  const base_ = {
    run_id: 'r1',
    command: 'ensemble:plan',
    arguments: 'x',
    cwd: '/w',
    session_id: 's',
    timestamp: '2026-01-02T03:04:05.000Z',
  };

  test('start event serializes with a fixed key order, compact, no trailing newline', () => {
    const json = lc.serializeEvent(lc.buildStartEvent(base_));
    expect(json).toBe(
      '{"event":"command.start","run_id":"r1","command":"ensemble:plan","arguments":"x","cwd":"/w","session_id":"s","timestamp":"2026-01-02T03:04:05.000Z"}'
    );
    expect(json.endsWith('\n')).toBe(false);
  });

  test('end event has outcome and duration, no artifacts or summary, reason dropped when undefined', () => {
    const json = lc.serializeEvent(lc.buildEndEvent({ ...base_, outcome: 'succeeded', duration_ms: 12 }));
    expect(Object.keys(JSON.parse(json))).toEqual([
      'event', 'run_id', 'command', 'arguments', 'cwd', 'session_id', 'timestamp', 'outcome', 'duration_ms',
    ]);
    expect(json).not.toMatch(/artifacts|summary|reason/);
    const withReason = JSON.parse(lc.serializeEvent(lc.buildEndEvent({ ...base_, outcome: 'failed', duration_ms: 0, reason: 'why' })));
    expect(Object.keys(withReason).slice(-3)).toEqual(['outcome', 'duration_ms', 'reason']);
  });

  test('arguments and reason are redacted', () => {
    const ev = lc.buildEndEvent({ ...base_, arguments: 'password=hunter2', outcome: 'failed', duration_ms: 1, reason: 'token=abc123' });
    expect(ev.arguments).toBe('password=[REDACTED]');
    expect(ev.reason).toBe('token=[REDACTED]');
    expect(lc.buildStartEvent({ ...base_, arguments: 'password=hunter2' }).arguments).toBe('password=[REDACTED]');
  });

  test('a missing timestamp defaults to an ISO string', () => {
    const { timestamp, ...rest } = base_;
    expect(lc.buildStartEvent(rest).timestamp).toMatch(/^\d{4}-\d\d-\d\dT.*Z$/);
  });
});

// ---------------------------------------------------------------------------
// (b) validation
// ---------------------------------------------------------------------------

describe('validation', () => {
  const ok = { version: 1, hooks: { a: { type: 'shell', command: 'true', on_error: 'continue' } }, commands: { 'ensemble:plan': { start: ['a'] } } };
  const fileExists = () => true;

  test('a valid document gets defaults applied', () => {
    const r = lc.validateHooksConfig(ok, { projectRoot: root, fileExists });
    expect(r.ok).toBe(true);
    expect(r.config.hooks.a).toEqual({ type: 'shell', command: 'true', args: [], timeout_ms: 5000, on_error: 'continue' });
    expect(r.config.commands['ensemble:plan']).toEqual({ start: ['a'], end: [] });
  });

  test('prompt handlers validate and default to 30000 ms', () => {
    const r = lc.validateHooksConfig(
      { version: 1, hooks: { p: { type: 'prompt', prompt: './p.md', on_error: 'continue' } }, commands: { 'ensemble:plan': { end: ['p'] } } },
      { projectRoot: root, fileExists }
    );
    expect(r.config.hooks.p.timeout_ms).toBe(30000);
  });

  test.each([
    [{ ...ok, version: undefined }, 'version', 'version must be 1, got undefined'],
    [{ ...ok, extra: 1 }, 'extra', 'unknown field "extra"'],
    [{ ...ok, commands: { 'ensemble:plan': { end: ['a'] } }, hooks: { a: { type: 'shell', command: 'true', on_error: 'block' } } }, 'commands.ensemble:plan.end[0]', 'command "ensemble:plan" end selects handler "a" which has on_error "block"; block is only valid for start handlers'],
    [{ ...ok, commands: { plan: { start: ['a'] } } }, 'commands.plan', 'unknown command "plan": commands are named explicitly as "ensemble:<name>"; wildcards and groups are not supported'],
    [{ ...ok, hooks: { a: { type: 'shell', command: './nope.sh', on_error: 'continue' } } }, 'hooks.a.command', 'shell handler "a" names a missing executable file: ./nope.sh'],
    [{ ...ok, hooks: { a: { type: 'shell', command: 'true' } } }, 'hooks.a.on_error', 'handler "a" is missing required field "on_error" (continue or block); no default is applied'],
    [{ ...ok, hooks: { a: { type: 'shell', command: 'true', on_error: 'continue', timeout_ms: 0 } } }, 'hooks.a.timeout_ms', 'handler "a" has invalid timeout_ms 0 (expected a positive integer number of milliseconds)'],
    [{ ...ok, commands: { 'ensemble:plan': { start: ['zzz'] } } }, 'commands.ensemble:plan.start[0]', 'command "ensemble:plan" start references unknown handler "zzz"'],
    [{ ...ok, commands: { 'ensemble:plan': {} } }, 'commands.ensemble:plan', 'command "ensemble:plan" has no event selection (give it a non-empty start and/or end list)'],
    [[], '', 'the hooks file must be a mapping with version, hooks and commands'],
  ])('error %#', (doc, errPath, message) => {
    const exists = (p) => !p.endsWith('nope.sh');
    const r = lc.validateHooksConfig(doc, { projectRoot: root, fileExists: exists });
    expect(r.ok).toBe(false);
    expect(r.errors).toContainEqual({ path: errPath, message });
  });

  test('more handler errors name Sunstone\'s messages', () => {
    const r = lc.validateHooksConfig(
      {
        version: 1,
        hooks: {
          a: 5,
          b: { type: 'weird', on_error: 'continue' },
          c: { on_error: 'continue' },
          d: { type: 'shell', command: ' ', args: 'x', on_error: 'maybe' },
          e: { type: 'prompt', prompt: '', on_error: 'continue' },
          f: { type: 'prompt', prompt: './p.md', on_error: 'continue', command: 'x' },
        },
        commands: { 'ensemble:plan': { start: 'a', sideways: [] }, 'ensemble:x': 3 },
      },
      { projectRoot: root, fileExists: () => false }
    );
    const msgs = r.errors.map((e) => e.message);
    expect(msgs).toEqual(
      expect.arrayContaining([
        'handler "a" must be a mapping',
        'handler "b" has invalid type "weird" (expected shell or prompt)',
        'handler "c" is missing required field "type" (shell or prompt)',
        'shell handler "d" is missing required field "command" (an executable path or name, never a shell line)',
        'shell handler "d" has invalid args (expected an array of strings)',
        'handler "d" has invalid on_error "maybe" (expected continue or block)',
        'prompt handler "e" is missing required field "prompt" (a path to a prompt file)',
        'prompt handler "f" names a missing prompt file: ./p.md',
        'unknown field "command"',
        'command "ensemble:plan" has unknown event name "sideways" (expected "start" or "end")',
        'command "ensemble:plan" start must be a list of handler names',
        'command "ensemble:x" must be a mapping with start and/or end lists',
      ])
    );
  });

  test('top-level non-mapping hooks and commands are reported', () => {
    const r = lc.validateHooksConfig({ version: 1, hooks: 3, commands: 4 }, { projectRoot: root });
    expect(r.errors.map((e) => e.path)).toEqual(['hooks', 'commands']);
  });

  test('loadHooksConfig: absent, valid, invalid, parse error', () => {
    expect(lc.loadHooksConfig(root)).toEqual({ status: 'absent' });
    recorder('rec.sh');
    write('.ensemble/hooks.yaml', yamlFor(REC_HOOK, { 'ensemble:plan': { start: ['rec'] } }));
    expect(lc.loadHooksConfig(root).status).toBe('valid');
    write('.ensemble/hooks.yaml', 'version: 2\nhooks: {}\ncommands: {}\n');
    const bad = lc.loadHooksConfig(root);
    expect(bad.status).toBe('invalid');
    expect(bad.errors[0]).toEqual({ path: 'version', message: 'version must be 1, got 2' });
    write('.ensemble/hooks.yaml', 'version: 1\nhooks: &a {}\ncommands: *a\n');
    const parse = lc.loadHooksConfig(root);
    expect(parse.status).toBe('invalid');
    expect(parse.errors[0].path).toBe('.ensemble/hooks.yaml');
    expect(parse.errors[0].message).toMatch(/^could not parse the hooks file: /);
  });

  test('a missing handler file is named in the load result', () => {
    write('.ensemble/hooks.yaml', yamlFor(REC_HOOK, { 'ensemble:plan': { start: ['rec'] } }));
    const r = lc.loadHooksConfig(root);
    expect(r.errors).toContainEqual({ path: 'hooks.rec.command', message: 'shell handler "rec" names a missing executable file: ./rec.sh' });
  });
});

// ---------------------------------------------------------------------------
// (c) gate and (d) trust store
// ---------------------------------------------------------------------------

describe('gate', () => {
  const gate = (command = 'ensemble:plan') => lc.evaluateHooksGate({ projectRoot: root, command, homeDir: home });

  test('no-hooks-file', () => expect(gate()).toEqual({ active: false, reason: 'no-hooks-file' }));

  test('invalid-config, even for a command the file does not select', () => {
    write('.ensemble/hooks.yaml', 'version: 3\n');
    expect(gate('ensemble:other').reason).toBe('invalid-config');
  });

  test('not-selected', () => {
    project();
    expect(gate('ensemble:other')).toEqual({ active: false, reason: 'not-selected' });
  });

  test('user-untrusted, then active once trusted', () => {
    project({ trust: false });
    expect(gate()).toEqual({ active: false, reason: 'user-untrusted' });
    trustNow();
    const g = gate();
    expect(g.active).toBe(true);
    expect(g.config.commands['ensemble:plan'].start).toEqual(['rec']);
  });

  test('editing the hooks file voids trust', () => {
    project();
    fs.appendFileSync(path.join(root, '.ensemble/hooks.yaml'), '# edited\n');
    expect(gate().reason).toBe('user-untrusted');
  });

  test('editing a handler file the hooks file names voids trust', () => {
    project();
    fs.appendFileSync(path.join(root, 'rec.sh'), '# edited\n');
    expect(gate().reason).toBe('user-untrusted');
  });

  test('a file named in args is covered by the digest, a flag is not', () => {
    enable();
    write('h.js', 'x');
    write('.ensemble/hooks.yaml', 'version: 1\nhooks:\n  a:\n    type: shell\n    command: node\n    args: [./h.js, --flag]\n    on_error: continue\ncommands:\n  ensemble:plan:\n    start: [a]\n');
    trustNow();
    expect(gate().active).toBe(true);
    fs.writeFileSync(path.join(root, 'h.js'), 'y');
    expect(gate().reason).toBe('user-untrusted');
  });
});

describe('trust store', () => {
  const store = () => path.join(home, '.ensemble', 'trusted-hooks.json');

  test('recordTrust writes pretty JSON plus newline, file 0600, directory 0700, keyed by realpath', () => {
    project({ trust: false });
    const link = path.join(base, 'link');
    fs.symlinkSync(root, link);
    const digest = lc.computeHooksDigest(root, lc.loadHooksConfig(root).config);
    lc.recordTrust(link, digest, { homeDir: home, now: () => new Date('2026-01-01T00:00:00.000Z') });
    const text = fs.readFileSync(store(), 'utf8');
    expect(text.endsWith('}\n')).toBe(true);
    expect(JSON.parse(text)).toEqual({ version: 1, projects: { [root]: { digest, trusted_at: '2026-01-01T00:00:00.000Z' } } });
    expect(text).toBe(`${JSON.stringify(JSON.parse(text), null, 2)}\n`);
    expect(fs.statSync(store()).mode & 0o777).toBe(0o600);
    expect(fs.statSync(path.dirname(store())).mode & 0o777).toBe(0o700);
    expect(lc.isTrusted(root, digest, { homeDir: home })).toBe(true);
    expect(lc.isTrusted(link, digest, { homeDir: home })).toBe(true);
    expect(lc.isTrusted(root, 'sha256:other', { homeDir: home })).toBe(false);
  });

  test('recording a second project keeps the first', () => {
    project({ trust: false });
    const other = path.join(base, 'other');
    fs.mkdirSync(other);
    lc.recordTrust(root, 'sha256:a', { homeDir: home });
    lc.recordTrust(other, 'sha256:b', { homeDir: home });
    expect(Object.keys(JSON.parse(fs.readFileSync(store(), 'utf8')).projects).sort()).toEqual([root, other].sort());
  });

  test('isTrusted is false for a store of another version, a corrupt store and no store', () => {
    expect(lc.isTrusted(root, 'sha256:a', { homeDir: home })).toBe(false);
    fs.mkdirSync(path.dirname(store()), { recursive: true });
    fs.writeFileSync(store(), JSON.stringify({ version: 2, projects: { [root]: { digest: 'sha256:a', trusted_at: 'x' } } }));
    expect(lc.isTrusted(root, 'sha256:a', { homeDir: home })).toBe(false);
    fs.writeFileSync(store(), 'not json');
    expect(lc.isTrusted(root, 'sha256:a', { homeDir: home })).toBe(false);
    lc.recordTrust(root, 'sha256:a', { homeDir: home }); // a corrupt store is rewritten
    expect(lc.isTrusted(root, 'sha256:a', { homeDir: home })).toBe(true);
  });

  test('a store inside the project is refused', () => {
    expect(lc.isTrusted(root, 'sha256:a', { homeDir: root })).toBe(false);
    expect(() => lc.recordTrust(root, 'sha256:a', { homeDir: root })).toThrow(/outside the repository/);
  });

  test('describeHooksForTrust quotes unsafe tokens, one line per handler and command', () => {
    const lines = lc.describeHooksForTrust({
      hooks: {
        a: { type: 'shell', command: './x.sh', args: ['two words', 'a,b'], timeout_ms: 5000, on_error: 'block' },
        p: { type: 'prompt', prompt: './p.md', timeout_ms: 30000, on_error: 'continue' },
      },
      commands: { 'ensemble:plan': { start: ['a'], end: ['p'] } },
    });
    expect(lines).toEqual([
      'shell a: ./x.sh "two words" "a,b" (timeout 5000ms, on_error block)',
      'prompt p: ./p.md (timeout 30000ms, on_error continue)',
      'command ensemble:plan: start [a], end [p]',
    ]);
  });
});

// ---------------------------------------------------------------------------
// (e) shell runner
// ---------------------------------------------------------------------------

describe('runShellHandler', () => {
  const handler = (over) => ({ type: 'shell', command: 'true', args: [], timeout_ms: 5000, on_error: 'continue', ...over });
  const event = JSON.stringify({ event: 'command.start', run_id: 'RID', command: 'ensemble:plan' });

  test('the handler sees only the allowlisted env plus the four ENSEMBLE_* variables', async () => {
    const out = await lc.runShellHandler('e', handler({ command: 'env' }), event, {
      projectRoot: root,
      env: { PATH: '/usr/bin:/bin', HOME: '/h', USER: 'u', SECRET: 's', ENSEMBLE_RUN_ID: 'parent', LANG: 'C' },
    });
    expect(out.status).toBe('succeeded');
    const vars = Object.fromEntries(out.message.split('\n').map((l) => l.split(/=(.*)/s).slice(0, 2)));
    expect(Object.keys(vars).sort()).toEqual(
      ['ENSEMBLE_COMMAND', 'ENSEMBLE_EVENT', 'ENSEMBLE_PROJECT_ROOT', 'ENSEMBLE_RUN_ID', 'HOME', 'LANG', 'PATH', 'USER'].sort()
    );
    expect(vars.ENSEMBLE_RUN_ID).toBe('RID');
    expect(vars.ENSEMBLE_EVENT).toBe('command.start');
    expect(vars.ENSEMBLE_COMMAND).toBe('ensemble:plan');
    expect(vars.ENSEMBLE_PROJECT_ROOT).toBe(root);
    expect(vars.HOME).toBe('/h');
  });

  test('a non-JSON event still runs, without per-event variables', async () => {
    const out = await lc.runShellHandler('e', handler({ command: 'env' }), 'nope', { projectRoot: root, env: { PATH: process.env.PATH } });
    expect(out.message).not.toMatch(/ENSEMBLE_RUN_ID/);
    expect(out.message).toMatch(/ENSEMBLE_PROJECT_ROOT/);
  });

  test('cwd is the project root and stdin is the payload', async () => {
    const pwd = await lc.runShellHandler('p', handler({ command: 'pwd' }), event, { projectRoot: root });
    expect(pwd.message).toBe(root);
    const cat = await lc.runShellHandler('c', handler({ command: 'cat' }), event, { projectRoot: root });
    expect(cat.message).toBe(event);
  });

  test('a non-zero exit is failed with the code and output', async () => {
    write('bad.sh', '#!/bin/sh\necho oops\nexit 3\n', 0o755);
    const out = await lc.runShellHandler('b', handler({ command: './bad.sh' }), event, { projectRoot: root });
    expect(out).toMatchObject({ status: 'failed', exit_code: 3, message: 'exited with code 3: oops' });
  });

  test('a signal is failed with the signal name', async () => {
    write('sig.sh', '#!/bin/sh\nkill -9 $$\n', 0o755);
    const out = await lc.runShellHandler('s', handler({ command: './sig.sh' }), event, { projectRoot: root });
    expect(out.status).toBe('failed');
    expect(out.message).toBe('terminated by signal SIGKILL');
  });

  test.each([
    ['a missing bare command', { command: 'no-such-binary-xyz' }, /no executable named "no-such-binary-xyz" on PATH/],
    ['a missing file', { command: './missing.sh' }, /no such file: /],
    ['a non-executable file', { command: './plain.sh' }, /permission denied/],
  ])('%s fails to start', async (_n, over, re) => {
    write('plain.sh', 'echo hi\n', 0o644);
    const out = await lc.runShellHandler('x', handler(over), event, { projectRoot: root });
    expect(out.status).toBe('failed');
    expect(out.message).toMatch(re);
  });

  test('a missing project root is named', async () => {
    const out = await lc.runShellHandler('x', handler({ command: 'true' }), event, { projectRoot: path.join(base, 'gone') });
    expect(out.message).toMatch(/the project root does not exist/);
  });

  test('a handler that sleeps past the timeout is timed_out and its grandchild is gone', async () => {
    const pidFile = path.join(base, 'grandchild.pid');
    write('slow.sh', `#!/bin/sh\nsleep 60 &\necho $! > "${pidFile}.tmp"\nmv "${pidFile}.tmp" "${pidFile}"\nwait\n`, 0o755);
    const out = await lc.runShellHandler('slow', handler({ command: './slow.sh' }), event, { projectRoot: root, timeoutMs: 3000 });
    expect(out.status).toBe('timed_out');
    expect(out.message).toMatch(/^timed out after 3000 ms and was terminated/);
    const pid = parseInt(fs.readFileSync(pidFile, 'utf8'), 10);
    expect(pid).toBeGreaterThan(1);
    let alive = true;
    try {
      process.kill(pid, 0);
    } catch (e) {
      alive = e.code !== 'ESRCH';
    }
    expect(alive).toBe(false);
  }, 15000);

  test('output over 64 KiB is truncated', async () => {
    write('big.sh', "#!/bin/sh\nhead -c 70000 /dev/zero | tr '\\000' a\n", 0o755);
    const out = await lc.runShellHandler('big', handler({ command: './big.sh' }), event, { projectRoot: root });
    expect(out.status).toBe('succeeded');
    expect(out.truncated).toBe(true);
    expect(lc.SHELL_OUTPUT_BOUND_BYTES).toBe(65536);
  });

  test('a handler that ignores stdin does not stall the run', async () => {
    const out = await lc.runShellHandler('t', handler({ command: 'true' }), 'x'.repeat(200000), { projectRoot: root });
    expect(out.status).toBe('succeeded');
  });
});

// ---------------------------------------------------------------------------
// (f) dispatcher
// ---------------------------------------------------------------------------

describe('dispatchHandlers', () => {
  const mk = (hooks, commands) => ({ version: 1, hooks, commands });
  const sh = (over) => ({ type: 'shell', command: 'x', args: [], timeout_ms: 5000, on_error: 'continue', ...over });
  function runners(log, behave = {}) {
    return {
      shell: async (name, h, json, opts) => {
        log.push({ name, timeoutMs: opts.timeoutMs, json });
        return behave[name] || { handler: name, status: 'succeeded', duration_ms: 1 };
      },
      prompt: async (name) => ({ handler: name, status: 'failed', duration_ms: 0, message: lc.PROMPT_UNSUPPORTED }),
    };
  }

  test('runs serially in order; continue moves on', async () => {
    const log = [];
    const cfg = mk({ a: sh(), b: sh(), c: sh() }, { 'ensemble:plan': { start: ['a', 'b', 'c'], end: [] } });
    const r = await lc.dispatchHandlers({
      config: cfg, command: 'ensemble:plan', event: 'start', eventJson: '{}',
      runners: runners(log, { a: { handler: 'a', status: 'failed', duration_ms: 1, message: 'boom' } }),
      deadline: Date.now() + 60000,
    });
    expect(log.map((l) => l.name)).toEqual(['a', 'b', 'c']);
    expect(r.blocked).toBe(false);
    expect(r.outcomes.map((o) => o.status)).toEqual(['failed', 'succeeded', 'succeeded']);
  });

  test('a start block stops the run and names the handler', async () => {
    const log = [];
    const cfg = mk({ a: sh({ on_error: 'block' }), b: sh() }, { 'ensemble:plan': { start: ['a', 'b'], end: [] } });
    const r = await lc.dispatchHandlers({
      config: cfg, command: 'ensemble:plan', event: 'start', eventJson: '{}',
      runners: runners(log, { a: { handler: 'a', status: 'timed_out', duration_ms: 1 } }),
      deadline: Date.now() + 60000,
    });
    expect(log.map((l) => l.name)).toEqual(['a']);
    expect(r).toMatchObject({ blocked: true, blockedBy: 'a' });
    expect(r.outcomes[0].status).toBe('blocked');
  });

  test('an undefined selected handler is failed with Sunstone\'s message', async () => {
    const r = await lc.dispatchHandlers({
      config: mk({}, { 'ensemble:plan': { start: ['ghost'], end: [] } }), command: 'ensemble:plan', event: 'start', eventJson: '{}',
      runners: runners([]), deadline: Date.now() + 60000,
    });
    expect(r.outcomes).toEqual([{ handler: 'ghost', status: 'failed', duration_ms: 0, message: 'handler "ghost" is selected but not defined in hooks' }]);
  });

  test('a command the config does not name runs nothing', async () => {
    const r = await lc.dispatchHandlers({
      config: mk({}, {}), command: 'ensemble:plan', event: 'end', eventJson: '{}', runners: runners([]), deadline: Date.now() + 60000,
    });
    expect(r).toEqual({ blocked: false, outcomes: [] });
  });

  test('a runner that throws becomes a failed outcome', async () => {
    const r = await lc.dispatchHandlers({
      config: mk({ a: sh() }, { 'ensemble:plan': { start: ['a'], end: [] } }), command: 'ensemble:plan', event: 'start', eventJson: '{}',
      runners: { shell: async () => { throw new Error('kaput'); }, prompt: async () => ({}) }, deadline: Date.now() + 60000,
    });
    expect(r.outcomes[0]).toMatchObject({ handler: 'a', status: 'failed', message: 'handler runner threw: kaput' });
  });

  test('a prompt handler gives Sunstone\'s prompt message through the default runners', async () => {
    write('p.md', 'p');
    enable();
    write('.ensemble/hooks.yaml', 'version: 1\nhooks:\n  p:\n    type: prompt\n    prompt: ./p.md\n    on_error: continue\ncommands:\n  ensemble:plan:\n    end: [p]\n');
    trustNow();
    write('.ensemble/lifecycle-state/sess-1.json', JSON.stringify({ run_id: 'r', command: 'ensemble:plan', arguments: '', cwd: root, session_id: SESSION, started_at: Date.now() - 5 }));
    const lines = await lc.lifecycleEnd({ root, sessionId: SESSION, outcome: 'succeeded', deadline: FUTURE(), homeDir: home });
    expect(lines).toEqual([`Ensemble lifecycle hook "p" failed at end of ensemble:plan: ${lc.PROMPT_UNSUPPORTED}`]);
  });

  describe('time budget', () => {
    const NOW = 1_000_000;
    const clock = () => NOW;

    test('timeoutMs = min(timeout_ms, remaining - 1000)', async () => {
      const log = [];
      const cfg = mk({ a: sh({ timeout_ms: 5000 }), b: sh({ timeout_ms: 90000 }), c: sh({}) }, { 'ensemble:plan': { start: ['a', 'b', 'c'], end: [] } });
      await lc.dispatchHandlers({
        config: cfg, command: 'ensemble:plan', event: 'start', eventJson: '{}', runners: runners(log), deadline: NOW + 45000, now: clock,
      });
      expect(log.map((l) => l.timeoutMs)).toEqual([5000, 44000, 5000]);
    });

    test('a handler that gets the remainder is clamped to it', async () => {
      const log = [];
      const cfg = mk({ a: sh({ timeout_ms: 5000 }) }, { 'ensemble:plan': { start: ['a'], end: [] } });
      await lc.dispatchHandlers({
        config: cfg, command: 'ensemble:plan', event: 'start', eventJson: '{}', runners: runners(log), deadline: NOW + 3500, now: clock,
      });
      expect(log[0].timeoutMs).toBe(2500);
    });

    test('once the budget is spent nothing more starts and each handler left is reported', async () => {
      const log = [];
      const cfg = mk({ a: sh(), b: sh() }, { 'ensemble:plan': { start: [], end: ['a', 'b'] } });
      const r = await lc.dispatchHandlers({
        config: cfg, command: 'ensemble:plan', event: 'end', eventJson: '{}', runners: runners(log), deadline: NOW + 1000, now: clock,
      });
      expect(log).toEqual([]);
      expect(r.blocked).toBe(false);
      expect(r.outcomes.map((o) => [o.handler, o.status, o.message])).toEqual([
        ['a', 'failed', "not started, the hook's time budget was spent"],
        ['b', 'failed', "not started, the hook's time budget was spent"],
      ]);
    });

    test('a not-started on_error:block start handler blocks', async () => {
      const log = [];
      const cfg = mk({ a: sh(), g: sh({ on_error: 'block' }) }, { 'ensemble:plan': { start: ['a', 'g'], end: [] } });
      const r = await lc.dispatchHandlers({
        config: cfg, command: 'ensemble:plan', event: 'start', eventJson: '{}', runners: runners(log), deadline: NOW, now: clock,
      });
      expect(log).toEqual([]);
      expect(r).toMatchObject({ blocked: true, blockedBy: 'g' });
    });

    test('a missing deadline reads as now + 45000', async () => {
      const log = [];
      const cfg = mk({ a: sh({ timeout_ms: 90000 }) }, { 'ensemble:plan': { start: ['a'], end: [] } });
      await lc.dispatchHandlers({ config: cfg, command: 'ensemble:plan', event: 'start', eventJson: '{}', runners: runners(log), now: clock });
      expect(log[0].timeoutMs).toBe(44000);
    });

    test('through the library: a spent budget starts no handler and reports each one left', async () => {
      project();
      write('.ensemble/lifecycle-state/sess-1.json', JSON.stringify({ run_id: 'r', command: 'ensemble:plan', arguments: '', cwd: root, session_id: SESSION, started_at: 1 }));
      const lines = await lc.lifecycleEnd({ root, sessionId: SESSION, outcome: 'succeeded', deadline: 5, now: () => 5, homeDir: home });
      expect(lines).toEqual(['Ensemble lifecycle hook "rec" failed at end of ensemble:plan: not started, the hook\'s time budget was spent']);
      expect(recorded()).toEqual([]);
    });
  });
});

// ---------------------------------------------------------------------------
// (g) lifecycleStart
// ---------------------------------------------------------------------------

describe('lifecycleStart', () => {
  const start = (over = {}) =>
    lc.lifecycleStart({ root, sessionId: SESSION, runId: 'run-1', command: 'plan', args: 'a=1', cwd: root, deadline: FUTURE(), homeDir: home, ...over });
  const inflight = () => path.join(root, '.ensemble', 'lifecycle-state', 'sess-1.json');
  const pending = () => path.join(root, '.trd-state', '_lifecycle-pending', `${SESSION}.json`);

  test('delivers command.start, writes the in-flight file only when active and not blocked', async () => {
    project();
    const r = await start({ args: 'password=hunter2 go' });
    expect(r).toEqual({ messages: [] });
    const [ev] = recorded();
    expect(ev).toMatchObject({ event: 'command.start', run_id: 'run-1', command: 'ensemble:plan', arguments: 'password=[REDACTED] go', cwd: root, session_id: SESSION });
    const text = fs.readFileSync(inflight(), 'utf8');
    expect(text.endsWith('\n')).toBe(false);
    expect(Object.keys(JSON.parse(text))).toEqual(['run_id', 'command', 'arguments', 'cwd', 'session_id', 'started_at']);
    expect(JSON.parse(text)).toMatchObject({ run_id: 'run-1', command: 'ensemble:plan', arguments: 'password=[REDACTED] go' });
    expect(typeof JSON.parse(text).started_at).toBe('number');
    expect(fs.readFileSync(path.join(root, '.ensemble/lifecycle-state/.gitignore'), 'utf8')).toBe('*\n');
  });

  test('accepts the command in any of its forms', async () => {
    project();
    for (const form of ['plan', '/plan', '/ensemble-vnext:plan', 'ensemble:plan']) {
      fs.rmSync(recFile(), { force: true });
      await start({ command: form });
      expect(recorded()[0].command).toBe('ensemble:plan');
    }
  });

  test('an unselected command writes nothing under .ensemble and says nothing', async () => {
    project();
    expect(await start({ command: 'verify-build' })).toEqual({ messages: [] });
    expect(recorded()).toEqual([]);
    expect(fs.existsSync(path.join(root, '.ensemble', 'lifecycle-state'))).toBe(false);
  });

  test('no hooks file says nothing', async () => {
    enable();
    expect(await start()).toEqual({ messages: [] });
  });

  test('with the setting off nothing is delivered or written', async () => {
    project();
    write('.claude/settings.json', JSON.stringify({ ensemble: { sunstoneMetrics: false } }));
    expect(await start()).toEqual({ messages: [] });
    expect(recorded()).toEqual([]);
    expect(fs.existsSync(inflight())).toBe(false);
  });

  test('an invalid session or an empty root is a no-op', async () => {
    project();
    expect(await start({ sessionId: '../x' })).toEqual({ messages: [] });
    expect(await start({ sessionId: 'unknown' })).toEqual({ messages: [] });
    expect(await start({ root: '' })).toEqual({ messages: [] });
    expect(recorded()).toEqual([]);
  });

  test('untrusted gives exactly one refusal line naming the trust command', async () => {
    project({ trust: false });
    const r = await start();
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toContain('node .claude/hooks/lib/sunstone-lifecycle.js trust');
    expect(r.messages[0]).toContain('did not run for ensemble:plan');
    expect(recorded()).toEqual([]);
    expect(fs.existsSync(inflight())).toBe(false);
  });

  test('an invalid hooks file gives one refusal line', async () => {
    enable();
    write('.ensemble/hooks.yaml', 'version: 9\n');
    const r = await start();
    expect(r.messages).toHaveLength(1);
    expect(r.messages[0]).toMatch(/is invalid\. Run `node \.claude\/hooks\/lib\/sunstone-lifecycle\.js trust`/);
  });

  test('a failing start handler with on_error continue is reported, and the run starts', async () => {
    project({ hooks: { bad: { type: 'shell', command: './fail.sh', on_error: 'continue' } }, commands: { 'ensemble:plan': { start: ['bad'] } } });
    const r = await start();
    expect(r.messages).toEqual(['Ensemble lifecycle hook "bad" failed at start of ensemble:plan: exited with code 1']);
    expect(r.block).toBeUndefined();
    expect(fs.existsSync(inflight())).toBe(true);
  });

  test('with only an in-flight file, delivers the next-command cancel before the start', async () => {
    project();
    await start({ runId: 'old' });
    fs.rmSync(recFile());
    await start({ runId: 'new', command: 'plan' });
    const evs = recorded();
    expect(evs.map((e) => [e.event, e.run_id])).toEqual([['command.end', 'old'], ['command.start', 'new']]);
    expect(evs[0]).toMatchObject({
      outcome: 'cancelled',
      reason: 'No completion signal was received before the next command (ensemble:plan) began.',
    });
    expect(JSON.parse(fs.readFileSync(inflight(), 'utf8')).run_id).toBe('new');
  });

  test('with a pending-end marker, delivers the recorded outcome (not cancelled) before the start', async () => {
    project();
    await start({ runId: 'old' });
    fs.rmSync(recFile());
    expect(lc.recordPendingEnd({ root, sessionId: SESSION, outcome: 'failed', reason: 'stuck here', now: () => Date.now() })).toBe(true);
    await start({ runId: 'new' });
    const evs = recorded();
    expect(evs.map((e) => [e.event, e.run_id, e.outcome])).toEqual([
      ['command.end', 'old', 'failed'],
      ['command.start', 'new', undefined],
    ]);
    expect(evs[0].reason).toBe('stuck here');
    expect(fs.existsSync(pending())).toBe(false);
  });

  test('with a corrupt pending-end marker, still cancels the earlier run before the start', async () => {
    project();
    await start({ runId: 'old' });
    fs.rmSync(recFile());
    write('.trd-state/_lifecycle-pending/sess-1.json', '{"outcome":"cancelled","ended_at":"x"}');
    await start({ runId: 'new' });
    const evs = recorded();
    expect(evs.map((e) => [e.event, e.run_id, e.outcome])).toEqual([
      ['command.end', 'old', 'cancelled'],
      ['command.start', 'new', undefined],
    ]);
    expect(fs.existsSync(pending())).toBe(false);
    expect(JSON.parse(fs.readFileSync(inflight(), 'utf8')).run_id).toBe('new');
  });

  describe('a blocked start', () => {
    const blocking = (endScript) => {
      write('block.sh', '#!/bin/sh\nexit 1\n', 0o755);
      write('endfail.sh', endScript || '#!/bin/sh\nexit 4\n', 0o755);
      recorder('rec.sh');
      enable();
      write(
        '.ensemble/hooks.yaml',
        yamlFor(
          {
            gate: { type: 'shell', command: './block.sh', on_error: 'block' },
            rec: { type: 'shell', command: './rec.sh', on_error: 'continue' },
            endfail: { type: 'shell', command: './endfail.sh', on_error: 'continue' },
          },
          { 'ensemble:plan': { start: ['gate', 'rec'], end: ['rec', 'endfail'] } }
        )
      );
      trustNow();
    };

    test('writes no in-flight file, delivers failed through deliverEnd and returns the reason', async () => {
      blocking();
      const r = await start();
      expect(fs.existsSync(inflight())).toBe(false);
      expect(r.messages).toEqual([]);
      expect(r.block.handler).toBe('gate');
      expect(r.block.reason.split('\n')).toEqual([
        'Ensemble lifecycle hook "gate" blocked ensemble:plan.',
        'Ensemble lifecycle hook "gate" blocked at start of ensemble:plan: exited with code 1',
        'Ensemble lifecycle hook "endfail" failed at end of ensemble:plan: exited with code 4',
      ]);
      const evs = recorded();
      expect(evs.map((e) => e.event)).toEqual(['command.end']);
      expect(evs[0]).toMatchObject({ outcome: 'failed', reason: 'Blocked by start handler "gate".', run_id: 'run-1' });
      expect(evs[0].duration_ms).toBeGreaterThanOrEqual(0);
    });
  });
});

// ---------------------------------------------------------------------------
// (h) end paths
// ---------------------------------------------------------------------------

describe('end paths', () => {
  const inflight = () => path.join(root, '.ensemble', 'lifecycle-state', 'sess-1.json');
  const pending = () => path.join(root, '.trd-state', '_lifecycle-pending', `${SESSION}.json`);
  const open = (over = {}) =>
    lc.lifecycleStart({ root, sessionId: SESSION, runId: 'run-1', command: 'plan', args: '', cwd: root, deadline: FUTURE(), homeDir: home, ...over });
  const failingEnd = () =>
    project({
      hooks: { rec: { type: 'shell', command: './rec.sh', on_error: 'continue' }, bad: { type: 'shell', command: './fail.sh', on_error: 'continue' } },
      commands: { 'ensemble:plan': { start: ['rec'], end: ['rec', 'bad'] } },
    });

  test('lifecycleEnd removes the in-flight file even when a handler fails', async () => {
    failingEnd();
    await open();
    expect(fs.existsSync(inflight())).toBe(true);
    const lines = await lc.lifecycleEnd({ root, sessionId: SESSION, outcome: 'cancelled', reason: 'session ended', deadline: FUTURE(), homeDir: home });
    expect(fs.existsSync(inflight())).toBe(false);
    expect(lines).toEqual(['Ensemble lifecycle hook "bad" failed at end of ensemble:plan: exited with code 1']);
    const end = recorded().find((e) => e.event === 'command.end');
    expect(end).toMatchObject({ outcome: 'cancelled', reason: 'session ended' });
  });

  test('lifecycleEnd with no in-flight file is a no-op', async () => {
    project();
    expect(await lc.lifecycleEnd({ root, sessionId: SESSION, outcome: 'cancelled', deadline: FUTURE(), homeDir: home })).toEqual([]);
    expect(recorded()).toEqual([]);
  });

  test('recordPendingEnd writes only when an in-flight file exists', () => {
    project();
    expect(lc.recordPendingEnd({ root, sessionId: SESSION, outcome: 'succeeded' })).toBe(false);
    expect(fs.existsSync(pending())).toBe(false);
  });

  test('recordPendingEnd writes a compact marker, redacts the reason, omits an empty one, runs no handler', async () => {
    project();
    await open();
    fs.rmSync(recFile());
    expect(lc.recordPendingEnd({ root, sessionId: SESSION, outcome: 'failed', reason: 'password=hunter2 failed', now: () => 1234567 })).toBe(true);
    const text = fs.readFileSync(pending(), 'utf8');
    expect(text).toBe('{"outcome":"failed","reason":"password=[REDACTED] failed","ended_at":1234567}');
    expect(recorded()).toEqual([]);
    expect(fs.existsSync(inflight())).toBe(true);
    expect(lc.recordPendingEnd({ root, sessionId: SESSION, outcome: 'succeeded', reason: '', now: () => 9 })).toBe(true);
    expect(fs.readFileSync(pending(), 'utf8')).toBe('{"outcome":"succeeded","ended_at":9}');
    expect(typeof JSON.parse(fs.readFileSync(pending(), 'utf8')).ended_at).toBe('number');
  });

  test('recordPendingEnd refuses other outcomes and bad sessions', async () => {
    project();
    await open();
    expect(lc.recordPendingEnd({ root, sessionId: SESSION, outcome: 'cancelled' })).toBe(false);
    expect(lc.recordPendingEnd({ root, sessionId: '../x', outcome: 'failed' })).toBe(false);
    expect(fs.existsSync(pending())).toBe(false);
  });

  test('deliverPendingEnd removes the marker and the in-flight file before any handler runs', async () => {
    const seen = path.join(base, 'seen.json');
    project({ hooks: { rec: { type: 'shell', command: './rec.sh', on_error: 'continue' } } });
    // The handler reports whether the two files still exist at the moment it runs.
    recorder('rec.sh', `[ -e "${inflight()}" ] && a=1 || a=0; [ -e "${pending()}" ] && b=1 || b=0; echo "{\\"inflight\\":$a,\\"pending\\":$b}" > "${seen}"`);
    trustNow();
    await open();
    const startedAt = JSON.parse(fs.readFileSync(inflight(), 'utf8')).started_at;
    lc.recordPendingEnd({ root, sessionId: SESSION, outcome: 'succeeded', now: () => startedAt + 2500 });
    const lines = await lc.deliverPendingEnd({ root, sessionId: SESSION, deadline: FUTURE(), homeDir: home });
    expect(lines).toEqual([]);
    expect(JSON.parse(fs.readFileSync(seen, 'utf8'))).toEqual({ inflight: 0, pending: 0 });
    expect(fs.existsSync(inflight())).toBe(false);
    expect(fs.existsSync(pending())).toBe(false);
    const end = recorded().find((e) => e.event === 'command.end');
    expect(end.outcome).toBe('succeeded');
    expect(end.timestamp).toBe(new Date(startedAt + 2500).toISOString());
    expect(end.duration_ms).toBe(2500);
    expect(end).not.toHaveProperty('reason');
  });

  test('duration_ms is never negative', async () => {
    project();
    await open();
    const startedAt = JSON.parse(fs.readFileSync(inflight(), 'utf8')).started_at;
    lc.recordPendingEnd({ root, sessionId: SESSION, outcome: 'succeeded', now: () => startedAt - 5000 });
    await lc.deliverPendingEnd({ root, sessionId: SESSION, deadline: FUTURE(), homeDir: home });
    expect(recorded().find((e) => e.event === 'command.end').duration_ms).toBe(0);
  });

  test('deliverPendingEnd removes both files even when a handler fails, and reports it', async () => {
    failingEnd();
    await open();
    lc.recordPendingEnd({ root, sessionId: SESSION, outcome: 'failed', reason: 'why' });
    const lines = await lc.deliverPendingEnd({ root, sessionId: SESSION, deadline: FUTURE(), homeDir: home });
    expect(lines).toEqual(['Ensemble lifecycle hook "bad" failed at end of ensemble:plan: exited with code 1']);
    expect(fs.existsSync(inflight())).toBe(false);
    expect(fs.existsSync(pending())).toBe(false);
    expect(recorded().find((e) => e.event === 'command.end')).toMatchObject({ outcome: 'failed', reason: 'why' });
  });

  test('no marker gives []; a marker with no in-flight file is removed and gives []', async () => {
    project();
    expect(await lc.deliverPendingEnd({ root, sessionId: SESSION, deadline: FUTURE(), homeDir: home })).toEqual([]);
    write('.trd-state/_lifecycle-pending/sess-1.json', '{"outcome":"succeeded","ended_at":5}');
    expect(await lc.deliverPendingEnd({ root, sessionId: SESSION, deadline: FUTURE(), homeDir: home })).toEqual([]);
    expect(fs.existsSync(pending())).toBe(false);
    expect(recorded()).toEqual([]);
  });

  test('a corrupt marker is removed and leaves the in-flight file for the next start to cancel', async () => {
    project();
    await open();
    write('.trd-state/_lifecycle-pending/sess-1.json', '{"outcome":"cancelled","ended_at":"x"}');
    expect(await lc.deliverPendingEnd({ root, sessionId: SESSION, deadline: FUTURE(), homeDir: home })).toEqual([]);
    expect(fs.existsSync(pending())).toBe(false);
    expect(fs.existsSync(inflight())).toBe(true);
  });

  test('deliverEnd with an inactive gate returns []', async () => {
    enable();
    const run = { run_id: 'r', command: 'ensemble:plan', arguments: '', cwd: root, session_id: SESSION, started_at: 1 };
    expect(await lc.deliverEnd(root, run, 'succeeded', undefined, { deadline: FUTURE(), homeDir: home })).toEqual([]);
  });

  test('stateFile uses Sunstone\'s safe-name rule and pendingEndFile the session as is', () => {
    expect(lc.stateFile(root, 'a.b/c')).toBe(path.join(root, '.ensemble', 'lifecycle-state', 'a_b_c.json'));
    expect(lc.stateFile(root, '')).toBe(path.join(root, '.ensemble', 'lifecycle-state', 'session.json'));
    expect(lc.stateFile(root, 'x'.repeat(200))).toBe(path.join(root, '.ensemble', 'lifecycle-state', `${'x'.repeat(128)}.json`));
    expect(lc.pendingEndFile(root, 'a.b')).toBe(path.join(root, '.trd-state', '_lifecycle-pending', 'a.b.json'));
    expect(() => lc.pendingEndFile(root, '../x')).toThrow();
  });
});

// ---------------------------------------------------------------------------
// (i) trustCommand and the CLI
// ---------------------------------------------------------------------------

describe('trustCommand', () => {
  const store = () => path.join(home, '.ensemble', 'trusted-hooks.json');
  function io(over = {}) {
    const out = [];
    const err = [];
    return { out, err, opts: { isTTY: true, ask: async () => 'yes', out: (s) => out.push(s), err: (s) => err.push(s), homeDir: home, ...over } };
  }

  test('an absent hooks file exits 1', async () => {
    const t = io();
    expect(await lc.trustCommand(root, t.opts)).toBe(1);
    expect(t.err[0]).toMatch(/does not exist/);
    expect(fs.existsSync(store())).toBe(false);
  });

  test('an invalid hooks file lists the errors and exits 1', async () => {
    write('.ensemble/hooks.yaml', 'version: 2\nhooks: {}\ncommands: {}\n');
    const t = io();
    expect(await lc.trustCommand(root, t.opts)).toBe(1);
    expect(t.err[0]).toContain('.ensemble/hooks.yaml is invalid:');
    expect(t.err[0]).toContain('  - version: version must be 1, got 2');
    expect(fs.existsSync(store())).toBe(false);
  });

  test('no TTY exits 1 and writes nothing', async () => {
    project({ trust: false });
    const t = io({ isTTY: false });
    expect(await lc.trustCommand(root, t.opts)).toBe(1);
    expect(t.err[0]).toMatch(/needs an interactive terminal/);
    expect(fs.existsSync(store())).toBe(false);
  });

  test('the setting off exits 1 and writes nothing', async () => {
    project({ trust: false });
    write('.claude/settings.json', JSON.stringify({ ensemble: { sunstoneMetrics: false } }));
    const t = io();
    expect(await lc.trustCommand(root, t.opts)).toBe(1);
    expect(t.err).toHaveLength(1);
    expect(t.err[0]).toMatch(/sunstoneMetrics/);
    expect(fs.existsSync(store())).toBe(false);
  });

  test.each(['no', '', 'y', 'YES please'])('the answer %j writes nothing', async (answer) => {
    project({ trust: false });
    const t = io({ ask: async () => answer });
    expect(await lc.trustCommand(root, t.opts)).toBe(1);
    expect(t.out.join('\n')).toContain('Nothing was trusted.');
    expect(fs.existsSync(store())).toBe(false);
  });

  test('yes records the digest and prints Sunstone\'s success line', async () => {
    project({ trust: false });
    let prompted;
    const t = io({ ask: async (q) => { prompted = q; return ' Yes '; } });
    expect(await lc.trustCommand(root, t.opts)).toBe(0);
    expect(prompted).toBe('Type yes to trust: ');
    expect(t.out[0]).toContain("Trust this project's lifecycle hooks?");
    expect(t.out[0]).toContain('shell rec: ./rec.sh (timeout 5000ms, on_error continue)');
    expect(t.out[1]).toBe('Trusted. The hooks run until .ensemble/hooks.yaml or a file it names changes.');
    const digest = lc.computeHooksDigest(root, lc.loadHooksConfig(root).config);
    expect(lc.isTrusted(root, digest, { homeDir: home })).toBe(true);
  });

  test('a store that cannot be written is reported, exit 1', async () => {
    project({ trust: false });
    const t = io({ homeDir: root });
    expect(await lc.trustCommand(root, t.opts)).toBe(1);
    expect(t.err[0]).toMatch(/Could not record trust/);
  });
});

describe('CLI', () => {
  const run = (args, extraEnv = {}) =>
    spawnSync('node', [LIB, ...args], { encoding: 'utf8', input: '', env: { ...process.env, HOME: home, ...extraEnv } });

  test('trust, with stdin not a TTY, exits 1 and writes nothing', () => {
    project({ trust: false });
    const r = run(['trust', root]);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/needs an interactive terminal/);
    expect(fs.existsSync(path.join(home, '.ensemble'))).toBe(false);
  });

  test('trust defaults to the current directory', () => {
    project({ trust: false });
    const r = spawnSync('node', [LIB, 'trust'], { cwd: root, encoding: 'utf8', input: '', env: { ...process.env, HOME: home } });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/needs an interactive terminal/);
  });

  test('another first argument prints a usage line and exits 2', () => {
    const r = run(['nope']);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/^usage: sunstone-lifecycle\.js trust \[root\]/);
    expect(run([]).status).toBe(2);
  });

  test('requiring the library prints nothing', () => {
    const r = spawnSync('node', ['-e', `require(${JSON.stringify(LIB)})`], { encoding: 'utf8', env: { ...process.env, HOME: home } });
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
    expect(r.stderr).toBe('');
    expect(fs.existsSync(path.join(home, '.ensemble'))).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// (j) attribution and vendoring
// ---------------------------------------------------------------------------

describe('attribution and vendoring', () => {
  const header = fs.readFileSync(LIB, 'utf8').split('*/')[0];

  test('the header names Apache-2.0, the commit and each Sunstone source file', () => {
    expect(header).toMatch(/Apache License, Version 2\.0/);
    expect(header).toContain('c9a147fe');
    for (const f of [
      'packages/agent-core/src/lifecycle-hooks/config.ts',
      'packages/agent-core/src/lifecycle-hooks/trust-store.ts',
      'packages/agent-core/src/lifecycle-hooks/payload.ts',
      'packages/agent-core/src/lifecycle-hooks/dispatch.ts',
      'packages/agent-core/src/lifecycle-hooks/shell-runner.ts',
      'packages/pi-extension/src/lifecycle/adapter.ts',
      'packages/lifecycle-claude/src/main.ts',
    ]) {
      expect(header).toContain(f);
    }
  });

  test('the vendored copy is byte-identical to the package copy', () => {
    expect(fs.readFileSync(VENDORED)).toEqual(fs.readFileSync(LIB));
  });
});
