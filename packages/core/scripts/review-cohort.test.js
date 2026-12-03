'use strict';
// review-cohort.js in temp git repositories built here: a base with merge commits #11-#13 and a squash
// commit (#14), TRDs of 2, 5 and 12 tasks, and records refs holding pending and result rows (the real
// two-review pattern included). Rows are compared with written-out expectations, and with the pinned
// Sunstone rowFromTiming over the pinned loadReviewTiming for the current side.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { loadPinnedWalltime } = require('../../../test/helpers/sunstone-walltime-reference');
const { loadPinnedReviewTiming } = require('../../../test/helpers/sunstone-review-timing-reference');
const { buildReviewRun } = require('../lib/review-run-writer');
const ours = require('./review-walltime');
const cohort = require('./review-cohort');

const SCRIPT = path.resolve(__dirname, 'review-cohort.js');
const roots = [];
afterAll(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function git(root, args, input) {
  const res = spawnSync('git', args, { cwd: root, encoding: 'utf8', input, env: { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@t', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@t' } });
  if (res.status !== 0) throw new Error(`git ${args.join(' ')}: ${res.stderr}`);
  return res.stdout.trim();
}
const trd = (n) => `# T\n\n## Master Task List\n\n| Task ID | Description |\n|---|---|\n${Array.from({ length: n }, (_, i) => `| TRD-${String(i + 1).padStart(3, '0')} | task ${i + 1} |`).join('\n')}\n`;
const write = (root, file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };
const commit = (root, msg) => { git(root, ['add', '-A']); git(root, ['commit', '-q', '-m', msg]); return git(root, ['rev-parse', 'HEAD']); };

/** A records ref `refs/ensemble/records/<slug>` whose tree holds discovered.jsonl made of `rows`. */
function recordsRef(root, slug, rows) {
  const blob = git(root, ['hash-object', '-w', '--stdin'], rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  const tree = git(root, ['mktree'], `100644 blob ${blob}\tdiscovered.jsonl\n`);
  const c = git(root, ['commit-tree', tree, '-m', 'records']);
  git(root, ['update-ref', `refs/ensemble/records/${slug}`, c]);
}
const pending = (ts, head, extra = '') => ({ ts, kind: 'risk', foundBy: 'code-review', summary: `[review-pending] /code-review on ${head}${extra}` });
const result = (ts, resolves, summary = 'review result arrived: 1 fixed') => ({ ts, resolves, resolvesSummary: 'x', summary });

const T = {
  a1: '2026-11-20T10:00:00.000Z', a1r: '2026-11-20T10:10:30.000Z', a2: '2026-11-20T10:20:00.000Z', a2r: '2026-11-20T10:31:00.000Z', aHandled: '2026-11-20T11:00:00.000Z',
  b: '2026-11-21T12:00:00.000Z', c: '2026-11-22T13:00:00.000Z', cr: '2026-11-22T13:45:00.000Z', d: '2026-11-23T14:00:00.000Z', dr: '2026-11-23T14:03:00.000Z', e: '2026-11-24T15:00:00.000Z', er: '2026-11-24T15:05:00.000Z',
};

let root; let heads;
beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'rcohort-'));
  roots.push(root);
  git(root, ['init', '-q', '-b', 'main']);
  write(root, 'README.md', 'x\n');
  commit(root, 'init');
  heads = {};
  const feature = (slug, tasks, pr, commits) => {
    git(root, ['checkout', '-q', '-b', slug, 'main']);
    write(root, `docs/TRD/${slug}.md`, trd(tasks));
    const shas = [];
    for (let i = 0; i < commits; i++) { write(root, `src/${slug}-${i}.js`, `${i}\n`); shas.push(commit(root, `${slug} ${i}`)); }
    git(root, ['checkout', '-q', 'main']);
    git(root, ['merge', '--no-ff', '-q', '-m', `Merge pull request #${pr} from o/${slug}`, slug]);
    return shas;
  };
  const a = feature('feat-a', 2, 11, 2);
  const b = feature('feat-b', 5, 12, 1);
  const c = feature('feat-c', 12, 13, 1);
  heads = { a1: a[0], a2: a[1], b: b[0], c: c[0] };
  // a squash merge: the head belongs to a deleted branch, the commit on main says (#14)
  git(root, ['checkout', '-q', '-b', 'feat-d', 'main']);
  write(root, 'src/d.js', 'd\n');
  heads.d = commit(root, 'feat-d wip');
  git(root, ['checkout', '-q', 'main']);
  git(root, ['branch', '-q', '-D', 'feat-d']);
  write(root, 'docs/TRD/feat-d.md', trd(2));
  write(root, 'src/d.js', 'd\n');
  commit(root, 'feat-d: add d (#14)');
  // a review whose head is on no merged PR
  git(root, ['checkout', '-q', '-b', 'feat-e', 'main']);
  write(root, 'src/e.js', 'e\n');
  heads.e = commit(root, 'feat-e wip');
  git(root, ['checkout', '-q', 'main']);

  recordsRef(root, 'feat-a', [
    pending(T.a1, heads.a1), result(T.a1r, T.a1),
    pending(T.a2, heads.a2, ' (audit fix run)'), result(T.a2r, T.a1), // real pattern: review 2's result names review 1's row
    result(T.aHandled, T.a1, 'review result arrived and was handled'), // a later closure row resolves review 1 again
  ]);
  recordsRef(root, 'feat-b', [pending(T.b, heads.b)]); // no result row
  recordsRef(root, 'feat-c', [pending(T.c, heads.c), result(T.cr, T.c)]);
  recordsRef(root, 'feat-d', [pending(T.d, heads.d), result(T.dr, T.d)]);
  recordsRef(root, 'feat-e', [pending(T.e, heads.e), result(T.er, T.e)]);
  recordsRef(root, '_shared', [pending(T.e, heads.e)]);
});

