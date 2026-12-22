'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { checkRun } = require('./check-plan-refine');

const CLI = path.join(__dirname, 'check-plan-refine.js');
const PACKAGES = path.join(__dirname, '..', '..', 'packages');
const BANNER = '═══ COMMAND COMPLETE: /implement-trd ═══';

let seq = 0;
const at = () => new Date(Date.UTC(2026, 0, 1, 0, 0, (seq += 10))).toISOString();
const text = (t) => [{ type: 'assistant', timestamp: at(), message: { content: [{ type: 'text', text: t }] } }];
const tool = (name, input, result) => {
  const id = 'u' + seq;
  const use = { type: 'assistant', timestamp: at(), message: { content: [{ type: 'tool_use', id, name, input }] } };
  if (result === undefined) return [use];
  return [use, { type: 'user', timestamp: at(), message: { content: [{ type: 'tool_result', tool_use_id: id, content: result }] } }];
};
const audit = () => tool('Workflow', { name: 'audit-trd' });
const count = (n) => tool('Bash', { command: 'node .claude/lib/trd-parser.js docs/TRD/x.md' }, JSON.stringify({ openQuestionCount: n, warnings: [] }, null, 2));
const ARGS = 'docs/TRD/x.md --auto --chained --source docs/plan/x.investigation.md';
const refine = (args = ARGS) => tool('Skill', { skill: 'refine-trd', args });
const build = () => tool('Skill', { skill: 'implement-trd', args: 'docs/TRD/x.md' });
const readout = (decisions) => text(['STATE', '  done', 'DECISIONS', ...decisions, 'ISSUES', '  none', 'NEXT', '  nothing', BANNER].join('\n'));
const CALL_FIRST = ['  - Taken for you (OQ-1): use NOT_FOUND codes, because', '    nothing said otherwise.', '  - kept the fixture as is'];

const OBJECTIVES = (ids) => ['## Objectives', '', '| ID | Objective | Source |', '|----|-----------|--------|',
  ...ids.map((i) => `| ${i} | does ${i} | brief |`), ''].join('\n');
const RECORD = '# Record\n\n' + OBJECTIVES(['O1', 'O2']);
const TRD = '# TRD\n\n' + OBJECTIVES(['O1', 'O2']) +
  '\n## Decided Questions\n\n| ID | Question | Decision | Reasoning | Verdict |\n|---|---|---|---|---|\n| OQ-1 | code? | NOT_FOUND | none | OWNER-CALL |\n| OQ-2 | text? | generic | usual | default |\n';

const good = () => [...audit(), ...count(2), ...refine(), ...count(0), ...build(), ...readout(CALL_FIRST)];
const run = (records, over = {}) => checkRun({ records, trd: TRD, record: RECORD, ...over });

