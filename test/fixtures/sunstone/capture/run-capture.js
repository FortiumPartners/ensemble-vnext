'use strict';
// Drives Sunstone's REAL prepareRun/collectRun (copied package) with fake host deps, a stepping clock,
// the real run-trace recorder and the real timing reader. Mirrors tests/pr-review-agent-stats.test.js harness.
const fs = require('fs');
const path = require('path');
const L = process.argv[2]; // .../work/development/lib
const OUT = process.argv[3];
const { prepareRun, collectRun } = require(path.join(L, 'pr-review-run'));
const { collectResults, defaultDeps } = require(path.join(L, 'pr-review-results'));
const { renderBriefFromFiles } = require(path.join(L, 'pr-review-brief-files'));
const { classifyPaths } = require(path.join(L, 'pr-review-paths'));
const { loadPolicy } = require(path.join(L, 'pr-review-policy'));
const { realFs } = require(path.join(L, 'review-run-cli'));
const { redact } = require(path.join(L, 'pr-review-state'));
const { createTracer } = require(path.join(L, 'run-trace'));
const { loadReviewTiming, formatReviewTiming } = require(path.join(L, 'pr-review-timing'));

const HEAD = 'a'.repeat(40), BASE = 'b'.repeat(40), TREE = 'c'.repeat(40);
const GOOD_BODY = '## Testing\nran the relevant tests\n\n## Risk\nlow\n\n## How to revert\nrevert the commit\n';
let T = Date.UTC(2026, 10, 11, 12, 0, 0);
const clock = { now: () => T, mono: () => T };
const advance = (ms) => { T += ms; };