const tierNote = (n, slug) => `tier from the size of the feature TRD (1-3 tasks low, 4-9 medium, 10+ high): ${n} tasks in docs/TRD/${slug}.md`;
const src = (slug, p, r) => `refs/ensemble/records/${slug}:discovered.jsonl, review-pending row ${p}${r ? ` to result row ${r}` : ', no result row'}`;
const GATE = 'our records count no local-CI gate runs per review';
const WALL = 'no row of discovered.jsonl between this review-pending row and the next resolves a review: the review reported no result';
const row = (o) => ({ origin: 'real', chains: 1, gate_runs: null, gate_runs_reason: GATE, ...o });

describe('baselineCohort', () => {
  let res;
  beforeAll(() => { res = cohort.baselineCohort(root, { base: 'main', today: '2026-12-03' }); });

  test('rows equal the expected rows, key for key', () => {
    expect(res.ok).toBe(true);
    expect(res.doc.runs).toEqual([
      row({ id: 'pr11-first-feat-a-1', pr: 11, tier: 'low', round: 'first', wall_min: 10.5, source: src('feat-a', T.a1, T.a1r), notes: tierNote(2, 'feat-a') }),
      row({ id: 'pr11-re-review-feat-a-2', pr: 11, tier: 'low', round: 're-review', wall_min: 11, source: src('feat-a', T.a2, T.a2r), notes: tierNote(2, 'feat-a') }),
      row({ id: 'pr12-first-feat-b-1', pr: 12, tier: 'medium', round: 'first', wall_min: null, wall_min_reason: WALL, source: src('feat-b', T.b), notes: tierNote(5, 'feat-b') }),
      row({ id: 'pr13-first-feat-c-1', pr: 13, tier: 'high', round: 'first', wall_min: 45, source: src('feat-c', T.c, T.cr), notes: tierNote(12, 'feat-c') }),
      row({ id: 'pr14-first-feat-d-1', pr: 14, tier: 'low', round: 'first', wall_min: 3, source: src('feat-d', T.d, T.dr), notes: tierNote(2, 'feat-d') }),
    ]);
  });

  test('the review on no merged PR is excluded, the shared ref is not read', () => {
    expect(res.doc.excluded).toEqual([{ what: `review 1 of feat-e on ${heads.e}`, reason: `no merged PR on main contains head ${heads.e}` }]);
    expect(res.doc.provenance).toEqual({ builder: 'packages/core/scripts/review-cohort.js baseline', base: 'main', refs: 5 });
  });

  test('top-level keys in Sunstone order, strata with no measured run listed unmeasured', () => {
    expect(Object.keys(res.doc)).toEqual(['schema', 'captured_on', 'repository', 'cohort', 'runs', 'unmeasured', 'excluded', 'provenance', 'metrics']);
    expect(res.doc.captured_on).toBe('2026-12-03');
    expect(res.doc.repository).toBeNull();
    expect(res.doc.cohort.measured_between).toEqual([T.a1, T.d]);
    expect(res.doc.unmeasured.map((u) => u.stratum)).toEqual(['medium/first', 'medium/re-review', 'high/re-review']);
  });

  test('--before keeps only reviews that started before it', () => {
    const early = cohort.baselineCohort(root, { base: 'main', before: T.b });
    expect(early.doc.runs.map((r) => r.id)).toEqual(['pr11-first-feat-a-1', 'pr11-re-review-feat-a-2']);
  });

  test('an unparseable --before is refused, not read as an empty cohort', () => {
    expect(cohort.baselineCohort(root, { base: 'main', before: 'garbage' })).toEqual({ ok: false, reason: '--before "garbage" is not a date and time' });
    expect(cohort.currentCohort(root, { base: 'main', before: 'garbage' })).toEqual({ ok: false, reason: '--before "garbage" is not a date and time' });
  });
});

