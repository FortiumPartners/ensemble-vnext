// workflow-inputs.js (contracts by path): a workflow installed before its inputs
// travelled as paths, or one whose role files were not delivered, is refused.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { markerEntries, check, main } = require('./workflow-inputs');

const repo = path.join(__dirname, '../../..');
const lib = path.join(__dirname, 'workflow-inputs.js');

// The shape of verify-functional.js at base 35444848: text arguments, no ROLE_FILES.
const BASE_WORKFLOW = `export const meta = {
  name: 'verify-functional',
}

const a = readArgs(args)
const CRITERIA = a.criteria
const CONTRACT = a.contract || ''
`;

const MARKED = `export const meta = { name: 'verify-functional' }

const ROLE_FILES = {
  // the role's files, core first }
  exerciser: ['core.md', 'core-evidence.md'],
  debugger: ["core.md", "core-debug.md"],
}
const after = 'not-a-role-file'
`;

let root;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'workflow-inputs-'));
});
afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

function put(rel, text = 'x\n') {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}
const workflow = (text, name = 'verify-functional') => put(`.claude/workflows/${name}.js`, text);
const contracts = (...names) => names.forEach((n) => put(`.claude/contracts/${n}`));

function cli(...argv) {
  let stdout = '';
  let stderr = '';
  jest.spyOn(process.stdout, 'write').mockImplementation((s) => ((stdout += s), true));
  jest.spyOn(process.stderr, 'write').mockImplementation((s) => ((stderr += s), true));
  const code = main(argv);
  jest.restoreAllMocks();
  return { code, stdout, stderr };
}
const run = (...names) => cli('check', ...names, '--root', root);

const stale = (name, reason) =>
  `${name}: ${reason} -- the installed workflow predates contracts by path; run /rebase-project\n`;

describe('workflow-inputs check', () => {
  test('the base workflow text exits 1 with one line naming it, the marker and /rebase-project', () => {
    workflow(BASE_WORKFLOW);
    expect(run('verify-functional')).toEqual({
      code: 1,
      stdout: stale('verify-functional', 'no ROLE_FILES marker'),
      stderr: '',
    });
  });

  test('a multi-line ROLE_FILES whose files all exist exits 0 and prints nothing', () => {
    workflow(MARKED);
    contracts('core.md', 'core-evidence.md', 'core-debug.md');
    expect(run('verify-functional')).toEqual({ code: 0, stdout: '', stderr: '' });
  });

  test('a removed listed file exits 1 naming the file', () => {
    workflow(MARKED);
    contracts('core.md', 'core-evidence.md');
    expect(run('verify-functional')).toMatchObject({
      code: 1,
      stdout: stale('verify-functional', 'core-debug.md missing from .claude/contracts/'),
    });
  });

  test.each(['../x.md', 'a/b.md'])('the entry %s is reported, never opened', (entry) => {
    workflow(`const ROLE_FILES = { implementer: ['core.md', '${entry}'] }\n`);
    contracts('core.md');
    put(path.join('.claude/contracts', entry)); // exists, so only the name check can refuse it
    const stat = jest.spyOn(fs, 'statSync');
    const read = jest.spyOn(fs, 'readFileSync');
    const lines = check(['verify-functional'], { root });
    const opened = [...stat.mock.calls, ...read.mock.calls].map((c) => path.resolve(String(c[0])));
    expect(lines.join('\n') + '\n').toBe(
      stale('verify-functional', `ROLE_FILES lists '${entry}', not a plain file name`)
    );
    expect(opened).not.toContain(path.resolve(root, '.claude/contracts', entry));
  });

  test('a missing workflow file exits 1, one line per stale workflow', () => {
    workflow(BASE_WORKFLOW);
    expect(run('implement-phase', 'verify-functional')).toMatchObject({
      code: 1,
      stdout:
        stale('implement-phase', '.claude/workflows/implement-phase.js not found') +
        stale('verify-functional', 'no ROLE_FILES marker'),
    });
  });

  test('braces and quotes inside line and block comments are not counted', () => {
    const entries = markerEntries(
      "const ROLE_FILES = {\n  // don't count this } or 'bad.md'\n  /* nor this } \"worse.md\" */\n  a: ['core.md'],\n}\nconst after = 'later.md'\n"
    );
    expect(entries).toEqual(['core.md']);
  });

  test('a nested object or array inside ROLE_FILES does not end it early', () => {
    expect(markerEntries("const ROLE_FILES = { a: { b: ['one.md'] }, c: ['two.md'] }\nconst x = 'three.md'")).toEqual([
      'one.md',
      'two.md',
    ]);
  });

  test('an empty entry is reported as not a plain file name', () => {
    workflow("const ROLE_FILES = { implementer: [''] }\n");
    expect(run('verify-functional')).toMatchObject({
      code: 1,
      stdout: stale('verify-functional', "ROLE_FILES lists '', not a plain file name"),
    });
  });

  test('an empty ROLE_FILES is stale: a workflow that names no file to read has no contract', () => {
    workflow('const ROLE_FILES = {}\n');
    expect(run('verify-functional')).toEqual({
      code: 1,
      stdout: stale('verify-functional', 'ROLE_FILES lists no file'),
      stderr: '',
    });
    workflow('const ROLE_FILES = { implementer: [] }\n');
    expect(run('verify-functional').code).toBe(1);
  });

  test('a listed name that is a folder, not a file, is missing', () => {
    workflow("const ROLE_FILES = { implementer: ['core.md'] }\n");
    fs.mkdirSync(path.join(root, '.claude/contracts/core.md'), { recursive: true });
    expect(run('verify-functional').stdout).toBe(stale('verify-functional', 'core.md missing from .claude/contracts/'));
  });

  test('an unclosed ROLE_FILES is no marker', () => {
    expect(markerEntries("const ROLE_FILES = { a: ['core.md']")).toBeNull();
  });

  test.each([
    [['check', '../x']],
    [['check', 'a/b']],
    [['check']],
    [['check', 'verify-functional', '--root']],
    [['list', 'verify-functional']],
  ])('usage error %j exits 2', (argv) => {
    const out = cli(...argv);
    expect(out.code).toBe(2);
    expect(out.stdout).toBe('');
    expect(out.stderr).toContain('usage:');
  });

  test('the root defaults to the working directory', () => {
    jest.spyOn(process, 'cwd').mockReturnValue(root);
    expect(check(['verify-functional'])).toHaveLength(1);
  });

  test('run as a script, the exit code is the process exit code', () => {
    workflow(BASE_WORKFLOW);
    const r = spawnSync('node', [lib, 'check', 'verify-functional'], { cwd: root, encoding: 'utf8' });
    expect(r.status).toBe(1);
    expect(r.stdout).toContain('/rebase-project');
  });
});

describe('workflow-inputs delivery', () => {
  test('.claude/lib/workflow-inputs.js equals the core source', () => {
    const mirror = path.join(repo, '.claude/lib/workflow-inputs.js');
    expect(fs.existsSync(mirror)).toBe(true);
    expect(fs.readFileSync(mirror)).toEqual(fs.readFileSync(lib));
  });

  test('packages/full/lib/workflow-inputs.js is a symlink to the core file', () => {
    const link = path.join(repo, 'packages/full/lib/workflow-inputs.js');
    expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
    expect(fs.realpathSync(link)).toBe(fs.realpathSync(lib));
  });
});
