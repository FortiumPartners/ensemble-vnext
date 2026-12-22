/**
 * ship-sequencer.js test suite -- over fixture contracts written to a temp directory, so the
 * suite proves the sequencer is primitive-blind (a contract added to the directory runs with
 * no sequencer change).
 *
 * Run with: npx jest packages/core/lib/ship-sequencer.test.js
 */

'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const seq = require('./ship-sequencer');

const SCRIPT = path.join(__dirname, 'ship-sequencer.js');

const CONTRACTS = {
  alpha: { primitive: 'alpha', params: '', results: 'done', outward: 'no', provides: 'head', section: 'ship' },
  bravo: {
    primitive: 'bravo', params: 'base=', results: 'opened, reused', outward: 'unless ensemble.openPullRequest=auto',
    needs: 'head', provides: 'pr', section: 'ship',
  },
  charlie: { primitive: 'charlie', params: 'tool', results: 'ok', outward: 'yes', section: 'ship' },
  delta: {
    primitive: 'delta', params: 'bar=significant', results: 'clean, found', outward: 'no', needs: 'head',
    provides: 'findings', section: 'ship', 'repeat-until': 'clean',
  },
  echo: { primitive: 'echo', params: 'format=', results: 'fixed, nothing', outward: 'no', needs: 'findings', section: 'ship' },
  foxtrot: { primitive: 'foxtrot', params: '', results: 'good, bad', outward: 'no', needs: 'head', section: 'ship', 'repeat-until': 'good' },
  golf: { primitive: 'golf', params: 'command', results: 'ran', outward: 'yes', section: 'any', rest: 'command' },
  hotel: { primitive: 'hotel', params: 'below-bar=no', results: 'filed, none', outward: 'yes', section: 'after' },
  'wait-ci': { primitive: 'wait-ci', params: '', results: 'passed, failed, no-checks, conflicted', 'stops-on': 'failed', 'redirect-on': 'conflicted=lima', outward: 'no', section: 'ship' },
  lima: { primitive: 'lima', params: '', results: 'merged', outward: 'no', section: 'ship' },
  india: { primitive: 'india', params: '', results: 'gone', outward: 'no', section: 'ship' },
  // A step with a recovery loop: `red` runs delta, echo, alpha, wait-ci, up to `rounds` times.
  kilo: {
    primitive: 'kilo', params: 'rounds=2', results: 'ok, red', 'stops-on': 'red', outward: 'no', section: 'ship',
    'loop-on': 'red', 'loop-via': 'delta, echo, alpha, wait-ci', 'loop-rounds': 'rounds',
  },
};

function writeContract(dir, fields) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(fields)) lines.push(`${k}: ${v}`);
  lines.push('---', '', `# ${fields.primitive}`, '', '## Input', '', '## Do', '', '## Result', '', '## Waiting', '');
  fs.writeFileSync(path.join(dir, `ship-primitive-${fields.primitive}.md`), lines.join('\n'));
}

let tmp;
let contractsDir;
let contracts;

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ship-seq-'));
  contractsDir = path.join(tmp, 'contracts');
  fs.mkdirSync(contractsDir);
  for (const c of Object.values(CONTRACTS)) writeContract(contractsDir, c);
  contracts = seq.loadPrimitives(contractsDir).contracts;
});

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

const policy = (body) => `# Ship\n\n## Ship\n\n${body}\n`;
const errorsOf = (text) => seq.parse(text, contracts).errors;
const stateDir = () => path.join(tmp, 'state');
const startOpts = (text, extra = {}) => {
  const p = path.join(tmp, 'ship.md');
  if (text != null) fs.writeFileSync(p, text);
  return { stateDir: stateDir(), policyPath: p, contractsDir, work: { kind: 'feature', id: 'f', trd: 'docs/TRD/f.md', branch: 'b' }, ...extra };
};
const authorizeAll = () => {
  const a = path.join(tmp, 'autonomy.md');
  fs.writeFileSync(a, `# rules\n\n${seq.AUTHORIZATION_SENTENCE}\n`);
  return { contractsDir, autonomyPath: a, settingsPath: path.join(tmp, 'none.json') };
};
const noAuth = () => ({ contractsDir, autonomyPath: path.join(tmp, 'none.md'), settingsPath: path.join(tmp, 'none.json') });

function drive(opts, results) {
  // results: map of step id -> result word (or array consumed in order)
  const handed = [];
  for (let i = 0; i < 40; i++) {
    const n = seq.next(stateDir(), opts);
    if (n.action !== 'run') return { handed, last: n };
    handed.push({ id: n.step.id, final: n.step.input.final });
    const want = results[n.step.id];
    const result = Array.isArray(want) ? want.shift() : want;
    const r = seq.record(stateDir(), { step: n.step.id, result }, opts);
    if (!r.ok) throw new Error(JSON.stringify(r));
    if (r.status === 'stuck' || r.status === 'waiting') return { handed, last: r };
  }
  throw new Error('did not finish');
}

describe('loadPrimitives', () => {
  test('reads every contract in the directory, parameters and keys', () => {
    expect([...contracts.keys()].sort()).toEqual(Object.keys(CONTRACTS).sort());
    expect(contracts.get('delta').repeatUntil).toBe('clean');
    expect(contracts.get('charlie').params.tool).toEqual({ default: null, required: true });
    expect(contracts.get('echo').params.format).toEqual({ default: null, required: false });
    expect(contracts.get('bravo').outward).toEqual({ unless: 'ensemble.openPullRequest', equals: 'auto' });
  });

  test('reports a contract whose front matter is wrong', () => {
    fs.writeFileSync(path.join(contractsDir, 'ship-primitive-zulu.md'), '---\nprimitive: other\n---\n');
    fs.writeFileSync(path.join(contractsDir, 'ship-primitive-yankee.md'), '---\nprimitive: yankee\nsection: nowhere\n---\n');
    fs.writeFileSync(path.join(contractsDir, 'ship-primitive-xray.md'), 'no front matter');
    fs.writeFileSync(path.join(contractsDir, 'ship-primitive-whiskey.md'), '---\nprimitive: whiskey\nparams: work\n---\n');
    const { errors } = seq.loadPrimitives(contractsDir);
    expect(errors).toHaveLength(4);
    expect(errors.join('\n')).toMatch(/does not match the file name/);
    expect(errors.join('\n')).toMatch(/section must be/);
    expect(errors.join('\n')).toMatch(/no front matter/);
    expect(errors.join('\n')).toMatch(/reserved/);
  });

  test('keeps `none` as a result word, while `none` still means empty for the other lists', () => {
    expect(contracts.get('hotel').results).toEqual(['filed', 'none']);
    writeContract(contractsDir, { primitive: 'juliet', params: '', results: 'done, none', outward: 'no', needs: 'none', provides: '-', section: 'ship' });
    const juliet = seq.loadPrimitives(contractsDir).contracts.get('juliet');
    expect(juliet.results).toEqual(['done', 'none']);
    expect(juliet.needs).toEqual([]);
    expect(juliet.provides).toEqual([]);
  });

  test('record accepts the result `none` when the contract declares it', () => {
    writeContract(contractsDir, { primitive: 'juliet', params: '', results: 'done, none', outward: 'no', section: 'ship' });
    seq.start(startOpts(policy('1. juliet')));
    seq.next(stateDir(), noAuth());
    expect(seq.record(stateDir(), { step: '1', result: 'none' }, noAuth())).toMatchObject({ ok: true });
  });

  test('a missing directory is an error, not a throw', () => {
    expect(seq.loadPrimitives(path.join(tmp, 'nope')).errors[0]).toMatch(/unreadable/);
  });
});

