'use strict';
/**
 * pr-metrics.js against Sunstone's own output. The captures under test/fixtures/sunstone/capture/
 * were written by Sunstone's pr-review-metrics.js at c9a147fe; every check here is a byte
 * comparison of this script's output with one of them, run through the CLI.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const SCRIPT = path.join(__dirname, 'pr-metrics.js');
const CAP = path.join(__dirname, '..', '..', '..', 'test', 'fixtures', 'sunstone', 'capture');
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(CAP, ...p), 'utf8'));
const readText = (...p) => fs.readFileSync(path.join(CAP, ...p), 'utf8');

/** What the CLI prints for a captured (pretty-printed) output: the same JSON, compact, newline-terminated. */
const compact = (file) => JSON.stringify(JSON.parse(readText(...file))) + '\n';

function cli(args, input, opts = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, ...args], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    ...opts,
  });
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
}
const run = (sub, payload) => cli([sub], payload);

const synthetic = readJson('out-cohort', 'metrics-input-synthetic.json');
const baselineFile = readJson('inputs', 'review-baseline-2026-10-27.json');
// the input fixture omits what the capture passed alongside it (cohort-capture.js:29-32)
const withReverts = { ...synthetic, revertCommitsOnDefaultBranch: 2 };

describe('the synthetic cohort (O1, O2)', () => {
  it('metrics prints the captured output byte for byte, exit 0', () => {
    const r = run('metrics', withReverts);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(compact(['out-cohort', 'metrics-output-synthetic.json']));
    expect(r.stdout.endsWith('\n')).toBe(true);
    expect(r.stdout.split('\n')).toHaveLength(2);
  });

  it('without revertCommitsOnDefaultBranch the reverts block differs (the careful note)', () => {
    expect(run('metrics', synthetic).stdout).not.toBe(compact(['out-cohort', 'metrics-output-synthetic.json']));
  });

  it('metrics-compare against the committed baseline matches both captures', () => {
    const full = run('metrics-compare', { baseline: baselineFile, current: withReverts });
    expect(full.status).toBe(0);
    expect(full.stdout).toBe(compact(['out-cohort', 'metrics-compare-vs-committed-baseline.json']));
    const thin = run('metrics-compare', { baseline: baselineFile, current: { prs: synthetic.prs.slice(0, 5) } });
    expect(thin.status).toBe(0);
    expect(thin.stdout).toBe(compact(['out-cohort', 'metrics-compare-thin.json']));
  });
});

