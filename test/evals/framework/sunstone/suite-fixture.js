'use strict';
// Test helper (not a test): stages a run directory the way run-eval.js leaves one, plus a repository root with a
// switch, a skill and the committed limits. Used by the suite, CLI, run-eval and conformance tests.
const fs = require('fs');
const os = require('os');
const path = require('path');
const yaml = require('js-yaml');

const REPO = path.resolve(__dirname, '..', '..', '..', '..');

function tmp(prefix = 'evsn-') {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

/** A repository root: packages/skills/<skill>, the switch, evals/limits.json. */
function makeRoot({ enabled = true, skill = 'demo-skill', packages = true } = {}) {
  const root = tmp('evsn-root-');
  if (packages) {
    fs.mkdirSync(path.join(root, 'packages', 'skills', skill), { recursive: true });
    fs.writeFileSync(path.join(root, 'packages', 'skills', skill, 'SKILL.md'), '---\nname: demo\nmetadata:\n  version: 0.1.0\n---\nbody\n');
    fs.writeFileSync(path.join(root, 'packages', 'skills', 'framework-skills.txt'), `${skill} check\n`);
  }
  fs.mkdirSync(path.join(root, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ ensemble: { sunstoneMetrics: enabled } }));
  fs.mkdirSync(path.join(root, 'evals'), { recursive: true });
  fs.copyFileSync(path.join(REPO, 'evals', 'limits.json'), path.join(root, 'evals', 'limits.json'));
  fs.writeFileSync(path.join(root, 'evals', 'exemptions.json'), '{}');
  return root;
}

function devLoopSpec(over = {}) {
  return {
    name: 'demo-skill',
    version: 1,
    fixture: { repo: 'r' },
    variants: [{ id: 'baseline', suffix: '' }, { id: 'framework', suffix: 'use the skill' }, { id: 'full-workflow', suffix: 'whole flow' }],
    runs_per_variant: 1,
    binary_checks: [{ name: 'c1', check: 'true', weight: 1 }],
    metrics: [{ name: 'quality', rubric: 'code-quality.md', weight: 1 }],
    acceptance: {},
    test_case: { base_prompt: 'do it' },
    ...over,
  };
}

function writeSpec(dir, spec, name = 'spec.yaml') {
  const f = path.join(dir, name);
  fs.writeFileSync(f, yaml.dump(spec));
  return f;
}

const initLine = (model = 'stub-model-1') => JSON.stringify({ type: 'system', subtype: 'init', model, skills: ['demo:s'], plugins: [{ name: 'p', path: '/x/p' }] });
const resultLine = (cost = 0.5, turns = 3) => JSON.stringify({ type: 'result', is_error: false, total_cost_usd: cost, num_turns: turns });
const skillLine = JSON.stringify({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Skill', input: { skill: 'demo:s' } }] } });

/**
 * Stage one session directory. opts: { stream: 'ok'|'none'|'noresult'|'skill', stderr, scores: {rubric: {overall, model}} }
 */
function stageSession(runDir, id, opts = {}) {
  const dir = path.join(runDir, id);
  fs.mkdirSync(dir, { recursive: true });
  const stream = opts.stream === undefined ? 'ok' : opts.stream;
  if (stream !== 'none') {
    const lines = [initLine(opts.model)];
    if (stream === 'skill') lines.push(skillLine);
    if (stream !== 'noresult') lines.push(resultLine(opts.cost, opts.turns));
    fs.writeFileSync(path.join(dir, 'session.jsonl'), `${lines.join('\n')}\n`);
  }
  if (opts.stderr) fs.writeFileSync(path.join(dir, 'stderr.log'), opts.stderr);
  for (const [rubric, sc] of Object.entries(opts.scores || {})) {
    fs.mkdirSync(path.join(dir, 'scores'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'scores', `${rubric}.json`), JSON.stringify({ rubric, model: sc.model || 'judge-1', scores: { overall: sc.overall } }));
  }
  return dir;
}

const passChecks = [{ name: 'c1', passed: true }];

/** One sessions.json variant entry; `id` doubles as the session id. */
function entry(variant, runIndex, over = {}) {
  return {
    variant_id: variant, run_index: runIndex, session_id: `${variant}-${runIndex}`, status: 'completed',
    binary_checks: passChecks, cost_usd: 0.5, num_turns: 3, duration_ms: 1200, exit_code: 0, ...over,
  };
}

function sessionsDoc(spec, entries, meta = {}) {
  return {
    eval_name: spec.name, timestamp: '2026-12-03T00:00:00.000Z', runs_per_variant: spec.runs_per_variant || 1,
    binary_checks: spec.binary_checks.map((c) => ({ name: c.name, weight: c.weight || 0 })),
    variants: entries,
    sunstone: { spec_path: null, repeats: spec.runs_per_variant || 1, repeats_source: 'eval', parallel: 2, timeout_sec: 600, max_usd: 50, peak_committed_usd: 10, ...meta },
  };
}

module.exports = { REPO, tmp, makeRoot, devLoopSpec, writeSpec, stageSession, entry, sessionsDoc, passChecks, initLine, resultLine };
