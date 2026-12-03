'use strict';
const fs = require('fs');
const path = require('path');
const { compareForm, expectSameForm } = require('./sunstone-form');

const FX = path.join(__dirname, '..', 'fixtures', 'sunstone');
const read = (rel) => fs.readFileSync(path.join(FX, rel), 'utf8');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const SKIP = [
  'capture-reqs/stub/', 'capture-evals/skills/', 'capture-reqs/work/',
  'capture/out-cohort/metrics-input-synthetic.json',
  'capture/inputs/', 'capture/cohort-capture-rich.js',
];
const outputs = walk(FX)
  .map((p) => path.relative(FX, p).split(path.sep).join('/'))
  .filter((r) => /\.jsonl?$/.test(r))
  .filter((r) => !SKIP.some((s) => r.startsWith(s) || r === s));

const form = (text) => {
  const nl = text.endsWith('\n');
  const body = nl ? text.slice(0, -1) : text;
  const lines = body.split('\n');
  let kind;
  if (lines.length > 1 && lines.every((l) => { try { return l === JSON.stringify(JSON.parse(l)); } catch { return false; } })) kind = 'jsonl';
  else { const v = JSON.parse(body); kind = body === JSON.stringify(v) ? 'compact' : 'pretty'; }
  return { nl, kind, body };
};
const ser = (v, kind) => (kind === 'pretty' ? JSON.stringify(v, null, 2) : JSON.stringify(v));
const swapFirstTwoKeys = (v) => {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const k = Object.keys(v);
    if (k.length >= 2) { const o = {}; [k[1], k[0], ...k.slice(2)].forEach((x) => { o[x] = v[x]; }); return o; }
  }
  return v;
};

describe('fixture inventory', () => {
  it('finds the output files', () => { expect(outputs.length).toBeGreaterThanOrEqual(40); });
  it.each(outputs)('%s compares equal to itself', (rel) => {
    const t = read(rel);
    expect(compareForm(t, t)).toEqual({ ok: true, problems: [] });
    expectSameForm(t, t);
  });
});

describe('accepted pairs from different writes', () => {
  const cache = fs.readdirSync(path.join(FX, 'capture-evals/out/cache/claude')).filter((f) => f.endsWith('.json'));
  it('cache entries against each other', () => {
    expect(cache).toHaveLength(4);
    for (const a of cache) for (const b of cache) {
      const r = (f) => read(`capture-evals/out/cache/claude/${f}`);
      expect(compareForm(r(a), r(b), { nullable: ['inputs.judgeModel', 'record.judgeModel', 'isolation'] })).toEqual({ ok: true, problems: [] });
    }
  });
  it('answer-3-final against run1/final.json', () => {
    const r = compareForm(read('capture/out-run/answer-3-final.json'), read('capture/out-run/repo/.ensemble/pr-review/run/run1/final.json'));
    expect(r.problems).toEqual([]);
  });
  const rr = 'capture/out-run/repo/.ensemble/pr-review/run/run1/results';
  it.each(['out-reviewer-s1-a.json', 'out-reviewer-s1-b.json', 'out-security-lane.json'])('review/%s against collected', (f) => {
    expect(compareForm(read(`${rr}/review/${f}`), read(`${rr}/.review.collected/${f}`)).problems).toEqual([]);
  });
  it('lifecycle line 2 (command.end, no reason) and line 4 (with reason) both match the file', () => {
    const l = read('conformance-samples/lifecycle-events.jsonl').split('\n');
    // single lines differ by the optional `reason` key; the rule is per file: any record of the type
    const whole = read('conformance-samples/lifecycle-events.jsonl');
    expect(compareForm(`${l[1]}\n${l[1]}\n`, whole).problems).toEqual([]);
    expect(compareForm(`${l[3]}\n${l[3]}\n`, whole).problems).toEqual([]);
  });
  it('a one-line JSONL output matches a multi-line JSONL fixture', () => {
    for (const f of ['conformance-samples/lifecycle-events.jsonl', 'conformance-samples/usage.jsonl']) {
      const t = read(f);
      expect(compareForm(`${t.split('\n')[0]}\n`, t).problems).toEqual([]);
      expect(compareForm(t.split('\n')[0], t).problems).toEqual(['trailing newline missing, fixture has one']);
    }
  });
  it('reordered JSONL lines pass', () => {
    for (const f of ['conformance-samples/lifecycle-events.jsonl', 'conformance-samples/usage.jsonl', 'conformance-samples/trace-run-sample-1.jsonl']) {
      const t = read(f);
      const lines = t.replace(/\n$/, '').split('\n').reverse();
      expect(compareForm(lines.join('\n') + '\n', t).problems).toEqual([]);
    }
  });
  it('fractional mtimeMs passes', () => {
    const f = 'capture/out-run/repo/.ensemble/pr-review/run/run1/run.json';
    const t = read(f);
    expect(t).toMatch(/"mtimeMs"/);
    const m = t.replace(/("mtimeMs": *)(\d+)/, '$1$2.5');
    expect(m).not.toBe(t);
    expect(compareForm(m, t).problems).toEqual([]);
  });
});