describe('parse', () => {
  test('unknown primitive names its line', () => {
    expect(errorsOf(policy('1. alpha\n2. nope'))).toEqual([expect.stringMatching(/^line 6: unknown primitive "nope"/)]);
  });

  test('unknown and missing parameters name their line', () => {
    expect(errorsOf(policy('1. alpha\n2. bravo size=big'))[0]).toMatch(/^line 6: unknown parameter "size"/);
    expect(errorsOf(policy('1. alpha\n2. bravo\n3. charlie'))[0]).toMatch(/^line 7: charlie needs tool/);
  });

  test('a step number used twice is an error (the cursor would loop on the first)', () => {
    expect(errorsOf(policy('1. alpha\n1. india'))[0]).toMatch(/^line 6: step number 1 is used twice/);
    expect(errorsOf(`## Ship\n\n1. alpha\n\n## After shipping\n\n1. hotel\n1. hotel\n`)[0]).toMatch(/step number 1 is used twice/);
  });

  test('unmet needs, wrong section', () => {
    expect(errorsOf(policy('1. bravo'))[0]).toMatch(/^line 5: bravo needs head/);
    expect(errorsOf(policy('1. alpha\n2. hotel'))[0]).toMatch(/hotel belongs under ## After shipping/);
    expect(errorsOf(`## Ship\n\n1. alpha\n\n## After shipping\n\n1. alpha\n`)[0]).toMatch(/alpha belongs under ## Ship/);
  });

  test('until that no body primitive declares, and repeat with none or two declared', () => {
    expect(errorsOf(policy('1. alpha\n2. repeat until=fixed rounds=2\n   - delta'))[0]).toMatch(/until=fixed is a result no step/);
    expect(errorsOf(policy('1. alpha\n2. repeat\n   - india'))[0]).toMatch(/^line 6: repeat has no until=/);
    expect(errorsOf(policy('1. alpha\n2. repeat\n   - delta\n   - foxtrot'))[0]).toMatch(/declare different ones \(clean, good\)/);
  });

  test('until naming a failure result (stops-on) of a body step is rejected, so a failure never ends a repeat', () => {
    const errs = errorsOf(policy('1. alpha\n2. repeat until=failed rounds=2\n   - wait-ci\n3. india'));
    expect(errs[0]).toMatch(/until=failed is a failure result of wait-ci/);
    // a success result of the same step is still a valid until
    expect(errorsOf(policy('1. alpha\n2. repeat until=passed rounds=2\n   - wait-ci\n3. india'))).toEqual([]);
  });

  test('nested repeat, stray indented step, empty repeat', () => {
    expect(errorsOf(policy('1. alpha\n2. repeat\n   - delta\n   - repeat'))[0]).toMatch(/cannot be nested/);
    expect(errorsOf(policy('1. alpha\n   - delta'))[0]).toMatch(/not inside a repeat/);
    expect(errorsOf(policy('1. alpha\n2. repeat\n3. alpha'))[0]).toMatch(/repeat has no steps/);
    expect(errorsOf(policy('1. alpha\n2. repeat rounds=0\n   - delta'))[0]).toMatch(/rounds=<positive integer>/);
  });

  test('steps in fences and under Examples (not run) are ignored', () => {
    const text = [
      '## Ship', '', '1. alpha', '', '```', '2. nonsense', '```', '',
      '## Examples (not run)', '', '1. alsonope', '', '## After shipping', '', '1. hotel', '',
    ].join('\n');
    const r = seq.parse(text, contracts);
    expect(r.errors).toEqual([]);
    expect(r.steps.map((s) => s.primitive)).toEqual(['alpha', 'hotel']);
  });

  test('quoted values and the rest of the line', () => {
    const r = seq.parse(policy('1. alpha\n2. golf npm version patch\n3. echo format="npm run fmt -- --all"'), { ...contracts, get: contracts.get.bind(contracts) });
    // echo needs findings: expect that single error only, and golf's rest captured
    expect(r.steps[1].params).toEqual({ command: 'npm version patch' });
    expect(r.steps[2].params).toEqual({ format: 'npm run fmt -- --all' });
  });

  test('a repeat with no until takes the one its body declares; rounds default is 2', () => {
    const r = seq.parse(policy('1. alpha\n2. repeat\n   - delta\n   - echo'), contracts);
    expect(r.errors).toEqual([]);
    expect(r.steps[1].repeat).toEqual({ until: 'clean', rounds: 2 });
    expect(r.steps[1].body.map((b) => b.id)).toEqual(['2.1', '2.2']);
  });

  test('no file and no Ship step are policy none', () => {
    expect(seq.parse(null, contracts)).toEqual({ steps: [], policy: 'none', errors: [] });
    expect(seq.parse('# Ship\n\n## Ship\n\nnothing yet\n', contracts).policy).toBe('none');
  });
});

describe('start', () => {
  test('policy none runs the caller fallback, parsed like any other string', () => {
    const r = seq.start(startOpts(null, { fallback: '1. alpha' }));
    expect(r).toMatchObject({ ok: true, status: 'running', policy: 'none' });
    const st = JSON.parse(fs.readFileSync(path.join(stateDir(), 'shipped.json'), 'utf8'));
    expect(st.version).toBe(2);
    expect(st.steps.map((s) => s.primitive)).toEqual(['alpha']);
  });

  test('start with no policy steps and no fallback is an error naming the argument', () => {
    const r = seq.start(startOpts(null));
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/--fallback/);
  });

  test('a fallback that does not parse is an error and writes nothing', () => {
    const r = seq.start(startOpts(null, { fallback: '1. nope' }));
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/^fallback: line 1: unknown primitive/);
    expect(fs.existsSync(path.join(stateDir(), 'shipped.json'))).toBe(false);
  });

  test('parse errors in ship.md stop start', () => {
    const r = seq.start(startOpts(policy('1. bravo')));
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/needs head/);
  });

  describe('requires: trd', () => {
    const GOOD = '# T\n\n## 4. Master Task List\n\n| Task ID | Description | Dependencies |\n|---|---|---|\n| F-001 | x | None |\n';
    const CHECKLIST = '# T\n\n## Master Task List\n\n- [ ] F-001 do it\n';
    const withTrd = (text) => {
      const trd = path.join(tmp, 'trd.md');
      if (text != null) fs.writeFileSync(trd, text);
      return { work: { kind: 'feature', id: 'f', trd, branch: 'b' } };
    };
    beforeEach(() => writeContract(contractsDir, { primitive: 'kilo', params: '', results: 'done', outward: 'no', section: 'ship', requires: 'trd' }));

    test('a checklist TRD is refused naming the path, step and Master Task List; no state', () => {
      const o = withTrd(CHECKLIST);
      const r = seq.start(startOpts(policy('1. kilo'), o));
      expect(r.ok).toBe(false);
      expect(r.errors[0]).toContain(o.work.trd);
      expect(r.errors[0]).toMatch(/step 1 \(kilo\) needs a TRD \/implement-trd can read: .*Master Task List/);
      expect(fs.existsSync(path.join(stateDir(), 'shipped.json'))).toBe(false);
    });

    test('a parseable TRD starts', () => {
      expect(seq.start(startOpts(policy('1. kilo'), withTrd(GOOD))).ok).toBe(true);
    });

    test('a policy with no such step never reads the TRD', () => {
      expect(seq.start(startOpts(policy('1. alpha'), withTrd(null))).ok).toBe(true);
    });

    test('sweep work (no TRD) starts', () => {
      const o = { work: { kind: 'sweep', id: 's', trd: null, branch: 'b' } };
      expect(seq.start(startOpts(policy('1. kilo'), o)).ok).toBe(true);
    });
  });

  test('start on an existing state never re-reads ship.md', () => {
    seq.start(startOpts(policy('1. alpha')));
    const r = seq.start(startOpts('this file is now garbage with 1. nope'));
    expect(r).toMatchObject({ ok: true, resumed: true, status: 'running' });
    expect(seq.next(stateDir(), noAuth()).step.primitive).toBe('alpha');
  });
});

describe('next', () => {
  test('fills defaults and passes work, final, laterNeeds and context', () => {
    seq.start(startOpts(policy('1. alpha\n2. bravo\n3. delta bar=critical')));
    let n = seq.next(stateDir(), authorizeAll());
    expect(n.step).toMatchObject({ id: '1', primitive: 'alpha', contract: path.join(contractsDir, 'ship-primitive-alpha.md') });
    expect(n.step.input.work).toMatchObject({ kind: 'feature', id: 'f', trd: 'docs/TRD/f.md', branch: 'b', stateDir: stateDir() });
    expect(n.step.input.final).toBe(false);
    expect(n.step.input.laterNeeds.sort()).toEqual(['head']);
    seq.record(stateDir(), { step: '1', result: 'done', data: { head: 'abc' } }, authorizeAll());
    seq.next(stateDir(), authorizeAll());
    seq.record(stateDir(), { step: '2', result: 'opened', data: { pr: 7 } }, authorizeAll());
    n = seq.next(stateDir(), authorizeAll());
    expect(n.step.input).toMatchObject({ bar: 'critical', context: { head: 'abc', pr: 7 } });
  });

  test('a default fills in when the line gives none', () => {
    seq.start(startOpts(policy('1. alpha\n2. delta')));
    seq.next(stateDir(), noAuth());
    seq.record(stateDir(), { step: '1', result: 'done' }, noAuth());
    expect(seq.next(stateDir(), noAuth()).step.input.bar).toBe('significant');
  });

  test('done reports the shipped flag', () => {
    seq.start(startOpts(policy('1. alpha')));
    drive(noAuth(), { 1: 'done' });
    expect(seq.next(stateDir(), noAuth())).toEqual({ action: 'done', shipped: true });
  });
});

describe('record', () => {
  beforeEach(() => seq.start(startOpts(policy('1. alpha\n2. india'))));

  test('refuses a step that next has not handed out, another step and an undeclared result', () => {
    expect(seq.record(stateDir(), { step: '1', result: 'done' }, noAuth())).toMatchObject({ ok: false });
    seq.next(stateDir(), noAuth());
    expect(seq.record(stateDir(), { step: '2', result: 'gone' }, noAuth()).reason).toMatch(/not the step handed out/);
    expect(seq.record(stateDir(), { step: '1', result: 'bogus' }, noAuth()).reason).toMatch(/does not declare the result "bogus"/);
    expect(seq.record(stateDir(), { step: '1', result: 'done' }, noAuth())).toMatchObject({ ok: true, status: 'running' });
  });

  test('wait parks the run and the same step is handed out again; so is stop', () => {
    seq.next(stateDir(), noAuth());
    expect(seq.record(stateDir(), { step: '1', result: 'wait', reason: 'for review' }, noAuth())).toMatchObject({ status: 'waiting' });
    expect(seq.status(stateDir())).toMatchObject({ status: 'waiting', waiting: 'for review' });
    expect(seq.next(stateDir(), noAuth()).step.id).toBe('1');
    expect(seq.record(stateDir(), { step: '1', result: 'stop', reason: 'no' }, noAuth())).toMatchObject({ status: 'stuck', reason: 'no' });
    expect(seq.status(stateDir())).toMatchObject({ status: 'stuck', stuck: 'no' });
    expect(seq.next(stateDir(), noAuth()).step.id).toBe('1');
  });

  test('a record after done is refused', () => {
    drive(noAuth(), { 1: 'done', 2: 'gone' });
    expect(seq.record(stateDir(), { step: '2', result: 'gone' }, noAuth()).ok).toBe(false);
  });
});

describe('failure results outside a repeat', () => {
  beforeEach(() => seq.start(startOpts(policy('1. alpha\n2. wait-ci\n3. india'))));

  test('a failed step stops the run on that step and never hands out the next', () => {
    seq.next(stateDir(), noAuth());
    seq.record(stateDir(), { step: '1', result: 'done' }, noAuth());
    seq.next(stateDir(), noAuth());
    const r = seq.record(stateDir(), { step: '2', result: 'failed' }, noAuth());
    expect(r).toMatchObject({ ok: true, status: 'stuck', reason: 'step 2 (wait-ci) recorded failed; the run stops here' });
    expect(seq.status(stateDir()).cursor.step).toBe('2');
    expect(seq.next(stateDir(), noAuth()).step.id).toBe('2');
  });

  test('passed and no-checks still advance', () => {
    expect(drive(noAuth(), { 1: 'done', 2: 'passed', 3: 'gone' }).handed.map((h) => h.id)).toEqual(['1', '2', '3']);
  });

  test('no-checks advances', () => {
    expect(drive(noAuth(), { 1: 'done', 2: 'no-checks', 3: 'gone' }).handed.map((h) => h.id)).toEqual(['1', '2', '3']);
  });
});

