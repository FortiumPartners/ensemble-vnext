'use strict';
// A second, richer capture of Sunstone's PR cohort metrics, made by Sunstone's own code.
//
//   node capture/cohort-capture-rich.js <copy-of-sunstone>/packages/development/lib <sunstone> <capture-dir>
//
// Writes, under <capture-dir> (this directory when refreshing the committed copy):
//   inputs/metrics-input-rich.json      the rich cohort, `{prs, findingResponses, incidents, revertCommitsOnDefaultBranch}`
//   inputs/cases.json                   `{ shared, cases }`; each case is `{ sub, payload }` (sub is metrics or metrics-compare), and a
//                                       cohort several cases share is named in `shared`, or is `rich`, and appears as `{"$ref": name}`
//   out-cohort-rich/<name>.json         Sunstone's output for each case, pretty-printed like out-cohort/
//   out-cohort-rich/first-review-latency.jsonl, open-to-merge-hours.txt
//                                       the runbook's section 3.1 and 3.3 jq recipes over the rich cohort
//
// Why it exists: the first capture (`cohort-capture.js`) is a mostly-zero cohort; 11 of 14 single-line
// changes to Sunstone's module left its three outputs unchanged. This cohort exercises the branches
// those changes touch. Everything is deterministic (a seeded generator, fixed timestamps), so a re-run
// reproduces the files byte for byte. Needs `jq` on the PATH, only to capture the two jq outputs;
// the tests that read the captures need no jq.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const [L, SUN, CAP] = process.argv.slice(2);
if (!L || !SUN || !CAP) {
  console.error('usage: node cohort-capture-rich.js <sunstone lib dir> <sunstone clone> <capture dir>');
  process.exit(2);
}
const M = require(path.join(L, 'pr-review-metrics'));
const OUT = path.join(CAP, 'out-cohort-rich');
const INP = path.join(CAP, 'inputs');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(INP, { recursive: true });
const pretty = (o) => JSON.stringify(o, null, 2) + '\n';

// ---------------------------------------------------------------- deterministic building blocks
const H = 3600000;
const MIN = 60000;
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const mulberry = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const rev = (login, state, body, at) => ({ author: login === null ? null : { login }, state, body, submittedAt: at === null ? null : iso(at) });
const com = (login, body, at) => ({ author: { login }, body, createdAt: iso(at) });
const cm = (at) => ({ committedDate: iso(at) });
const pr = (number, title, author, created, merged, reviews, comments, commits, tier) => ({
  number, title, author: author === null ? null : { login: author }, createdAt: iso(created),
  mergedAt: merged === null ? null : iso(merged), reviews, comments, commits, ...(tier === undefined ? {} : { tier }),
});

/** Filler PRs: random but seeded. `calm` gives fewer reviews and fewer fix rounds. */
function filler({ seed, first, n, start, stepHours, calm }) {
  const rnd = mulberry(seed);
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const humans = ['bob', 'carol', 'frank', 'Grace'];
  const bots = ['coderabbitai', 'github-actions', 'renovate[bot]', 'app/copilot', 'dependabot', 'copilot-pull-request-reviewer'];
  const authors = ['alice', 'dave', 'erin'];
  const tiers = ['low', 'medium', 'high', 'Medium', ' HIGH ', undefined, undefined, ''];
  const out = [];
  for (let i = 0; i < n; i++) {
    const author = pick(authors);
    const created = start + i * stepHours * H + ri(0, 40000) * 1000;
    const reviews = [];
    const commits = [cm(created - 60000)];
    let t = created;
    const nrev = ri(0, calm ? 2 : 6);
    for (let k = 0; k < nrev; k++) {
      t += ri(10, 900) * MIN;
      const r = rnd();
      const login = r < 0.35 ? pick(bots) : r < 0.45 ? author : pick(humans);
      reviews.push(rev(login, pick(['APPROVED', 'CHANGES_REQUESTED', 'COMMENTED']), rnd() < 0.4 ? '' : 'please change this', t));
      if (rnd() < (calm ? 0.2 : 0.6)) commits.push(cm(t + ri(1, 300) * MIN));
    }
    const comments = [];
    for (let k = ri(0, 3); k > 0; k--) {
      const r = rnd();
      const login = r < 0.3 ? pick(bots) : r < 0.4 ? author : pick(humans);
      comments.push(com(login, rnd() < 0.25 ? '' : rnd() < 0.1 ? '   ' : 'a comment', created + ri(1, 3000) * MIN));
    }
    for (let k = ri(0, 4); k > 0; k--) commits.push(cm(created + ri(1, 4000) * MIN));
    const latest = Math.max(t, ...commits.map((c) => Date.parse(c.committedDate)));
    const merged = rnd() < 0.05 ? null : latest + ri(1, 600) * MIN;
    out.push(pr(first + i, `Change ${first + i}`, author, created, merged, reviews, comments, commits, pick(tiers)));
  }
  return out;
}