describe('the rich cohort (O2a): every captured output', () => {
  const rich = readJson('inputs', 'cases.json');
  const resolve = (v) => {
    if (Array.isArray(v)) return v.map(resolve);
    if (v && typeof v === 'object') {
      if (typeof v.$ref === 'string' && Object.keys(v).length === 1) {
        return v.$ref === 'rich' ? readJson('inputs', 'metrics-input-rich.json') : rich.shared[v.$ref];
      }
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x)]));
    }
    return v;
  };
  const names = Object.keys(rich.cases);

  it('covers both subcommands and every capture file', () => {
    expect(names.length).toBeGreaterThanOrEqual(30);
    const outputs = fs.readdirSync(path.join(CAP, 'out-cohort-rich')).filter((f) => f.endsWith('.json')).map((f) => f.replace(/\.json$/, ''));
    expect(outputs.sort()).toEqual(names.slice().sort());
    expect(new Set(names.map((n) => rich.cases[n].sub))).toEqual(new Set(['metrics', 'metrics-compare']));
  });

  it.each(names)('%s', (name) => {
    const { sub, payload } = rich.cases[name];
    const r = cli([sub], JSON.stringify(resolve(payload)));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(compact(['out-cohort-rich', `${name}.json`]));
  });

  // The captures are only worth having if a change to the code changes them. These are the 14
  // single-line changes the adversarial review applied to Sunstone's module (11 of them left the
  // first three captures unchanged). Applied here to this script's own text, which holds the same lines.
  describe('are sensitive to single-line changes', () => {
    const src = fs.readFileSync(SCRIPT, 'utf8');
    const mutations = {
      'p95 type-7': ['const rank = Math.floor((p * sorted.length + 99) / 100) - 1;\n  return sorted[Math.min(Math.max(rank, 0), sorted.length - 1)];', 'const h=(sorted.length-1)*p/100,lo=Math.floor(h);return sorted[lo]+(h-lo)*((sorted[Math.min(lo+1,sorted.length-1)])-sorted[lo]);'],
      'five or more rounds counted from four': ['count >= 5', 'count >= 4'],
      'truncated at 99 commits': ['length >= 100', 'length >= 99'],
      'commit at the next review counts': ['commit < until', 'commit <= until'],
      'required reduction exclusive': ['achievedReduction >= target.requiredReduction', 'achievedReduction > target.requiredReduction'],
      'noise drops the wrong class': ["const NOISE_CLASSES = Object.freeze(['wrong', 'intentional', 'unimportant']);", "const NOISE_CLASSES = Object.freeze(['intentional', 'unimportant']);"],
      'no [bot] suffix check': ["!name.endsWith('[bot]') && ", ''],
      'no app/ prefix check': [" && !name.startsWith('app/')", ''],
      'median takes the upper middle': ['(sorted[middle - 1] + sorted[middle]) / 2', 'sorted[middle]'],
      'span rounded up': ['Math.floor((Math.max(...created)', 'Math.ceil((Math.max(...created)'],
      'revert title not trimmed': ["pr.title.trim().startsWith('Revert')", "pr.title.startsWith('Revert ')"],
      'guardrail fails on equal': ['currentValue > baselineValue)', 'currentValue >= baselineValue)'],
      'waits include the author': ['return isHuman(login, bots) && login !== author;\n      })\n      .map((comment) => seconds(comment.createdAt))', 'return isHuman(login, bots);\n      })\n      .map((comment) => seconds(comment.createdAt))'],
      'createdAt sorted as dates': ['prs.map((pr) => pr.createdAt).sort()[0]', 'prs.map((pr) => pr.createdAt).sort((a,b)=>Date.parse(a)-Date.parse(b))[0]'],
    };
    let dir;
    beforeAll(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr-metrics-mut-')); });
    afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); });

    it('has all 14', () => { expect(Object.keys(mutations)).toHaveLength(14); });

    it.each(Object.keys(mutations))('%s changes at least one captured output', (label) => {
      const [from, to] = mutations[label];
      expect(src.split(from).length - 1).toBe(1); // the pattern is present, once
      const file = path.join(dir, `${label.replace(/\W+/g, '-')}.js`);
      fs.writeFileSync(file, src.replace(from, () => to));
      const mutated = require(file); // eslint-disable-line import/no-dynamic-require, global-require
      const differs = names.filter((name) => {
        const { sub, payload } = rich.cases[name];
        const out = sub === 'metrics' ? mutated.computeMetrics(resolve(payload)) : mutated.compareCohorts(resolve(payload));
        return JSON.stringify(out) !== JSON.stringify(readJson('out-cohort-rich', `${name}.json`));
      });
      expect(differs.length).toBeGreaterThan(0);
    });
  });
});