describe('redirect-on', () => {
  const opts = () => ({ contractsDir });
  const go = (text) => { seq.start(startOpts(text)); };
  const rec = (step, result) => seq.record(stateDir(), { step, result }, opts());

  test('a redirected result skips the steps between and hands out the target step', () => {
    go(policy('1. wait-ci\n2. alpha\n3. lima\n4. alpha'));
    const n = seq.next(stateDir(), opts());
    expect(n.step.primitive).toBe('wait-ci');
    const r = rec('1', 'conflicted');
    expect(r).toMatchObject({ ok: true, status: 'running' });
    expect(seq.next(stateDir(), opts()).step).toMatchObject({ id: '3', primitive: 'lima' });
  });

  test('from inside a repeat the run leaves the repeat for the target', () => {
    go(policy('1. alpha\n2. repeat until=clean rounds=2\n   - wait-ci\n   - delta\n3. lima'));
    seq.next(stateDir(), opts());
    rec('1', 'done');
    seq.next(stateDir(), opts());
    rec('2.1', 'conflicted');
    expect(seq.next(stateDir(), opts()).step.primitive).toBe('lima');
  });

  test('from inside the owning step recovery loop the run returns to that owning step with the next pass', () => {
    // wait-ci in this fixture redirects to lima; make lima the loop owner so the target IS the owner.
    writeContract(contractsDir, { primitive: 'lima', params: 'rounds=2', results: 'merged, red', 'stops-on': 'red', outward: 'no', section: 'ship', 'loop-on': 'red', 'loop-via': 'wait-ci', 'loop-rounds': 'rounds' });
    go(policy('1. wait-ci\n2. lima'));
    seq.next(stateDir(), opts());
    rec('1', 'passed');
    seq.next(stateDir(), opts());
    expect(rec('2', 'red')).toMatchObject({ ok: true, status: 'running' });
    expect(seq.next(stateDir(), opts()).step.primitive).toBe('wait-ci');
    const r = rec(seq.next(stateDir(), opts()).step.id, 'conflicted');
    expect(r).toMatchObject({ ok: true, status: 'running' });
    // back at the owning merge-like step (not stuck, not skipped past it), ready for its next round
    expect(seq.next(stateDir(), opts()).step).toMatchObject({ id: '2', primitive: 'lima' });
  });

  test('passed does not redirect', () => {
    go(policy('1. wait-ci\n2. alpha\n3. lima'));
    seq.next(stateDir(), opts());
    rec('1', 'passed');
    expect(seq.next(stateDir(), opts()).step.primitive).toBe('alpha');
  });

  test('with no later target step the run stops, naming the result', () => {
    go(policy('1. lima\n2. wait-ci'));
    seq.next(stateDir(), opts()); rec('1', 'merged');
    seq.next(stateDir(), opts());
    const r = rec('2', 'conflicted');
    expect(r.status).toBe('stuck');
    expect(r.reason).toMatch(/conflicted.*lima/);
  });

  test('a loader error names a redirect to a missing contract or an undeclared result', () => {
    writeContract(contractsDir, { primitive: 'mike', params: '', results: 'ok', 'redirect-on': 'bad=lima, ok=nowhere', outward: 'no', section: 'ship' });
    const { errors } = seq.loadPrimitives(contractsDir);
    expect(errors.join('\n')).toMatch(/"bad", which is not one of its results/);
    expect(errors.join('\n')).toMatch(/"nowhere", which has no contract/);
  });
});

describe('repeat', () => {
  const text = policy('1. alpha\n2. repeat rounds=2\n   - delta\n   - echo\n3. india');

  test('exits on its until result and skips the rest of its body', () => {
    seq.start(startOpts(text));
    const { handed } = drive(noAuth(), { 1: 'done', '2.1': 'clean', 3: 'gone' });
    expect(handed.map((h) => h.id)).toEqual(['1', '2.1', '3']);
  });

  test('runs at most rounds more passes and sets final only on the last', () => {
    seq.start(startOpts(text));
    const { handed, last } = drive(noAuth(), { 1: 'done', '2.1': 'found', '2.2': 'fixed' });
    expect(handed.map((h) => h.id)).toEqual(['1', '2.1', '2.2', '2.1', '2.2', '2.1', '2.2']);
    expect(handed.filter((h) => h.final).map((h) => h.id)).toEqual(['2.1', '2.2']);
    expect(handed.slice(0, 5).every((h) => !h.final)).toBe(true);
    expect(last).toMatchObject({ status: 'stuck', reason: 'repeat ended without clean after 2 rounds' });
  });

  test('exits on the final pass when the until result comes', () => {
    seq.start(startOpts(text));
    const { handed } = drive(noAuth(), { 1: 'done', '2.1': ['found', 'found', 'clean'], '2.2': 'fixed', 3: 'gone' });
    expect(handed.map((h) => h.id)).toEqual(['1', '2.1', '2.2', '2.1', '2.2', '2.1', '3']);
  });

  test('laterNeeds counts the body again while another pass remains', () => {
    seq.start(startOpts(policy('1. alpha\n2. repeat rounds=1\n   - delta\n   - echo')));
    seq.next(stateDir(), noAuth());
    seq.record(stateDir(), { step: '1', result: 'done' }, noAuth());
    expect(seq.next(stateDir(), noAuth()).step.input.laterNeeds.sort()).toEqual(['findings', 'head']);
    seq.record(stateDir(), { step: '2.1', result: 'found' }, noAuth());
    // at echo on pass 1, the whole body comes round again
    expect(seq.next(stateDir(), noAuth()).step.input.laterNeeds.sort()).toEqual(['findings', 'head']);
    seq.record(stateDir(), { step: '2.2', result: 'fixed' }, noAuth());
    seq.next(stateDir(), noAuth());
    seq.record(stateDir(), { step: '2.1', result: 'found' }, noAuth());
    // final pass: nothing comes round again
    expect(seq.next(stateDir(), noAuth()).step.input.laterNeeds).toEqual([]);
  });
});

describe('shipped flag', () => {
  test('becomes true after the last Ship step and before the first after-shipping step', () => {
    seq.start(startOpts(`## Ship\n\n1. alpha\n\n## After shipping\n\n1. hotel\n`));
    const opts = authorizeAll();
    seq.next(stateDir(), opts);
    expect(seq.status(stateDir()).shipped).toBe(false);
    expect(seq.record(stateDir(), { step: '1', result: 'done' }, opts)).toMatchObject({ shipped: true, status: 'running' });
    expect(seq.next(stateDir(), opts).step.primitive).toBe('hotel');
    expect(seq.record(stateDir(), { step: 'a1', result: 'filed' }, opts)).toMatchObject({ status: 'done', shipped: true });
  });
});

describe('outward gate', () => {
  const text = policy('1. alpha\n2. charlie tool=x');
  const run = (opts) => {
    seq.next(stateDir(), opts);
    seq.record(stateDir(), { step: '1', result: 'done' }, opts);
    return seq.next(stateDir(), opts);
  };

  test('an outward step is refused without the sentence, then handed out once it is there', () => {
    seq.start(startOpts(text));
    const n = run(noAuth());
    expect(n).toMatchObject({ action: 'stop', reason: 'not authorized: charlie', step: { id: '2' } });
    expect(seq.status(stateDir())).toMatchObject({ status: 'stuck', stuck: 'not authorized: charlie' });
    expect(seq.next(stateDir(), authorizeAll()).action).toBe('run');
  });

  test('the sentence wrapped across two lines is accepted', () => {
    seq.start(startOpts(text));
    const a = path.join(tmp, 'wrapped.md');
    const cut = seq.AUTHORIZATION_SENTENCE.indexOf(' standing');
    const [head, tail] = [seq.AUTHORIZATION_SENTENCE.slice(0, cut), seq.AUTHORIZATION_SENTENCE.slice(cut)];
    fs.writeFileSync(a, `${head}\n  ${tail.trimStart()}\n`);
    expect(run({ contractsDir, autonomyPath: a, settingsPath: '' }).action).toBe('run');
  });

  test('an unless condition is read from settings.json', () => {
    seq.start(startOpts(policy('1. alpha\n2. bravo')));
    const settings = path.join(tmp, 'settings.json');
    const opts = { contractsDir, autonomyPath: path.join(tmp, 'none.md'), settingsPath: settings };
    fs.writeFileSync(settings, JSON.stringify({ ensemble: { openPullRequest: 'never' } }));
    expect(run(opts).action).toBe('stop');
    fs.writeFileSync(settings, JSON.stringify({ ensemble: { openPullRequest: 'auto' } }));
    expect(seq.next(stateDir(), opts).action).toBe('run');
  });

  test('an unparsable settings file means not authorized, never a throw', () => {
    seq.start(startOpts(policy('1. alpha\n2. bravo')));
    const settings = path.join(tmp, 'settings.json');
    fs.writeFileSync(settings, '{ not json');
    expect(run({ contractsDir, autonomyPath: path.join(tmp, 'none.md'), settingsPath: settings }).action).toBe('stop');
  });
});

describe('open for extension, closed for primitives', () => {
  test('a contract added to the directory runs with no sequencer change', () => {
    writeContract(contractsDir, { primitive: 'newcomer', params: 'size=m', results: 'seen', outward: 'no', needs: 'head', section: 'ship' });
    seq.start(startOpts(policy('1. alpha\n2. newcomer size=l')));
    const { handed, last } = drive(noAuth(), { 1: 'done', 2: 'seen' });
    expect(handed.map((h) => h.id)).toEqual(['1', '2']);
    expect(last).toMatchObject({ action: 'done' });
  });

  // A primitive is "named" as a bare word or quoted string. Property access (`out.push(x)`,
  // `.merge(`) is ordinary JS, not a naming, so a preceding `.` is excluded.
  const namesPrimitive = (name) => new RegExp(`(?<![\\w.-])${name}(?![\\w-])`);

  test('the primitive-name guard flags words and quoted names but not method calls', () => {
    expect("case 'release':").toMatch(namesPrimitive('release'));
    expect('const a = "merge";').toMatch(namesPrimitive('merge'));
    expect("x === 'push'").toMatch(namesPrimitive('push'));
    expect('arr.push(x)').not.toMatch(namesPrimitive('push'));
    expect('db.merge(x); this.release()').not.toMatch(namesPrimitive('merge'));
    expect('db.merge(x); this.release()').not.toMatch(namesPrimitive('release'));
  });

  test('the module source names no primitive (names read from the contracts directory)', () => {
    const real = seq.loadPrimitives(path.join(__dirname, '..', 'contracts'));
    const names = [...real.contracts.keys()];
    const results = new Set([...real.contracts.values()].flatMap((c) => c.results));
    const source = fs
      .readFileSync(SCRIPT, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    // `run` is also the ordinary action word `next` returns; it is checked as a quoted whole
    // only when no contract named it (a contract directory today may or may not hold it).
    // `none` is likewise generic: the sequencer's own empty-value and no-policy sentinel, which a
    // contract (close-issue) may also declare as a result word.
    const generic = new Set(['run', 'stop', 'wait', 'done', 'none']);
    for (const name of names.filter((n) => !generic.has(n))) {
      expect(source).not.toMatch(namesPrimitive(name));
    }
    for (const word of [...results].filter((w) => !generic.has(w))) {
      expect(source).not.toMatch(new RegExp(`['"\`]${word}['"\`]`));
    }
  });
});

describe('atomic writes', () => {
  test('state is written through a temp file and no temp file remains', () => {
    seq.start(startOpts(policy('1. alpha')));
    seq.next(stateDir(), noAuth());
    seq.record(stateDir(), { step: '1', result: 'done' }, noAuth());
    expect(fs.readdirSync(stateDir())).toEqual(['shipped.json']);
    expect(() => JSON.parse(fs.readFileSync(path.join(stateDir(), 'shipped.json'), 'utf8'))).not.toThrow();
  });
});

describe('authorization', () => {
  const auth = (text, autonomy, settings) => {
    const a = path.join(tmp, 'a.md');
    const st = path.join(tmp, 'st.json');
    if (autonomy != null) fs.writeFileSync(a, autonomy);
    if (settings != null) fs.writeFileSync(st, JSON.stringify(settings));
    return seq.authorization(text, contracts, { autonomyPath: a, settingsPath: st });
  };
  const text = policy('1. alpha\n2. bravo\n3. repeat until=clean\n   - delta\n4. charlie tool=x');

  test('without the sentence only the outward step is refused; an unless that holds is not', () => {
    expect(auth(text, null, { ensemble: { openPullRequest: 'auto' } })).toEqual({ sentence: 'absent', refused: ['charlie'] });
    expect(auth(text, null, {}).refused).toEqual(['bravo', 'charlie']);
  });

  test('with the sentence nothing is refused', () => {
    expect(auth(text, seq.AUTHORIZATION_SENTENCE, {})).toEqual({ sentence: 'present', refused: [] });
  });

  // The tests above write the sentence from the constant; these read the autonomy.md that ships.
  test.each(['.claude/rules/autonomy.md', 'packages/core/templates/claude-directory/rules/autonomy.md'])(
    'the shipped %s carries the sentence', (rel) => {
      const r = seq.authorization(text, contracts, {
        autonomyPath: path.join(__dirname, '..', '..', '..', rel),
        settingsPath: path.join(tmp, 'none.json'),
      });
      expect(r).toEqual({ sentence: 'present', refused: [] });
    });

  test('CLI prints one JSON line', () => {
    const p = path.join(tmp, 'ship.md');
    fs.writeFileSync(p, text);
    const r = spawnSync('node', [SCRIPT, 'authorization', '--policy', p, '--contracts', contractsDir,
      '--autonomy', path.join(tmp, 'none.md'), '--settings', path.join(tmp, 'none.json')], { encoding: 'utf8' });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ sentence: 'absent', refused: ['bravo', 'charlie'] });
  });
});

