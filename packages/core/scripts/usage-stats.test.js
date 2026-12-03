'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..', '..');
const SCRIPT = path.join(__dirname, 'usage-stats.js');
const REF = path.join(REPO, 'test/fixtures/sunstone/reference/telemetry/ensemble-stats.js');
const HOOK = path.join(REPO, 'packages/core/hooks/usage-telemetry.js');
const SAMPLES = path.join(REPO, 'test/fixtures/sunstone/conformance-samples');
const USAGE = path.join('.ensemble', 'telemetry', 'usage.jsonl');

const tmps = [];
function tmp() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-stats-'));
  tmps.push(d);
  return d;
}
afterAll(() => tmps.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const node = (script, args, cwd) => spawnSync('node', [script, ...args], { cwd: cwd || REPO, encoding: 'utf8' });

function put(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

function projectWithUsage(text) {
  const dir = tmp();
  if (text !== undefined) put(path.join(dir, USAGE), text);
  return dir;
}

// A repository in this project's layout with the same names Sunstone's capture used.
function ourLayoutRepo() {
  const repo = tmp();
  put(path.join(repo, 'packages/core/commands/create-prd.md'), '---\nname: create-prd\n---\n');
  put(path.join(repo, 'packages/full/agents-lib/backend-developer.md'), '---\nname: backend-developer\n---\n');
  put(path.join(repo, 'packages/full/agents-lib/frontend-developer.md'), 'no frontmatter\n');
  put(path.join(repo, 'packages/full/agents-lib/skill-affinity.json'), '{}');
  put(path.join(repo, 'packages/skills/framework-skills.txt'), '# comment\n\njest check\npytest support\n');
  return repo;
}

describe('usage-stats.js against the conformance sample', () => {
  test('--inventory output is byte-identical to the Sunstone capture (text and json)', () => {
    const dir = projectWithUsage(fs.readFileSync(path.join(SAMPLES, 'usage.jsonl'), 'utf8'));
    const repo = ourLayoutRepo();
    const txt = node(SCRIPT, ['--dir', dir, '--inventory', '--repo', repo]);
    expect(txt.status).toBe(0);
    expect(txt.stdout).toBe(fs.readFileSync(path.join(SAMPLES, 'ensemble-stats-inventory.txt'), 'utf8'));
    const json = node(SCRIPT, ['--dir', dir, '--inventory', '--repo', repo, '--json']);
    expect(json.stdout).toBe(fs.readFileSync(path.join(SAMPLES, 'ensemble-stats-inventory.json'), 'utf8'));
  });
});

describe('usage-stats.js over a usage.jsonl written by usage-telemetry.js', () => {
  test('--json usage equals the vendored ensemble-stats.js', () => {
    const dir = tmp();
    const env = { ...process.env, ENSEMBLE_TELEMETRY: '1' };
    delete env.CLAUDE_PROJECT_DIR;
    const feed = (p) => spawnSync('node', [HOOK], { cwd: dir, input: JSON.stringify({ session_id: 's', cwd: dir, ...p }), env });
    feed({ hook_event_name: 'UserPromptSubmit', prompt: '/ensemble:create-prd' });
    feed({ hook_event_name: 'UserPromptSubmit', prompt: '/plan' });
    feed({ hook_event_name: 'PostToolUse', tool_name: 'Skill', tool_input: { skill: 'jest' } });
    feed({ hook_event_name: 'PostToolUse', tool_name: 'Skill', tool_input: { skill: 'jest' } });
    feed({ hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'backend-developer' } });
    expect(fs.readFileSync(path.join(dir, USAGE), 'utf8').trim().split('\n')).toHaveLength(5);

    const mine = JSON.parse(node(SCRIPT, ['--dir', dir, '--json']).stdout);
    const ref = JSON.parse(node(REF, ['--dir', dir, '--json']).stdout);
    expect(mine.usage).toEqual(ref.usage);
    expect(mine.usage.skill).toEqual([{ name: 'jest', count: 2 }]);
    expect(mine.usage.command.map((c) => c.name)).toEqual(['create-prd', 'plan']);
  });
});

describe('usage-stats.js --inventory against this repository', () => {
  test('an empty usage file leaves every shipped name zero-use', () => {
    const count = (dir) => fs.readdirSync(path.join(REPO, dir)).filter((f) => f.endsWith('.md')).length;
    const nCommands = count('packages/core/commands');
    const nAgents = count('packages/full/agents-lib');
    const skills = fs
      .readFileSync(path.join(REPO, 'packages/skills/framework-skills.txt'), 'utf8')
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'))
      .map((l) => l.split(/\s+/)[0]);
    expect(nCommands).toBeGreaterThan(0);
    expect(nAgents).toBeGreaterThan(0);
    expect(skills.length).toBeGreaterThan(0);

    const dir = projectWithUsage('');
    const out = JSON.parse(node(SCRIPT, ['--dir', dir, '--inventory', '--repo', REPO, '--json']).stdout);
    expect(out.zeroUse.command).toHaveLength(nCommands);
    expect(out.zeroUse.agent).toHaveLength(nAgents);
    expect(out.zeroUse.skill.slice().sort()).toEqual([...new Set(skills)].sort());
  });
});

describe('usage-stats.js errors', () => {
  test('an unknown argument exits 1 with the usage-stats prefix', () => {
    const r = node(SCRIPT, ['--bogus']);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('usage-stats: Unknown argument: --bogus');
  });

  test('a repo with no packages/ exits 1', () => {
    const r = node(SCRIPT, ['--dir', projectWithUsage(), '--inventory', '--repo', tmp()]);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/^usage-stats: No packages\/ directory under /);
  });
});
