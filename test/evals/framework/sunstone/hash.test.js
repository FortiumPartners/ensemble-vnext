'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const hash = require('./hash');

const REPO = path.resolve(__dirname, '..', '..', '..', '..');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'evsn-hash-'));

describe('tree hash', () => {
  test('is the same for CRLF and LF copies of text files', () => {
    const a = tmp(); const b = tmp();
    fs.writeFileSync(path.join(a, 'x.md'), 'one\ntwo\n');
    fs.writeFileSync(path.join(b, 'x.md'), 'one\r\ntwo\r\n');
    expect(hash.hashTree(a)).toBe(hash.hashTree(b));
  });

  test('a binary file (NUL byte) is hashed as bytes', () => {
    const a = tmp(); const b = tmp();
    fs.writeFileSync(path.join(a, 'x.bin'), Buffer.from([0, 13, 10]));
    fs.writeFileSync(path.join(b, 'x.bin'), Buffer.from([0, 10]));
    expect(hash.hashTree(a)).not.toBe(hash.hashTree(b));
  });

  test('refuses a symlink that leaves the tree and a missing directory', () => {
    const a = tmp(); const out = tmp();
    fs.writeFileSync(path.join(out, 'f'), 'x');
    fs.symlinkSync(path.join(out, 'f'), path.join(a, 'link'));
    expect(() => hash.hashTree(a)).toThrow(/points outside the hashed tree/);
    expect(() => hash.hashTree(path.join(a, 'nope'))).toThrow(hash.HashError);
  });

  test('a symlink that stays inside the tree is hashed as its relative target', () => {
    const a = tmp();
    fs.writeFileSync(path.join(a, 'f'), 'x');
    fs.symlinkSync(path.join(a, 'f'), path.join(a, 'link'));
    expect(hash.hashTree(a)).toMatch(/^[0-9a-f]{64}$/);
  });

  test('include limits which files count', () => {
    const a = tmp();
    fs.writeFileSync(path.join(a, 'keep'), 'x');
    fs.writeFileSync(path.join(a, 'junk'), 'y');
    const only = new Set(['keep']);
    const b = tmp();
    fs.writeFileSync(path.join(b, 'keep'), 'x');
    expect(hash.hashTree(a, only)).toBe(hash.hashTree(b));
  });
});

describe('packagesHash over this repository', () => {
  test('is produced without error', () => {
    expect(hash.packagesHash(REPO)).toMatch(/^[0-9a-f]{64}$/);
  });

  test('does not change when an ignored __pycache__ file is added', () => {
    const dir = path.join(REPO, 'packages', 'router', 'hooks', '__pycache__');
    const probe = path.join(dir, 'evsn-probe.pyc');
    const ignored = spawnSync('git', ['-C', REPO, 'check-ignore', '-q', probe]).status === 0;
    expect(ignored).toBe(true);
    const before = hash.packagesHash(REPO);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(probe, 'cache');
    try {
      expect(hash.packagesHash(REPO)).toBe(before);
    } finally {
      fs.rmSync(probe, { force: true });
    }
  });

  test('without git the whole directory is hashed', () => {
    const root = tmp();
    fs.mkdirSync(path.join(root, 'packages'));
    fs.writeFileSync(path.join(root, 'packages', 'a'), 'x');
    expect(hash.packagesHash(root)).toBe(hash.hashTree(path.join(root, 'packages')));
  });
});

describe('specVersion and skillVersion', () => {
  test('specVersion is sha256 over CRLF-normalised bytes', () => {
    expect(hash.specVersion('a\r\nb\n')).toBe(hash.specVersion('a\nb\n'));
    expect(hash.specVersion('a')).toMatch(/^[0-9a-f]{64}$/);
  });

  test('skillVersion reads metadata.version from front matter, else null', () => {
    const d = tmp();
    expect(hash.skillVersion(d)).toBeNull();
    fs.writeFileSync(path.join(d, 'SKILL.md'), '---\nname: x\nmetadata:\n  version: 1.2.3\n---\nbody\n');
    expect(hash.skillVersion(d)).toBe('1.2.3');
  });
});
