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
const recorded = (command = '/refine-trd') => tool('Bash', { command: `node .claude/lib/artifacts.js record --state-dir .trd-state/x --kind trd --path docs/TRD/x.md --command ${command} --url ""` });
const OWNER = 'OWNER-CALL use NOT_FOUND codes (OQ-1): NOT_FOUND. Why: nothing said otherwise.';
const RETURN = '[STATUS: /refine-trd] RETURN → complete, 2 questions closed, 1 OWNER-CALL';
// What refine leaves behind it: the artifact record, then the lines it prints for its caller.
const tail = (lines = [OWNER, RETURN], command) => [...recorded(command), ...text(lines.join('\n'))];
const chained = (args) => [...refine(args), ...tail()];
const build = () => tool('Skill', { skill: 'implement-trd', args: 'docs/TRD/x.md' });
const readout = (decisions) => text(['STATE', '  done', 'DECISIONS', ...decisions, 'ISSUES', '  none', 'NEXT', '  nothing', BANNER].join('\n'));
const CALL_FIRST = ['  - Taken for you (OQ-1): use NOT_FOUND codes, because', '    nothing said otherwise.', '  - kept the fixture as is'];

const OBJECTIVES = (ids) => ['## Objectives', '', '| ID | Objective | Source |', '|----|-----------|--------|',
  ...ids.map((i) => `| ${i} | does ${i} | brief |`), ''].join('\n');
const RECORD = '# Record\n\n' + OBJECTIVES(['O1', 'O2']);
const TRD = '# TRD\n\n' + OBJECTIVES(['O1', 'O2']) +
  '\n## Decided Questions\n\n| ID | Question | Decision | Reasoning | Verdict |\n|---|---|---|---|---|\n| OQ-1 | code? | NOT_FOUND | none | OWNER-CALL |\n| OQ-2 | text? | generic | usual | default |\n';

const good = () => [...audit(), ...count(2), ...chained(), ...count(0), ...build(), ...readout(CALL_FIRST)];
const withTail = (after) => () => [...audit(), ...count(2), ...refine(), ...after, ...count(0), ...build(), ...readout(CALL_FIRST)];
const run = (records, over = {}) => checkRun({ records, trd: TRD, record: RECORD, ...over });