// ---------------------------------------------------------------- the rich cohort (every timestamp is whole-second Z, as gh returns)
const B = Date.UTC(2026, 7, 3, 9, 17, 5);
const D = 24 * H;
const prs = filler({ seed: 20261203, first: 200, n: 45, start: B, stepHours: 38, calm: false });

const run = (n, at, count, stepMin, reviewer = 'bob') => {
  // `count` reviews, each followed by a commit before the next review (count fix rounds)
  const reviews = []; const commits = [cm(at - 60000)];
  for (let k = 0; k < count; k++) {
    const r = at + (k + 1) * stepMin * MIN;
    reviews.push(rev(reviewer, 'CHANGES_REQUESTED', 'fix', r));
    commits.push(cm(r + 5 * MIN));
  }
  return { reviews, commits };
};
const special = [];
{ // exactly 4, exactly 5 and 7 fix rounds; the 5-round count is the 5-plus threshold
  const c4 = B + 3 * D + 7000, c5 = B + 5 * D + 11000, c7 = B + 8 * D + 13000;
  const a = run(0, c4, 4, 50); special.push(pr(300, 'Four rounds', 'alice', c4, c4 + 12 * H, a.reviews, [], a.commits, 'high'));
  const b = run(0, c5, 5, 50); special.push(pr(301, 'Five rounds', 'alice', c5, c5 + 12 * H, b.reviews, [], b.commits, 'high'));
  const c = run(0, c7, 7, 40); special.push(pr(302, 'Seven rounds', 'dave', c7, c7 + 14 * H, c.reviews, [], c.commits, 'High'));
}
{ // exactly 99 and exactly 100 commits (100 or more is flagged as truncated)
  for (const [num, count, day] of [[303, 99, 10], [304, 100, 11], [305, 112, 12]]) {
    const c = B + day * D + 17000;
    const commits = []; for (let k = 0; k < count; k++) commits.push(cm(c + (k + 1) * MIN));
    special.push(pr(num, `${count} commits`, 'erin', c, c + 6 * H, [rev('bob', 'APPROVED', '', c + 2 * H)], [], commits, 'low'));
  }
}
{ // a commit exactly at a review time (not after it), exactly at the next review time, exactly at the merge time
  const c = B + 14 * D + 19000;
  const r1 = c + 3 * H, r2 = c + 6 * H, mg = c + 9 * H;
  special.push(pr(306, 'Commit at the review time', 'alice', c, mg, [rev('bob', 'CHANGES_REQUESTED', 'x', r1)], [], [cm(c - 60000), cm(r1)], 'medium'));
  special.push(pr(307, 'Commit at the next review time', 'alice', c + 1000, mg, [rev('bob', 'CHANGES_REQUESTED', 'x', r1 + 1000), rev('carol', 'APPROVED', '', r2 + 1000)], [], [cm(c), cm(r2 + 1000)], 'medium'));
  special.push(pr(308, 'Commit at the merge time', 'alice', c + 2000, mg, [rev('bob', 'CHANGES_REQUESTED', 'x', r1 + 2000)], [], [cm(c), cm(mg)], 'medium'));
  special.push(pr(309, 'Unmerged, commit after the review', 'alice', c + 3000, null, [rev('bob', 'CHANGES_REQUESTED', 'x', r1 + 3000)], [], [cm(c), cm(r1 + 4000)], 'medium'));
}
{ // a null author, and reviews that were never submitted
  const c = B + 16 * D + 23000;
  special.push(pr(310, 'No author', null, c, c + 20 * H, [rev('alice', 'COMMENTED', 'hm', c + 4 * H), rev('bob', 'APPROVED', '', c + 5 * H)], [com('carol', 'ok', c + 3 * H)], [cm(c - 1000), cm(c + 4 * H + 60000)], 'low'));
  special.push(pr(311, 'Drafts only', 'alice', c + 5000, c + 30 * H, [rev('bob', 'COMMENTED', 'draft', null), rev('carol', 'APPROVED', '', null)], [], [cm(c)], 'low'));
}
{ // the author's own review and comments, earlier than any other response
  const c = B + 18 * D + 29000;
  special.push(pr(312, 'Author replies first', 'alice', c, c + 40 * H, [rev('alice', 'COMMENTED', 'my reply', c + 1 * H), rev('bob', 'APPROVED', 'good', c + 9 * H)], [com('alice', 'note to self', c + 2 * MIN), com('carol', 'looks fine', c + 7 * H)], [cm(c - 60000), cm(c + 10 * H)], 'high'));
}
{ // titles: leading space, bare, a word that merely starts with it, lower case
  const t = B + 20 * D + 31000;
  ['  Revert "feature"', 'Revert', 'Reverted the thing', 'revert lower case', 'Revert "a"'].forEach((title, k) => {
    special.push(pr(313 + k, title, 'dave', t + k * 7000, t + 5 * H, [], [], [cm(t)], k % 2 ? 'low' : undefined));
  });
}
{ // bots only: default list, [bot] suffix and app/ prefix; nobody human responds
  const c = B + 22 * D + 37000;
  special.push(pr(318, 'Bots only', 'alice', c, c + 3 * H,
    [rev('coderabbitai', 'COMMENTED', 'summary', c + 600000), rev('qodo-merge[bot]', 'COMMENTED', 'bot', c + 700000), rev('app/some-app', 'COMMENTED', 'app', c + 800000), rev('github-actions', 'APPROVED', '', c + 900000)],
    [com('renovate', 'x', c + 100000), com('lint[bot]', 'x', c + 200000), com('app/foo', 'x', c + 300000)], [cm(c - 60000), cm(c + 1000000)], 'untiered'));
}
{ // comments only; empty and whitespace-only bodies; null entries and a review with no author
  const c = B + 24 * D + 41000;
  special.push(pr(319, 'Comments only', 'alice', c, c + 8 * H, [], [com('bob', '', c + 3 * H), com('bob', '   ', c + 4 * H), com('carol', 'real comment', c + 5 * H), null], [cm(c - 60000)], 'medium'));
  special.push(pr(320, 'Null entries', 'alice', c + 7000, c + 9 * H, [null, rev(null, 'COMMENTED', 'x', c + H), rev('bob', 'APPROVED', 'ok', c + 2 * H)], [null], [null, cm(c + 3 * H)], 'medium'));
}
{ // human reviews whose first response is a review, where a later comment would give a wrong minimum
  const c = B + 26 * D + 43000;
  special.push(pr(321, 'Even number of waits', 'erin', c, c + 12 * H, [rev('bob', 'APPROVED', '', c + 5 * H)], [com('carol', 'c', c + 2 * H)], [cm(c)], 'low'));
}
for (const p of special) prs.push(p);
prs.sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.number - b.number);