function makeFacts(changedPaths) {
  const text = `# Review\n\n\`\`\`ensemble-review-policy\n{}\n\`\`\`\n`;
  const policy = loadPolicy({ text, baseSha: BASE, sourceSha: BASE });
  const declaration = { sourceSha: BASE, sensitive: policy.policy.sensitivePaths, high: policy.policy.highPaths };
  const paths = classifyPaths({ changedPaths, declaration, baseSha: BASE });
  return { schema: 2, baseSha: BASE, headSha: HEAD, changedPaths, numstat: changedPaths.map((p) => ({ path: p, added: 10, deleted: 2 })), policy, paths };
}
function pinnedDeps() {
  const base = defaultDeps();
  const pin = (f) => (f === null ? null : { ...f, mtimeMs: T, ctimeMs: T });
  return { ...base, lstat: (file) => pin(base.lstat(file)), readFile: (file, exp) => { const real = base.lstat(file); return base.readFile(file, exp && real ? { ...exp, mtimeMs: real.mtimeMs, ctimeMs: real.ctimeMs } : exp); } };
}
const root = OUT;
fs.rmSync(root, { recursive: true, force: true });
const repoRoot = path.join(root, 'repo');
const dir = path.join(root, 'prepared');
fs.mkdirSync(path.join(dir, 'snapshot'), { recursive: true });
fs.mkdirSync(repoRoot, { recursive: true });
fs.writeFileSync(path.join(dir, 'range.diff'), 'diff --git a/x b/x\n');
fs.writeFileSync(path.join(dir, 'facts.json'), JSON.stringify(makeFacts(['src/a.js'])));
fs.writeFileSync(path.join(dir, 'baseline.json'), JSON.stringify({ ran: false, reason: 'no-test-files', command: null, exitCode: null, timedOut: false, selection: [] }));
const deps = {
  now: () => T, redact, notices: [], fs: realFs(),
  readPr: async () => { advance(400); return { ok: true, headSha: HEAD, baseRefName: 'main', state: 'OPEN', body: GOOD_BODY, author: 'alice', isCrossRepository: false }; },
  readReviews: async () => ({ ok: true, reviews: [] }),
  readProtection: async () => ({ ok: true, notProtected: true }),
  git: async (args) => { advance(50); if (args[0] === 'merge-base') return { status: 0, stdout: `${BASE}\n`, stderr: '' }; if (args[0] === 'rev-parse') return { status: 0, stdout: `${TREE}\n`, stderr: '' }; return { status: 1, stdout: '', stderr: 'x' }; },
  fetchRefs: async () => { advance(800); return { ok: true }; },
  precheck: async () => { advance(1200); return { ok: true, headSha: HEAD, blockers: [], comment: { action: 'created', id: 1 } }; },
  prepareReview: async (o) => { advance(3000); return { ok: true, status: 'PREPARED', reused: false, dir, manifestPath: path.join(dir, 'manifest.json'), headSha: o.headSha, baseSha: o.baseSha, mode: 'full', absent: {}, artifacts: { snapshot: { path: path.join(dir, 'snapshot') }, 'range.diff': { path: path.join(dir, 'range.diff') }, 'facts.json': { path: path.join(dir, 'facts.json') }, 'baseline.json': { path: path.join(dir, 'baseline.json') } } }; },
  collectResults: (input) => collectResults(input, pinnedDeps()),
  renderBrief: (role, vars) => renderBriefFromFiles(role, vars),
  writeState: async (target) => ({ ok: true, path: target }),
  makeTracer: (runId) => createTracer({ runId, projectRoot: repoRoot, clock }),
};
const writeResult = (agent, obj) => { fs.mkdirSync(path.dirname(agent.outPath), { recursive: true }); fs.writeFileSync(agent.outPath + '.tmp', JSON.stringify(obj)); fs.renameSync(agent.outPath + '.tmp', agent.outPath); };
const finding = { locationOrLink: 'src/a.js:3', severity: 'important', failureMode: 'the loop reads past the end of the list', disposition: 'fix', evidence: 'src/a.js line 3 indexes list[list.length]', originalTextOrLink: 'src/a.js:3' };
(async () => {
  const runFile = path.join(repoRoot, '.ensemble', 'pr-review', 'run', 'run1', 'run.json');
  const m1 = await prepareRun({ repo: 'o/r', pr: 7, repoRoot, runId: 'run1', agentAuthored: false }, deps);
  fs.writeFileSync(path.join(root, 'answer-1-prepare.json'), JSON.stringify(m1, null, 2) + '\n');
  advance(20000); // orchestrator starts agents
  const all = JSON.parse(fs.readFileSync(runFile, 'utf8')).changedPaths;
  advance(180000); // agents work 3 min
  for (const a of m1.agents) writeResult(a, a.role === 'reviewer' ? { findings: a.name === 'reviewer-s1-a' ? [finding] : [], pathsReviewed: a.paths } : { findings: [], pathsReviewed: all });
  advance(5000);
  const stats1 = {
    'reviewer-s1-a': { tool_calls: 31, turns: 33, effort: 'high', model: 'claude-opus-4-5', retries: 0, rate_limits: 0 },
    'reviewer-s1-b': { tool_calls: null, tool_calls_reason: 'the harness job result reports no tool-call count', turns: null, turns_reason: 'not reported', effort: 'high', model: 'claude-opus-4-5', retries: 0, rate_limits: null, rate_limits_reason: 'the harness does not report 429s' },
  };
  const m2 = await collectRun({ repoRoot, runId: 'run1', agentStats: stats1 }, deps);
  fs.writeFileSync(path.join(root, 'answer-2-collect.json'), JSON.stringify(m2, null, 2) + '\n');
  advance(15000);
  advance(60000);
  for (const a of m2.agents) writeResult(a, { votes: a.candidateIds.map((id) => ({ candidateId: id, verdict: 'real', evidence: 'checked' })) });
  advance(3000);
  const stats2 = { 'verifier-1': { tool_calls: 9, turns: 10, effort: 'high', model: 'claude-sonnet-4-5', retries: 0, rate_limits: 0 }, 'verifier-2': { tool_calls: 12 } };
  const m3 = await collectRun({ repoRoot, runId: 'run1', agentStats: stats2 }, deps);
  fs.writeFileSync(path.join(root, 'answer-3-final.json'), JSON.stringify(m3, null, 2) + '\n');
  const timing = loadReviewTiming({ runId: 'run1', projectRoot: repoRoot });
  fs.writeFileSync(path.join(root, 'timing.json'), JSON.stringify(timing, null, 2) + '\n');
  fs.writeFileSync(path.join(root, 'timing.txt'), formatReviewTiming(timing) + '\n');
  console.log('status', m3.status, 'notices', deps.notices);
})().catch((e) => { console.error(e); process.exit(1); });