describe('detach-on', () => {
  const cleanEnv = () => {
    const e = { ...process.env };
    delete e.GIT_DIR;
    delete e.GIT_WORK_TREE;
    delete e.GIT_INDEX_FILE;
    return e;
  };
  const git = (cwd, ...args) => {
    const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnv() });
    if (r.status !== 0) throw new Error(`git ${args.join(' ')}: ${r.stderr}`);
    return r.stdout.trim();
  };
  const tracked = () => path.join(stateDir(), 'shipped.json');
  const POLICY = policy('1. alpha\n2. mike\n3. india');
  const authOpts = () => authorizeAll();

  beforeEach(() => {
    writeContract(contractsDir, {
      primitive: 'mike', params: '', results: 'merged, blocked', 'detach-on': 'merged, bogus', outward: 'no', section: 'ship',
    });
  });

  // A repo under tmp, state dir inside it at <repo>/.trd-state/f.
  function makeRepo() {
    const root = path.join(tmp, 'repo');
    fs.mkdirSync(root);
    git(root, 'init', '-q', '-b', 'main');
    git(root, 'config', 'user.email', 't@example.com');
    git(root, 'config', 'user.name', 't');
    fs.writeFileSync(path.join(root, 'README'), 'x');
    git(root, 'add', '.');
    git(root, 'commit', '-q', '-m', 'init');
    git(root, 'checkout', '-q', '-b', 'feature');
    return fs.realpathSync(root);
  }
  const repoState = (root) => path.join(root, '.trd-state', 'f');
  function startIn(root) {
    const p = path.join(tmp, 'ship.md');
    fs.writeFileSync(p, POLICY);
    const o = { stateDir: repoState(root), policyPath: p, contractsDir, work: { kind: 'feature', id: 'f', trd: 'docs/TRD/f.md', branch: 'feature' } };
    expect(seq.start(o).ok).toBe(true);
    return o;
  }
  const handOut = (root, id, opts) => expect(seq.next(repoState(root), opts).step.id).toBe(id);
  const step = (root, id, result, opts) => {
    handOut(root, id, opts);
    return seq.record(repoState(root), { step: id, result }, opts);
  };

  test('only results listed in detach-on are kept by the loader', () => {
    expect(seq.loadPrimitives(contractsDir).contracts.get('mike').detachOn).toEqual(['merged']);
  });

  const REF = 'refs/ensemble/records/f';
  const onRef = (root, file = 'shipped.json') => JSON.parse(git(root, 'show', `${REF}:${file}`));
  const shipDir = (root) => path.join(root, '.git', 'ensemble', 'ship');

  test('recording a detach-on result writes shipped.json on the records ref; the tracked file is never written again and no folder appears', () => {
    const root = makeRepo();
    startIn(root);
    const opts = authOpts();
    step(root, '1', 'done', opts);
    const file = path.join(repoState(root), 'shipped.json');
    handOut(root, '2', opts); // next() still writes the tracked file; only record() detaches
    const before = fs.readFileSync(file, 'utf8');
    const r = seq.record(repoState(root), { step: '2', result: 'merged' }, opts);
    const expected = `${REF}:shipped.json`;
    expect(r.recordPath).toBe(expected);
    expect(onRef(root)).toMatchObject({ detached: true, cursor: { step: '3', pass: 1 }, recordRef: REF, work: { branch: 'feature', forge_feature_id: process.env.FORGE_FEATURE_ID || null } });
    const r3 = step(root, '3', 'gone', opts);
    expect(r3.recordPath).toBe(expected);
    expect(onRef(root)).toMatchObject({ status: 'done', shipped: true });
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
    expect(seq.status(repoState(root))).toMatchObject({ status: 'done', shipped: true, recordPath: expected });
    expect(fs.existsSync(shipDir(root))).toBe(false);
  });

  test('a fixture detached folder with no ref is read by status, resumed by start --resume, and its next save lands on the ref', () => {
    const root = makeRepo();
    const o = startIn(root);
    const opts = authOpts();
    step(root, '1', 'done', opts);
    // Build what an older run left: a detached record in the folder, its pointer, no ref, no tracked file.
    const recordDirs = require('./ship-record-dir');
    const run = JSON.parse(fs.readFileSync(path.join(repoState(root), 'shipped.json'), 'utf8'));
    const dir = recordDirs.recordDir(repoState(root));
    const file = path.join(dir, `${recordDirs.safeName(run.startedAt)}.json`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ ...run, detached: true, recordPath: file }));
    recordDirs.writePointer(repoState(root), { startedAt: run.startedAt, work: run.work });
    fs.rmSync(path.join(root, '.trd-state'), { recursive: true, force: true });
    expect(spawnSync('git', ['show-ref', REF], { cwd: root }).status).not.toBe(0);

    expect(seq.status(repoState(root))).toMatchObject({ status: 'running', recordPath: file, cursor: { step: '2', pass: 1 } });
    expect(seq.start({ ...o, resume: true })).toMatchObject({ ok: true, resumed: true });
    const r = step(root, '2', 'merged', opts);
    expect(r.recordPath).toBe(`${REF}:shipped.json`);
    expect(onRef(root)).toMatchObject({ detached: true, startedAt: run.startedAt, cursor: { step: '3', pass: 1 } });
    // The folder copy is now the older one; the ref's wins.
    expect(seq.status(repoState(root))).toMatchObject({ recordPath: `${REF}:shipped.json`, cursor: { step: '3', pass: 1 } });
  });

  test('a save that cannot reach the ref falls back to the detached folder and the pointer', () => {
    // A state dir outside .trd-state/<slug> cannot use the ref; the old file rule holds.
    const root = makeRepo();
    const sd = path.join(root, 'elsewhere', 'f');
    const p = path.join(tmp, 'ship.md');
    fs.writeFileSync(p, POLICY);
    const o = { stateDir: sd, policyPath: p, contractsDir, work: { kind: 'feature', id: 'f', trd: 'docs/TRD/f.md', branch: 'feature' } };
    expect(seq.start(o).ok).toBe(true);
    const opts = authOpts();
    seq.next(sd, opts);
    seq.record(sd, { step: '1', result: 'done' }, opts);
    seq.next(sd, opts);
    const r = seq.record(sd, { step: '2', result: 'merged' }, opts);
    expect(r.recordPath).toBe(path.join(shipDir(root), 'f', `${JSON.parse(fs.readFileSync(path.join(sd, 'shipped.json'), 'utf8')).startedAt.replace(/[:.]/g, '-')}.json`));
    expect(fs.existsSync(path.join(shipDir(root), 'f', 'current.json'))).toBe(true);
    expect(spawnSync('git', ['show-ref', REF], { cwd: root }).status).not.toBe(0);
  });

  test('a blocked (non-detach) result keeps the tracked file', () => {
    const root = makeRepo();
    startIn(root);
    const opts = authOpts();
    step(root, '1', 'done', opts);
    const r = step(root, '2', 'blocked', opts);
    expect(r.recordPath).toBe(path.join(repoState(root), 'shipped.json'));
  });

  test('a contract without detach-on in a git repo keeps only the tracked file (FIX-002 acceptance 4)', () => {
    const root = makeRepo();
    const p = path.join(tmp, 'ship.md');
    fs.writeFileSync(p, policy('1. alpha\n2. india'));
    const o = { stateDir: repoState(root), policyPath: p, contractsDir, work: { kind: 'feature', id: 'f', trd: 'docs/TRD/f.md', branch: 'feature' } };
    expect(seq.start(o).ok).toBe(true);
    const opts = authOpts();
    const r1 = step(root, '1', 'done', opts);
    const r2 = step(root, '2', 'gone', opts);
    const file = path.join(repoState(root), 'shipped.json');
    expect(r1.recordPath).toBe(file);
    expect(r2.recordPath).toBe(file);
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(saved.detached).toBeUndefined();
    expect(saved.cursor).not.toEqual({ step: '1', pass: 1 }); // the tracked file carries the progress
    expect(seq.status(repoState(root))).toMatchObject({ status: 'done', shipped: true, recordPath: file });
    // No detached run record was written under the git common dir (only the pointer may be).
    const folder = path.join(root, '.git', 'ensemble', 'ship', 'f');
    const records = fs.existsSync(folder) ? fs.readdirSync(folder).filter((n) => n !== 'current.json') : [];
    expect(records).toEqual([]);
  });

  test('status still reads the detached record after the branch is merged and deleted', () => {
    const root = makeRepo();
    const o = startIn(root);
    const opts = authOpts();
    step(root, '1', 'done', opts);
    handOut(root, '2', opts);
    git(root, 'add', '-f', '.trd-state');
    git(root, 'commit', '-q', '-m', 'pre-merge record');
    seq.record(repoState(root), { step: '2', result: 'merged' }, opts);
    git(root, 'checkout', '-q', 'main');
    git(root, 'merge', '-q', '--ff-only', 'feature');
    git(root, 'branch', '-q', '-D', 'feature');
    // The tracked file as merged is the pre-merge record; the external one completes it.
    expect(JSON.parse(fs.readFileSync(path.join(repoState(root), 'shipped.json'), 'utf8')).cursor.step).toBe('2');
    step(root, '3', 'gone', opts);
    const st = seq.status(repoState(root));
    expect(st).toMatchObject({ status: 'done', shipped: true });
    expect(o.stateDir).toBe(repoState(root));
  });

  test('a record never committed before the merge is still found after the branch is deleted', () => {
    const root = makeRepo();
    const o = startIn(root);
    const opts = authOpts();
    step(root, '1', 'done', opts);
    step(root, '2', 'merged', opts);
    // Nothing under .trd-state was ever committed: deleting the branch's checkout loses the
    // tracked file entirely.
    git(root, 'checkout', '-q', 'main');
    git(root, 'branch', '-q', '-D', 'feature');
    fs.rmSync(path.join(root, '.trd-state'), { recursive: true, force: true });
    expect(seq.status(repoState(root))).toMatchObject({ status: 'running', shipped: false, cursor: { step: '3', pass: 1 } });
    // A plain start is a fresh run; start --resume continues the detached one.
    expect(seq.start({ ...o, resume: true })).toMatchObject({ ok: true, resumed: true });
    step(root, '3', 'gone', opts);
    expect(seq.status(repoState(root))).toMatchObject({ status: 'done', shipped: true });
  });

  describe('detach-on-data', () => {
    const REC = (root) => path.join(root, '.git', 'ensemble', 'ship', 'f');
    beforeEach(() => {
      writeContract(contractsDir, {
        primitive: 'mike', params: '', results: 'merged, blocked', 'detach-on': 'merged', 'detach-on-data': 'merged, other', outward: 'no', section: 'ship',
      });
    });
    const startOpts2 = (root, branch) => {
      const o = startIn(root);
      return { ...o, work: { ...o.work, branch } };
    };

    test('a stop carrying data.merged detaches; a resume from main after the branch is gone continues at that step', () => {
      const root = makeRepo();
      const o = startIn(root);
      const opts = authOpts();
      step(root, '1', 'done', opts);
      handOut(root, '2', opts);
      fs.writeFileSync(path.join(repoState(root), 'custody.json'), JSON.stringify({ anchor: 1 }));
      const r = seq.record(repoState(root), { step: '2', result: 'stop', data: { merged: true }, reason: 'link failed' }, opts);
      const startedAt = JSON.parse(fs.readFileSync(path.join(repoState(root), 'shipped.json'), 'utf8')).startedAt;
      expect(r.recordPath).toBe(`${REF}:shipped.json`);
      expect(onRef(root)).toMatchObject({ detached: true, startedAt });
      expect(r.custodyDetach).toMatchObject({ ok: true, action: 'detached' });
      expect(fs.existsSync(REC(root))).toBe(false);
      expect(seq.status(repoState(root)).custodyPath).toBe(r.custodyDetach.path);

      git(root, 'checkout', '-q', 'main');
      git(root, 'branch', '-q', '-D', 'feature');
      fs.rmSync(path.join(root, '.trd-state'), { recursive: true, force: true });
      expect(seq.start({ ...o, resume: true })).toMatchObject({ ok: true, resumed: true });
      const st = seq.status(repoState(root));
      expect(st).toMatchObject({ status: 'stuck', cursor: { step: '2', pass: 1 } });
      expect(st.steps.find((x) => x.id === '1').result).toBe('done');
      handOut(root, '2', opts); // the stopped step is handed out again
    });

    test('a finished detached run of another branch is not resumed; the new run is a fresh tracked run', () => {
      const root = makeRepo();
      const o = startIn(root);
      const opts = authOpts();
      step(root, '1', 'done', opts);
      step(root, '2', 'merged', opts);
      step(root, '3', 'gone', opts);
      fs.rmSync(path.join(root, '.trd-state'), { recursive: true, force: true });
      const r = seq.start({ ...o, work: { ...o.work, branch: 'new-branch' }, resume: true });
      expect(r.resumed).toBeUndefined();
      expect(r.status).toBe('running');
      expect(seq.status(repoState(root))).toMatchObject({ status: 'running', cursor: { step: '1', pass: 1 } });
      // The ref still holds the finished earlier run; with no tracked file it is what status finds.
      fs.rmSync(path.join(root, '.trd-state'), { recursive: true, force: true });
      expect(seq.status(repoState(root))).toMatchObject({ status: 'done', shipped: true });
    });

    test('a stop without the data key keeps the tracked file', () => {
      const root = makeRepo();
      startIn(root);
      const opts = authOpts();
      step(root, '1', 'done', opts);
      handOut(root, '2', opts);
      const r = seq.record(repoState(root), { step: '2', result: 'stop', data: { merged: false } }, opts);
      expect(r.recordPath).toBe(path.join(repoState(root), 'shipped.json'));
      expect(r.custodyDetach).toBeUndefined();
      expect(fs.existsSync(REC(root))).toBe(false); // start writes no pointer
      expect(spawnSync('git', ['show-ref', REF], { cwd: root }).status).not.toBe(0);
    });

    test('a resume with a different kind, id or branch than the detached record starts fresh', () => {
      const root = makeRepo();
      const o = startOpts2(root, 'feature');
      const opts = authOpts();
      step(root, '1', 'done', opts);
      step(root, '2', 'merged', opts);
      fs.rmSync(path.join(root, '.trd-state'), { recursive: true, force: true });
      expect(seq.start({ ...o, work: { ...o.work, branch: null }, resume: true }).resumed).toBeUndefined();
    });
  });

  test('without --resume, start ignores a detached record and begins a fresh run', () => {
    const root = makeRepo();
    const o = startIn(root);
    const opts = authOpts();
    step(root, '1', 'done', opts);
    step(root, '2', 'merged', opts);
    fs.rmSync(path.join(root, '.trd-state'), { recursive: true, force: true });
    const r = seq.start(o);
    expect(r.ok).toBe(true);
    expect(r.resumed).toBeUndefined();
    expect(JSON.parse(fs.readFileSync(tracked2(root), 'utf8')).cursor).toEqual({ step: '1', pass: 1 });
  });
  const tracked2 = (root) => path.join(repoState(root), 'shipped.json');

  test('outside a git repo the tracked file is used', () => {
    startOpts(POLICY);
    expect(seq.start(startOpts(POLICY)).ok).toBe(true);
    const opts = authOpts();
    const first = seq.next(stateDir(), opts);
    seq.record(stateDir(), { step: first.step.id, result: 'done' }, opts);
    const n = seq.next(stateDir(), opts);
    const r = seq.record(stateDir(), { step: n.step.id, result: 'merged' }, opts);
    expect(r.recordPath).toBe(tracked());
    expect(JSON.parse(fs.readFileSync(tracked(), 'utf8')).detached).toBeUndefined();
  });

  test('a new run with a different startedAt never reads the old external record', () => {
    const root = makeRepo();
    startIn(root);
    const opts = authOpts();
    step(root, '1', 'done', opts);
    step(root, '2', 'merged', opts);
    const file = path.join(repoState(root), 'shipped.json');
    const fresh = JSON.parse(fs.readFileSync(file, 'utf8'));
    fresh.startedAt = '2099-01-01T00:00:00.000Z';
    fresh.cursor = { step: '1', pass: 1 };
    fs.writeFileSync(file, JSON.stringify(fresh));
    const st = seq.status(repoState(root));
    expect(st.status).not.toBe('done');
    expect(st.cursor).toEqual({ step: '1', pass: 1 });
    expect(st.recordPath).toBe(file);
  });
});