const findingResponses = [
  ...Array(5).fill({ findingId: 'f', response: 'fixed' }),
  { response: 'wrong' }, { response: 'wrong' }, { response: 'intentional' },
  { response: 'unimportant' }, { response: 'unimportant' }, { response: 'unimportant' },
  { response: ' Wrong ' }, { response: 'FIXED' }, { response: 'bogus' }, {}, { response: null },
];
const rich = { prs, findingResponses, incidents: 2, revertCommitsOnDefaultBranch: 3 };

// ---------------------------------------------------------------- other cohorts
const calm = filler({ seed: 777, first: 500, n: 40, start: B + 120 * D, stepHours: 30, calm: true });
const calmResponses = [...Array(12).fill({ response: 'fixed' }), { response: 'wrong' }, { response: 'unimportant' }];
const shortSpan = filler({ seed: 99, first: 700, n: 20, start: B + 200 * D, stepHours: 12, calm: false }); // 20 PRs over about 10 days
const nineteen = prs.slice(0, 19);

// Different offsets and formats: a lexical sort of createdAt differs from a date sort here.
const edgePrs = [
  { number: 800, title: 'Offset one', author: { login: 'alice' }, createdAt: '2026-09-01T10:00:00+02:00', mergedAt: '2026-09-02T10:00:00Z', reviews: [{ author: { login: 'bob' }, state: 'APPROVED', body: '', submittedAt: '2026-09-01T12:00:00Z' }], comments: [], commits: [{ committedDate: '2026-09-01T09:00:00Z' }] },
  { number: 801, title: 'Offset two', author: { login: 'alice' }, createdAt: '2026-09-01T09:30:00Z', mergedAt: '2026-09-02T10:00:00Z', reviews: [{ author: { login: 'carol' }, state: 'COMMENTED', body: 'x', submittedAt: 'not a date' }, { author: { login: 'carol' }, state: 'APPROVED', body: 'y', submittedAt: '2026-09-01T13:15:00Z' }], comments: [{ author: { login: 'bob' }, body: 'z', createdAt: 'also not a date' }], commits: [{ committedDate: 'bad' }, { committedDate: '2026-09-01T13:20:00Z' }] },
  { number: 802, title: 'Late offset one', author: { login: 'dave' }, createdAt: '2026-10-20T01:00:00+05:00', mergedAt: null, reviews: [], comments: [], commits: [] },
  { number: 803, title: 'Late offset two', author: { login: 'dave' }, createdAt: '2026-10-19T22:00:00Z' },
  { number: 804, title: 42, author: 'not an object', createdAt: '2026-10-01T00:00:00Z', reviews: 'x', comments: {}, commits: 7, tier: 5 },
];