// ---- current --------------------------------------------------------------------------------
const ms = (iso) => Date.parse(iso);
function writeRun(spec, at = root) {
  const built = buildReviewRun({
    kind: 'code-review', slug: 'feat', pr: null, round: 1, headSha: null, baseSha: null, warnings: [], calls: [], verdictCall: null, agents: [], ...spec,
  });
  write(at, `.ensemble/pr-review/run/${built.runId}/final.json`, JSON.stringify(built.finalJson, null, 2) + '\n');
  write(at, `.ensemble/state/toolchain/trace-${built.runId}.jsonl`, built.traceLines.join('\n') + '\n');
  return built.runId;
}
const agent = (start, stop) => [{ id: 'a', type: 'code-reviewer', role: 'reviewer', start: ms(start), stop: ms(stop), wave: 1, stat: { why: 'x' } }];
let runs;
const pinnedTiming = () => loadPinnedReviewTiming();

describe('currentCohort', () => {
  let res;
  beforeAll(() => {
    runs = {
      a1: writeRun({ slug: 'feat-a', headSha: heads.a1, startMs: ms('2026-12-01T10:00:00Z'), endMs: ms('2026-12-01T10:09:00Z'), agents: agent('2026-12-01T10:01:00Z', '2026-12-01T10:08:00Z') }),
      a2: writeRun({ slug: 'feat-a', headSha: heads.a2, startMs: ms('2026-12-01T11:00:00Z'), endMs: ms('2026-12-01T11:06:00Z'), agents: agent('2026-12-01T11:01:00Z', '2026-12-01T11:05:00Z') }),
      c: writeRun({ slug: 'feat-c', headSha: heads.c, startMs: ms('2026-12-02T09:00:00Z'), endMs: ms('2026-12-02T09:30:00Z'), agents: agent('2026-12-02T09:02:00Z', '2026-12-02T09:28:00Z') }),
      ship: writeRun({ kind: 'ship-round', slug: 'feat-b', pr: 12, headSha: heads.b, startMs: ms('2026-12-02T10:00:00Z'), endMs: ms('2026-12-02T10:10:00Z'), agents: agent('2026-12-02T10:01:00Z', '2026-12-02T10:05:00Z'), verdictCall: { startedAt: ms('2026-12-02T10:06:00Z'), endedAt: ms('2026-12-02T10:07:00Z') } }),
      nohead: writeRun({ slug: 'feat-b', headSha: null, startMs: ms('2026-12-02T11:00:00Z'), endMs: ms('2026-12-02T11:10:00Z'), agents: agent('2026-12-02T11:01:00Z', '2026-12-02T11:05:00Z') }),
    };
    res = cohort.currentCohort(root, { base: 'main', today: '2026-12-03' });
  });

  test('rows equal the pinned rowFromTiming over the pinned loadReviewTiming with the same pr, tier and round', () => {
    expect(res.ok).toBe(true);
    const theirs = loadPinnedWalltime();
    const want = (runId, pr, tier, round, n, slug) => {
      const built = theirs.rowFromTiming({ timing: pinnedTiming().loadReviewTiming({ runId, projectRoot: root }), pr, tier, round, origin: 'real', source: `review-timing.js on run ${runId}`, notes: tierNote(n, slug) });
      expect(built.ok).toBe(true);
      return built.row;
    };
    expect(res.doc.runs).toEqual([
      want(runs.a1, 11, 'low', 'first', 2, 'feat-a'),
      want(runs.a2, 11, 'low', 're-review', 2, 'feat-a'),
      want(runs.c, 13, 'high', 'first', 12, 'feat-c'),
    ]);
    expect(res.doc.runs.map((r) => r.wall_min)).toEqual([9, 6, 30]);
    expect(res.doc.runs[0].source).toBe(`review-timing.js on run ${runs.a1}`);
  });

  test('a ship round and a run with no head are excluded with their reasons', () => {
    expect(res.doc.excluded).toEqual([
      { what: `review run ${runs.nohead}`, reason: 'the review recorded no head, so no PR can be found for it' },
      { what: `review run ${runs.ship}`, reason: "a /ship-build findings round includes the fix step's work; the baseline holds end-of-run reviews only" },
    ].sort((x, y) => (x.what < y.what ? -1 : 1)));
    expect(res.doc.provenance).toEqual({ builder: 'packages/core/scripts/review-cohort.js current', base: 'main', runDir: '.ensemble/pr-review/run' });
  });

  test('a project with no review runs gives an empty document', () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), 'rcohort-empty-'));
    roots.push(empty);
    git(empty, ['init', '-q', '-b', 'main']);
    const out = cohort.currentCohort(empty, { base: 'main' });
    expect(out.ok).toBe(true);
    expect(out.doc.runs).toEqual([]);
    expect(out.doc.unmeasured).toHaveLength(6);
  });
});