describe('CLI', () => {
  const cli = (args) => {
    const r = spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8' });
    return { code: r.status, out: r.stdout.trim() ? JSON.parse(r.stdout) : null, err: r.stderr };
  };

  test('start, next, record, status, parse each print one JSON line', () => {
    const p = path.join(tmp, 'ship.md');
    fs.writeFileSync(p, policy('1. alpha\n2. india'));
    const common = ['--contracts', contractsDir];
    expect(cli(['parse', '--policy', p, ...common]).out).toMatchObject({ policy: 'ship.md', errors: [] });
    const s = cli(['start', '--state-dir', stateDir(), '--policy', p, '--kind', 'feature', '--id', 'f', ...common]);
    expect(s).toMatchObject({ code: 0, out: { ok: true, status: 'running' } });
    const n = cli(['next', '--state-dir', stateDir(), ...common]);
    expect(n.out).toMatchObject({ action: 'run', step: { id: '1' } });
    const r = cli(['record', '--state-dir', stateDir(), '--step', '1', '--result', 'done', '--data', '{"head":"abc"}', ...common]);
    expect(r.out).toMatchObject({ ok: true });
    expect(cli(['status', '--state-dir', stateDir()]).out.steps[0]).toMatchObject({ id: '1', result: 'done' });
    expect(cli(['record', '--state-dir', stateDir(), '--step', '2', '--result', 'gone', '--data', 'x', ...common]).out.reason).toMatch(/not valid JSON/);
  });

  test('a usage error exits 2', () => {
    const r = cli(['bogus']);
    expect(r.code).toBe(2);
    expect(r.err).toMatch(/usage/);
  });
});

