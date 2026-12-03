#!/usr/bin/env node
/*
 * Ensemble
 * Copyright 2026 Sunstone Partners
 *
 * This product includes software developed at Sunstone Partners
 * (https://github.com/Sunstone-Partners/ensemble).
 *
 * Licensed under the Apache License, Version 2.0 (the "License"); you may not use this
 * file except in compliance with the License. You may obtain a copy of the License at
 * https://www.apache.org/licenses/LICENSE-2.0
 *
 * This file reproduces behaviour of these Sunstone files at commit c9a147fe, and they were
 * modified here (a git-file filter for the packages/ hash and a spec-file eval version added):
 *   evals/lib/hash.js   (tree hashes, CRLF normalisation, skillVersion)
 */
'use strict';

/**
 * Content hashes that identify what an eval ran against. Stable across machines and checkouts:
 *   - entries are visited in codepoint order of their name (never locale order) and hashed under POSIX relative paths;
 *   - no mtime, owner or absolute path is hashed; the executable bit is (git tracks it);
 *   - a file with no NUL byte has CRLF and lone CR normalised to LF (a checkout with autocrlf hashes the same);
 *     a file with a NUL byte is binary and hashed as bytes;
 *   - symlinks are never followed: a symlink hashes as its target resolved to a path relative to the hashed tree;
 *     one whose target leaves the tree (or does not exist) is a named error, not silently hashed or followed;
 *   - a directory is hashed only through the files and symlinks under it (an empty directory contributes nothing);
 *   - the only entries ignored are OS junk files listed in IGNORED_NAMES (`.DS_Store`); every other file counts.
 * A missing or unreadable directory throws HashError naming it; there is no "empty hash" fallback.
 *
 * evalHash covers `eval.json`, `rubric.md` (absent is not the same as empty) and `fixture/`.
 */

const crypto = require('crypto');
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const IGNORED_NAMES = new Set(['.DS_Store']);

class HashError extends Error {
  constructor(message) { super(message); this.name = 'HashError'; }
}

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
const posix = (p) => p.split(path.sep).join('/');

/** Bytes of a text file with line endings normalised; binary files (a NUL byte) unchanged. */
function normalised(buf) {
  if (buf.includes(0)) return buf;
  return Buffer.from(buf.toString('latin1').replace(/\r\n?/g, '\n'), 'latin1');
}

function update(h, tag, rel, data) {
  h.update(`${tag}:${rel}\0`);
  if (data !== undefined) {
    h.update(String(data.length));
    h.update('\0');
    h.update(data);
  }
  h.update('\0');
}

/** Add every entry under `abs` (relative path `rel` inside `top`) to `h`. `include` (a Set of POSIX relative paths) limits files and links. */
function walk(h, top, rel, include) {
  const abs = path.join(top, rel);
  let entries;
  try {
    entries = fs.readdirSync(abs, { withFileTypes: true });
  } catch (e) {
    throw new HashError(`cannot read directory ${posix(path.relative(top, abs)) || '.'}: ${e.code || e.message}`);
  }
  for (const e of entries.filter((x) => !IGNORED_NAMES.has(x.name)).sort(byName)) {
    const r = path.join(rel, e.name);
    const abse = path.join(top, r);
    if (include && !e.isDirectory() && !include.has(posix(r))) continue;
    if (e.isSymbolicLink()) {
      let target;
      try { target = fs.realpathSync(abse); } catch { throw new HashError(`symlink ${posix(r)} has no resolvable target`); }
      const realTop = fs.realpathSync(top);
      const relTarget = path.relative(realTop, target);
      if (relTarget === '..' || relTarget.startsWith(`..${path.sep}`) || path.isAbsolute(relTarget)) {
        throw new HashError(`symlink ${posix(r)} points outside the hashed tree; refusing to follow it`);
      }
      update(h, 'link', posix(r), Buffer.from(posix(relTarget) || '.'));
    } else if (e.isDirectory()) {
      // A directory enters the hash only through the files it contains: git does not store an empty one, so a fresh clone
      // would otherwise hash differently from a working tree that has one.
      walk(h, top, r, include);
    } else if (e.isFile()) {
      let buf;
      try { buf = fs.readFileSync(abse); } catch (err) { throw new HashError(`cannot read ${posix(r)}: ${err.code || err.message}`); }
      const exec = (fs.statSync(abse).mode & 0o111) !== 0;
      update(h, exec ? 'xfile' : 'file', posix(r), normalised(buf));
    } else {
      throw new HashError(`unsupported entry ${posix(r)} (not a file, directory or symlink)`);
    }
  }
}