// ---- a review whose TRD cannot be found is excluded with its reason, never given a row ----------
describe('a review whose TRD cannot be found', () => {
  let tmp; let sha;
  const mergeFeature = (slug, pr, trds) => {
    git(tmp, ['checkout', '-q', '-b', slug, 'main']);
    for (const [file, n] of trds) write(tmp, file, trd(n));
    write(tmp, `src/${slug}.js`, 'x\n');
    sha[slug] = commit(tmp, `${slug} work`);
    git(tmp, ['checkout', '-q', 'main']);
    git(tmp, ['merge', '--no-ff', '-q', '-m', `Merge pull request #${pr} from o/${slug}`, slug]);
  };
  beforeAll(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rcohort-notrd-'));
    roots.push(tmp);
    sha = {};
    git(tmp, ['init', '-q', '-b', 'main']);
    write(tmp, 'README.md', 'x\n');
    commit(tmp, 'init');
    mergeFeature('no-trd', 21, []);
    mergeFeature('two-trds', 22, [['docs/TRD/one.md', 2], ['docs/TRD/two.md', 3]]);
    mergeFeature('gone-trd', 23, [['docs/TRD/gone.md', 2]]);
    mergeFeature('empty-trd', 24, [['docs/TRD/empty-trd.md', 0]]);
    git(tmp, ['rm', '-q', 'docs/TRD/gone.md']); // deleted after the merge, so unreadable at the base
    commit(tmp, 'drop gone TRD');
    for (const [slug, i] of [['no-trd', 0], ['two-trds', 1], ['gone-trd', 2], ['empty-trd', 3]]) {
      const t = `2026-11-2${i}T10:00:00.000Z`; const r = `2026-11-2${i}T10:05:00.000Z`;
      recordsRef(tmp, slug, [pending(t, sha[slug]), result(r, t), pending(`2026-11-2${i}T11:00:00.000Z`, sha[slug]), result(`2026-11-2${i}T11:02:00.000Z`, `2026-11-2${i}T11:00:00.000Z`)]);
    }
  });

  const want = {
    'no-trd': 'no TRD found for no-trd (docs/TRD/no-trd.md is not on main and the merge commit changed 0)',
    'two-trds': 'more than one TRD found for two-trds (docs/TRD/two-trds.md is not on main and the merge commit changed 2)',
    'gone-trd': 'docs/TRD/gone.md cannot be read at main',
    'empty-trd': 'docs/TRD/empty-trd.md lists no tasks, so no tier can be read',
  };

  test.each(Object.keys(want))('baseline: %s excludes both its reviews with the reason and gives no row', (slug) => {
    const res = cohort.baselineCohort(tmp, { base: 'main', today: '2026-12-03' });
    expect(res.ok).toBe(true);
    expect(res.doc.runs).toEqual([]);
    const mine = res.doc.excluded.filter((e) => e.what.includes(` of ${slug} on `));
    expect(mine).toHaveLength(2);
    for (const e of mine) expect(e.reason).toBe(want[slug]);
  });

  test('current: a review run of a feature with no TRD is excluded with the reason and gives no row', () => {
    const id = writeRun({ slug: 'no-trd', headSha: sha['no-trd'], startMs: ms('2026-12-01T10:00:00Z'), endMs: ms('2026-12-01T10:09:00Z'), agents: agent('2026-12-01T10:01:00Z', '2026-12-01T10:08:00Z') }, tmp);
    const res = cohort.currentCohort(tmp, { base: 'main', today: '2026-12-03' });
    expect(res.ok).toBe(true);
    expect(res.doc.runs).toEqual([]);
    expect(res.doc.excluded).toEqual([{ what: `review run ${id}`, reason: want['no-trd'] }]);
  });
});