describe('step-level recovery loop (loop-on / loop-via / loop-rounds)', () => {
  const LISTED = '1. alpha\n2. delta\n3. echo format=md\n4. wait-ci\n5. kilo\n6. india';
  const idsOf = (r) => r.handed.map((h) => h.id);
  const run = (text, results, extra = {}) => {
    seq.start(startOpts(policy(text), extra));
    return drive(noAuth(), results);
  };
  const base = { 1: 'done', 2: 'clean', 3: 'fixed', 4: 'passed' };

  test('rounds=2 pass sequence: owner, round 1, owner, round 2 (final), owner, stuck', () => {
    const r = run(LISTED, { ...base, 5: 'red', '5.1': 'found', '5.2': 'fixed', '5.3': 'done', '5.4': 'passed' });
    expect(idsOf(r)).toEqual(['1', '2', '3', '4', '5', '5.1', '5.2', '5.3', '5.4', '5', '5.1', '5.2', '5.3', '5.4', '5']);
    expect(r.handed.filter((h) => h.final).map((h) => h.id)).toEqual(['5.1', '5.2', '5.3', '5.4']);
    expect(r.last).toMatchObject({ status: 'stuck', reason: 'step 5 (kilo) loop ended after 2 rounds: step 5 (kilo) recorded red' });
    expect(seq.next(stateDir(), noAuth()).step.id).toBe('5');
  });

  test('the owner succeeding on pass 2 advances to the next top-level step', () => {
    const r = run(LISTED, { ...base, 5: ['red', 'ok'], '5.1': 'found', '5.2': 'fixed', '5.3': 'done', '5.4': 'passed', 6: 'gone' });
    expect(idsOf(r)).toEqual(['1', '2', '3', '4', '5', '5.1', '5.2', '5.3', '5.4', '5', '6']);
    expect(seq.status(stateDir()).status).toBe('done');
  });

  test('a body stops-on result starts the next round, and on the last round stops', () => {
    const r = run(LISTED, { ...base, 5: 'red', '5.1': 'found', '5.2': 'fixed', '5.3': 'done', '5.4': 'failed' });
    expect(idsOf(r)).toEqual(['1', '2', '3', '4', '5', '5.1', '5.2', '5.3', '5.4', '5.1', '5.2', '5.3', '5.4']);
    expect(r.last).toMatchObject({ status: 'stuck', reason: 'step 5 (kilo) loop ended after 2 rounds: step 5.4 (wait-ci) recorded failed' });
  });

  test('a body repeat-until result hands the owner out again', () => {
    const r = run(LISTED, { ...base, 5: ['red', 'ok'], '5.1': 'clean', 6: 'gone' });
    expect(idsOf(r)).toEqual(['1', '2', '3', '4', '5', '5.1', '5', '6']);
  });

  test('loop body params equal the earlier listed step\'s', () => {
    const { steps } = seq.parse(policy(LISTED), contracts);
    const owner = steps[4];
    expect(owner.loop).toMatchObject({ on: ['red'], rounds: 2 });
    expect(owner.loop.body.map((b) => [b.id, b.primitive])).toEqual([['5.1', 'delta'], ['5.2', 'echo'], ['5.3', 'alpha'], ['5.4', 'wait-ci']]);
    expect(owner.loop.body[1].params).toEqual({ format: 'md' });
    expect(owner.loop.body[1].params).not.toBe(steps[2].params);
    seq.start(startOpts(policy('1. alpha\n2. delta bar=low\n3. echo\n4. wait-ci\n5. kilo')));
    const state = JSON.parse(fs.readFileSync(path.join(stateDir(), 'shipped.json'), 'utf8'));
    expect(state.steps[4].loop.body[0].params).toEqual({ bar: 'low' });
  });

  test('a repeat body counts as listed, and the nearest earlier step wins', () => {
    const { steps, errors } = seq.parse(policy('1. alpha\n2. repeat rounds=1\n   - delta bar=low\n   - echo\n   - wait-ci\n3. kilo rounds=1'), contracts);
    expect(errors).toEqual([]);
    expect(steps[2].loop.rounds).toBe(1);
    expect(steps[2].loop.body[0].params).toEqual({ bar: 'low' });
  });

  test.each([
    ['a loop-via primitive is not listed before the owner', '1. alpha\n2. delta\n3. kilo\n4. echo\n5. wait-ci', { 1: 'done', 2: 'clean', 3: 'red' }, 'step 3'],
    ['rounds=0', '1. alpha\n2. delta\n3. echo\n4. wait-ci\n5. kilo rounds=0', { 1: 'done', 2: 'clean', 3: 'fixed', 4: 'passed', 5: 'red' }, 'step 5'],
  ])('no loop when %s: red stops as today', (_n, text, results, owner) => {
    expect(errorsOf(policy(text))).toEqual([]);
    expect(seq.parse(policy(text), contracts).steps.some((s) => s.loop)).toBe(false);
    seq.start(startOpts(policy(text)));
    const r = drive(noAuth(), results);
    expect(r.last).toMatchObject({ status: 'stuck', reason: `${owner} (kilo) recorded red; the run stops here` });
  });

  test('no loop inside a repeat: the repeat already loops', () => {
    const { steps, errors } = seq.parse(policy('1. alpha\n2. repeat until=ok\n   - delta\n   - echo\n   - wait-ci\n   - kilo'), contracts);
    expect(errors).toEqual([]);
    expect(steps[1].body.every((b) => !b.loop)).toBe(true);
  });

  test('a rounds that is not a whole number is a parse error', () => {
    expect(errorsOf(policy('1. alpha\n2. delta\n3. echo\n4. wait-ci\n5. kilo rounds=two'))[0]).toMatch(/^line \d+: rounds must be a whole number/);
  });

  test('a snapshot step without loop stops on the loop-on result as today', () => {
    seq.start(startOpts(policy(LISTED)));
    const file = path.join(stateDir(), 'shipped.json');
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    delete state.steps[4].loop;
    fs.writeFileSync(file, JSON.stringify(state));
    const r = drive(noAuth(), { ...base, 5: 'red' });
    expect(r.last).toMatchObject({ status: 'stuck', reason: 'step 5 (kilo) recorded red; the run stops here' });
  });

  test('the bound comes from the snapshot, not the contract', () => {
    seq.start(startOpts(policy(LISTED)));
    writeContract(contractsDir, { ...CONTRACTS.kilo, params: 'rounds=9' });
    const r = drive(noAuth(), { ...base, 5: 'red', '5.1': 'found', '5.2': 'fixed', '5.3': 'done', '5.4': 'passed' });
    expect(r.last.reason).toMatch(/loop ended after 2 rounds/);
  });

  test('status flags loop steps', () => {
    seq.start(startOpts(policy(LISTED)));
    const flagged = seq.status(stateDir()).steps.filter((s) => s.loop).map((s) => s.id);
    expect(flagged).toEqual(['5.1', '5.2', '5.3', '5.4']);
  });

  test('authorization walks loop bodies (outward: no, so they never add a refusal)', () => {
    expect(seq.authorization(policy(LISTED + '\n7. charlie tool=x'), contracts, noAuth())).toEqual({ sentence: 'absent', refused: ['charlie'] });
  });

  test('laterNeeds counts the loop body only while a round is left', () => {
    seq.start(startOpts(policy('1. alpha\n2. delta\n3. echo\n4. wait-ci\n5. kilo rounds=1')));
    const step = (id, result) => {
      const n = seq.next(stateDir(), noAuth());
      expect(n.step.id).toBe(id);
      const needs = n.step.input.laterNeeds.slice().sort();
      seq.record(stateDir(), { step: id, result }, noAuth());
      return needs;
    };
    step('1', 'done'); step('2', 'clean'); step('3', 'fixed'); step('4', 'passed');
    expect(step('5', 'red')).toEqual(['findings', 'head']); // a round is left: delta and echo come next
    expect(step('5.1', 'found')).toEqual(['findings']); // echo is still to come
    step('5.2', 'fixed'); step('5.3', 'done'); step('5.4', 'passed');
    expect(step('5', 'ok')).toEqual([]); // the last attempt: no round left, nothing later
  });

  describe('a loop-on list (red, moved)', () => {
    const KILO2 = { ...CONTRACTS.kilo, results: 'ok, red, moved', 'stops-on': 'red, moved', 'loop-on': 'red, moved' };
    const body = { '5.1': 'found', '5.2': 'fixed', '5.3': 'done', '5.4': 'passed' };

    test('parses: loopOn is the first word, loopOnAll the list', () => {
      writeContract(contractsDir, KILO2);
      const { contracts: cs, errors } = seq.loadPrimitives(contractsDir);
      expect(errors).toEqual([]);
      expect(cs.get('kilo')).toMatchObject({ loopOn: 'red', loopOnAll: ['red', 'moved'] });
    });

    test('a word missing from stops-on is refused', () => {
      writeContract(contractsDir, { ...KILO2, 'stops-on': 'red' });
      expect(seq.loadPrimitives(contractsDir).errors.join('\n')).toMatch(/loop-on "moved" must also be listed in stops-on/);
    });

    test('recording moved runs the loop body, and the last round ends stuck naming the bound', () => {
      writeContract(contractsDir, KILO2);
      const r = run(LISTED, { ...base, 5: 'moved', ...body });
      expect(idsOf(r)).toEqual(['1', '2', '3', '4', '5', '5.1', '5.2', '5.3', '5.4', '5', '5.1', '5.2', '5.3', '5.4', '5']);
      expect(r.last).toMatchObject({ status: 'stuck', reason: 'step 5 (kilo) loop ended after 2 rounds: step 5 (kilo) recorded moved' });
    });

    test('the snapshot saves the whole list; one hand-edited to the old string "red" still loops on moved', () => {
      writeContract(contractsDir, KILO2);
      seq.start(startOpts(policy(LISTED)));
      const file = path.join(stateDir(), 'shipped.json');
      const state = JSON.parse(fs.readFileSync(file, 'utf8'));
      expect(state.steps[4].loop.on).toEqual(['red', 'moved']);
      state.steps[4].loop.on = 'red'; // the shape saved before the whole list was written
      fs.writeFileSync(file, JSON.stringify(state));
      const r = drive(noAuth(), { ...base, 5: ['moved', 'ok'], ...body, 6: 'gone' });
      expect(idsOf(r)).toEqual(['1', '2', '3', '4', '5', '5.1', '5.2', '5.3', '5.4', '5', '6']);
    });

    test('next gives a loop owner input.loop with roundsLeft dropping per attempt; others get null', () => {
      writeContract(contractsDir, KILO2);
      seq.start(startOpts(policy(LISTED)));
      const seen = {};
      const step = (id, result) => {
        const n = seq.next(stateDir(), noAuth());
        expect(n.step.id).toBe(id);
        (seen[id] = seen[id] || []).push(n.step.input.loop);
        seq.record(stateDir(), { step: id, result }, noAuth());
      };
      step('1', 'done'); step('2', 'clean'); step('3', 'fixed'); step('4', 'passed');
      step('5', 'moved'); step('5.1', 'found'); step('5.2', 'fixed'); step('5.3', 'done'); step('5.4', 'passed');
      step('5', 'moved'); step('5.1', 'found'); step('5.2', 'fixed'); step('5.3', 'done'); step('5.4', 'passed');
      step('5', 'moved');
      expect(seen['5']).toEqual([
        { on: ['red', 'moved'], roundsLeft: 2 },
        { on: ['red', 'moved'], roundsLeft: 1 },
        { on: ['red', 'moved'], roundsLeft: 0 },
      ]);
      expect(seen['1']).toEqual([null]);
      expect(seen['5.1']).toEqual([null, null]);
    });

    test('a contract declaring a parameter named loop is refused', () => {
      writeContract(contractsDir, { primitive: 'papa', params: 'loop=', results: 'ok', outward: 'no', section: 'ship' });
      expect(seq.loadPrimitives(contractsDir).errors.join('\n')).toMatch(/parameter "loop" is reserved/);
    });
  });

  describe('loader errors', () => {
    const errs = (fields) => {
      writeContract(contractsDir, { primitive: 'papa', params: 'rounds=2', results: 'ok, red', 'stops-on': 'red', outward: 'no', section: 'ship', ...fields });
      return seq.loadPrimitives(contractsDir).errors.join('\n');
    };
    test('loop-on not in stops-on', () => expect(errs({ 'loop-on': 'ok', 'loop-via': 'echo', 'loop-rounds': 'rounds' })).toMatch(/loop-on "ok" must also be listed in stops-on/));
    test('unknown loop-via primitive', () => expect(errs({ 'loop-on': 'red', 'loop-via': 'nope', 'loop-rounds': 'rounds' })).toMatch(/unknown primitive "nope"/));
    test('outward loop-via primitive', () => expect(errs({ 'loop-on': 'red', 'loop-via': 'charlie', 'loop-rounds': 'rounds' })).toMatch(/"charlie" must be outward: no/));
    test('loop-declaring loop-via primitive', () => expect(errs({ 'loop-on': 'red', 'loop-via': 'kilo', 'loop-rounds': 'rounds' })).toMatch(/"kilo" declares a loop of its own/));
    test('loop-rounds naming no param', () => expect(errs({ 'loop-on': 'red', 'loop-via': 'echo', 'loop-rounds': 'nope' })).toMatch(/loop-rounds names "nope"/));
    test('a partial set of keys', () => expect(errs({ 'loop-on': 'red' })).toMatch(/go together/));
    test('loop-rounds whose default is not a whole number', () => expect(errs({ params: 'rounds=two', 'loop-on': 'red', 'loop-via': 'echo', 'loop-rounds': 'rounds' })).toMatch(/loop-rounds parameter "rounds" must default to a whole number, not "two"/));
    test('loop-rounds with a whole-number default loads cleanly', () => expect(errs({ params: 'rounds=3', 'loop-on': 'red', 'loop-via': 'echo', 'loop-rounds': 'rounds' })).not.toMatch(/papa/));
  });
});