function requireDir(dir, what) {
  let st;
  try { st = fs.lstatSync(dir); } catch { throw new HashError(`${what} not found: ${path.basename(String(dir))}`); }
  if (st.isSymbolicLink() || !st.isDirectory()) throw new HashError(`${what} is not a real directory: ${path.basename(String(dir))}`);
}

/** Content hash (hex sha256) of the directory tree `dir`; with `include`, only the files and links it lists. */
function hashTree(dir, include) {
  requireDir(dir, 'directory');
  const h = crypto.createHash('sha256');
  walk(h, dir, '', include);
  return h.digest('hex');
}

/** Bytes of a regular file, null when it does not exist; a symlink or any other special file is a named error (symlinks are never followed). */
function readRegular(file, what) {
  let st;
  try { st = fs.lstatSync(file); } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw new HashError(`cannot inspect ${what}: ${e.code || e.message}`);
  }
  if (st.isSymbolicLink()) throw new HashError(`${what} is a symlink; symlinks are never followed`);
  if (!st.isFile()) throw new HashError(`${what} is not a regular file`);
  try { return fs.readFileSync(file); } catch (e) { throw new HashError(`cannot read ${what}: ${e.code || e.message}`); }
}

/** Content hash of a whole package directory (every file, `.DS_Store` aside: Claude loads the whole package). */
function packageHash(packageDir) {
  requireDir(packageDir, 'package directory');
  return hashTree(packageDir);
}

/** Content hash of a skill directory. */
function skillHash(skillDir) {
  requireDir(skillDir, 'skill directory');
  return hashTree(skillDir);
}

/** Content hash of an eval: `eval.json`, `rubric.md` (marker when absent) and the `fixture/` tree. */
function evalHash(evalDir) {
  requireDir(evalDir, 'eval directory');
  const h = crypto.createHash('sha256');
  const evalJson = readRegular(path.join(evalDir, 'eval.json'), 'eval.json');
  if (evalJson === null) throw new HashError(`eval.json not found in eval directory ${path.basename(evalDir)}`);
  update(h, 'file', 'eval.json', normalised(evalJson));
  const rubric = readRegular(path.join(evalDir, 'rubric.md'), 'rubric.md');
  if (rubric !== null) update(h, 'file', 'rubric.md', normalised(rubric));
  else update(h, 'absent', 'rubric.md');
  const fixture = path.join(evalDir, 'fixture');
  requireDir(fixture, 'fixture directory');
  walk(h, fixture, '');
  return h.digest('hex');
}

/** `metadata.version` (or a top-level `version`) from SKILL.md front matter, else null. */
function skillVersion(skillDir) {
  const file = path.join(skillDir, 'SKILL.md');
  if (!fs.existsSync(file)) return null;
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8'));
  const v = m && /^\s*version:\s*["']?([^"'\r\n]+?)["']?\s*$/m.exec(m[1]);
  return v ? v[1] : null;
}

/**
 * Ours (D17): the hash of `<root>/packages` over the files git tracks or would track there
 * (`git ls-files -co --exclude-standard -- packages`), so an ignored `__pycache__/` cannot make two checkouts differ.
 * Where git cannot list files (not a repository, or nothing listed) the whole directory is hashed, as Sunstone does.
 */
function packagesHash(root) {
  const dir = path.join(root, 'packages');
  requireDir(dir, 'package directory');
  const r = spawnSync('git', ['-c', 'core.fsmonitor=', '-c', 'core.hooksPath=/dev/null', '-C', root, 'ls-files', '-co', '--exclude-standard', '-z', '--', 'packages'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.status === 0 && r.stdout) {
    const prefix = 'packages/';
    const include = new Set(r.stdout.split('\0').filter((p) => p.startsWith(prefix)).map((p) => p.slice(prefix.length)));
    if (include.size > 0) return hashTree(dir, include);
  }
  return hashTree(dir);
}

/** Ours (D17): the eval version, sha256 over the spec file's bytes with CRLF and lone CR normalised (the nearest equivalent of Sunstone's eval.json hash). */
function specVersion(bytes) {
  return crypto.createHash('sha256').update(normalised(Buffer.isBuffer(bytes) ? bytes : Buffer.from(String(bytes), 'utf8'))).digest('hex');
}

module.exports = { hashTree, skillHash, packageHash, packagesHash, specVersion, evalHash, skillVersion, HashError, IGNORED_NAMES };