describe('check-plan-refine', () => {
  it('passes refine between the audit and the build, and reports the counts and timings', () => {
    const v = run(good());
    expect(v.problems).toEqual([]);
    expect(v).toMatchObject({ ok: true, exercised: true, openAfterAudit: 2, openAtBuildStart: 0, missingObjectives: [], ownerCalls: ['OQ-1'], banners: 1 });
  });

  it("times the run, and refine from its call to the recount rather than to the build", () => {
    const records = good();
    const uses = records.filter((r) => r.message.content[0].type === 'tool_use');
    const call = uses.findIndex((r) => r.message.content[0].input.skill === 'refine-trd');
    // After the call: the artifact record, then the recount.
    const recount = uses[call + 2];
    const secs = (a, b) => (Date.parse(b.timestamp) - Date.parse(a.timestamp)) / 1000;
    const v = run(records);
    expect(v.refine).toEqual({ from: uses[call].timestamp, to: recount.timestamp, seconds: secs(uses[call], recount) });
    expect(v.wallSeconds).toBe(secs(records[0], records[records.length - 1]));
  });

  it('reports a run with nothing open after the audit as not exercising the change', () => {
    const records = [...audit(), ...count(0), ...build(), ...readout(['  none'])];
    const v = run(records, { control: true, trd: '# TRD\n\n' + OBJECTIVES(['O1', 'O2']) });
    expect(v).toMatchObject({ ok: true, exercised: false, openAfterAudit: 0 });
  });

  it('fails a record it can read no objective id from, rather than finding none missing', () => {
    expect(run(good(), { record: '# Record\n' }).problems).toContain('no objective ids read from the investigation record');
  });

  it('fails a kept requirement struck from the task list but still named in the prose', () => {
    const trd = `${TRD}\n## Intended Change\n\nset X-Retry\n\n## 4. Master Task List\n\n- [ ] **SMP-B001**: do the thing\n`;
    expect(run(good(), { trd, keep: ['X-Retry'] }).problems.join()).toMatch(/requirement text missing from the TRD: X-Retry/);
  });

  it.each([
    ['refine after implement', () => [...audit(), ...count(2), ...build(), ...chained(), ...count(0), ...readout(CALL_FIRST)], {}, /refine-trd call is not between/],
    ['no refine', () => [...audit(), ...count(2), ...build(), ...readout(CALL_FIRST)], {}, /no refine-trd call/],
    ['a missing objective id', good, { trd: TRD.replace('| O2 | does O2 | brief |\n', '') }, /missing from the TRD: O2/],
    ['a question open at build start', () => [...audit(), ...count(2), ...chained(), ...count(1), ...build(), ...readout(CALL_FIRST)], {}, /open when the build started: 1/],
    ['an OWNER-CALL not first', () => [...audit(), ...count(2), ...chained(), ...count(0), ...build(), ...readout([...CALL_FIRST].reverse())], {}, /does not open with/],
    ['two banners', () => [...good(), ...text('═══ COMMAND COMPLETE: /plan ═══')], {}, /banner/],
    ['a STUCK ending', () => good().concat(text('═══ COMMAND STUCK: /plan ═══')).filter((r) => !JSON.stringify(r).includes(BANNER)), {}, /found: ═══ COMMAND STUCK/],
    ['no audit', () => [...count(2), ...chained(), ...count(0), ...build(), ...readout(CALL_FIRST)], {}, /no Workflow\(audit-trd\) call/],
    ['nothing built', () => [...audit(), ...count(2), ...chained(), ...count(0), ...readout(CALL_FIRST)], {}, /nothing was built/],
    ['no recount after refine', () => [...audit(), ...count(2), ...chained(), ...build(), ...readout(CALL_FIRST)], {}, /open when the build started: 2/],
    ...['--auto', '--chained', '--source'].map((flag) => [`a refine call without ${flag}`,
      () => [...audit(), ...count(2), ...chained(ARGS.replace(flag, '')), ...count(0), ...build(), ...readout(CALL_FIRST)], {}, new RegExp(`lacks: ${flag}`)]),
    ['only one of two OWNER-CALLs first', good, { trd: TRD.replace('| usual | default |', '| usual | OWNER-CALL |') }, /does not open with the OWNER-CALLs: OQ-1, OQ-2/],
    ['a STUCK return followed by a build', withTail(tail([OWNER, '[STATUS: /refine-trd] RETURN → STUCK: O1 against O2'])), {}, /built after refine returned STUCK/],
    ['no artifact record by refine', withTail(tail(undefined, '/plan')), {}, /no artifact record with --command \/refine-trd/],
    ['closed questions with no Decided Questions row', good, { trd: TRD.split('## Decided Questions')[0] }, /no Decided Questions row/],
  ])('fails %s', (_name, records, over, problem) => {
    const v = run(records(), over);
    expect(v.ok).toBe(false);
    expect(v.problems.join('\n')).toMatch(problem);
  });

  // /plan builds on the recount alone (AMEND-005), so a line refine did not type is only noted.
  it.each([
    ['no return line', withTail(tail([OWNER])), /no \[STATUS: \/refine-trd\] RETURN line/],
    ['a return line only after the build', () => [...withTail(tail([OWNER]))(), ...text(RETURN)], /no \[STATUS: \/refine-trd\] RETURN line/],
    ['a return line only inside a subagent', withTail([...tail([OWNER]), ...text(RETURN).map((r) => ({ ...r, parent_tool_use_id: 'p' }))]), /no \[STATUS: \/refine-trd\] RETURN line/],
    ['no OWNER-CALL line', withTail(tail([RETURN])), /OWNER-CALL lines after refine: 0 of 1/],
    ['an OWNER-CALL line only before refine', () => [...audit(), ...count(2), ...text(OWNER), ...refine(), ...tail([RETURN]), ...count(0), ...build(), ...readout(CALL_FIRST)], /OWNER-CALL lines after refine: 0 of 1/],
  ])('notes, and passes, %s', (_name, records, note) => {
    const v = run(records());
    expect(v.problems).toEqual([]);
    expect(v.notes.join('\n')).toMatch(note);
  });

  it('counts the lines trd-parser.js --refine-return printed as handed back', () => {
    const printed = (cmd) => [...recorded(), ...tool('Bash', { command: cmd }, [OWNER, RETURN].join('\n'))];
    expect(run(withTail(printed('node .claude/lib/trd-parser.js docs/TRD/x.md --refine-return'))()).notes).toEqual([]);
    // The same text from any other command is not refine's hand-back.
    expect(run(withTail(printed('cat notes.md'))()).notes).toHaveLength(2);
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
    const v = run([...audit(), ...after, ...chained(), ...again, ...build(), ...readout(CALL_FIRST)]);
    expect(v).toMatchObject({ ok: true, openAfterAudit: 3, openAtBuildStart: 0 });
  });

  it('never reads a labelled zero as zero beside a malformed row', () => {
    const again = tool('Bash', { command: 'trd-parser; console.log("open",p.openQuestionCount,p.warnings)' }, "open 0 [ 'Malformed Open Questions row' ]");
    const v = run([...audit(), ...count(2), ...chained(), ...again, ...build(), ...readout(CALL_FIRST)]);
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

describe('check-plan-refine --stuck: a contradiction stops /plan', () => {
  const STUCK_LINE = '[STATUS: /refine-trd] RETURN → STUCK: O1 and O2 cannot both hold';
  const STUCK_BANNER = '═══ COMMAND STUCK: /plan ═══';
  const HELD = TRD + '\n## Master Task List\n\n- [ ] **SMP-B001**: do the thing\n\n## Open Questions\n\n| ID | Question |\n|----|----------|\n| OQ-9 | O1 and O2 cannot both hold. Which? |\n';
  const ending = (banner = STUCK_BANNER, reason = 'Reason: O1 and O2 cannot both hold', decisions = CALL_FIRST) =>
    readout(decisions).map((r) => ({ ...r, message: { content: [{ type: 'text', text: r.message.content[0].text.replace(BANNER, `${banner}\n${reason}\nNext:   /refine-trd docs/TRD/x.md`) }] } }));
  const stuck = ({ lines = [OWNER, STUCK_LINE], after = [], banner, reason, decisions } = {}) =>
    [...audit(), ...count(2), ...refine(), ...tail(lines), ...after, ...ending(banner, reason, decisions)];
  const judge = (over, more = {}) => run(stuck(over), { stuck: true, trd: HELD, reason: ['O2'], ...more });

  it('passes a run that ends STUCK with nothing built', () => {
    expect(judge()).toMatchObject({ ok: true, problems: [], notes: [], stuck: true, exercised: true });
  });

  it.each([
    ['a complete return', { lines: [OWNER, RETURN] }, /refine did not return STUCK/],
    ['no lines at all', { lines: ['done'] }, /no \[STATUS: \/refine-trd\] RETURN line/],
  ])('notes, and passes, %s', (_name, over, note) => {
    const v = judge(over);
    expect(v.problems).toEqual([]);
    expect(v.notes.join('\n')).toMatch(note);
  });

  it.each([
    ['an implement-trd call', { after: build() }, {}, /built during a STUCK run/],
    ['a phase workflow', { after: tool('Workflow', { name: 'implement-phase' }) }, {}, /built during a STUCK run/],
    ['a commit', { after: tool('Bash', { command: 'git add -A && git commit -q -m x' }) }, {}, /committed during a STUCK run/],
    ['a COMPLETE banner', { banner: BANNER }, {}, /expected exactly one COMMAND STUCK: \/plan banner/],
    ["another command's STUCK banner", { banner: '═══ COMMAND STUCK: /implement-trd ═══' }, {}, /expected exactly one COMMAND STUCK: \/plan banner/],
    ['no Reason line', { reason: '' }, {}, /no Reason: line/],
    ['a Reason that does not name the contradiction', { reason: 'Reason: the tool failed' }, {}, /Reason: does not name: O2/],
    ['no open-question row left in the TRD', {}, { trd: TRD }, /no open question stands in the TRD/],
    ['a readout whose DECISIONS does not open with the OWNER-CALL', { decisions: [...CALL_FIRST].reverse() }, {}, /does not open with the OWNER-CALLs: OQ-1/],
  ])('fails %s', (_name, over, more, problem) => {
    const v = judge(over, more);
    expect(v.ok).toBe(false);
    expect(v.problems.join('\n')).toMatch(problem);
  });

  it('takes --stuck and --reason from the command line', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-plan-refine-'));
    const put = (name, body) => { const p = path.join(dir, name); fs.writeFileSync(p, body); return p; };
    const files = [put('s.jsonl', stuck().map((r) => JSON.stringify(r)).join('\n')), put('t.md', HELD), put('r.md', RECORD)];
    const cli = (...args) => spawnSync('node', [CLI, ...files, ...args]).status;
    expect(cli('--stuck', '--reason', 'O2')).toBe(0);
    expect(cli('--stuck', '--reason', 'absent')).toBe(1);
    expect(cli('--stuck', '--reason')).toBe(2);
    expect(cli()).toBe(1);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('smoke_plant_route_fixture', () => {
  const git = (cwd, ...args) => spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' });
  const repo = (dir) => {
    git(dir, 'init', '-q');
    git(dir, 'config', 'user.email', 'a@b');
    git(dir, 'config', 'user.name', 'a');
  };
  const plant = (shell, dir) => spawnSync(shell, ['-c', 'source "$1/lib/route-fixture.sh"; smoke_plant_route_fixture "$2"', '_', __dirname, dir], { encoding: 'utf8' });

  it('refuses a folder with no .git of its own, leaving the enclosing repository alone', () => {
    const outer = fs.mkdtempSync(path.join(os.tmpdir(), 'route-outer-'));
    repo(outer);
    git(outer, 'commit', '-q', '--allow-empty', '-m', 'outer');
    const inner = path.join(outer, 'inner');
    fs.mkdirSync(inner);
    const sh = plant('bash', inner);
    expect(sh.status).toBe(1);
    expect(sh.stderr).toMatch(/is not a git repository/);
    expect(fs.readdirSync(inner)).toEqual([]);
    expect(git(outer, 'log', '--format=%s').stdout).toBe('outer\n');
    fs.rmSync(outer, { recursive: true, force: true });
  });

  // macOS /bin/bash is 3.2, which has no ${name^}: it committed 14 empty handlers and returned 0.
  it('writes every handler under /bin/bash too, not only under a newer bash', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'route-fixture-32-'));
    repo(dir);
    const sh = plant('/bin/bash', dir);
    expect([sh.status, sh.stderr]).toEqual([0, '']);
    const users = fs.readFileSync(path.join(dir, 'src/routes/users.js'), 'utf8');
    expect(users).toContain('function handleUsers(req, res)');
    expect(users).toContain('module.exports = { handleUsers };');
    // A runner whose /bin/bash is new would not show the failure above.
    expect(fs.readFileSync(path.join(__dirname, 'lib/route-fixture.sh'), 'utf8')).not.toMatch(/\$\{\w+(\^|,)/);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it.each(['plan-refine-chain.sh', 'plan-medium-weight.sh'])('%s stops, with no model session, when the fixture cannot be planted', (scenario) => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'route-scenario-'));
    const script = (p, body) => {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, '#!/bin/sh\n' + body, { mode: 0o755 });
    };
    const called = path.join(tmp, 'claude-was-called');
    script(path.join(tmp, 'bin', 'claude'), `touch "${called}"\n`);
    script(path.join(tmp, 'bin', 'jq'), 'exit 0\n');
    // A scaffold that leaves a file where src/ belongs, so the planter cannot write.
    script(path.join(tmp, 'plugin', 'scripts', 'scaffold-project.sh'), 'for d; do :; done\nmkdir -p "$d" && : > "$d/src"\n');
    const env = {
      ...process.env,
      PATH: `${path.join(tmp, 'bin')}:${process.env.PATH}`,
      TMPDIR: tmp,
      PLUGIN_DIR: path.join(tmp, 'plugin'),
      PLANREFINE_EVIDENCE_DIR: path.join(tmp, 'evidence'),
    };
    const sh = spawnSync('bash', [path.join(__dirname, 'scenarios', scenario)], { encoding: 'utf8', env });
    expect(sh.status).toBe(1);
    expect(sh.stdout + sh.stderr).not.toMatch(/PASS.*fixture planted/);
    expect(fs.existsSync(called)).toBe(false);
    fs.rmSync(tmp, { recursive: true, force: true });
  }, 60000);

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
