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
 * modified here (ported from TypeScript to JavaScript; the YAML reader, redaction and
 * settings switch are this project's own; a time budget bounds every handler run; the end
 * of a run is delivered from a recorded marker at Stop; the Pi adapter and host-trust
 * conditions are not ported):
 *   packages/agent-core/src/lifecycle-hooks/config.ts        (validateHooksConfig, loadHooksConfig)
 *   packages/agent-core/src/lifecycle-hooks/types.ts         (default timeouts)
 *   packages/agent-core/src/lifecycle-hooks/trust-store.ts   (computeHooksDigest, isTrusted,
 *                                                             recordTrust, describeHooksForTrust)
 *   packages/agent-core/src/lifecycle-hooks/payload.ts       (buildStartEvent, buildEndEvent,
 *                                                             serializeEvent)
 *   packages/agent-core/src/lifecycle-hooks/dispatch.ts      (dispatchHandlers)
 *   packages/agent-core/src/lifecycle-hooks/shell-runner.ts  (runShellHandler, buildEnv)
 *   packages/pi-extension/src/lifecycle/adapter.ts           (evaluateHooksGate)
 *   packages/lifecycle-claude/src/main.ts                    (stateFile, problems, refusalNote,
 *                                                             endRun, trustCommand, reply)
 *
 * sunstone-lifecycle.js - command lifecycle hooks in Sunstone's form: `.ensemble/hooks.yaml`
 * names shell handlers that run at the start and at the end of a framework command, under a
 * trust record shared with Sunstone's own tool (`~/.ensemble/trusted-hooks.json`).
 *
 * Library only: the hook entry (command-log.js) decides WHEN each function runs. Every
 * function that the entry calls catches its own errors and returns an empty result, so a
 * library error never fails a session. Prompt handlers are not run (they report Sunstone's
 * failure). Handler output is never written to disk.
 *
 * CLI (the only way a project becomes trusted):
 *   node .claude/hooks/lib/sunstone-lifecycle.js trust [root]
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const readline = require('readline');
const { spawn, spawnSync } = require('child_process');
const { performance } = require('perf_hooks');
const { setTimeout: delay } = require('timers/promises');

const { redactText, validSession, bareCommand } = require('./command-log');
// From hooks/lib/ this resolves to packages/core/lib in the repo and to .claude/lib in a project.
const { parseYaml } = require('../../lib/ci-baseline');
const { sunstoneEnabled, ensureLifecycleStateDir, writeText } = require('../../lib/sunstone-mode');

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Location of the hooks file, relative to the project root. */
const HOOKS_FILE_RELATIVE = '.ensemble/hooks.yaml';

/** The command a user runs, in a terminal, to trust a project's hooks. */
const TRUST_COMMAND = 'node .claude/hooks/lib/sunstone-lifecycle.js trust';

/** Commands are named explicitly; wildcards and groups never match. */
const COMMAND_NAME_RE = /^ensemble:[a-z0-9][a-z0-9-]*$/;

const DEFAULT_SHELL_TIMEOUT_MS = 5000;
const DEFAULT_PROMPT_TIMEOUT_MS = 30000;
const SELECTION_KEYS = ['start', 'end'];
const ERROR_POLICIES = ['continue', 'block'];

/** One run of handlers gets this long in total (D19). */
const HANDLER_BUDGET_MS = 45000;
/** Held back from the budget so the runner's SIGKILL goes out before the deadline. */
const BUDGET_HEADROOM_MS = 1000;
const BUDGET_SPENT_MESSAGE = "not started, the hook's time budget was spent";

const PROMPT_UNSUPPORTED =
  'prompt handlers need a model call, which a Claude Code hook cannot make; they run only in Pi';

const SHELL_ENV_ALLOWLIST = Object.freeze([
  'PATH',
  'HOME',
  'USER',
  'LANG',
  'TMPDIR',
  'TERM',
  'ENSEMBLE_EVENT',
  'ENSEMBLE_RUN_ID',
  'ENSEMBLE_COMMAND',
  'ENSEMBLE_PROJECT_ROOT',
]);
/** The most output kept from one run, stdout and stderr combined: 64 KiB. */
const SHELL_OUTPUT_BOUND_BYTES = 64 * 1024;

const MAX_TIMER_MS = 2 ** 31 - 1;
const KILL_GRACE_MS = 500;
const KILL_CONFIRM_MS = 1000;
const GROUP_POLL_MS = 10;
const MESSAGE_OUTPUT_CHARS = 500;

