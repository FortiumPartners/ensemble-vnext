'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cmp = require('./compare');

const FX = path.resolve(__dirname, '..', '..', '..', 'fixtures', 'sunstone', 'capture-evals', 'out');
const LOG = path.join(FX, 'results', 'claude-stub-1-2026-12-03T05-38-10-780Z.json');
const BASELINES = path.join(FX, 'baselines');
const doc = () => JSON.parse(fs.readFileSync(LOG, 'utf8'));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'evsn-cmp-'));

describe('ported compare.js', () => {
  test('the captured log against the captured baseline gives entry ok and exit 0', () => {
    const r = cmp.compareLog(cmp.loadLog(LOG), { baselinesDir: BASELINES });
    expect(r.entries.map((e) => e.status)).toEqual(['ok']);
    expect(cmp.exitCode(r)).toBe(0);
  });

  test('exit precedence 2 > 1 > 4, and nothing compared is 4', () => {
    const e = (status) => ({ status });
    expect(cmp.exitCode({ storeErrors: ['x'], entries: [e('regression'), e('incomplete')] })).toBe(2);
    expect(cmp.exitCode({ storeErrors: [], entries: [e('regression'), e('incomplete')] })).toBe(1);
    expect(cmp.exitCode({ storeErrors: [], entries: [e('incomplete'), e('ok')] })).toBe(4);
    expect(cmp.exitCode({ storeErrors: [], entries: [] })).toBe(4);
    expect(cmp.exitCode({ storeErrors: [], entries: [e('not-comparable'), e('no-baseline')] })).toBe(0);
  });

  test('a malformed committed baseline is a store error (exit 2)', () => {
    const dir = tmp();
    fs.mkdirSync(path.join(dir, 'claude'));
    fs.writeFileSync(path.join(dir, 'claude', 'ensemble-create-prd.json'), '{"skill":"ensemble-create-prd"}');
    const r = cmp.compareLog(cmp.loadLog(LOG), { baselinesDir: dir });
    expect(r.storeErrors).toHaveLength(1);
    expect(cmp.exitCode(r)).toBe(2);
  });

  test('no baseline gives no-baseline (exit 0); a regression gives exit 1', () => {
    expect(cmp.compareLog(cmp.loadLog(LOG), { baselinesDir: tmp() }).entries[0].status).toBe('no-baseline');
    const dir = tmp();
    fs.mkdirSync(path.join(dir, 'claude'));
    const b = JSON.parse(fs.readFileSync(path.join(BASELINES, 'claude', 'ensemble-create-prd.json'), 'utf8'));
    const d = doc();
    d.results[0].withSkill.passes = 0; // current: not reliable; committed (b) is reliable
    d.results[0].reliable = false;
    d.results[0].baseline.passes = 0;
    d.results[0].uplift = 0;
    fs.writeFileSync(path.join(dir, 'claude', 'ensemble-create-prd.json'), JSON.stringify(b, null, 2));
    const r = cmp.compareLog(d, { baselinesDir: dir });
    expect(r.entries[0].status).toBe('regression');
    expect(cmp.exitCode(r)).toBe(1);
  });

  test('latestLog takes the newest by mtime and refuses a symlinked results directory', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'a.json'), '{}');
    fs.writeFileSync(path.join(dir, 'b.json'), '{}');
    fs.utimesSync(path.join(dir, 'a.json'), new Date(2030, 1, 1), new Date(2030, 1, 1));
    expect(path.basename(cmp.latestLog(dir))).toBe('a.json');
    const link = path.join(tmp(), 'l');
    fs.symlinkSync(dir, link);
    expect(() => cmp.latestLog(link)).toThrow(cmp.CompareError);
  });

  test('loadLog rejects a log with records that do not match runs', () => {
    const d = doc();
    d.records.pop();
    const f = path.join(tmp(), 'x.json');
    fs.writeFileSync(f, JSON.stringify(d));
    const r = cmp.compareLog(cmp.loadLog(f), { baselinesDir: BASELINES });
    expect(r.entries[0].status).toBe('incomplete');
  });
});