describe('both documents against Sunstone', () => {
  let theirs;
  beforeAll(() => { theirs = loadPinnedWalltime(); });

  test.each([['baseline'], ['current']])('%s: validateCohort ok, computeWalltimeCohort equals our port and the document metrics', (kind) => {
    const { doc } = cohort[`${kind}Cohort`](root, { base: 'main' });
    expect(theirs.validateCohort(doc).ok).toBe(true);
    const want = JSON.stringify(theirs.computeWalltimeCohort(doc));
    expect(JSON.stringify(ours.computeWalltimeCohort(doc))).toBe(want);
    expect(JSON.stringify({ ok: true, ...doc.metrics })).toBe(want);
  });

  test('our compare grades every stratum with fewer than 3 PRs a side unknown', () => {
    const baseline = cohort.baselineCohort(root, { base: 'main' }).doc;
    const current = cohort.currentCohort(root, { base: 'main' }).doc;
    const cmp = ours.compareWalltime({ baseline, current });
    expect(cmp.strata.length).toBeGreaterThan(0);
    expect(cmp.strata.every((s) => s.status === 'unknown')).toBe(true);
  });
});

describe('CLI', () => {
  const snapshot = () => {
    const out = {};
    const walk = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === '.git') continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p); else out[path.relative(root, p)] = fs.readFileSync(p, 'utf8');
      }
    };
    walk(root);
    return { files: out, status: git(root, ['status', '--porcelain']), refs: git(root, ['for-each-ref']) };
  };

  test('--out writes the printed bytes and nothing else in the project changes', () => {
    const outFile = path.join(os.tmpdir(), `rcohort-out-${process.pid}.json`);
    roots.push(outFile);
    const printed = spawnSync('node', [SCRIPT, 'baseline', '--cwd', root, '--base', 'main'], { encoding: 'utf8' });
    expect(printed.status).toBe(0);
    const before = snapshot();
    const wrote = spawnSync('node', [SCRIPT, 'baseline', '--cwd', root, '--base', 'main', '--out', outFile], { encoding: 'utf8' });
    expect(wrote.status).toBe(0);
    expect(wrote.stdout).toBe('');
    const bytes = fs.readFileSync(outFile, 'utf8');
    const doc = JSON.parse(printed.stdout);
    const again = JSON.parse(bytes);
    expect({ ...again, captured_on: 0 }).toEqual({ ...doc, captured_on: 0 });
    expect(bytes).toBe(`${JSON.stringify(again, null, 2)}\n`);
    expect(snapshot()).toEqual(before);
  });

  test('a document Sunstone would refuse prints {error}, exits 1 and writes nothing', () => {
    let code; let printed = '';
    const outFile = path.join(os.tmpdir(), `rcohort-refused-${process.pid}.json`);
    roots.push(outFile);
    jest.isolateModules(() => {
      const actual = jest.requireActual('./review-walltime');
      jest.doMock('./review-walltime', () => ({ ...actual, rowFromTiming: (i) => actual.rowFromTiming({ ...i, tier: i.round === 're-review' ? 'high' : i.tier }) }));
      const injected = require('./review-cohort');
      code = injected.main(['current', '--cwd', root, '--base', 'main', '--out', outFile], { write: (s) => { printed += s; } });
    });
    jest.dontMock('./review-walltime');
    expect(code).toBe(1);
    expect(JSON.parse(printed).error).toMatch(/pr 11 is in two tiers \(low and high\)/);
    expect(fs.existsSync(outFile)).toBe(false);
  });

  test('an unknown subcommand exits 1 with {error}', () => {
    const res = spawnSync('node', [SCRIPT, 'bogus'], { encoding: 'utf8' });
    expect(res.status).toBe(1);
    expect(JSON.parse(res.stdout).error).toMatch(/Unknown subcommand/);
  });
});

