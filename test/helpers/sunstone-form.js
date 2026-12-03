'use strict';
/**
 * Form comparison for Sunstone-shaped output files (test-only helper).
 *
 * compareForm(actualText, fixtureText, opts) -> { ok, problems }
 * expectSameForm(actualText, fixtureText, opts) throws an Error listing the problems.
 *
 * Strict on: serializer (pretty 2-space / compact / JSONL), trailing newline, key order,
 * JSON types, ISO timestamps and integer durations. Loose on values and on which
 * record of a type matches. opts.nullable: paths (e.g. "a.b[].c") where null may differ.
 */

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const DISCRIMINATORS = ['event', 'type', 'kind'];
const STAT_TIMES = new Set(['atimeMs', 'mtimeMs', 'ctimeMs', 'birthtimeMs']);

function typeOf(v) {
  if (v === null) return 'null';
  if (Array.isArray(v)) return 'array';
  return typeof v;
}

function detect(text) {
  const trailingNewline = text.endsWith('\n');
  const body = trailingNewline ? text.slice(0, -1) : text;
  const lines = body.split('\n');
  const isCompactLine = (l) => {
    try { return l === JSON.stringify(JSON.parse(l)); } catch { return false; }
  };
  if (lines.length > 1 && lines.every(isCompactLine)) {
    return { serializer: 'jsonl', trailingNewline, value: lines.map((l) => JSON.parse(l)) };
  }
  let value;
  try { value = JSON.parse(body); } catch (e) {
    return { error: `not valid JSON or JSONL: ${e.message}` };
  }
  if (body === JSON.stringify(value)) return { serializer: 'compact', trailingNewline, value };
  if (body === JSON.stringify(value, null, 2)) return { serializer: 'pretty', trailingNewline, value };
  return { error: 'not serialized as 2-space pretty, compact or JSONL' };
}

function discOf(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  for (const k of DISCRIMINATORS) if (typeof v[k] === 'string') return `${k}=${v[k]}`;
  return null;
}

const normPath = (p) => p.replace(/\[\d+\]/g, '[]');
const here = (p) => p || '(root)';

function isDurationKey(key, fixtureValue) {
  if (!Number.isInteger(fixtureValue)) return false;
  if (key.endsWith('_ms') || key === 'ms') return true;
  return key.endsWith('Ms') && !STAT_TIMES.has(key);
}

function compareElements(actual, fixture, path, opts, topLevel = false) {
  const problems = [];
  if (fixture.length === 0) return problems;
  const discriminated = fixture.some((f) => discOf(f));
  actual.forEach((a, i) => {
    const p = `${path}[${i}]`;
    const d = discriminated ? discOf(a) : null;
    if (discriminated && d) {
      const candidates = fixture.filter((f) => discOf(f) === d);
      if (candidates.length === 0) {
        // A line type the fixture never wrote is a problem in JSONL; inside a nested
        // array (e.g. optional grader entries) there is no fixture record to check against.
        if (topLevel) problems.push(`${p}: record type ${d} not in fixture`);
        return;
      }
      let first = null;
      for (const c of candidates) {
        const r = compare(a, c, p, opts);
        if (r.length === 0) return;
        first = first || r;
      }
      problems.push(...first);
    } else {
      problems.push(...compare(a, i < fixture.length ? fixture[i] : fixture[0], p, opts));
    }
  });
  return problems;
}

function compare(a, f, path, opts, key) {
  const ta = typeOf(a);
  const tf = typeOf(f);
  if (ta !== tf) {
    const nullable = (opts.nullable || []).includes(path) || (opts.nullable || []).includes(normPath(path));
    if (nullable && (ta === 'null' || tf === 'null')) return [];
    return [`${here(path)}: type ${ta} where fixture has ${tf}`];
  }
  if (ta === 'array') return compareElements(a, f, path, opts);
  if (ta === 'object') {
    const ka = Object.keys(a);
    const kf = Object.keys(f);
    if (ka.join('\u0000') !== kf.join('\u0000')) {
      const missing = kf.filter((k) => !ka.includes(k));
      const extra = ka.filter((k) => !kf.includes(k));
      const why = missing.length || extra.length
        ? `missing keys [${missing}] extra keys [${extra}]`
        : 'same keys in different order';
      return [`${here(path)}: key order differs (${why}); expected [${kf}] got [${ka}]`];
    }
    return ka.flatMap((k) => compare(a[k], f[k], path ? `${path}.${k}` : k, opts, k));
  }
  if (ta === 'string' && ISO.test(f) && !ISO.test(a)) {
    return [`${here(path)}: timestamp "${a}" is not ISO-8601 UTC with milliseconds (YYYY-MM-DDTHH:MM:SS.mmmZ)`];
  }
  if (ta === 'number' && key && isDurationKey(key, f) && !Number.isInteger(a)) {
    return [`${here(path)}: duration ${a} must be an integer`];
  }
  return [];
}

function compareForm(actualText, fixtureText, opts = {}) {
  const fx = detect(fixtureText);
  if (fx.error) return { ok: false, problems: [`fixture: ${fx.error}`] };
  let ac = detect(actualText);
  if (ac.error) return { ok: false, problems: [`actual: ${ac.error}`] };
  // One compact line is also a one-record JSONL file: an appender that has written a single
  // line so far must match a multi-line JSONL fixture.
  if (fx.serializer === 'jsonl' && ac.serializer === 'compact') {
    ac = { serializer: 'jsonl', trailingNewline: ac.trailingNewline, value: [ac.value] };
  }
  const problems = [];
  if (ac.serializer !== fx.serializer) {
    problems.push(`serializer is ${ac.serializer}, fixture uses ${fx.serializer}`);
    return { ok: false, problems };
  }
  if (ac.trailingNewline !== fx.trailingNewline) {
    problems.push(ac.trailingNewline ? 'trailing newline present, fixture has none' : 'trailing newline missing, fixture has one');
  }
  if (fx.serializer === 'jsonl') problems.push(...compareElements(ac.value, fx.value, '', opts, true));
  else problems.push(...compare(ac.value, fx.value, '', opts));
  return { ok: problems.length === 0, problems };
}

function expectSameForm(actualText, fixtureText, opts = {}) {
  const r = compareForm(actualText, fixtureText, opts);
  if (!r.ok) throw new Error(`Form differs from fixture:\n- ${r.problems.join('\n- ')}`);
}

module.exports = { compareForm, expectSameForm };