// ---------------------------------------------------------------- hand-built sides for compare
const computed = (cohort, m) => ({ cohort, metrics: m });
const exactBaseline = computed({ prCount: 30, spanDays: 60 }, {
  humanApprovalsPerPr: { median: 2 }, waitOnHumanHours: { p95: 100 }, roundsToPass: { median: 10 },
  shareNeeding5PlusRounds: { share: 0.5 }, noiseRate: { value: 0.5 },
  reverts: { revertPrsInCohort: 1, revertCommitsOnDefaultBranch: 2 }, incidents: { value: 0 },
  byTier: [{ tier: 'low', prs: 3 }],
});
const exactCurrent = (over = {}) => computed({ prCount: 20, spanDays: 30 }, {
  humanApprovalsPerPr: { median: 1 }, waitOnHumanHours: { p95: 50 }, roundsToPass: { median: 7 },
  shareNeeding5PlusRounds: { share: 0.25 }, noiseRate: { value: 0.35 },
  reverts: { revertPrsInCohort: 1, revertCommitsOnDefaultBranch: 2 }, incidents: { value: 0 }, ...over,
});
const snake = (cohort, m, extra = {}) => ({ cohort, metrics: m, ...extra });
const realBaseline = JSON.parse(fs.readFileSync(path.join(SUN, 'docs/guides/review-baseline-2026-10-27.json'), 'utf8'));