// ---- the committed baseline (TRD-004) -------------------------------------------------------
describe('the committed baseline docs/guides/review-walltime-baseline-2026-12-03.json (offline)', () => {
  const REPO_ROOT = path.resolve(__dirname, '../../..');
  const file = path.join(REPO_ROOT, 'docs/guides/review-walltime-baseline-2026-12-03.json');
  const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
  const theirs = loadPinnedWalltime();
  const sunstone = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'test/fixtures/sunstone/capture/inputs/review-walltime-baseline-2026-11-07.json'), 'utf8'));

  test("the pinned Sunstone validateCohort accepts it", () => {
    expect(theirs.validateCohort(doc)).toEqual(expect.objectContaining({ ok: true }));
  });

  test("its metrics block is the pinned computeWalltimeCohort, without ok", () => {
    const { ok, ...rest } = theirs.computeWalltimeCohort(doc);
    expect(ok).toBe(true);
    expect(doc.metrics).toEqual(rest);
  });

  test('it is our own repository and our own real runs, never Sunstone rows', () => {
    expect(doc.schema).toBe('review-walltime-cohort/1');
    expect(doc.repository).toBe('FortiumPartners/ensemble-vnext');
    expect(doc.runs.length).toBeGreaterThan(0);
    const theirIds = new Set(sunstone.runs.map((r) => r.id));
    const theirSources = new Set(sunstone.runs.map((r) => r.source));
    for (const r of doc.runs) {
      expect(r.origin).toBe('real');
      expect(r.source).toMatch(/refs\/ensemble\/records\//);
      expect(theirIds.has(r.id)).toBe(false);
      expect(theirSources.has(r.source)).toBe(false);
    }
  });
});