describe("the runbook's two per-PR figures (FIX-002)", () => {
  const richCohort = readJson('inputs', 'metrics-input-rich.json');
  const T0 = '2026-09-01T00:00:00Z';
  const at = (hours) => new Date(Date.parse(T0) + hours * 3600 * 1000).toISOString().replace('.000Z', 'Z');
  const pr = (number, extra = {}) => ({ number, author: { login: 'alice' }, createdAt: T0, mergedAt: null, reviews: [], commits: [], ...extra });
  const review = (login, hours, extra = {}) => ({ author: { login }, state: 'COMMENTED', submittedAt: at(hours), ...extra });
  const lines = (stdout) => stdout.split('\n').slice(0, -1);

  it('first-review-latency over the rich cohort prints the captured jq output byte for byte', () => {
    const r = run('first-review-latency', richCohort);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(readText('out-cohort-rich', 'first-review-latency.jsonl'));
  });

  it('open-to-merge over the rich cohort prints the captured jq output byte for byte', () => {
    const r = run('open-to-merge', richCohort);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe(readText('out-cohort-rich', 'open-to-merge-hours.txt'));
  });

  it('a bare array of PRs is read the same as { prs }', () => {
    expect(run('open-to-merge', richCohort.prs).stdout).toBe(run('open-to-merge', richCohort).stdout);
  });

  describe('open-to-merge', () => {
    it('sorts numerically: 9 hours before 10, though "10" sorts before "9" as text', () => {
      const r = run('open-to-merge', { prs: [pr(1, { mergedAt: at(10) }), pr(2, { mergedAt: at(9) }), pr(3, { mergedAt: at(100) })] });
      expect(lines(r.stdout)).toEqual(['9', '10', '100']);
    });

    it('an unmerged PR (mergedAt null or absent) is absent', () => {
      const r = run('open-to-merge', { prs: [pr(1, { mergedAt: at(2) }), pr(2), pr(3, { mergedAt: undefined })] });
      expect(lines(r.stdout)).toEqual(['2']);
    });

    it('no merged PR prints nothing and exits 0', () => {
      const r = run('open-to-merge', { prs: [pr(1)] });
      expect(r.status).toBe(0);
      expect(r.stdout).toBe('');
    });
  });

  describe('first-review-latency', () => {
    const one = (p) => lines(run('first-review-latency', { prs: [p] }).stdout);

    it("the author's own earlier review is ignored; the next reviewer's counts", () => {
      expect(one(pr(7, { reviews: [review('alice', 1), review('bob', 3)] }))).toEqual(['{"number":7,"hours":3}']);
    });

    it('a review with submittedAt null is ignored', () => {
      expect(one(pr(7, { reviews: [review('bob', 1, { submittedAt: null }), review('bob', 4)] }))).toEqual(['{"number":7,"hours":4}']);
    });

    it('takes the earliest of several counted reviews, whatever their order', () => {
      expect(one(pr(7, { reviews: [review('bob', 5), review('carol', 2), review('bob', 9)] }))).toEqual(['{"number":7,"hours":2}']);
    });

    it('a bot review counts', () => {
      expect(one(pr(7, { reviews: [review('coderabbitai', 0.5)] }))).toEqual(['{"number":7,"hours":0.5}']);
    });

    it('a PR with a null author counts every submitted review', () => {
      expect(one(pr(7, { author: null, reviews: [review('alice', 1), review('bob', 3)] }))).toEqual(['{"number":7,"hours":1}']);
    });

    it('a PR whose author has no login counts every submitted review', () => {
      expect(one(pr(7, { author: {}, reviews: [review('alice', 1)] }))).toEqual(['{"number":7,"hours":1}']);
    });

    it('a never-reviewed PR prints no line; so does one with only its own or unsubmitted reviews', () => {
      expect(one(pr(7))).toEqual([]);
      expect(one(pr(7, { reviews: [] }))).toEqual([]);
      expect(one(pr(7, { reviews: undefined }))).toEqual([]);
      expect(one(pr(7, { reviews: [review('alice', 1), review('bob', 2, { submittedAt: null })] }))).toEqual([]);
    });

    it('prints one line per reviewed PR in input order, merged or not', () => {
      const r = run('first-review-latency', { prs: [pr(9, { reviews: [review('bob', 2)] }), pr(3), pr(5, { mergedAt: at(8), reviews: [review('bob', 1.5)] })] });
      expect(lines(r.stdout)).toEqual(['{"number":9,"hours":2}', '{"number":5,"hours":1.5}']);
    });

    it('a PR with no number prints number null, as jq does, rather than dropping the key', () => {
      const p = pr(undefined, { reviews: [review('bob', 2)] });
      delete p.number;
      expect(one(p)).toEqual(['{"number":null,"hours":2}']);
    });

    it('a review before the PR was opened gives negative hours, as the jq recipe does', () => {
      expect(one(pr(7, { reviews: [review('bob', -1)] }))).toEqual(['{"number":7,"hours":-1}']);
    });
  });

  describe('bad input', () => {
    it('a payload that is not an array of PRs, or { prs: array }, prints an error line and exits 1', () => {
      for (const sub of ['first-review-latency', 'open-to-merge']) {
        for (const payload of [5, {}, { prs: 5 }, null]) {
          const r = run(sub, payload);
          expect(r.status).toBe(1);
          expect(JSON.parse(r.stdout).error).toMatch(/prs/);
        }
      }
    });

    it('a PR whose createdAt is not a timestamp prints an error naming the PR and exits 1', () => {
      for (const sub of ['first-review-latency', 'open-to-merge']) {
        const r = run(sub, { prs: [pr(12, { createdAt: 'yesterday', mergedAt: at(1), reviews: [review('bob', 1)] })] });
        expect(r.status).toBe(1);
        expect(JSON.parse(r.stdout).error).toMatch(/#12/);
      }
    });

    it('the unknown-subcommand message lists the new subcommands', () => {
      expect(JSON.parse(cli(['nope'], '{}').stdout).error).toMatch(/first-review-latency\|open-to-merge/);
    });
  });
});

describe('cohorts under the minimum are reported, never compared (O3)', () => {
  it('19 PRs', () => {
    const prs = synthetic.prs.slice(0, 19);
    const m = JSON.parse(run('metrics', { prs }).stdout);
    expect(m.ok).toBe(true);
    expect(m.cohort.prCount).toBe(19);
    expect(m.cohort.meetsMinPrs).toBe(false);
    const c = JSON.parse(run('metrics-compare', { baseline: baselineFile, current: { prs } }).stdout);
    expect(c.cohortOk).toBe(false);
    expect(c.insufficient[0]).toEqual({ side: 'current', reason: 'fewer-than-20-prs', prCount: 19, spanDays: m.cohort.spanDays });
    expect(c.targets).toEqual([]);
    expect(c.targetsMet).toBe(false);
    expect(c.met).toBe(false);
  });

  it('20 PRs over 10 days', () => {
    const t0 = Date.UTC(2026, 8, 1);
    const prs = Array.from({ length: 20 }, (_, i) => ({
      number: i + 1, title: `PR ${i}`, author: { login: 'alice' },
      createdAt: new Date(t0 + i * 12 * 3600 * 1000).toISOString().replace('.000Z', 'Z'),
      mergedAt: null, reviews: [], comments: [], commits: [],
    }));
    const m = JSON.parse(run('metrics', { prs }).stdout);
    expect(m.cohort.meetsMinPrs).toBe(true);
    expect(m.cohort.meetsMinSpanDays).toBe(false);
    const c = JSON.parse(run('metrics-compare', { baseline: baselineFile, current: { prs } }).stdout);
    expect(c.insufficient).toEqual([{ side: 'current', reason: 'shorter-than-30-days', prCount: 20, spanDays: 9 }]);
    expect(c.targets).toEqual([]);
    expect(c.met).toBe(false);
  });
});

describe("Sunstone's input quirks are kept (O4)", () => {
  it('botLogins is ignored; bots is read', () => {
    const prs = synthetic.prs;
    const plain = run('metrics', { prs }).stdout;
    expect(run('metrics', { prs, botLogins: ['carol'] }).stdout).toBe(plain);
    const viaBots = run('metrics', { prs, bots: ['carol'] }).stdout;
    expect(viaBots).not.toBe(plain);
    expect(JSON.parse(viaBots).cohort.bots).toEqual(['carol']);
    expect(JSON.parse(plain).cohort.bots).toEqual(['github-actions', 'coderabbitai', 'dependabot', 'copilot-pull-request-reviewer', 'renovate']);
  });

  it('a baseline file that carries only noise_rate_by_author_response_class has no noise-rate baseline', () => {
    const file = JSON.parse(JSON.stringify(baselineFile));
    expect(file.metrics.noise_rate).toBeUndefined();
    file.metrics.noise_rate_by_author_response_class = { value: 0.4 };
    const c = JSON.parse(run('metrics-compare', { baseline: file, current: { ...withReverts, findingResponses: [{ response: 'fixed' }] } }).stdout);
    const noise = c.targets.find((t) => t.id === 'noise-rate');
    expect(noise.reason).toBe('baseline-value-unavailable');
    expect(noise.baseline).toBeNull();
    expect(noise.met).toBe(false);
    expect(c.byTier.baseline).toEqual([]); // fromBaselineFile reads by_tier, which these files lack
  });

  it('createdAt earliest and latest come from a lexical sort of the strings', () => {
    const mk = (n, createdAt) => ({ number: n, createdAt });
    const m = JSON.parse(run('metrics', { prs: [mk(1, '2026-09-01T10:00:00+02:00'), mk(2, '2026-09-01T09:30:00Z')] }).stdout);
    expect(m.cohort.earliestCreatedAt).toBe('2026-09-01T09:30:00Z'); // a date sort gives the +02:00 one (08:00Z)
  });
});

describe('exit behaviour and output (O1, FIX-001 criterion 6)', () => {
  it('an unknown subcommand prints an error line and exits 1', () => {
    for (const args of [['nope'], []]) {
      const r = cli(args, '{}');
      expect(r.status).toBe(1);
      const out = JSON.parse(r.stdout);
      expect(out.error).toMatch(/^Unknown subcommand /);
      expect(out.error).toMatch(/metrics\|metrics-compare/);
      expect(r.stdout.endsWith('\n')).toBe(true);
    }
    expect(JSON.parse(cli(['nope'], '{}').stdout).error).toMatch(/^Unknown subcommand 'nope'/);
    expect(JSON.parse(cli([], '{}').stdout).error).toMatch(/^Unknown subcommand undefined/);
  });

  it('unreadable stdin prints an error line and exits 1', () => {
    for (const input of ['{x', '']) {
      const r = cli(['metrics'], input);
      expect(r.status).toBe(1);
      expect(JSON.parse(r.stdout).error).toMatch(/^invalid JSON on stdin: /);
    }
  });

  it('an ok:false result still exits 0', () => {
    const r = run('metrics', { prs: 5 });
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ ok: false, reason: 'prs must be an array', cohort: null, metrics: null });
    expect(run('metrics-compare', { baseline: 5, current: 5 }).status).toBe(0);
  });

  it('a payload that makes the handler throw prints an error line and exits 1', () => {
    // Math.max(...created) overflows the stack for a very long PR list
    const prs = Array.from({ length: 300000 }, () => ({ createdAt: '2026-09-01T00:00:00Z' }));
    const r = run('metrics', { prs });
    expect(r.status).toBe(1);
    expect(JSON.parse(r.stdout)).toEqual({ error: 'Maximum call stack size exceeded' });
  });

  it('a 5 MB output read through a pipe arrives whole', () => {
    // `cohort.bots` is echoed, so a long bot list makes a large output; process.exit() right after a write
    // like this delivered only the first 64 KiB on macOS
    const bots = Array.from({ length: 450000 }, (_, i) => `bot${i}`);
    const payload = JSON.stringify({ prs: [{ number: 1, createdAt: '2026-09-01T00:00:00Z' }], bots });
    const r = cli(['metrics'], payload);
    expect(r.status).toBe(0);
    expect(r.stdout.length).toBeGreaterThan(4 * 1024 * 1024);
    expect(r.stdout.endsWith('\n')).toBe(true);
    const out = JSON.parse(r.stdout);
    expect(out.ok).toBe(true);
    expect(out.cohort.bots).toHaveLength(450000);
    const { computeMetrics, redact } = require('./pr-metrics');
    expect(r.stdout).toBe(JSON.stringify(redact(computeMetrics(JSON.parse(payload)))) + '\n');
  });
});

