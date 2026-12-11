'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { LIMIT_BYTES, claudeMdWarning } = require('./claude-md-size');

const SCRIPT = path.join(__dirname, 'claude-md-size.js');

function project(bytes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmd-size-'));
  if (bytes !== null) fs.writeFileSync(path.join(dir, 'CLAUDE.md'), 'a'.repeat(bytes));
  return dir;
}

function run(dir) {
  return spawnSync('node', [SCRIPT, dir], { encoding: 'utf8' });
}

describe('claudeMdWarning', () => {
  test('limit is 40960 bytes', () => expect(LIMIT_BYTES).toBe(40960));

  test.each([[40959], [40960]])('silent at %i bytes', (n) => {
    expect(claudeMdWarning(project(n))).toBe('');
  });

  test('warns at 40961 bytes with the exact wording', () => {
    expect(claudeMdWarning(project(40961))).toBe(
      'CLAUDE.md is 40961 bytes, over 40 KB (40960 bytes). Claude Code loads it into every session; run /cleanup-project to prune it.'
    );
  });

  test('silent with no CLAUDE.md', () => expect(claudeMdWarning(project(null))).toBe(''));

  test('silent when CLAUDE.md is a directory', () => {
    const dir = project(null);
    fs.mkdirSync(path.join(dir, 'CLAUDE.md'));
    expect(claudeMdWarning(dir)).toBe('');
  });
});

describe('command line', () => {
  test.each([[40959], [40960], [null]])('prints nothing, exit 0 (%s)', (n) => {
    const r = run(project(n));
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
  });

  test('directory CLAUDE.md: nothing, exit 0', () => {
    const dir = project(null);
    fs.mkdirSync(path.join(dir, 'CLAUDE.md'));
    const r = run(dir);
    expect(r.status).toBe(0);
    expect(r.stdout).toBe('');
  });

  test('over the limit: one line, exit 0', () => {
    const r = run(project(40961));
    expect(r.status).toBe(0);
    const lines = r.stdout.split('\n').filter(Boolean);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('40961');
    expect(lines[0]).toContain('/cleanup-project');
  });

  test('unreadable CLAUDE.md: exit 0', () => {
    if (process.getuid && process.getuid() === 0) return;
    const dir = project(40961);
    fs.chmodSync(path.join(dir, 'CLAUDE.md'), 0o000);
    expect(run(dir).status).toBe(0);
  });
});