const cases = {
  'metrics-rich': ['metrics', rich],
  'metrics-rich-bots-override': ['metrics', { prs, bots: [' bob ', 'carol', 'coderabbitai'], botLogins: ['frank'] }],
  'metrics-rich-bare': ['metrics', { prs }],
  'metrics-rich-bots-invalid': ['metrics', { prs, bots: ['bob', 5] }],
  'metrics-rich-first-19': ['metrics', { prs: nineteen }],
  'metrics-20-prs-short-span': ['metrics', { prs: shortSpan }],
  'metrics-empty': ['metrics', { prs: [] }],
  'metrics-edge-offsets-and-bad-values': ['metrics', { prs: edgePrs }],
  'metrics-bad-created-at': ['metrics', { prs: [{ number: 1, createdAt: 'nope' }] }],
  'metrics-prs-not-array': ['metrics', { prs: 5 }],
  'metrics-prs-not-records': ['metrics', { prs: [1, 2] }],
  'metrics-input-not-object': ['metrics', []],
  'metrics-responses-empty': ['metrics', { prs: prs.slice(0, 3), findingResponses: [] }],
  'metrics-responses-not-array': ['metrics', { prs: prs.slice(0, 3), findingResponses: 'x' }],
  'metrics-responses-not-objects': ['metrics', { prs: prs.slice(0, 3), findingResponses: [1, 2] }],
  'metrics-counts-not-integers': ['metrics', { prs: prs.slice(0, 3), incidents: 1.5, revertCommitsOnDefaultBranch: '3' }],
  'metrics-incidents-zero': ['metrics', { prs: prs.slice(0, 3), incidents: 0, revertCommitsOnDefaultBranch: 0 }],

  // a non-zero computed baseline against a calmer current; incidents and reverts held equal (a guardrail that passes)
  'compare-rich-vs-calm': ['metrics-compare', {
    baseline: rich,
    current: { prs: calm, findingResponses: calmResponses, incidents: 2, revertCommitsOnDefaultBranch: 3 },
  }],
  'compare-rich-vs-calm-guardrail-breach': ['metrics-compare', {
    baseline: rich,
    current: { prs: calm, findingResponses: calmResponses, incidents: 3, revertCommitsOnDefaultBranch: 4 },
  }],
  'compare-rich-vs-calm-no-counts': ['metrics-compare', { baseline: { prs }, current: { prs: calm } }],
  'compare-exact-required-reduction': ['metrics-compare', { baseline: exactBaseline, current: exactCurrent() }],
  'compare-exact-required-reduction-missed': ['metrics-compare', { baseline: exactBaseline, current: exactCurrent({ roundsToPass: { median: 7.1 }, humanApprovalsPerPr: { median: 2 }, waitOnHumanHours: { p95: null } }) }],
  'compare-committed-baseline-vs-rich': ['metrics-compare', { baseline: realBaseline, current: rich }],
  'compare-baseline-file-noise-key-only': ['metrics-compare', {
    baseline: snake({ pr_count: 25, span_days: 40, earliest_created_at: '2026-01-01T00:00:00Z', latest_created_at: '2026-02-10T00:00:00Z' }, {
      human_approvals_per_pr: { median: 1, p95: 2 }, wait_on_human_hours: { median: 5, p95: 90 }, rounds_to_pass: { median: 4, p95: 9 },
      share_needing_5plus_rounds: { count: 3, share: 0.12 }, noise_rate_by_author_response_class: { value: 0.4 },
      reverts: { revert_prs_in_cohort: 2, revert_commits_on_default_branch: 1 }, incidents: { value: 0 },
      by_tier: [{ tier: 'low', prs: 5 }],
    }),
    current: rich,
  }],
  'compare-baseline-zero': ['metrics-compare', {
    baseline: snake({ pr_count: 40, span_days: 50 }, {
      human_approvals_per_pr: { median: 0, p95: 0 }, wait_on_human_hours: { median: 0, p95: 0 }, rounds_to_pass: { median: 0, p95: 0 },
      share_needing_5plus_rounds: { count: 0, share: 0 }, noise_rate: { value: 0 },
      reverts: { revert_prs_in_cohort: 0, revert_commits_on_default_branch: 0 }, incidents: { value: 0 },
    }),
    current: exactCurrent({ roundsToPass: { median: 0 }, shareNeeding5PlusRounds: { share: 0 }, noiseRate: { value: 0.1 }, humanApprovalsPerPr: { median: 0 }, waitOnHumanHours: { p95: 0 } }),
  }],
  'compare-baseline-no-pr-count': ['metrics-compare', {
    baseline: snake({ span_days: 40 }, {
      human_approvals_per_pr: { median: 1 }, wait_on_human_hours: { p95: 9 }, rounds_to_pass: { median: 2 },
      share_needing_5plus_rounds: { share: 0.1 }, noise_rate: { value: 0.2 }, reverts: {}, incidents: {},
    }),
    current: rich,
  }],
  'compare-current-short-span': ['metrics-compare', { baseline: exactBaseline, current: { prs: shortSpan } }],
  'compare-current-19-prs': ['metrics-compare', { baseline: exactBaseline, current: { prs: nineteen } }],
  'compare-both-thin': ['metrics-compare', { baseline: { prs: [] }, current: { prs: shortSpan } }],
  'compare-baseline-not-object': ['metrics-compare', { baseline: 5, current: rich }],
  'compare-baseline-unknown-metric-names': ['metrics-compare', { baseline: { cohort: {}, metrics: { x: 1 } }, current: rich }],
  'compare-baseline-bad-created-at': ['metrics-compare', { baseline: { prs: [{ createdAt: 'x' }] }, current: rich }],
  'compare-current-missing': ['metrics-compare', { baseline: rich }],
  'compare-input-not-object': ['metrics-compare', 'x'],
};