describe('redaction at the output boundary (criterion 7)', () => {
  const tierRow = (stdout) => JSON.parse(stdout).metrics.byTier.map((b) => b.tier);
  const pr = (tier) => ({ number: 1, createdAt: '2026-09-01T00:00:00Z', tier });

  it('a ghp_ token in a tier name prints as [REDACTED]', () => {
    const token = `ghp_${'a1B2c3D4e5F6g7H8i9J0'}${'k1L2m3N4o5P6'}`;
    const r = run('metrics', { prs: [pr(token)] });
    expect(r.stdout).not.toContain('ghp_');
    expect(tierRow(r.stdout)).toEqual(['[REDACTED]']);
  });

  it('a password=hunter22 string in a tier name loses its value', () => {
    const r = run('metrics', { prs: [pr('password=hunter22')] });
    expect(r.stdout).not.toContain('hunter22');
    expect(tierRow(r.stdout)).toEqual(['password=[REDACTED]']);
  });

  it("a token key inside a baseline file's passed-through by_tier entry prints as [REDACTED]", () => {
    const file = JSON.parse(JSON.stringify(baselineFile));
    file.metrics.by_tier = [{ tier: 'low', prs: 2, token: 'abc123' }];
    const r = run('metrics-compare', { baseline: file, current: synthetic });
    expect(r.stdout).not.toContain('abc123');
    expect(JSON.parse(r.stdout).byTier.baseline).toEqual([{ tier: 'low', prs: 2, token: '[REDACTED]' }]);
  });

  it('redacts an error message the same way', () => {
    const { redact } = require('./pr-metrics');
    expect(redact('Authorization: Bearer abcdefgh12345678')).not.toContain('abcdefgh12345678');
    expect(redact(['plain', { api_key: 'xyz', n: 1 }])).toEqual(['plain', { api_key: '[REDACTED]', n: 1 }]);
  });
});