const STORE_VERSION = 1;
const DIGEST_DOMAIN = 'ensemble-lifecycle-hooks-trust/v1';
const UNREADABLE = 'unreadable';
const READ_CHUNK_BYTES = 64 * 1024;
const PLAIN_TOKEN = /^[^\s"\\,[\]\p{C}]+$/u;
const INVISIBLE = /[\p{C}\p{Z}]/gu;

function isRecord(v) {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function hasOwn(obj, key) {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

// ---------------------------------------------------------------------------
// Config (config.ts)
// ---------------------------------------------------------------------------

function defaultFileExists(absolutePath) {
  try {
    return fs.statSync(absolutePath).isFile();
  } catch {
    return false;
  }
}

function checkUnknownFields(obj, allowed, at, errors) {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) {
      errors.push({ path: at ? `${at}.${key}` : key, message: `unknown field "${key}"` });
    }
  }
}

function validateHandler(name, raw, opts, fileExists, errors) {
  const at = `hooks.${name}`;
  if (!isRecord(raw)) {
    errors.push({ path: at, message: `handler "${name}" must be a mapping` });
    return undefined;
  }
  const before = errors.length;

  const type = raw.type;
  if (type === undefined) {
    errors.push({ path: `${at}.type`, message: `handler "${name}" is missing required field "type" (shell or prompt)` });
  } else if (type !== 'shell' && type !== 'prompt') {
    errors.push({ path: `${at}.type`, message: `handler "${name}" has invalid type ${JSON.stringify(type)} (expected shell or prompt)` });
  }

  const common = ['type', 'timeout_ms', 'on_error'];
  if (type === 'shell') checkUnknownFields(raw, [...common, 'command', 'args'], at, errors);
  else if (type === 'prompt') checkUnknownFields(raw, [...common, 'prompt'], at, errors);
  else checkUnknownFields(raw, [...common, 'command', 'args', 'prompt'], at, errors);

  let onError;
  if (raw.on_error === undefined) {
    errors.push({ path: `${at}.on_error`, message: `handler "${name}" is missing required field "on_error" (continue or block); no default is applied` });
  } else if (!ERROR_POLICIES.includes(raw.on_error)) {
    errors.push({ path: `${at}.on_error`, message: `handler "${name}" has invalid on_error ${JSON.stringify(raw.on_error)} (expected continue or block)` });
  } else {
    onError = raw.on_error;
  }

  let timeout;
  if (raw.timeout_ms !== undefined) {
    if (typeof raw.timeout_ms !== 'number' || !Number.isInteger(raw.timeout_ms) || raw.timeout_ms <= 0) {
      errors.push({ path: `${at}.timeout_ms`, message: `handler "${name}" has invalid timeout_ms ${JSON.stringify(raw.timeout_ms)} (expected a positive integer number of milliseconds)` });
    } else {
      timeout = raw.timeout_ms;
    }
  }

  if (type === 'shell') {
    const command = raw.command;
    let args = [];
    if (typeof command !== 'string' || command.trim() === '') {
      errors.push({ path: `${at}.command`, message: `shell handler "${name}" is missing required field "command" (an executable path or name, never a shell line)` });
    } else if (command.includes('/') && !fileExists(path.resolve(opts.projectRoot, command))) {
      errors.push({ path: `${at}.command`, message: `shell handler "${name}" names a missing executable file: ${command}` });
    }
    if (raw.args !== undefined) {
      if (!Array.isArray(raw.args) || !raw.args.every((a) => typeof a === 'string')) {
        errors.push({ path: `${at}.args`, message: `shell handler "${name}" has invalid args (expected an array of strings)` });
      } else {
        args = raw.args;
      }
    }
    if (errors.length > before || onError === undefined || typeof command !== 'string') return undefined;
    return { type: 'shell', command, args, timeout_ms: timeout === undefined ? DEFAULT_SHELL_TIMEOUT_MS : timeout, on_error: onError };
  }

  if (type === 'prompt') {
    const promptFile = raw.prompt;
    if (typeof promptFile !== 'string' || promptFile.trim() === '') {
      errors.push({ path: `${at}.prompt`, message: `prompt handler "${name}" is missing required field "prompt" (a path to a prompt file)` });
    } else if (!fileExists(path.resolve(opts.projectRoot, promptFile))) {
      errors.push({ path: `${at}.prompt`, message: `prompt handler "${name}" names a missing prompt file: ${promptFile}` });
    }
    if (errors.length > before || onError === undefined || typeof promptFile !== 'string') return undefined;
    return { type: 'prompt', prompt: promptFile, timeout_ms: timeout === undefined ? DEFAULT_PROMPT_TIMEOUT_MS : timeout, on_error: onError };
  }

  return undefined;
}

function validateSelection(command, raw, handlers, errors) {
  const at = `commands.${command}`;
  if (!COMMAND_NAME_RE.test(command)) {
    errors.push({
      path: at,
      message: `unknown command "${command}": commands are named explicitly as "ensemble:<name>"; wildcards and groups are not supported`,
    });
    return undefined;
  }
  if (!isRecord(raw)) {
    errors.push({ path: at, message: `command "${command}" must be a mapping with start and/or end lists` });
    return undefined;
  }
  const before = errors.length;

  for (const key of Object.keys(raw)) {
    if (!SELECTION_KEYS.includes(key)) {
      errors.push({ path: `${at}.${key}`, message: `command "${command}" has unknown event name "${key}" (expected "start" or "end")` });
    }
  }

  const selection = { start: [], end: [] };
  for (const key of SELECTION_KEYS) {
    const list = raw[key];
    if (list === undefined) continue;
    if (!Array.isArray(list) || !list.every((n) => typeof n === 'string')) {
      errors.push({ path: `${at}.${key}`, message: `command "${command}" ${key} must be a list of handler names` });
      continue;
    }
    list.forEach((handlerName, i) => {
      const entry = `${at}.${key}[${i}]`;
      if (!hasOwn(handlers, handlerName)) {
        errors.push({ path: entry, message: `command "${command}" ${key} references unknown handler "${handlerName}"` });
        return;
      }
      const handler = handlers[handlerName];
      if (key === 'end' && handler && handler.on_error === 'block') {
        errors.push({
          path: entry,
          message: `command "${command}" end selects handler "${handlerName}" which has on_error "block"; block is only valid for start handlers`,
        });
      }
      selection[key].push(handlerName);
    });
  }

  if (errors.length === before && selection.start.length === 0 && selection.end.length === 0) {
    errors.push({ path: at, message: `command "${command}" has no event selection (give it a non-empty start and/or end list)` });
  }
  return errors.length > before ? undefined : selection;
}

/** Validate an already-parsed hooks document. Returns every error, not just the first. */
function validateHooksConfig(raw, opts = {}) {
  const errors = [];
  const fileExists = opts.fileExists || defaultFileExists;
  const options = { projectRoot: opts.projectRoot || process.cwd() };

  if (!isRecord(raw)) {
    return { ok: false, errors: [{ path: '', message: 'the hooks file must be a mapping with version, hooks and commands' }] };
  }
  checkUnknownFields(raw, ['version', 'hooks', 'commands'], '', errors);

  if (raw.version !== 1) {
    errors.push({ path: 'version', message: `version must be 1, got ${JSON.stringify(raw.version)}` });
  }

  const handlers = {};
  if (!isRecord(raw.hooks)) {
    errors.push({ path: 'hooks', message: '"hooks" must be a mapping of handler name to handler' });
  } else {
    for (const [name, h] of Object.entries(raw.hooks)) {
      handlers[name] = validateHandler(name, h, options, fileExists, errors);
    }
  }

  const commands = {};
  if (!isRecord(raw.commands)) {
    errors.push({ path: 'commands', message: '"commands" must be a mapping of command name to its start/end selection' });
  } else {
    for (const [command, sel] of Object.entries(raw.commands)) {
      const result = validateSelection(command, sel, handlers, errors);
      if (result) commands[command] = result;
    }
  }

  if (errors.length > 0) return { ok: false, errors };
  const defined = {};
  for (const [name, h] of Object.entries(handlers)) if (h) defined[name] = h;
  return { ok: true, config: { version: 1, hooks: defined, commands } };
}

/**
 * Read `.ensemble/hooks.yaml` from a project. Absent is not an error; a file that does not
 * parse or does not validate is `invalid` with every error.
 */
function loadHooksConfig(projectRoot, opts = {}) {
  const file = path.join(projectRoot, HOOKS_FILE_RELATIVE);
  const fileExists = opts.fileExists || defaultFileExists;
  if (!fileExists(file)) return { status: 'absent' };

  let parsed;
  try {
    parsed = parseYaml(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    return {
      status: 'invalid',
      errors: [{ path: HOOKS_FILE_RELATIVE, message: `could not parse the hooks file: ${e && e.message}` }],
    };
  }
  const result = validateHooksConfig(parsed, { ...opts, projectRoot });
  return result.ok ? { status: 'valid', config: result.config } : { status: 'invalid', errors: result.errors };
}

// ---------------------------------------------------------------------------
// Trust store (trust-store.ts)
// ---------------------------------------------------------------------------

/** `<home>/.ensemble/trusted-hooks.json`; `homeDir` defaults to the current user's home. */
function defaultTrustStorePath(homeDir) {
  return path.join(homeDir || os.homedir(), '.ensemble', 'trusted-hooks.json');
}

/** `target` relative to `base` with `/` separators, or undefined when it lies outside. */
function relativeWithin(base, target) {
  const relative = path.relative(base, target);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) return undefined;
  return relative.split(path.sep).join('/');
}

/** SHA-256 of a regular file's bytes, as hex; UNREADABLE for anything else and any read error. */
function hashFile(file) {
  let fd;
  try {
    // O_NONBLOCK keeps open() from waiting for a writer when the path is a pipe.
    fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    if (!fs.fstatSync(fd).isFile()) return UNREADABLE;
    const hash = crypto.createHash('sha256');
    const chunk = Buffer.alloc(READ_CHUNK_BYTES);
    for (;;) {
      const read = fs.readSync(fd, chunk, 0, chunk.length, null);
      if (read === 0) break;
      hash.update(chunk.subarray(0, read));
    }
    return hash.digest('hex');
  } catch {
    return UNREADABLE;
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

/**
 * The digest of a project's hooks: the hooks file, every file the configuration names by path
 * and every shell argument that is an existing regular file. `sha256:<hex>`; never throws for
 * a file it cannot read.
 */
function computeHooksDigest(projectRoot, config) {
  const root = path.resolve(projectRoot);
  const named = [path.resolve(root, HOOKS_FILE_RELATIVE)];
  for (const handler of Object.values(config.hooks)) {
    if (handler.type === 'prompt') {
      named.push(path.resolve(root, handler.prompt));
    } else {
      if (handler.command.includes('/')) named.push(path.resolve(root, handler.command));
      for (const arg of handler.args) {
        const file = path.resolve(root, arg);
        if (defaultFileExists(file)) named.push(file);
      }
    }
  }

  const hashes = new Map();
  for (const file of named) {
    const identity = relativeWithin(root, file) || file;
    if (!hashes.has(identity)) hashes.set(identity, hashFile(file));
  }
  const entries = [...hashes].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
  return `sha256:${crypto.createHash('sha256').update(JSON.stringify([DIGEST_DOMAIN, entries])).digest('hex')}`;
}

/** Real path of `target`: symlinks resolved in the part that exists, the rest kept as written. */
function realPathAllowingMissing(target) {
  const missing = [];
  let current = target;
  for (;;) {
    try {
      return path.join(fs.realpathSync(current), ...missing);
    } catch (error) {
      const code = error && error.code;
      const parent = path.dirname(current);
      if ((code !== 'ENOENT' && code !== 'ENOTDIR') || parent === current) throw error;
      missing.unshift(path.basename(current));
      current = parent;
    }
  }
}

/**
 * Where a project's record lives: the project's real path (the record's key) and the store
 * file's absolute path. Throws when the store lies inside the project, where the repository
 * could have written it, and when the project does not exist.
 */
function locateStore(projectRoot, options) {
  const storePath = path.resolve(defaultTrustStorePath(options && options.homeDir));
  const project = fs.realpathSync(projectRoot);
  if (relativeWithin(project, realPathAllowingMissing(storePath)) !== undefined) {
    throw new Error(
      `The trust store must be outside the repository: ${storePath} lies inside ${project}, ` +
        'and a repository could ship a file at that path to grant itself trust.'
    );
  }
  return { project, storePath };
}

/** The store's records as a Map, or undefined when it is missing, unreadable or another version. */
function readTrustRecords(storePath) {
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  } catch {
    return undefined;
  }
  if (!isRecord(parsed) || parsed.version !== STORE_VERSION || !isRecord(parsed.projects)) return undefined;
  const records = new Map();
  for (const [project, entry] of Object.entries(parsed.projects)) {
    if (isRecord(entry) && typeof entry.digest === 'string' && typeof entry.trusted_at === 'string') {
      records.set(project, { digest: entry.digest, trusted_at: entry.trusted_at });
    }
  }
  return records;
}

/** Write the store atomically: temp file in the same directory, flushed, renamed; file 0600. */
function writeTrustRecords(storePath, records) {
  const dir = path.dirname(storePath);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temp = path.join(dir, `.${path.basename(storePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  const body = `${JSON.stringify({ version: STORE_VERSION, projects: Object.fromEntries(records) }, null, 2)}\n`;
  // "wx" fails on any existing path, symlink included, so nothing is written through one.
  const fd = fs.openSync(temp, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, body);
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(temp, storePath);
  } catch (error) {
    fs.rmSync(temp, { force: true });
    throw error;
  }
}

/**
 * Record that the user trusts `digest` for the project at `projectRoot`, replacing the
 * project's earlier record and keeping the others. Call it only after the user confirmed.
 * Throws when the store lies inside the project, the project does not exist or the store
 * cannot be written.
 */
function recordTrust(projectRoot, digest, options = {}) {
  const { project, storePath } = locateStore(projectRoot, options);
  const records = readTrustRecords(storePath) || new Map();
  const at = options.now ? new Date(options.now()) : new Date();
  records.set(project, { digest, trusted_at: at.toISOString() });
  writeTrustRecords(storePath, records);
}

/** True only when the store holds a record for the project's real path with this digest. */
function isTrusted(projectRoot, digest, options = {}) {
  try {
    const { project, storePath } = locateStore(projectRoot, options);
    const records = readTrustRecords(storePath);
    const record = records && records.get(project);
    return record !== undefined && record.digest === digest;
  } catch {
    return false;
  }
}

function showToken(text) {
  if (PLAIN_TOKEN.test(text)) return text;
  return JSON.stringify(text).replace(INVISIBLE, (ch) => (ch === ' ' ? ch : `\\u{${ch.codePointAt(0).toString(16)}}`));
}

/** The lines of the trust confirmation: one per handler, then one per command selection. */
function describeHooksForTrust(config) {
  const lines = [];
  for (const [name, handler] of Object.entries(config.hooks)) {
    const what =
      handler.type === 'shell' ? [handler.command, ...handler.args].map(showToken).join(' ') : showToken(handler.prompt);
    const limits = `timeout ${handler.timeout_ms}ms, on_error ${handler.on_error}`;
    lines.push(`${handler.type} ${showToken(name)}: ${what} (${limits})`);
  }
  for (const [command, selection] of Object.entries(config.commands)) {
    const start = selection.start.map(showToken).join(', ');
    const end = selection.end.map(showToken).join(', ');
    lines.push(`command ${showToken(command)}: start [${start}], end [${end}]`);
  }
  return lines;
}

// ---------------------------------------------------------------------------
// Gate (adapter.ts evaluateHooksGate; the host-trust condition is not ported)
// ---------------------------------------------------------------------------

/**
 * Whether hooks may run for `command`: file validity first (even for an unselected command),
 * then selection, then the user's digest-bound trust.
 */
function evaluateHooksGate({ projectRoot, command, homeDir }) {
  const loaded = loadHooksConfig(projectRoot);
  if (loaded.status === 'absent') return { active: false, reason: 'no-hooks-file' };
  if (loaded.status === 'invalid') return { active: false, reason: 'invalid-config', errors: loaded.errors };
  const config = loaded.config;
  if (!hasOwn(config.commands, command)) return { active: false, reason: 'not-selected' };
  if (!isTrusted(projectRoot, computeHooksDigest(projectRoot, config), { homeDir })) {
    return { active: false, reason: 'user-untrusted' };
  }
  return { active: true, config };
}

// ---------------------------------------------------------------------------
// Payload (payload.ts: build and serialize only; redaction is command-log's redactText)
// ---------------------------------------------------------------------------

function baseFields(input) {
  return {
    run_id: input.run_id,
    command: input.command,
    arguments: redactText(input.arguments === undefined ? '' : input.arguments),
    cwd: input.cwd,
    session_id: input.session_id,
    timestamp: input.timestamp || new Date().toISOString(),
  };
}

/** Build the redacted `command.start` event. */
function buildStartEvent(input) {
  const f = baseFields(input);
  return { event: 'command.start', ...f };
}

/** Build the redacted `command.end` event. */
function buildEndEvent(input) {
  const event = { event: 'command.end', ...baseFields(input), outcome: input.outcome, duration_ms: input.duration_ms };
  if (input.reason !== undefined) event.reason = redactText(input.reason);
  if (input.artifacts !== undefined) event.artifacts = input.artifacts.map(redactText);
  if (input.summary !== undefined) event.summary = redactText(input.summary);
  return event;
}

/** JSON with a fixed key order and no insignificant whitespace; undefined fields are dropped. */
function serializeEvent(event) {
  return JSON.stringify({
    event: event.event,
    run_id: event.run_id,
    command: event.command,
    arguments: event.arguments,
    cwd: event.cwd,
    session_id: event.session_id,
    timestamp: event.timestamp,
    outcome: event.outcome,
    duration_ms: event.duration_ms,
    reason: event.reason,
    artifacts: event.artifacts,
    summary: event.summary,
  });
}

// ---------------------------------------------------------------------------
// Shell runner (shell-runner.ts)
// ---------------------------------------------------------------------------

/** The allowlisted environment for one run. `source` is the parent environment (injectable). */
function buildEnv(projectRoot, eventJson, source) {
  let event = {};
  try {
    const parsed = JSON.parse(eventJson);
    if (isRecord(parsed)) event = parsed;
  } catch {
    // Not JSON: the handler still runs, just without the per-event variables.
  }
  const setByRunner = {
    ENSEMBLE_EVENT: event.event,
    ENSEMBLE_RUN_ID: event.run_id,
    ENSEMBLE_COMMAND: event.command,
    ENSEMBLE_PROJECT_ROOT: projectRoot,
  };
  const env = {};
  for (const name of SHELL_ENV_ALLOWLIST) {
    const value = name.startsWith('ENSEMBLE_') ? setByRunner[name] : source[name];
    if (typeof value === 'string') env[name] = value;
  }
  return env;
}

function startFailureMessage(handler, executable, projectRoot, error) {
  const code = isRecord(error) ? error.code : undefined;
  const prefix = `could not start "${handler.command}"`;
  if (code === 'ENOENT') {
    if (!fs.existsSync(projectRoot)) return `${prefix}: the project root does not exist: ${projectRoot}`;
    if (handler.command.includes('/')) {
      return fs.existsSync(executable)
        ? `${prefix}: the file exists but could not be executed (is its #! interpreter installed?)`
        : `${prefix}: no such file: ${executable}`;
    }
    const hint = /\s/.test(handler.command) ? ' (`command` is one executable, not a shell line; put arguments in `args`)' : '';
    return `${prefix}: no executable named "${handler.command}" on PATH${hint}`;
  }
  if (code === 'EACCES') return `${prefix}: permission denied (is the file executable?)`;
  return `${prefix}: ${isRecord(error) && typeof error.message === 'string' ? error.message : String(error)}`;
}

function outputTail(chunks) {
  const text = Buffer.concat(chunks).toString('utf8').trim();
  return text.length > MESSAGE_OUTPUT_CHARS ? `…${text.slice(-MESSAGE_OUTPUT_CHARS)}` : text;
}

function signalGroup(pgid, signal) {
  try {
    process.kill(-pgid, signal);
  } catch {
    // ESRCH: every process in the group has already exited.
  }
}

function groupAlive(pgid) {
  try {
    process.kill(-pgid, 0);
    return true;
  } catch (error) {
    return error && error.code === 'EPERM';
  }
}

async function groupGone(pgid, withinMs) {
  const until = performance.now() + withinMs;
  while (groupAlive(pgid)) {
    if (performance.now() >= until) return false;
    await delay(GROUP_POLL_MS);
  }
  return true;
}

/** End the handler and everything it started: SIGTERM to its group, SIGKILL after the grace. */
async function terminateTree(pid) {
  if (process.platform === 'win32') {
    return spawnSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).status === 0;
  }
  signalGroup(pid, 'SIGTERM');
  if (await groupGone(pid, KILL_GRACE_MS)) return true;
  signalGroup(pid, 'SIGKILL');
  return groupGone(pid, KILL_CONFIRM_MS);
}

/**
 * Run a shell handler once. `eventJson` is delivered on stdin as given. Settles with an
 * outcome for every way a run can go wrong; never rejects for a handler problem.
 * `options.timeoutMs` (the budget-clamped timeout) overrides the handler's own.
 */
function runShellHandler(name, handler, eventJson, options = {}) {
  const startedAt = performance.now();
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const executable = handler.command.includes('/') ? path.resolve(projectRoot, handler.command) : handler.command;
  const timeoutMs = typeof options.timeoutMs === 'number' ? options.timeoutMs : handler.timeout_ms;

  return new Promise((resolve) => {
    const chunks = [];
    let captured = 0;
    let truncated = false;
    let finished = false;
    let timedOut = false;
    let timer;

    const finish = (result) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      const output = outputTail(chunks);
      const message = result.reason && output ? `${result.reason}: ${output}` : result.reason || output;
      const outcome = {
        handler: name,
        status: result.status,
        duration_ms: Math.round(performance.now() - startedAt),
      };
      if (result.exit_code !== undefined) outcome.exit_code = result.exit_code;
      if (truncated) outcome.truncated = true;
      if (message) outcome.message = message;
      resolve(outcome);
    };

    const capture = (chunk) => {
      const room = SHELL_OUTPUT_BOUND_BYTES - captured;
      if (chunk.length > room) truncated = true;
      if (room > 0) {
        const kept = chunk.subarray(0, room);
        chunks.push(kept);
        captured += kept.length;
      }
    };

    let child;
    try {
      child = spawn(executable, handler.args, {
        cwd: projectRoot,
        env: buildEnv(projectRoot, eventJson, options.env || process.env),
        shell: false,
        detached: process.platform !== 'win32',
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      finish({ status: 'failed', reason: startFailureMessage(handler, executable, projectRoot, error) });
      return;
    }

    child.on('error', (error) =>
      finish({ status: 'failed', reason: startFailureMessage(handler, executable, projectRoot, error) })
    );
    const pid = child.pid;
    if (pid === undefined) return; // never started; the 'error' event reports why

    for (const stream of [child.stdin, child.stdout, child.stderr]) stream.on('error', () => undefined);
    child.stdout.on('data', capture);
    child.stderr.on('data', capture);
    child.stdin.end(eventJson);

    child.on('close', (code, signal) => {
      if (timedOut) return; // the timeout path reports this run
      if (code === 0) finish({ status: 'succeeded', exit_code: 0 });
      else if (code !== null) finish({ status: 'failed', exit_code: code, reason: `exited with code ${code}` });
      else finish({ status: 'failed', reason: `terminated by signal ${signal}` });
    });

    timer = setTimeout(() => {
      timedOut = true;
      terminateTree(pid).then((gone) => {
        child.stdout.destroy();
        child.stderr.destroy();
        const ending = gone ? 'and was terminated' : 'and was killed, but could not confirm that all of its processes exited';
        finish({ status: 'timed_out', reason: `timed out after ${timeoutMs} ms ${ending}` });
      });
    }, Math.min(Math.max(timeoutMs, 1), MAX_TIMER_MS));
  });
}

// ---------------------------------------------------------------------------
// Dispatcher (dispatch.ts, plus the time budget of D19)
// ---------------------------------------------------------------------------

/** A deadline that is not a finite number reads as now + the budget. */
function deadlineOf(deadline, now) {
  return Number.isFinite(deadline) ? deadline : now() + HANDLER_BUDGET_MS;
}

async function runOne(name, config, eventJson, runners, timeoutMs) {
  if (!hasOwn(config.hooks, name)) {
    const message = `handler "${name}" is selected but not defined in hooks`;
    return { outcome: { handler: name, status: 'failed', duration_ms: 0, message } };
  }
  const handler = config.hooks[name];
  const started = performance.now();
  try {
    const run = handler.type === 'shell' ? runners.shell : runners.prompt;
    const outcome = await run(name, handler, eventJson, { timeoutMs });
    return { handler, outcome };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    return {
      handler,
      outcome: {
        handler: name,
        status: 'failed',
        duration_ms: Math.round(performance.now() - started),
        message: `handler runner threw: ${reason}`,
      },
    };
  }
}

/**
 * Serial dispatcher with the error policy and a time budget. Before each selected handler the
 * timeout is min(timeout_ms, remaining - 1000); when that is not positive nothing more starts
 * and every handler left is a `failed` outcome, blocking when an `on_error: block` start
 * handler is among them.
 */
async function dispatchHandlers({ config, command, event, eventJson, runners, deadline, now }) {
  const clock = now || Date.now;
  const limit = deadlineOf(deadline, clock);
  const selection = hasOwn(config.commands, command) ? config.commands[command] : undefined;
  const names = (selection && selection[event]) || [];
  const outcomes = [];

  for (let i = 0; i < names.length; i++) {
    const name = names[i];
    const declared = hasOwn(config.hooks, name) ? config.hooks[name].timeout_ms : undefined;
    const timeoutMs = Math.min(declared === undefined ? DEFAULT_SHELL_TIMEOUT_MS : declared, limit - clock() - BUDGET_HEADROOM_MS);
    if (!(timeoutMs > 0)) {
      let blockedBy;
      for (const left of names.slice(i)) {
        outcomes.push({ handler: left, status: 'failed', duration_ms: 0, message: BUDGET_SPENT_MESSAGE });
        const h = hasOwn(config.hooks, left) ? config.hooks[left] : undefined;
        if (blockedBy === undefined && event === 'start' && h && h.on_error === 'block') blockedBy = left;
      }
      return blockedBy === undefined ? { blocked: false, outcomes } : { blocked: true, blockedBy, outcomes };
    }
    const { handler, outcome } = await runOne(name, config, eventJson, runners, timeoutMs);
    // An end handler can never block (the validator rejects it); treat it as `continue`.
    if (outcome.status !== 'succeeded' && event === 'start' && handler && handler.on_error === 'block') {
      outcomes.push({ ...outcome, status: 'blocked' });
      return { blocked: true, blockedBy: name, outcomes };
    }
    outcomes.push(outcome);
  }
  return { blocked: false, outcomes };
}

function defaultRunners(projectRoot) {
  return {
    shell: (name, handler, eventJson, opts) =>
      runShellHandler(name, handler, eventJson, { projectRoot, timeoutMs: opts && opts.timeoutMs }),
    prompt: async (name) => ({ handler: name, status: 'failed', duration_ms: 0, message: PROMPT_UNSUPPORTED }),
  };
}

/** One line per handler that did not succeed; empty when everything went well. */
function problems(event, command, outcomes) {
  return outcomes
    .filter((o) => o.status !== 'succeeded')
    .map((o) => `Ensemble lifecycle hook "${o.handler}" ${o.status} at ${event} of ${command}${o.message ? `: ${o.message}` : ''}`);
}

/** What the user is told when hooks did not run. Undefined when nothing was expected to. */
function refusalNote(reason, command) {
  if (reason === 'invalid-config') {
    return `Ensemble lifecycle hooks did not run for ${command}: ${HOOKS_FILE_RELATIVE} is invalid. Run \`${TRUST_COMMAND}\` in a terminal to see the errors.`;
  }
  if (reason === 'user-untrusted') {
    return `Ensemble lifecycle hooks in ${HOOKS_FILE_RELATIVE} did not run for ${command}: you have not trusted them, or a file they name has changed since you did. Review them and run \`${TRUST_COMMAND}\` in a terminal in this project.`;
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// State files
// ---------------------------------------------------------------------------

/** Sunstone's in-flight file: `<root>/.ensemble/lifecycle-state/<safe>.json`. */
function stateFile(projectRoot, sessionId) {
  const safe = String(sessionId).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 128) || 'session';
  return path.join(projectRoot, '.ensemble', 'lifecycle-state', `${safe}.json`);
}

/** The pending-end marker: `<root>/.trd-state/_lifecycle-pending/<session>.json`. */
function pendingEndFile(projectRoot, sessionId) {
  if (!validSession(sessionId)) throw new Error('invalid session id');
  return path.join(projectRoot, '.trd-state', '_lifecycle-pending', `${sessionId}.json`);
}

function readRun(file) {
  try {
    const run = JSON.parse(fs.readFileSync(file, 'utf8'));
    return isRecord(run) && typeof run.run_id === 'string' && typeof run.command === 'string' ? run : undefined;
  } catch {
    return undefined;
  }
}

function readMarker(file) {
  try {
    const m = JSON.parse(fs.readFileSync(file, 'utf8'));
    const ok =
      isRecord(m) &&
      (m.outcome === 'succeeded' || m.outcome === 'failed') &&
      typeof m.ended_at === 'number' &&
      (m.reason === undefined || typeof m.reason === 'string');
    return ok ? m : undefined;
  } catch {
    return undefined;
  }
}

function removeFile(file) {
  try {
    fs.rmSync(file, { force: true });
  } catch {
    // already gone
  }
}

// ---------------------------------------------------------------------------
// Delivery
// ---------------------------------------------------------------------------

/**
 * Sunstone's endRun, taking the run object: re-check the gate (inactive gives []), build
 * `command.end`, dispatch the end handlers under the deadline and return the problem lines.
 */
async function deliverEnd(projectRoot, run, outcome, reason, opts = {}) {
  try {
    const clock = opts.now || Date.now;
    const decision = evaluateHooksGate({ projectRoot, command: run.command, homeDir: opts.homeDir });
    if (!decision.active) return [];
    const endedAt = typeof opts.endedAt === 'number' ? opts.endedAt : clock();
    const event = buildEndEvent({
      run_id: run.run_id,
      command: run.command,
      arguments: run.arguments,
      cwd: run.cwd,
      session_id: run.session_id,
      timestamp: new Date(endedAt).toISOString(),
      outcome,
      duration_ms: Math.max(0, endedAt - run.started_at),
      ...(reason === undefined || reason === '' ? {} : { reason }),
    });
    const result = await dispatchHandlers({
      config: decision.config,
      command: run.command,
      event: 'end',
      eventJson: serializeEvent(event),
      runners: defaultRunners(projectRoot),
      deadline: deadlineOf(opts.deadline, clock),
      now: clock,
    });
    return problems('end', run.command, result.outcomes);
  } catch {
    return [];
  }
}

/**
 * Deliver `command.start` for a run the run log opened. First ends whatever is still open for
 * the session: a recorded COMPLETE or STUCK outcome if one is waiting, else `cancelled`.
 * Returns {messages, block?}; on a block no in-flight file is written and the failed end has
 * already been delivered.
 */
async function lifecycleStart({ root, sessionId, runId, command, args, cwd, deadline, now, homeDir }) {
  try {
    const clock = now || Date.now;
    if (!validSession(sessionId) || !root || !sunstoneEnabled(root)) return { messages: [] };
    const projectRoot = path.resolve(root);
    const limit = deadlineOf(deadline, clock);
    const full = `ensemble:${bareCommand(command)}`;
    const messages = [];

    if (fs.existsSync(pendingEndFile(projectRoot, sessionId))) {
      messages.push(...(await deliverPendingEnd({ root: projectRoot, sessionId, deadline: limit, homeDir })));
    }
    // A delivered marker has removed the in-flight file; one left behind (a corrupt marker
    // keeps it) is ended here as cancelled rather than overwritten by this start.
    const file = stateFile(projectRoot, sessionId);
    const previous = readRun(file);
    if (previous) {
      removeFile(file);
      messages.push(
        ...(await deliverEnd(
          projectRoot,
          previous,
          'cancelled',
          `No completion signal was received before the next command (${full}) began.`,
          { deadline: limit, now: clock, homeDir }
        ))
      );
    }

    const decision = evaluateHooksGate({ projectRoot, command: full, homeDir });
    if (!decision.active) {
      const note = refusalNote(decision.reason, full);
      if (note) messages.push(note);
      return { messages };
    }

    const run = {
      run_id: runId,
      command: full,
      arguments: redactText(args || ''),
      cwd: typeof cwd === 'string' && cwd ? cwd : projectRoot,
      session_id: sessionId,
      started_at: clock(),
    };
    const result = await dispatchHandlers({
      config: decision.config,
      command: full,
      event: 'start',
      eventJson: serializeEvent(buildStartEvent({ ...run, timestamp: new Date(run.started_at).toISOString() })),
      runners: defaultRunners(projectRoot),
      deadline: limit,
      now: clock,
    });
    messages.push(...problems('start', full, result.outcomes));

    if (result.blocked) {
      const by = result.blockedBy || 'a start handler';
      messages.push(
        ...(await deliverEnd(projectRoot, run, 'failed', `Blocked by start handler "${by}".`, {
          deadline: limit,
          now: clock,
          homeDir,
        }))
      );
      return { messages: [], block: { handler: by, reason: `Ensemble lifecycle hook "${by}" blocked ${full}.\n${messages.join('\n')}` } };
    }

    const dir = ensureLifecycleStateDir(projectRoot);
    if (dir.written) {
      writeText(projectRoot, path.relative(projectRoot, stateFile(projectRoot, sessionId)), JSON.stringify(run));
    }
    return { messages };
  } catch {
    return { messages: [] };
  }
}

/**
 * Remember that a run ended COMPLETE (`succeeded`) or STUCK (`failed`), to be delivered at
 * Stop. Writes only when the session has an in-flight file; runs no handler. True when written.
 */
function recordPendingEnd({ root, sessionId, outcome, reason, now }) {
  try {
    if (!validSession(sessionId) || !root) return false;
    if (outcome !== 'succeeded' && outcome !== 'failed') return false;
    const projectRoot = path.resolve(root);
    if (!readRun(stateFile(projectRoot, sessionId))) return false;
    const marker = { outcome };
    const text = typeof reason === 'string' ? redactText(reason) : '';
    if (text) marker.reason = text;
    marker.ended_at = (now || Date.now)();
    const file = pendingEndFile(projectRoot, sessionId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = path.join(path.dirname(file), `.${sessionId}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
    try {
      fs.writeFileSync(tmp, JSON.stringify(marker), { flag: 'wx' });
      fs.renameSync(tmp, file);
    } catch (e) {
      removeFile(tmp);
      throw e;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Deliver a recorded COMPLETE or STUCK end, stamped with the time the command ended. Removes
 * the marker and the in-flight file before any handler runs (one end per start).
 */
async function deliverPendingEnd({ root, sessionId, deadline, now, homeDir }) {
  try {
    if (!validSession(sessionId) || !root) return [];
    const projectRoot = path.resolve(root);
    const markerFile = pendingEndFile(projectRoot, sessionId);
    if (!fs.existsSync(markerFile)) return [];
    const marker = readMarker(markerFile);
    const file = stateFile(projectRoot, sessionId);
    const run = readRun(file);
    removeFile(markerFile);
    if (!marker) return [];
    removeFile(file);
    if (!run) return [];
    return await deliverEnd(projectRoot, run, marker.outcome, marker.reason, {
      endedAt: marker.ended_at,
      deadline,
      now,
      homeDir,
    });
  } catch {
    return [];
  }
}

/** End the session's in-flight run now (for example `cancelled`); removes the file first. */
async function lifecycleEnd({ root, sessionId, outcome, reason, deadline, now, homeDir }) {
  try {
    if (!validSession(sessionId) || !root) return [];
    const clock = now || Date.now;
    const projectRoot = path.resolve(root);
    const file = stateFile(projectRoot, sessionId);
    const run = readRun(file);
    if (!run) return [];
    removeFile(file); // one end per start, even if a handler below is slow
    return await deliverEnd(projectRoot, run, outcome, reason, { endedAt: clock(), deadline, now: clock, homeDir });
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Trust command
// ---------------------------------------------------------------------------

/**
 * `trust [projectRoot]`: show what the hooks would run and record trust after a terminal
 * confirmation. Returns the exit code. Nothing is written with the setting off, without a
 * terminal, or unless the answer is `yes`.
 */
async function trustCommand(projectRoot, io = {}) {
  const out = io.out || ((s) => console.log(s));
  const err = io.err || ((s) => console.error(s));
  const root = path.resolve(projectRoot);
  const loaded = loadHooksConfig(root);
  if (loaded.status === 'absent') {
    err(`${HOOKS_FILE_RELATIVE} does not exist in ${root}; nothing to trust.`);
    return 1;
  }
  if (loaded.status === 'invalid') {
    err(
      [`${HOOKS_FILE_RELATIVE} is invalid:`, ...loaded.errors.map((e) => `  - ${e.path ? `${e.path}: ` : ''}${e.message}`)].join('\n')
    );
    return 1;
  }
  if (!io.isTTY) {
    err('Trust needs an interactive terminal to confirm; nothing was recorded.');
    return 1;
  }
  if (!sunstoneEnabled(root)) {
    err('ensemble.sunstoneMetrics is not true in .claude/settings.json, so lifecycle hooks are off; nothing was recorded.');
    return 1;
  }
  const digest = computeHooksDigest(root, loaded.config);
  out(["Trust this project's lifecycle hooks?", ...describeHooksForTrust(loaded.config)].join('\n'));
  const ask =
    io.ask ||
    ((question) =>
      new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
        rl.question(question, (answer) => {
          rl.close();
          resolve(answer);
        });
      }));
  const answer = String(await ask('Type yes to trust: '));
  if (answer.trim().toLowerCase() !== 'yes') {
    out('Nothing was trusted.');
    return 1;
  }
  try {
    recordTrust(root, digest, { homeDir: io.homeDir });
  } catch (e) {
    err(`Could not record trust: ${e && e.message}`);
    return 1;
  }
  out(`Trusted. The hooks run until ${HOOKS_FILE_RELATIVE} or a file it names changes.`);
  return 0;
}

module.exports = {
  HOOKS_FILE_RELATIVE,
  TRUST_COMMAND,
  HANDLER_BUDGET_MS,
  PROMPT_UNSUPPORTED,
  SHELL_ENV_ALLOWLIST,
  SHELL_OUTPUT_BOUND_BYTES,
  loadHooksConfig,
  validateHooksConfig,
  computeHooksDigest,
  isTrusted,
  recordTrust,
  describeHooksForTrust,
  evaluateHooksGate,
  buildStartEvent,
  buildEndEvent,
  serializeEvent,
  runShellHandler,
  dispatchHandlers,
  stateFile,
  pendingEndFile,
  deliverEnd,
  lifecycleStart,
  recordPendingEnd,
  deliverPendingEnd,
  lifecycleEnd,
  trustCommand,
};

if (require.main === module) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd !== 'trust') {
    process.stderr.write('usage: sunstone-lifecycle.js trust [root]\n');
    process.exit(2);
  }
  trustCommand(path.resolve(rest[0] || process.cwd()), { isTTY: process.stdin.isTTY === true }).then(
    (code) => {
      process.exitCode = code;
    },
    (e) => {
      process.stderr.write(`sunstone-lifecycle: ${e && e.message}\n`);
      process.exitCode = 1;
    }
  );
}