describe('baselineCohort on the real two-review pattern (rows copied from deterministic-rebase-engine and optional-beads-tracking)', () => {
  // The real rows: in both features review 2's result row names review 1's pending row, and
  // optional-beads-tracking carries later "handled" closure rows that resolve the pending rows again.
  const DRE = { a: '2026-11-20T21:44:04.597Z', ar: '2026-11-20T21:55:15.998Z', b: '2026-11-20T22:14:37.209Z', br: '2026-11-20T22:18:06.548Z' };
  const OBT = { a: '2026-12-03T12:55:11.149Z', ar: '2026-12-03T13:03:59.943Z', b: '2026-12-03T13:16:13.102Z', br: '2026-12-03T13:18:01.118Z', h1: '2026-12-03T13:38:04.999Z' };
  let temp;
  beforeAll(() => {
    temp = fs.mkdtempSync(path.join(os.tmpdir(), 'rcohort-real-'));
    roots.push(temp);
    git(temp, ['init', '-q', '-b', 'main']);
    write(temp, 'README.md', 'x\n');
    commit(temp, 'init');
    write(temp, 'docs/TRD/deterministic-rebase-engine.md', trd(11));
    commit(temp, 'deterministic-rebase-engine: the engine (#181)');
    write(temp, 'docs/TRD/optional-beads-tracking.md', trd(10));
    commit(temp, 'optional-beads-tracking: optional tracking (#254)');
    recordsRef(temp, 'deterministic-rebase-engine', [
      pending(DRE.a, '3174946ca0668cebf7c744eb79f63c8aa266a698'), result(DRE.ar, DRE.a, 'review result arrived: 6 fixed, 1 recorded'),
      pending(DRE.b, '4507bd43d84da6119c2ae1cfcbc7c6904072d4c2'), result(DRE.br, DRE.a, 'result arrived: 4 fixed, 1 recorded'),
    ]);
    recordsRef(temp, 'optional-beads-tracking', [
      pending(OBT.a, '2033c9be50efbd8909a721dff2c5beb47af96341'), result(OBT.ar, OBT.a, 'review result arrived: 5 applied, 3 recorded'),
      pending(OBT.b, 'e646952ecc83ebbe344c8021779259e00cf689c7', ' (audit fix run)'), result(OBT.br, OBT.a, 'review result: 1 applied, 1 recorded'),
      result(OBT.h1, OBT.a, 'review result arrived and was handled'), result(OBT.h1, OBT.b, 'review result arrived and was handled'),
    ]);
  });

  test('walls are 11.190 and 3.489, 8.813 and 1.800 minutes; both PRs high, first then re-review', () => {
    const res = cohort.baselineCohort(temp, { base: 'main', today: '2026-12-03' });
    expect(res.ok).toBe(true);
    const by = Object.fromEntries(res.doc.runs.map((r) => [r.id, r]));
    expect(by['pr181-first-deterministic-rebase-engine-1']).toEqual(expect.objectContaining({ wall_min: 11.19, tier: 'high', round: 'first' }));
    expect(by['pr181-re-review-deterministic-rebase-engine-2']).toEqual(expect.objectContaining({ wall_min: 3.489, tier: 'high', round: 're-review' }));
    expect(by['pr254-first-optional-beads-tracking-1']).toEqual(expect.objectContaining({ wall_min: 8.813, tier: 'high', round: 'first' }));
    expect(by['pr254-re-review-optional-beads-tracking-2']).toEqual(expect.objectContaining({ wall_min: 1.8, tier: 'high', round: 're-review' }));
    expect(res.doc.runs).toHaveLength(4);
  });
});
