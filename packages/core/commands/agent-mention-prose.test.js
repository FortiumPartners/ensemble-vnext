'use strict';

// Guards every command and skill prompt against the agent-request form: an at-sign directly
// before "agent-" and a letter. A prompt that carries it can be read as a request to run
// that agent, which is how a headless /implement-trd handed its tasks to one agent-implementer
// instead of running its own pipeline. The pattern is built from parts so this file (which the
// scan does not read, it scans .md only) never holds the literal form.

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..', '..', '..');
const PATTERN = new RegExp('@' + 'agent-[a-zA-Z]');

function mdFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...mdFiles(p));
    else if (e.name.endsWith('.md')) out.push(p);
  }
  return out;
}

function targets() {
  const files = [
    ...mdFiles(path.join(REPO, 'packages/core/commands')),
    ...mdFiles(path.join(REPO, 'packages/full/commands/plugin-only')),
  ];
  const skills = path.join(REPO, 'packages/skills');
  for (const e of fs.readdirSync(skills, { withFileTypes: true })) {
    const p = path.join(skills, e.name, 'SKILL.md');
    if (e.isDirectory() && fs.existsSync(p)) files.push(p);
  }
  return files;
}

describe('no agent-request text in command or skill prompts', () => {
  test('no .md prompt contains the at-sign agent form', () => {
    const hits = [];
    for (const f of targets()) {
      fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
        if (PATTERN.test(line)) hits.push(path.relative(REPO, f) + ':' + (i + 1));
      });
    }
    expect(hits).toEqual([]);
  });

  test('the vendored implement-trd copy is byte-identical to the source', () => {
    const a = fs.readFileSync(path.join(REPO, 'packages/core/commands/implement-trd.md'));
    const b = fs.readFileSync(path.join(REPO, '.claude/commands/implement-trd.md'));
    expect(b.equals(a)).toBe(true);
  });
});