describe('rejected mutations', () => {
  const pretty = outputs.filter((r) => { const f = form(read(r)); return f.kind === 'pretty'; });
  const nlFiles = outputs.filter((r) => form(read(r)).nl);
  const suiteLogs = outputs.filter((r) => /^capture-evals\/out\/results\/.*\.json$/.test(r));
  const rejects = (actual, fixture, re) => {
    const r = compareForm(actual, fixture);
    expect(r.ok).toBe(false);
    expect(r.problems.join('\n')).toMatch(re);
    expect(() => expectSameForm(actual, fixture)).toThrow();
  };

  it('swapped keys', () => {
    const f = 'capture/out-run/answer-3-final.json';
    const t = read(f); const fm = form(t);
    const v = JSON.parse(fm.body);
    expect(Object.keys(swapFirstTwoKeys(v))).not.toEqual(Object.keys(v));
    rejects(ser(swapFirstTwoKeys(v), fm.kind) + (fm.nl ? '\n' : ''), t, /key/i);
  });
  it('indent 4 and compact', () => {
    for (const r of pretty.slice(0, 10)) {
      const t = read(r); const v = JSON.parse(form(t).body);
      if (!form(t).body.includes('\n')) continue;
      const nl = form(t).nl ? '\n' : '';
      rejects(JSON.stringify(v, null, 4) + nl, t, /serializ|indent|pretty|form/i);
      rejects(JSON.stringify(v) + nl, t, /serializ|indent|pretty|form/i);
    }
  });
  it('trailing newline removed or added', () => {
    expect(nlFiles.length).toBeGreaterThan(0);
    for (const r of nlFiles) { const t = read(r); rejects(t.slice(0, -1), t, /newline/i); }
    expect(suiteLogs.length).toBeGreaterThan(0);
    for (const r of suiteLogs) { const t = read(r); expect(t.endsWith('\n')).toBe(false); rejects(t + '\n', t, /newline/i); }
  });
  it('string turned into number', () => {
    const t = read('capture/out-run/answer-3-final.json');
    const v = JSON.parse(t);
    const k = Object.keys(v).find((x) => typeof v[x] === 'string');
    v[k] = 5;
    rejects(JSON.stringify(v, null, 2) + (t.endsWith('\n') ? '\n' : ''), t, /type/i);
  });
  it('ISO timestamp replaced by epoch or non-Z', () => {
    const t = read('capture/out-run/repo/.ensemble/pr-review/run/run1/run.json');
    const re = /"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z"/;
    expect(t).toMatch(re);
    rejects(t.replace(re, '1764700000000'), t, /type|timestamp/i);
    rejects(t.replace(re, '"2026-12-02T00:00:00+00:00"'), t, /timestamp/i);
  });
  it('*_ms integer turned into a fraction', () => {
    const t = read('conformance-samples/lifecycle-events.jsonl') + read('conformance-samples/trace-run-sample-1.jsonl') + read('capture/out-run/timing.json');
    expect(t).toMatch(/_ms|Ms"/);
    const timing = read('capture/out-run/timing.json');
    const m = timing.replace(/("durationMs": *)(\d+)/, '$1$2.5');
    expect(m).not.toBe(timing);
    rejects(m, timing, /duration|integer/i);
    const lc = read('conformance-samples/lifecycle-events.jsonl');
    if (/"[a-z_]+_ms": *\d+/.test(lc)) rejects(lc.replace(/("[a-z_]+_ms": *)(\d+)/, '$1$2.5'), lc, /duration|integer/i);
  });
  it('key dropped from a record type', () => {
    const t = read('conformance-samples/usage.jsonl');
    const lines = t.replace(/\n$/, '').split('\n').map((l) => JSON.parse(l));
    const drop = Object.keys(lines[0]).pop();
    expect(lines.every((l) => drop in l)).toBe(true);
    const out = lines.map((l) => { const c = { ...l }; delete c[drop]; return JSON.stringify(c); }).join('\n') + '\n';
    rejects(out, t, new RegExp(drop));
  });
  it('opts.nullable permits null at a path', () => {
    const t = '{\n  "a": "x"\n}\n';
    expect(compareForm('{\n  "a": null\n}\n', t).ok).toBe(false);
    expect(compareForm('{\n  "a": null\n}\n', t, { nullable: ['a'] }).ok).toBe(true);
  });
});

describe('fixture presence (FIX-003)', () => {
  it('holds the notices, licence and capture sets', () => {
    expect(read('README.md')).toContain('c9a147fedb5b1ec25a51e6e3b29930bc99f701ac');
    expect(read('LICENSE')).toMatch(/Apache License/);
    expect(read('NOTICE')).toMatch(/Sunstone Partners/);
    const root = fs.readFileSync(path.join(__dirname, '..', '..', 'NOTICE'), 'utf8');
    expect(root).toMatch(/Sunstone Partners/);
    expect(root).toMatch(/Apache-2\.0|Apache License/);
    for (const d of ['conformance-samples', 'capture/out-run', 'capture/out-cohort', 'capture-evals/out', 'capture-reqs', 'drivers']) {
      expect(fs.existsSync(path.join(FX, d))).toBe(true);
    }
    expect(fs.existsSync(path.join(FX, 'capture/out-run/repo/.ensemble/pr-review/run/run1/final.json'))).toBe(true);
  });
});
