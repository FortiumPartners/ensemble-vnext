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
 * modified here (adapted to the ensemble.sunstoneMetrics switch and a containment guard):
 *   packages/development/lib/toolchain/state-dir.js   (ensureStateDir)
 *   packages/lifecycle-claude/src/main.ts             (writePending, lifecycle-state .gitignore)
 *   packages/development/lib/review-run-cli.js        (refuseLinks, mkdirp, writeAtomic)
 *   packages/telemetry/hooks/record.js                (root resolution, append)
 *   packages/development/lib/run-trace.js             (append)
 *
 * The Sunstone-form switch and the writing helpers. Nothing is written under `.ensemble/`
 * unless `ensemble.sunstoneMetrics` is `true` in `<root>/.claude/settings.json` (or the caller
 * passes `{ allow: true }`, for writers that have their own opt-in).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const OFF = 'sunstoneMetrics is off';

/** Raw `ensemble.sunstoneMetrics`, or undefined when the file is missing or malformed. */
function readSunstoneSetting(settingsPath) {
  try {
    const data = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    return data && data.ensemble ? data.ensemble.sunstoneMetrics : undefined;
  } catch (e) {
    return undefined;
  }
}

/** True only for a literal `true`. */
function sunstoneEnabled(projectRoot) {
  return readSunstoneSetting(path.join(projectRoot, '.claude', 'settings.json')) === true;
}

/**
 * The hook rule of Sunstone's telemetry record.js only: env, then payload.cwd, then cwd, no
 * upward search. Review runs and traces resolve their root differently and keep their own rule.
 */
function resolveHookProjectRoot({ env = {}, payload = {}, cwd } = {}) {
  return path.resolve((env && env.CLAUDE_PROJECT_DIR) || (payload && payload.cwd) || cwd || process.cwd());
}

function refuse(reason) {
  return { written: false, reason };
}

/**
 * Returns an error reason, or null when `target` (absolute) is under `<root>/.ensemble/` and
 * no existing component from `<root>/.ensemble` down to it is a symlink.
 */
function guard(root, target) {
  const base = path.resolve(root, '.ensemble');
  if (!target.startsWith(base + path.sep)) return `path is outside ${base}${path.sep}`;
  const parts = [base].concat(path.relative(base, target).split(path.sep).filter(Boolean));
  let cur = '';
  for (let i = 0; i < parts.length; i++) {
    cur = i === 0 ? parts[0] : path.join(cur, parts[i]);
    let st;
    try { st = fs.lstatSync(cur); } catch (e) { if (e.code === 'ENOENT') break; throw e; }
    if (st.isSymbolicLink()) return `refusing symlink at ${cur}`;
  }
  return null;
}

/** Common gate: returns a refusal, or `{ target }` to proceed. */
function gate(root, file, opts) {
  // Only a literal `true` permits a write: a string such as "0" or "false" from an env var
  // must not read as permission.
  const allow = opts && opts.allow !== undefined ? opts.allow === true : sunstoneEnabled(root);
  if (!allow) return refuse(OFF);
  const target = path.resolve(root, file);
  const why = guard(root, target);
  return why ? refuse(why) : { target };
}

function appendLine(root, file, line, opts) {
  const g = gate(root, file, opts);
  if (g.written === false) return g;
  fs.mkdirSync(path.dirname(g.target), { recursive: true });
  fs.appendFileSync(g.target, line + '\n');
  return { written: true, path: g.target };
}

function writeText(root, file, text, opts) {
  const g = gate(root, file, opts);
  if (g.written === false) return g;
  fs.mkdirSync(path.dirname(g.target), { recursive: true });
  fs.writeFileSync(g.target, text);
  return { written: true, path: g.target };
}

function mkdirp(root, dir, mode, opts) {
  const g = gate(root, dir, opts);
  if (g.written === false) return g;
  fs.mkdirSync(g.target, { recursive: true, mode });
  return { written: true, path: g.target };
}

function writeAtomic(root, file, text, mode, opts) {
  const g = gate(root, file, opts);
  if (g.written === false) return g;
  const dir = path.dirname(g.target);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const tmp = path.join(dir, `.${path.basename(g.target)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  let fd;
  try {
    fd = fs.openSync(tmp, 'wx', mode);
    fs.writeSync(fd, text);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, g.target);
  } catch (e) {
    if (fd !== undefined) { try { fs.closeSync(fd); } catch (_) { /* ignore */ } }
    try { fs.unlinkSync(tmp); } catch (_) { /* ignore */ }
    throw e;
  }
  return { written: true, path: g.target };
}

/**
 * Create `file` with `text` only when it does not exist (`flag: 'wx'`): an existing file is left alone
 * and reported as `{ written: false, reason: 'exists' }`. Gated and symlink-guarded like the other
 * writers; directories are created `0700`. `opts.mode` is the file's mode (default 0o600).
 */
function writeOnce(root, file, text, opts) {
  const g = gate(root, file, opts);
  if (g.written === false) return g;
  fs.mkdirSync(path.dirname(g.target), { recursive: true, mode: 0o700 });
  try {
    fs.writeFileSync(g.target, text, { flag: 'wx', mode: opts && opts.mode !== undefined ? opts.mode : 0o600 });
  } catch (e) {
    if (e && e.code === 'EEXIST') return refuse('exists');
    throw e;
  }
  return { written: true, path: g.target };
}

/** Create `dir`, then `<root>/.ensemble/state/.gitignore` = `*\n`, never overwritten. */
function ensureStateDir(root, dir, opts) {
  const g = gate(root, dir, opts);
  if (g.written === false) return g;
  fs.mkdirSync(g.target, { recursive: true });
  const ignoreDir = path.join(path.resolve(root, '.ensemble'), 'state');
  try {
    fs.mkdirSync(ignoreDir, { recursive: true });
    if (!guard(root, ignoreDir)) fs.writeFileSync(path.join(ignoreDir, '.gitignore'), '*\n', { flag: 'wx' });
  } catch (e) { /* ignore-file errors are swallowed */ }
  return { written: true, path: g.target };
}

/** Create `<root>/.ensemble/lifecycle-state/` and overwrite its `.gitignore` = `*\n`. */
function ensureLifecycleStateDir(root, opts) {
  const g = gate(root, path.join('.ensemble', 'lifecycle-state'), opts);
  if (g.written === false) return g;
  fs.mkdirSync(g.target, { recursive: true });
  const ignoreFile = path.join(g.target, '.gitignore');
  const why = guard(root, ignoreFile);
  if (why) return refuse(why);
  fs.writeFileSync(ignoreFile, '*\n');
  return { written: true, path: g.target };
}

module.exports = {
  readSunstoneSetting, sunstoneEnabled, resolveHookProjectRoot,
  appendLine, writeText, writeAtomic, writeOnce, mkdirp, ensureStateDir, ensureLifecycleStateDir,
};

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd !== 'enabled') {
    process.stderr.write('usage: sunstone-mode.js enabled [--root <dir>]\n');
    process.exit(2);
  }
  const i = rest.indexOf('--root');
  if (i >= 0 && !rest[i + 1]) {
    process.stderr.write('usage: sunstone-mode.js enabled [--root <dir>]\n');
    process.exit(2);
  }
  const root = path.resolve(i >= 0 ? rest[i + 1] : process.cwd());
  const v = readSunstoneSetting(path.join(root, '.claude', 'settings.json'));
  if (v === true) console.log('sunstoneMetrics: on');
  else console.log(`sunstoneMetrics: off (${v === undefined ? 'not set to true in .claude/settings.json' : `value is ${JSON.stringify(v)}, not true`})`);
}