describe('check-plan-refine', () => {
  it('passes refine between the audit and the build, and reports the counts and timings', () => {
    const v = run(good());
    expect(v.problems).toEqual([]);
    expect(v).toMatchObject({ ok: true, exercised: true, openAfterAudit: 2, openAtBuildStart: 0, missingObjectives: [], ownerCalls: ['OQ-1'], banners: 1 });
    expect(v.wallSeconds).toBeGreaterThan(0);
    expect(v.refine.seconds).toBeGreaterThan(0);
  });

  it.each([
    ['refine after implement', () => [...audit(), ...count(2), ...build(), ...refine(), ...count(0), ...readout(CALL_FIRST)], {}, /refine-trd call is not between/],
    ['no refine', () => [...audit(), ...count(2), ...build(), ...readout(CALL_FIRST)], {}, /no refine-trd call/],
    ['a missing objective id', good, { trd: TRD.replace('| O2 | does O2 | brief |\n', '') }, /missing from the TRD: O2/],
    ['a question open at build start', () => [...audit(), ...count(2), ...refine(), ...count(1), ...build(), ...readout(CALL_FIRST)], {}, /open when the build started: 1/],
    ['an OWNER-CALL not first', () => [...audit(), ...count(2), ...refine(), ...count(0), ...build(), ...readout([...CALL_FIRST].reverse())], {}, /does not open with/],
    ['two banners', () => [...good(), ...text('═══ COMMAND COMPLETE: /plan ═══')], {}, /banner/],
    ['a STUCK ending', () => good().concat(text('═══ COMMAND STUCK: /plan ═══')).filter((r) => !JSON.stringify(r).includes(BANNER)), {}, /found: ═══ COMMAND STUCK/],
    ['no audit', () => [...count(2), ...refine(), ...count(0), ...build(), ...readout(CALL_FIRST)], {}, /no Workflow\(audit-trd\) call/],
    ['nothing built', () => [...audit(), ...count(2), ...refine(), ...count(0), ...readout(CALL_FIRST)], {}, /nothing was built/],
    ['no recount after refine', () => [...audit(), ...count(2), ...refine(), ...build(), ...readout(CALL_FIRST)], {}, /open when the build started: 2/],
    ...['--auto', '--chained', '--source'].map((flag) => [`a refine call without ${flag}`,
      () => [...audit(), ...count(2), ...refine(ARGS.replace(flag, '')), ...count(0), ...build(), ...readout(CALL_FIRST)], {}, new RegExp(`lacks: ${flag}`)]),
    ['only one of two OWNER-CALLs first', good, { trd: TRD.replace('| usual | default |', '| usual | OWNER-CALL |') }, /does not open with the OWNER-CALLs: OQ-1, OQ-2/],
  ])('fails %s', (_name, records, over, problem) => {
    const v = run(records(), over);
    expect(v.ok).toBe(false);
    expect(v.problems.join('\n')).toMatch(problem);
  });

  it('requires kept text to stand outside the Changelog and Non-Goals', () => {
    const struck = `${TRD}\n## Changelog\n\nRemoved X-Retry.\n\n## 8. Non-Goals\n\nX-Retry\n`;
    expect(run(good(), { trd: struck, keep: ['X-Retry'] }).problems.join()).toMatch(/requirement text missing from the TRD: X-Retry/);
    const held = `${struck}\n## Master Task List\n\nset X-Retry\n`;
    expect(run(good(), { trd: held, keep: ['X-Retry'] }).problems).toEqual([]);
  });

  // The three shapes the live runs of 2026-12-22 printed: the count alone, or after a label.
  it('reads a count the run printed with its own console.log', () => {
    const pipe = (args) => `node .claude/lib/trd-parser.js docs/TRD/x.md | node -e 'const p=JSON.parse(x);console.log(${args})'`;
    const after = tool('Bash', { command: pipe('p.openQuestionCount, JSON.stringify(p.warnings)') }, '3 [] 0 undefined');
    const again = tool('Bash', { command: pipe('"open",p.openQuestionCount,p.warnings') }, 'publish: on\nopen 0 []\n14');
    const v = run([...audit(), ...after, ...refine(), ...again, ...build(), ...readout(CALL_FIRST)]);
    expect(v).toMatchObject({ ok: true, openAfterAudit: 3, openAtBuildStart: 0 });
  });

  it('never reads a labelled zero as zero beside a malformed row', () => {
    const again = tool('Bash', { command: 'trd-parser; console.log("open",p.openQuestionCount,p.warnings)' }, "open 0 [ 'Malformed Open Questions row' ]");
    const v = run([...audit(), ...count(2), ...refine(), ...again, ...build(), ...readout(CALL_FIRST)]);
    expect(v.openAtBuildStart).toBe(1);
  });

  it('expects no refine call in control mode, and lets questions stand', () => {
    const records = [...audit(), ...count(2), ...build(), ...readout(['  none'])];
    const v = run(records, { control: true, trd: '# TRD\n\n' + OBJECTIVES(['O1', 'O2']) });
    expect(v).toMatchObject({ ok: true, problems: [], openAtBuildStart: 2 });
    expect(run(good(), { control: true }).problems.join()).toMatch(/control run made a refine-trd call/);
  });

  it.each([{ parent_tool_use_id: 'p' }, { isSidechain: true }])('ignores calls and banners inside a subagent (%o)', (mark) => {
    const inside = (rs) => rs.map((r) => ({ ...r, ...mark }));
    expect(run([...good(), ...inside(text(BANNER))]).ok).toBe(true);
    // A subagent's refine call is not the lead's.
    const records = [...audit(), ...count(2), ...inside(refine()), ...count(0), ...build(), ...readout(CALL_FIRST)];
    expect(run(records).problems).toContain('no refine-trd call');
  });

  it('exits 0, 1 and 2 from the command line', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-plan-refine-'));
    const put = (name, body) => { const p = path.join(dir, name); fs.writeFileSync(p, body); return p; };
    const jsonl = (rs) => rs.map((r) => JSON.stringify(r)).join('\n');
    const files = [put('s.jsonl', jsonl(good())), put('t.md', TRD), put('r.md', RECORD)];
    const cli = (...args) => spawnSync('node', [CLI, ...args], { encoding: 'utf8' });
    const ok = cli(...files);
    expect([ok.status, JSON.parse(ok.stdout).ok]).toEqual([0, true]);
    expect(cli(...files, '--control').status).toBe(1);
    expect(cli(...files, '--keep', 'NOT_FOUND').status).toBe(0);
    expect(cli(...files, '--keep', 'X-Absent').status).toBe(1);
    expect(cli(...files, '--keep').status).toBe(2);
    expect(cli(files[0]).status).toBe(2);
    expect(cli(files[0], files[1], path.join(dir, 'absent.md')).status).toBe(2);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('smoke_plant_route_fixture', () => {
  it('commits the 14 bare-string handlers, their README and package.json', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'route-fixture-'));
    const script = 'git -C "$2" init -q && git -C "$2" config user.email a@b && git -C "$2" config user.name a && source "$1/lib/route-fixture.sh" && smoke_plant_route_fixture "$2" && git -C "$2" ls-files';
    const sh = spawnSync('bash', ['-c', script, '_', __dirname, dir], { encoding: 'utf8' });
    expect([sh.status, sh.stderr]).toEqual([0, '']);
    const files = sh.stdout.trim().split('\n');
    const handlers = files.filter((f) => /^src\/routes\/\w+\.js$/.test(f));
    expect(handlers).toHaveLength(14);
    expect(files).toEqual(expect.arrayContaining(['src/routes/README.md', 'src/routes/sessions.js', 'package.json']));
    for (const f of handlers) expect(fs.readFileSync(path.join(dir, f), 'utf8')).toContain('res.status(500).send(err.message);');
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('smoke_scaffold_project', () => {
  it("delivers this checkout's rule files when PLUGIN_DIR is unset", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'own-plugin-'));
    const env = { ...process.env, REPO_ROOT: path.join(PACKAGES, '..') };
    delete env.PLUGIN_DIR;
    const sh = spawnSync('bash', ['-c', 'source "$1/lib/project.sh"; smoke_scaffold_project "$2"', '_', __dirname, tmp], { encoding: 'utf8', env });
    expect([sh.status, sh.stderr]).toEqual([0, '']);
    const rules = path.join(PACKAGES, 'core', 'templates', 'claude-directory', 'rules');
    for (const f of ['autonomy.md', 'command-status.md']) {
      expect(fs.readFileSync(path.join(tmp, '.claude', 'rules', f), 'utf8')).toBe(fs.readFileSync(path.join(rules, f), 'utf8'));
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }, 60000);
});

describe('smoke_scaffold_project with PLUGIN_DIR', () => {
  it("delivers that plugin tree's own rule files", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'other-plugin-'));
    // Another checkout's plugin, with its links kept relative so they resolve inside the copy.
    for (const p of ['full', 'core', 'skills', 'router']) {
      fs.cpSync(path.join(PACKAGES, p), path.join(tmp, 'packages', p), { recursive: true, verbatimSymlinks: true });
    }
    const rules = path.join(tmp, 'packages', 'core', 'templates', 'claude-directory', 'rules');
    for (const f of ['autonomy.md', 'command-status.md']) fs.appendFileSync(path.join(rules, f), '\nother tree\n');
    const project = path.join(tmp, 'project');
    const sh = spawnSync('bash', ['-c', 'source "$1/lib/project.sh"; smoke_scaffold_project "$2"', '_', __dirname, project], {
      encoding: 'utf8',
      env: { ...process.env, REPO_ROOT: path.join(PACKAGES, '..'), PLUGIN_DIR: path.join(tmp, 'packages', 'full') },
    });
    expect([sh.status, sh.stderr]).toEqual([0, '']);
    for (const f of ['autonomy.md', 'command-status.md']) {
      expect(fs.readFileSync(path.join(project, '.claude', 'rules', f), 'utf8')).toBe(fs.readFileSync(path.join(rules, f), 'utf8'));
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  }, 60000);
});