describe('the header (criterion 9)', () => {
  const header = fs.readFileSync(SCRIPT, 'utf8').split("'use strict';")[0];
  it('names both quirks, the Sunstone files and lines, the licence and the modification', () => {
    expect(header).toMatch(/botLogins/);
    expect(header).toMatch(/noise_rate_by_author_response_class/);
    for (const needle of ['pr-review-metrics.js', '40-318', '383-596', 'pr-review-state.js', '48-117', 'pr-review-cli.js', '411-419', '1172-1219', 'c9a147fe']) {
      expect(header).toContain(needle);
    }
    expect(header).toMatch(/Apache License, Version 2\.0/);
    expect(header).toMatch(/modified/);
    expect(header).toMatch(/Sunstone Partners/);
  });
});

describe('the capture is reproducible (cohort-capture-rich.js)', () => {
  it('the committed inputs hold what the captures need', () => {
    expect(readJson('inputs', 'metrics-input-rich.json').prs.length).toBeGreaterThanOrEqual(60);
    expect(baselineFile.cohort.pr_count).toBe(169);
    expect(readText('out-cohort-rich', 'first-review-latency.jsonl').split('\n').length).toBeGreaterThan(40);
    expect(readText('out-cohort-rich', 'open-to-merge-hours.txt').split('\n').length).toBeGreaterThan(40);
  });
});

