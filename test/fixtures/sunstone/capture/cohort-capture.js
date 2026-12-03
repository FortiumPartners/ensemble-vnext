'use strict';
const fs = require('fs'); const path = require('path');
const [L, SUN, OUT] = process.argv.slice(2);
const M = require(path.join(L, 'pr-review-metrics'));
const W = require(path.join(L, 'pr-review-walltime'));
fs.mkdirSync(OUT, { recursive: true });
const w = (n, o) => fs.writeFileSync(path.join(OUT, n), JSON.stringify(o, null, 2) + '\n');
// walltime: summarize committed baseline; check its metrics block == computeWalltimeCohort
const base = JSON.parse(fs.readFileSync(path.join(SUN, 'docs/guides/review-walltime-baseline-2026-11-07.json'), 'utf8'));
const sum = W.computeWalltimeCohort(base);
w('walltime-summarize-baseline.json', sum);
const { ok, ...rest } = sum;
console.log('baseline.metrics reproduces summarize:', JSON.stringify(rest) === JSON.stringify(base.metrics));
const cur = JSON.parse(fs.readFileSync(path.join(SUN, 'docs/guides/review-speedup-v26-2026-11-11/cohort-new-chosen.json'), 'utf8'));
w('walltime-compare-v26-no-tracechecks.json', W.compareWalltime({ baseline: base, current: cur }));
// synthetic PR cohort in gh pr view shape, 22 PRs over 40 days
const t0 = Date.UTC(2026, 8, 1);
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const prs = [];
for (let i = 0; i < 22; i++) {
  const c = t0 + i * 2 * 86400000;
  const reviews = i % 3 === 0 ? [{ author: { login: 'bob' }, state: i % 2 ? 'APPROVED' : 'CHANGES_REQUESTED', body: i % 2 ? '' : 'fix x', submittedAt: iso(c + 3600000 * (i + 1)) }] : [];
  const commits = [{ committedDate: iso(c - 60000) }, ...(i % 3 === 0 ? [{ committedDate: iso(c + 3600000 * (i + 2)) }] : [])];
  const comments = i % 5 === 0 ? [{ author: { login: 'carol' }, body: 'lgtm?', createdAt: iso(c + 1800000) }, { author: { login: 'coderabbitai' }, body: 'bot', createdAt: iso(c + 60000) }] : [];
  prs.push({ number: 100 + i, title: i === 7 ? 'Revert "x"' : `PR ${i}`, author: { login: 'alice' }, createdAt: iso(c), mergedAt: iso(c + 86400000), reviews, comments, commits, ...(i % 2 ? { tier: 'medium' } : {}) });
}
w('metrics-input-synthetic.json', { prs });
const m = M.computeMetrics({ prs, revertCommitsOnDefaultBranch: 2 });
w('metrics-output-synthetic.json', m);
const rb = JSON.parse(fs.readFileSync(path.join(SUN, 'docs/guides/review-baseline-2026-10-27.json'), 'utf8'));
w('metrics-compare-vs-committed-baseline.json', M.compareCohorts({ baseline: rb, current: { prs, revertCommitsOnDefaultBranch: 2 } }));
w('metrics-compare-thin.json', M.compareCohorts({ baseline: rb, current: { prs: prs.slice(0, 5) } }));
console.log('percentile([1,2,3,4],75)=', M.percentile([1, 2, 3, 4], 75), 'p95 of 1..20=', M.percentile([...Array(20).keys()].map((x) => x + 1), 95));
