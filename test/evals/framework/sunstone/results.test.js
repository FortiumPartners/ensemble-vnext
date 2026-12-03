'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const results = require('./results');

const FX = path.resolve(__dirname, '..', '..', '..', 'fixtures', 'sunstone', 'capture-evals', 'out');
const baselineText = fs.readFileSync(path.join(FX, 'baselines', 'claude', 'ensemble-create-prd.json'), 'utf8');
const logText = fs.readFileSync(path.join(FX, 'results', 'claude-stub-1-2026-12-03T05-38-10-780Z.json'), 'utf8');
const log = JSON.parse(logText);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'evsn-res-'));
const base = () => JSON.parse(baselineText);

describe('ported results.js', () => {
  test('has no env or runners require left', () => {
    const src = fs.readFileSync(path.join(__dirname, 'results.js'), 'utf8');
    expect(src).not.toMatch(/require\('\.\/env'\)/);
    expect(src).not.toMatch(/require\('\.\/runners'\)/);
  });

  test('validateBaseline accepts the captured baseline and toBaselineSummary re-serializes it byte for byte', () => {
    const b = results.validateBaseline(base());
    expect(`${JSON.stringify(b, null, 2)}\n`).toBe(baselineText);
    const e = log.results[0];
    const rebuilt = results.toBaselineSummary(e, {
      skillHash: b.skillHash, packageHash: b.packageHash, skillVersion: b.skillVersion,
      evalVersion: b.evalVersion, model: b.model, recordedAt: b.recordedAt,
    });
    expect(JSON.stringify(rebuilt)).toBe(JSON.stringify(b));
  });

  test('validateResult accepts every captured record and rejects one with a missing key', () => {
    for (const r of log.records) expect(() => results.validateResult(r)).not.toThrow();
    const { costUsd, ...broken } = log.records[0];
    expect(() => results.validateResult(broken)).toThrow(/costUsd/);
  });

  test('a record built by buildResult has no replay command and validates', () => {
    const rec = results.buildResult(
      { evalId: 'e', runtime: 'claude', model: 'm', arm: 'baseline', invocationMode: 'plain', run: 1, outcome: 'unverifiable', invoked: null, costUsd: 0.1, durationMs: 5, graders: [], judgeModel: null },
      { skill: 's', skillVersion: null, skillHash: 'h', evalVersion: 'v', replay: { model: null, settings: { maxTurns: null } } },
    );
    expect(rec.outcome).toBe('incomplete');
    expect(rec.incompleteReason).toBe('unverifiable');
    expect(Object.keys(rec.replay)).toEqual(['evalId', 'skill', 'runtime', 'model', 'arm', 'run', 'requestedModel', 'settings']);
  });

  describe('compareSummaries', () => {
    test('ok when like for like and not a regression', () => {
      expect(results.compareSummaries(base(), base()).status).toBe('ok');
    });
    test('regression when committed was reliable and current is not', () => {
      const cur = { ...base(), withSkill: { passes: 0, runs: 2 }, reliable: false, uplift: -base().baseline.passes / 2 };
      expect(results.compareSummaries(base(), cur).status).toBe('regression');
    });
    test.each([
      ['model', { model: 'other' }],
      ['runtime', { runtime: 'pi' }],
      ['evalVersion', { evalVersion: 'zzz' }],
      ['repeats', { repeats: 9 }],
      ['unknown model', { model: 'unknown' }],
    ])('not-comparable when %s differs', (_n, patch) => {
      expect(results.compareSummaries(base(), { ...base(), ...patch }).status).toBe('not-comparable');
    });
  });

  test('sanitize maps the repo root, home, user and host names, and redacts a credential', () => {
    const repo = fs.realpathSync(tmp());
    const text = `${repo}/a ${os.homedir()}/b secret-token-123`;
    const out = results.sanitize({ t: text }, { secrets: ['secret-token-123'], repoRoot: repo });
    expect(out.t).toContain('<repo>/a');
    expect(out.t).toContain('~/b');
    expect(out.t).toContain('[REDACTED]');
    expect(out.t).not.toContain('secret-token-123');
    const user = os.userInfo().username;
    if (user.length >= 4) expect(results.sanitize({ t: `hello ${user} there` }).t).toContain('<user>');
  });

  describe('writers', () => {
    test('the suite log has no trailing newline and is written through a temp file', () => {
      const dir = path.join(tmp(), 'results');
      const f = results.writeSuiteLog(dir, 'default-x.json', { a: 1, b: [2] });
      const text = fs.readFileSync(f, 'utf8');
      expect(text).toBe(JSON.stringify({ a: 1, b: [2] }, null, 2));
      expect(text.endsWith('\n')).toBe(false);
      expect(fs.readdirSync(dir)).toEqual(['default-x.json']);
    });

    test('the baseline has exactly one trailing newline and no temp file is left', () => {
      const dir = path.join(tmp(), 'baselines');
      const f = results.writeBaseline(dir, base());
      expect(fs.readFileSync(f, 'utf8')).toBe(baselineText);
      expect(fs.readdirSync(path.dirname(f))).toEqual(['ensemble-create-prd.json']);
    });

    test('a symlinked directory between root and file is refused', () => {
      const root = tmp();
      const elsewhere = tmp();
      fs.symlinkSync(elsewhere, path.join(root, 'evals'));
      expect(() => results.writeSuiteLog(path.join(root, 'evals', 'results'), 'x.json', {}, { root })).toThrow(/symlink/);
      expect(() => results.writeBaseline(path.join(root, 'evals', 'baselines'), base(), { root })).toThrow(/symlink/);
      expect(fs.readdirSync(elsewhere)).toEqual([]);
    });

    test('a bad log file name is refused', () => {
      expect(() => results.writeSuiteLog(tmp(), '../x.json', {})).toThrow(results.ResultError);
    });
  });
});