describe('collect (O6), with an injected runner and clock', () => {
  const { collect } = require('./pr-metrics');
  const NOW = () => new Date('2026-12-03T10:00:00Z');
  const ok = (stdout) => ({ status: 0, stdout, stderr: '' });

  /** A fake runner: records every call as one string; answers from `answers` by command prefix. */
  function fake(answers) {
    const calls = [];
    const runner = (cmd, args) => {
      const line = [cmd, ...args].join(' ');
      calls.push(line);
      const prefix = Object.keys(answers).filter((p) => line.startsWith(p)).sort((a, b) => b.length - a.length)[0];
      if (prefix !== undefined) return typeof answers[prefix] === 'function' ? answers[prefix](line) : answers[prefix];
      return { status: 1, stdout: '', stderr: 'no such fake: ' + line };
    };
    return { runner, calls };
  }
  const PR = (n) => ({ number: n, title: 't' + n, author: { login: 'a' }, createdAt: 'x', mergedAt: 'y', reviews: [], comments: [], commits: [] });
  const standard = (numbers, extra = {}) => ({
    'gh pr list': ok(JSON.stringify(numbers.map((number) => ({ number })))),
    'gh pr view': (line) => ok(JSON.stringify(PR(Number(line.split(' ')[3])))),
    'git remote get-url origin': ok('git@github.com:Owner/Name.git\n'),
    'git log': ok('Revert "a"\nfeat: b\nRevert "c"\nfix: Revert in the middle\n'),
    ...extra,
  });
  const opts = { repo: 'Owner/Name', since: '2026-11-01', until: '2026-11-30' };
  const FIELDS = 'number,title,author,createdAt,mergedAt,reviews,comments,commits';

  it('calls exactly the recipe commands and prints the metrics payload', () => {
    const { runner, calls } = fake(standard([7, 9]));
    const r = collect(opts, { run: runner, now: NOW });
    expect(calls).toEqual([
      'gh pr list --repo Owner/Name --state merged --limit 1000 --search merged:2026-11-01..2026-11-30 --json number',
      `gh pr view 7 --repo Owner/Name --json ${FIELDS}`,
      `gh pr view 9 --repo Owner/Name --json ${FIELDS}`,
      'git remote get-url origin',
      'git log --format=%s origin/HEAD',
    ]);
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(JSON.stringify({ prs: [PR(7), PR(9)], revertCommitsOnDefaultBranch: 2 }) + '\n');
    expect(r.stderr).toEqual([]);
  });

  it('defaults: until is the injected today, since is 30 days before, repo comes from gh repo view', () => {
    const { runner, calls } = fake({
      ...standard([]),
      'gh repo view': ok('Owner/Name\n'),
    });
    const r = collect({}, { run: runner, now: NOW });
    expect(calls[0]).toBe('gh repo view --json nameWithOwner -q .nameWithOwner');
    expect(calls[1]).toBe('gh pr list --repo Owner/Name --state merged --limit 1000 --search merged:2026-11-03..2026-12-03 --json number');
    expect(r.code).toBe(0);
  });

  it('1000 numbers writes the truncation warning to stderr, and still prints', () => {
    const numbers = Array.from({ length: 1000 }, (_, i) => i + 1);
    const { runner } = fake(standard(numbers));
    const r = collect(opts, { run: runner, now: NOW });
    expect(r.code).toBe(0);
    expect(r.stderr.join('\n')).toMatch(/1000.*truncated/i);
    expect(JSON.parse(r.stdout).prs).toHaveLength(1000);
  });

  it('a failing gh pr view exits 1 naming the command and prints nothing', () => {
    const { runner } = fake(standard([7, 9], { 'gh pr view 9': { status: 1, stdout: '', stderr: 'boom' } }));
    const r = collect(opts, { run: runner, now: NOW });
    expect(r.code).toBe(1);
    expect(r.stdout).toBe('');
    expect(r.stderr.join('\n')).toContain('gh pr view 9 --repo Owner/Name');
  });

  it('a failing gh pr list, a spawn error and non-JSON output each exit 1', () => {
    for (const bad of [
      { status: 1, stdout: '', stderr: 'x' },
      { status: null, stdout: '', stderr: '', error: new Error('ENOENT') },
      ok('not json'),
    ]) {
      const { runner } = fake(standard([7], { 'gh pr list': bad }));
      const r = collect(opts, { run: runner, now: NOW });
      expect(r.code).toBe(1);
      expect(r.stderr.join('\n')).toContain('gh pr list');
    }
    const { runner } = fake(standard([7], { 'gh pr view': ok('{nope') }));
    expect(collect(opts, { run: runner, now: NOW }).code).toBe(1);
  });

  it('a bad --since, --until or --repo exits 2 before any command runs', () => {
    for (const bad of [{ since: '2026-1-1' }, { until: 'yesterday' }, { since: '2026-02-31' }, { repo: 'no-slash' }, { repo: 'a/b; rm -rf' }, { repo: 'a/b/c' }]) {
      const { runner, calls } = fake(standard([7]));
      const r = collect({ ...opts, ...bad }, { run: runner, now: NOW });
      expect(r.code).toBe(2);
      expect(calls).toEqual([]);
      expect(r.stderr.length).toBeGreaterThan(0);
    }
  });

  it('a --since later than --until exits 2 before any command runs', () => {
    const { runner, calls } = fake(standard([7]));
    const r = collect({ ...opts, since: '2026-12-01', until: '2026-11-01' }, { run: runner, now: NOW });
    expect(r.code).toBe(2);
    expect(calls).toEqual([]);
    expect(r.stderr.join('\n')).toMatch(/later than --until/);
  });

  it('an unrecognised origin URL is shown without its credential', () => {
    const url = 'https://someone:hunter22secret@git.example.com/a/b/c.git';
    const { runner } = fake(standard([7], { 'git remote get-url origin': ok(url + '\n') }));
    const r = collect(opts, { run: runner, now: NOW });
    expect(JSON.parse(r.stdout)).toEqual({ prs: [PR(7)] });
    const err = r.stderr.join('\n');
    expect(err).not.toContain('hunter22secret');
    expect(err).toContain('https://git.example.com/a/b/c.git');
  });

  it('a failing git log omits the revert key with a stderr reason', () => {
    const { runner } = fake(standard([7], { 'git log': { status: 128, stdout: '', stderr: 'bad revision origin/HEAD' } }));
    const r = collect(opts, { run: runner, now: NOW });
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ prs: [PR(7)] });
    expect(r.stderr.join('\n')).toMatch(/origin\/HEAD/);
  });

  it('a --repo that is not the origin remote omits the revert key and never runs git log', () => {
    const { runner, calls } = fake(standard([7], { 'git remote get-url origin': ok('https://github.com/Other/Repo.git\n') }));
    const r = collect(opts, { run: runner, now: NOW });
    expect(r.code).toBe(0);
    expect(JSON.parse(r.stdout)).toEqual({ prs: [PR(7)] });
    expect(calls.some((c) => c.startsWith('git log'))).toBe(false);
    expect(r.stderr.join('\n')).toMatch(/Other\/Repo/);
  });

  it('an unreadable origin remote also omits the key', () => {
    const { runner } = fake(standard([7], { 'git remote get-url origin': { status: 2, stdout: '', stderr: 'no origin' } }));
    const r = collect(opts, { run: runner, now: NOW });
    expect(JSON.parse(r.stdout)).toEqual({ prs: [PR(7)] });
    expect(r.stderr.join('\n')).toMatch(/origin/);
  });

  it('reads https, ssh and ssh:// origin URLs, case-insensitively', () => {
    for (const url of ['https://github.com/owner/name', 'https://github.com/OWNER/NAME.git', 'ssh://git@github.com/Owner/Name.git']) {
      const { runner } = fake(standard([7], { 'git remote get-url origin': ok(url + '\n') }));
      expect(JSON.parse(collect(opts, { run: runner, now: NOW }).stdout).revertCommitsOnDefaultBranch).toBe(2);
    }
  });

  it('uses only gh read verbs and git read verbs', () => {
    const { runner, calls } = fake(standard([7]));
    collect(opts, { run: runner, now: NOW });
    for (const c of calls) expect(c).toMatch(/^(gh pr list|gh pr view|git remote get-url|git log)/);
  });
});

describe('collect through the CLI', () => {
  it('rejects a bad flag with exit 2 and runs nothing', () => {
    for (const args of [['collect', '--since', 'bad'], ['collect', '--bogus'], ['collect', '--repo'], ['collect', '--since=2026-1-1']]) {
      const r = cli(args, '');
      expect(r.status).toBe(2);
      expect(r.stdout).toBe('');
      expect(r.stderr.length).toBeGreaterThan(0);
    }
  });
});