describe('reproof', () => {
  const cli = (args) => {
    const r = spawnSync('node', [SCRIPT, ...args], { encoding: 'utf8' });
    return { code: r.status, out: r.stdout.trim() ? JSON.parse(r.stdout) : null };
  };
  const common = () => ['--contracts', contractsDir];
  const shippedFile = () => path.join(stateDir(), 'shipped.json');
  const readRecord = () => JSON.parse(fs.readFileSync(shippedFile(), 'utf8'));
  const startRun = () => {
    const p = path.join(tmp, 'ship.md');
    fs.writeFileSync(p, policy('1. alpha\n2. india'));
    cli(['start', '--state-dir', stateDir(), '--policy', p, '--kind', 'feature', '--id', 'f', ...common()]);
  };
  const handOut = () => cli(['next', '--state-dir', stateDir(), ...common()]);
  const line = (o) => JSON.stringify({ action: 'reverify', ...o });
  const reverifiedFile = (criteria, extra = {}) => {
    const f = path.join(tmp, 'verification-state.json');
    fs.writeFileSync(f, JSON.stringify({ criteria, outcome: 'satisfied', ...extra }));
    return f;
  };
  const reproof = (custody, reverified, startedAt, more = []) =>
    cli(['reproof', '--state-dir', stateDir(), '--custody', custody, '--reverified', reverified, '--started-at', startedAt, ...more]);
  const before = () => new Date(Date.now() - 5000).toISOString();

  test('start writes an empty reproof block', () => {
    startRun();
    expect(readRecord().reproof).toEqual({ count: 0, runs: [] });
  });

  test('two runs are appended with every field; the second has a retried and an unmet criterion', () => {
    startRun();
    handOut();
    const t1 = before();
    const r1 = reproof(line({ ids: ['FS-2', 'FS-5'], differing: ['src/a.js'], excused: [] }),
      reverifiedFile([{ id: 'FS-2', status: 'met' }, { id: 'FS-5', status: 'met', retried: true }]), t1);
    expect(r1.out).toMatchObject({ ok: true, count: 1 });
    const t2 = before();
    reproof(line({ ids: ['FS-2', 'FS-5'], differing: ['src/a.js', 'src/a.test.js'], excused: ['x.js'] }),
      reverifiedFile([{ id: 'FS-2', status: 'met' }, { id: 'FS-5', status: 'unmet', retried: true }], { outcome: 'stalled' }), t2,
      ['--outcome', 'partial']);
    const rec = readRecord();
    expect(rec.reproof.count).toBe(2);
    expect(rec.reproof.runs[0]).toEqual({
      step: '1', primitive: 'alpha', pass: 1, criteria: ['FS-2', 'FS-5'],
      met: [{ id: 'FS-2', retried: false }, { id: 'FS-5', retried: true }], outcome: 'satisfied',
      custody: { action: 'reverify', classes: ['shipped'], differing: ['src/a.js'], excused: [] },
      startedAt: t1, endedAt: expect.any(String), durationSeconds: expect.any(Number),
    });
    expect(rec.reproof.runs[0].durationSeconds).toBeGreaterThanOrEqual(4);
    const second = rec.reproof.runs[1];
    expect(second.met).toEqual([{ id: 'FS-2', retried: false }]);
    expect(second.outcome).toBe('partial');
    expect(second.custody.classes).toEqual(['shipped', 'test-only', 'base']);
    expect(second.custody.excused).toEqual(['x.js']);
    // the cursor and results are untouched
    expect(rec.results).toEqual([]);
    expect(rec.cursor).toEqual({ step: '1', pass: 1 });
  });

  test('base alone when differing is empty; a missing excused reads as []', () => {
    startRun();
    handOut();
    reproof(line({ ids: ['A'], differing: [], excused: ['x.js'] }), reverifiedFile([]), before());
    reproof(line({ ids: ['A'], differing: ['src/a.js'] }), reverifiedFile([]), before());
    const [a, b] = readRecord().reproof.runs;
    expect(a.custody.classes).toEqual(['base']);
    expect(b.custody).toMatchObject({ classes: ['shipped'], excused: [] });
  });

  test('a reverified file older than --started-at, or missing, gives met: [] and a null outcome', () => {
    startRun();
    handOut();
    const f = reverifiedFile([{ id: 'A', status: 'met' }]);
    reproof(line({ ids: ['A'], differing: [] }), f, new Date(Date.now() + 60000).toISOString());
    reproof(line({ ids: ['A'], differing: [] }), path.join(tmp, 'nope.json'), before());
    const [stale, missing] = readRecord().reproof.runs;
    expect(stale.met).toEqual([]);
    expect(stale.outcome).toBeNull();
    expect(missing.met).toEqual([]);
  });

  test('with nothing handed out the step fields are null and the run is still recorded', () => {
    startRun();
    reproof(line({ ids: ['A'], differing: [] }), reverifiedFile([{ id: 'A', status: 'met' }]), before());
    const [run] = readRecord().reproof.runs;
    expect(run).toMatchObject({ step: null, primitive: null, pass: null, met: [{ id: 'A', retried: false }] });
  });

  test('a record without the reproof key gains it', () => {
    startRun();
    handOut();
    const rec = readRecord();
    delete rec.reproof;
    fs.writeFileSync(shippedFile(), JSON.stringify(rec));
    expect(reproof(line({ ids: ['A'], differing: [] }), reverifiedFile([]), before()).out.ok).toBe(true);
    expect(readRecord().reproof.count).toBe(1);
  });

  test('refusals return ok:false and leave the file byte-identical', () => {
    const f = reverifiedFile([]);
    const t = before();
    expect(reproof(line({ ids: [] }), f, t).out.ok).toBe(false); // no record
    startRun();
    handOut();
    const bytes = fs.readFileSync(shippedFile(), 'utf8');
    for (const [custody, started] of [
      ['not json', t],
      [JSON.stringify({ ids: ['A'] }), t],
      [JSON.stringify({ action: 'reverify' }), t],
      [line({ ids: ['A'] }), 'yesterday-ish'],
    ]) {
      expect(reproof(custody, f, started).out.ok).toBe(false);
      expect(fs.readFileSync(shippedFile(), 'utf8')).toBe(bytes);
    }
    // a missing --started-at or --custody is a refusal too, not a usage exit
    const noTime = cli(['reproof', '--state-dir', stateDir(), '--custody', line({ ids: ['A'] }), '--reverified', f]);
    expect(noTime).toMatchObject({ code: 0, out: { ok: false } });
    const noCustody = cli(['reproof', '--state-dir', stateDir(), '--reverified', f, '--started-at', t]);
    expect(noCustody).toMatchObject({ code: 0, out: { ok: false } });
    expect(fs.readFileSync(shippedFile(), 'utf8')).toBe(bytes);
    // a done run
    cli(['record', '--state-dir', stateDir(), '--step', '1', '--result', 'done', ...common()]);
    handOut();
    cli(['record', '--state-dir', stateDir(), '--step', '2', '--result', 'gone', ...common()]);
    const done = fs.readFileSync(shippedFile(), 'utf8');
    expect(reproof(line({ ids: ['A'] }), f, t).out).toMatchObject({ ok: false, reason: expect.stringMatching(/done/) });
    expect(fs.readFileSync(shippedFile(), 'utf8')).toBe(done);
  });

  test('a detached record is written on the records ref, not the tracked file', () => {
    const env = { ...process.env };
    delete env.GIT_DIR; delete env.GIT_WORK_TREE; delete env.GIT_INDEX_FILE;
    const root = path.join(tmp, 'repo');
    fs.mkdirSync(root);
    const git = (...a) => {
      const r = spawnSync('git', a, { cwd: root, encoding: 'utf8', env });
      if (r.status !== 0) throw new Error(r.stderr);
      return r.stdout.trim();
    };
    git('init', '-q', '-b', 'main');
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 't');
    fs.writeFileSync(path.join(root, 'README'), 'x');
    git('add', '.');
    git('commit', '-q', '-m', 'init');
    writeContract(contractsDir, { primitive: 'mike', params: '', results: 'merged', 'detach-on': 'merged', outward: 'no', section: 'ship' });
    const sd = path.join(fs.realpathSync(root), '.trd-state', 'f');
    const p = path.join(tmp, 'ship.md');
    fs.writeFileSync(p, policy('1. mike\n2. india'));
    const opts = { stateDir: sd, policyPath: p, contractsDir, work: { kind: 'feature', id: 'f', trd: null, branch: 'main' } };
    expect(seq.start(opts).ok).toBe(true);
    seq.next(sd, { contractsDir });
    const rec = seq.record(sd, { step: '1', result: 'merged' }, { contractsDir });
    expect(rec.recordPath).not.toBe(path.join(sd, 'shipped.json'));
    seq.next(sd, { contractsDir });
    const tracked = fs.readFileSync(path.join(sd, 'shipped.json'), 'utf8');
    const r = seq.recordReproof(sd, { custody: line({ ids: ['A'], differing: [] }), reverifiedPath: null, startedAt: before() });
    expect(r.ok).toBe(true);
    expect(fs.readFileSync(path.join(sd, 'shipped.json'), 'utf8')).toBe(tracked);
    expect(rec.recordPath).toBe('refs/ensemble/records/f:shipped.json');
    expect(JSON.parse(git('show', rec.recordPath)).reproof.count).toBe(1);
  });
});