// ---------------------------------------------------------------- run Sunstone's code
// A cohort several cases share is written once, in `shared`, and a payload names it as `{"$ref": "<name>"}`;
// `rich` is the one shared cohort that lives in its own file, metrics-input-rich.json.
const shared = { calm, shortSpan, nineteen, edgePrs, exactBaseline, prs };
const refs = new Map([[rich, 'rich'], ...Object.entries(shared).map(([k, v]) => [v, k])]);
const written = {};
for (const [name, [sub, payload]] of Object.entries(cases)) {
  const out = sub === 'metrics' ? M.computeMetrics(payload) : M.compareCohorts(payload);
  fs.writeFileSync(path.join(OUT, `${name}.json`), pretty(out));
  written[name] = { sub, payload: JSON.parse(JSON.stringify(payload, (k, v) => (refs.has(v) ? { $ref: refs.get(v) } : v))) };
}
fs.writeFileSync(path.join(INP, 'metrics-input-rich.json'), pretty(rich));
fs.writeFileSync(path.join(INP, 'cases.json'), JSON.stringify({ shared, cases: written }) + '\n');

// ---------------------------------------------------------------- the runbook's jq recipes, over the rich cohort
const runbook = fs.readFileSync(path.join(SUN, 'docs/guides/pr-review-cycle-time-pilot.md'), 'utf8');
const pilot = runbook.match(/cat > \/tmp\/pilot\.jq <<'EOF'\n([\s\S]*?)\nEOF\n/);
if (!pilot) throw new Error('pilot.jq not found in the runbook');
const work = fs.mkdtempSync(path.join(require('os').tmpdir(), 'pilot-'));
fs.writeFileSync(path.join(work, 'pilot.jq'), pilot[1] + '\n');
const sh = (cmd, args, input) => {
  const r = spawnSync(cmd, args, { input, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, LC_ALL: 'C' } });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${r.stderr}`);
  return r.stdout;
};
// section 3.3: per PR, `gh pr view --json author,createdAt,reviews | jq -c ... first_review_hours | {number: $n, hours: .}`
let latency = '';
for (const p of prs) {
  const one = { author: p.author, createdAt: p.createdAt, reviews: p.reviews };
  latency += sh('jq', ['-c', '-L', work, '--argjson', 'n', String(p.number), 'include "pilot"; first_review_hours | {number: $n, hours: .}'], JSON.stringify(one));
}
fs.writeFileSync(path.join(OUT, 'first-review-latency.jsonl'), latency);
// section 3.1: one line per merged PR, sorted numerically
const hours = sh('jq', ['-r', '.[] | select(.mergedAt != null) | ((.mergedAt | fromdateiso8601) - (.createdAt | fromdateiso8601)) / 3600'], JSON.stringify(prs));
fs.writeFileSync(path.join(OUT, 'open-to-merge-hours.txt'), sh('sort', ['-n'], hours));
fs.rmSync(work, { recursive: true, force: true });

console.log(`${Object.keys(cases).length} cases, ${prs.length} PRs in the rich cohort, ${latency.split('\n').length - 1} latency lines`);
