'use strict';
const fs = require('fs');
const path = require('path');

const read = (p) => fs.readFileSync(path.join(__dirname, p), 'utf8');
const src = read('audit-docs.md');

describe('audit-docs work folder', () => {
  test('never removes a variable-built work path', () => {
    expect(src).not.toMatch(/rm -rf "\$WORK"/);
  });
  test('setup makes the folder with mktemp -d and prints it', () => {
    expect(src).toMatch(/mktemp -d/);
    expect(src).toMatch(/echo "\$WORK"/);
    expect(src).toMatch(/printed/);
  });
  test('finish removes the literal path as a command by itself', () => {
    expect(src).toMatch(/rm -rf <the literal work path/);
    expect(src).toMatch(/by itself/);
  });
  test('vendored copy is identical', () => {
    expect(fs.readFileSync(path.join(__dirname, '../../../.claude/commands/audit-docs.md'), 'utf8')).toBe(src);
  });
});