describe('records-ref fallback (worktree -> ref -> detached record)', () => {
  const { spawnSync } = require('child_process');
  const recordRef = require('./record-ref');
  const REL = '.trd-state/feat';
  let repo;
  let prevCwd;
  let prevForge;
  const git = (...a) => {
    const r = spawnSync('git', a, { cwd: repo, encoding: 'utf8' });
    if (r.status !== 0) throw new Error(r.stderr);
  };
  const folder = () => path.join(repo, REL);
  const opts = (extra = {}) => {
    const p = path.join(tmp, 'ship.md');
    fs.writeFileSync(p, policy('1. alpha\n2. bravo'));
    return { stateDir: REL, policyPath: p, contractsDir, work: { kind: 'feature', id: 'f', trd: 'docs/TRD/f.md', branch: 'b' }, ...extra };
  };

  beforeEach(() => {
    prevCwd = process.cwd();
    prevForge = process.env.FORGE_FEATURE_ID;
    delete process.env.FORGE_FEATURE_ID;
    repo = fs.mkdtempSync(path.join(tmp, 'repo-'));
    git('init', '-q', '-b', 'b');
    git('config', 'user.email', 't@t');
    git('config', 'user.name', 't');
    git('commit', '-q', '--allow-empty', '-m', 'init');
    process.chdir(fs.realpathSync(repo));
  });
  afterEach(() => {
    process.chdir(prevCwd);
    if (prevForge === undefined) delete process.env.FORGE_FEATURE_ID;
    else process.env.FORGE_FEATURE_ID = prevForge;
  });

  /** Starts a run, parks its record on the ref, then deletes the folder. */
  const parkOnRef = () => {
    expect(seq.start(opts()).ok).toBe(true);
    const w = recordRef.write({ stateDir: REL, cwd: repo, command: 'ship-build', step: 'park' });
    expect(w.ok).toBe(true);
    fs.rmSync(folder(), { recursive: true, force: true });
  };

  test('(a) start --resume restores shipped.json from the ref; next returns the parked step', () => {
    parkOnRef();
    const r = seq.start(opts({ resume: true }));
    expect(r).toMatchObject({ ok: true, resumed: true, status: 'running' });
    expect(seq.next(REL, authorizeAll()).step.primitive).toBe('alpha');
  });

  test('(a) next and status on a deleted folder load the record from the ref', () => {
    parkOnRef();
    expect(seq.next(REL, authorizeAll()).action).toBe('run');
    fs.rmSync(folder(), { recursive: true, force: true });
    expect(seq.status(REL).error).toBeUndefined();
    expect(seq.status(REL).status).toBe('running');
  });

  test('(a2) start --resume ignores a ref owned by a different feature and begins a new run', () => {
    parkOnRef();
    const r = seq.start(opts({ resume: true, work: { kind: 'feature', id: 'f', trd: 'docs/TRD/f.md', branch: 'other-feature' } }));
    expect(r.ok).toBe(true);
    expect(r.resumed).toBeUndefined();
  });

  test('(c) neither a ref nor a file: start begins a new run', () => {
    const r = seq.start(opts({ resume: true }));
    expect(r.ok).toBe(true);
    expect(r.resumed).toBeUndefined();
  });

  test('(d) start without resume begins a new run whose startedAt differs, with the ref\'s other files restored', () => {
    expect(seq.start(opts()).ok).toBe(true);
    const parked = JSON.parse(fs.readFileSync(path.join(folder(), 'shipped.json'), 'utf8')).startedAt;
    fs.writeFileSync(path.join(folder(), 'closed.json'), JSON.stringify({ audit: { auditedCommit: 'abc' } }));
    expect(recordRef.write({ stateDir: REL, cwd: repo, command: 'ship-build', step: 'park' }).ok).toBe(true);
    fs.rmSync(folder(), { recursive: true, force: true });
    const r = seq.start(opts());
    expect(r.ok).toBe(true);
    expect(r.resumed).toBeUndefined();
    const fresh = JSON.parse(fs.readFileSync(path.join(folder(), 'shipped.json'), 'utf8'));
    expect(fresh.startedAt).not.toBe(parked);
    expect(fresh.cursor).toEqual({ step: '1', pass: 1 });
    expect(JSON.parse(fs.readFileSync(path.join(folder(), 'closed.json'), 'utf8')).audit.auditedCommit).toBe('abc');
  });

  test('(d2) a plain start drops a restored custody.json that carries a startedAt stamp', () => {
    expect(seq.start(opts()).ok).toBe(true);
    fs.writeFileSync(path.join(folder(), 'custody.json'), JSON.stringify({ anchor: { commit: 'a' }, startedAt: '2020-01-01T00:00:00.000Z' }));
    expect(recordRef.write({ stateDir: REL, cwd: repo, command: 'ship-build', step: 'park' }).ok).toBe(true);
    fs.rmSync(folder(), { recursive: true, force: true });
    expect(seq.start(opts()).ok).toBe(true);
    expect(fs.existsSync(path.join(folder(), 'custody.json'))).toBe(false);
  });

  test('a new run stores work.forge_feature_id from FORGE_FEATURE_ID', () => {
    process.env.FORGE_FEATURE_ID = 'feat-9';
    expect(seq.start(opts()).ok).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(folder(), 'shipped.json'), 'utf8')).work.forge_feature_id).toBe('feat-9');
  });
});

describe('calls log (sequencer call times)', () => {
  const readState = () => JSON.parse(fs.readFileSync(path.join(stateDir(), 'shipped.json'), 'utf8'));
  const ticker = (...values) => { const q = [...values]; return () => q.shift(); };

  test('start, next, record leave one next and one record entry with the injected clock values', () => {
    seq.start(startOpts(policy('1. alpha\n2. india')));
    const open = noAuth();
    seq.next(stateDir(), { ...open, nowMs: ticker(1000, 1010) });
    expect(readState().calls).toEqual([{ call: 'next', step: '1', pass: 1, startedAt: 1000, endedAt: 1010 }]);
    seq.record(stateDir(), { step: '1', result: 'done' }, { ...open, nowMs: ticker(1500, 1520) });
    const calls = readState().calls;
    expect(calls).toEqual([
      { call: 'next', step: '1', pass: 1, startedAt: 1000, endedAt: 1010 },
      { call: 'record', step: '1', pass: 1, startedAt: 1500, endedAt: 1520 },
    ]);
    for (const c of calls) expect(c.startedAt).toBeLessThanOrEqual(c.endedAt);
  });

  test('the pass of a repeat body is the pass at the time of the call', () => {
    seq.start(startOpts(policy('1. alpha\n2. repeat until=clean rounds=2\n   - delta')));
    const o = noAuth();
    seq.next(stateDir(), o); seq.record(stateDir(), { step: '1', result: 'done' }, o);
    seq.next(stateDir(), o); seq.record(stateDir(), { step: '2.1', result: 'found' }, o);
    seq.next(stateDir(), o); seq.record(stateDir(), { step: '2.1', result: 'clean' }, o);
    expect(readState().calls.map((c) => `${c.call}:${c.step}:${c.pass}`)).toEqual([
      'next:1:1', 'record:1:1', 'next:2.1:1', 'record:2.1:1', 'next:2.1:2', 'record:2.1:2',
    ]);
  });

  test('a refused record, an unknown step, and a next on a finished run append nothing and save nothing', () => {
    seq.start(startOpts(policy('1. alpha')));
    const o = noAuth();
    seq.next(stateDir(), o);
    const before = fs.readFileSync(path.join(stateDir(), 'shipped.json'), 'utf8');
    expect(seq.record(stateDir(), { step: '9', result: 'done' }, o).ok).toBe(false);
    expect(seq.record(stateDir(), { step: '1', result: 'bogus' }, o).ok).toBe(false);
    expect(fs.readFileSync(path.join(stateDir(), 'shipped.json'), 'utf8')).toBe(before);
    seq.record(stateDir(), { step: '1', result: 'done' }, o);
    const done = fs.readFileSync(path.join(stateDir(), 'shipped.json'), 'utf8');
    expect(seq.next(stateDir(), o).action).toBe('done');
    expect(seq.record(stateDir(), { step: '1', result: 'done' }, o).ok).toBe(false);
    expect(fs.readFileSync(path.join(stateDir(), 'shipped.json'), 'utf8')).toBe(done);
    expect(readState().calls).toHaveLength(2);
  });

  test('a next refused as not authorized appends one next entry', () => {
    seq.start(startOpts(policy('1. alpha\n2. charlie tool=x')));
    const o = noAuth();
    seq.next(stateDir(), o);
    seq.record(stateDir(), { step: '1', result: 'done' }, o);
    expect(seq.next(stateDir(), { ...o, nowMs: ticker(2000, 2005) }).action).toBe('stop');
    const calls = readState().calls;
    expect(calls).toHaveLength(3);
    expect(calls[2]).toEqual({ call: 'next', step: '2', pass: 1, startedAt: 2000, endedAt: 2005 });
  });

  test('a record written before this change (no calls) loads and gains the key on the next call', () => {
    seq.start(startOpts(policy('1. alpha')));
    const file = path.join(stateDir(), 'shipped.json');
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    delete old.calls;
    fs.writeFileSync(file, JSON.stringify(old, null, 2));
    expect(seq.next(stateDir(), noAuth()).action).toBe('run');
    expect(readState().calls).toHaveLength(1);
  });
});
