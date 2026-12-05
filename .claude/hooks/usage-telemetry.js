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
 * This file reproduces behaviour of this Sunstone file at commit c9a147fe, and it was
 * modified here (adapted to the ensemble.sunstoneMetrics switch, the shared append helper
 * and a router-supplied command line):
 *   packages/telemetry/hooks/record.js   (NAME_RE, extract, session slice, line shape)
 */
'use strict';

/**
 * usage-telemetry.js - appends ONE line {ts, session_id, kind, name} to
 * <root>/.ensemble/telemetry/usage.jsonl, in Sunstone's form. It also creates the folder's
 * .gitignore ("*") when absent, so the log is never offered to git.
 *
 * Registered on PostToolUse (Skill|Task|Agent). It also accepts a UserPromptSubmit payload
 * ({hook_event_name, session_id, cwd, prompt}) that router.py pipes in for framework commands.
 *
 * Recording is on when ensemble.sunstoneMetrics is true, OR ENSEMBLE_TELEMETRY === '1', OR
 * <root>/.ensemble/telemetry/enabled exists. Records only the component name, never prompt
 * text or tool input. Prints nothing and always exits 0.
 */

const fs = require('fs');
const path = require('path');

const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/;

function cleanName(value) {
  return typeof value === 'string' && NAME_RE.test(value) ? value : null;
}

function extract(payload) {
  const event = payload.hook_event_name;
  if (event === 'UserPromptSubmit') {
    const prompt = typeof payload.prompt === 'string' ? payload.prompt : '';
    const m = /^\s*\/([^\s]+)/.exec(prompt);
    const name = m && cleanName(m[1]);
    return name ? { kind: 'command', name } : null;
  }
  if (event === 'PostToolUse') {
    const input = payload.tool_input && typeof payload.tool_input === 'object' ? payload.tool_input : {};
    if (payload.tool_name === 'Skill') {
      const name = cleanName(input.skill) || cleanName(input.name);
      return name ? { kind: 'skill', name } : null;
    }
    if (payload.tool_name === 'Task' || payload.tool_name === 'Agent') {
      const name = cleanName(input.subagent_type);
      return name ? { kind: 'agent', name } : null;
    }
  }
  return null;
}

function main(raw) {
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    return;
  }
  if (!payload || typeof payload !== 'object') return;

  // Required inside the try so a missing lib in a vendored project still exits 0.
  const { sunstoneEnabled, resolveHookProjectRoot, appendLine, writeOnce } = require('../lib/sunstone-mode');
  const root = resolveHookProjectRoot({ env: process.env, payload, cwd: process.cwd() });
  const enabled =
    sunstoneEnabled(root) ||
    process.env.ENSEMBLE_TELEMETRY === '1' ||
    fs.existsSync(path.join(root, '.ensemble', 'telemetry', 'enabled'));
  if (!enabled) return;

  const rec = extract(payload);
  if (!rec) return;

  const sid = typeof payload.session_id === 'string' ? payload.session_id.slice(0, 100) : '';
  const line = JSON.stringify({ ts: new Date().toISOString(), session_id: sid, kind: rec.kind, name: rec.name });
  // The combined decision is made above; appendLine's default would read only the setting.
  appendLine(root, path.join('.ensemble', 'telemetry', 'usage.jsonl'), line, { allow: true });
  // After the append, so the line is recorded even if this fails (the caller's catch absorbs it).
  // Create-only: an existing ignore file is never touched. 0644, not writeOnce's 0600 default, so
  // another OS user working in the same checkout can still read it.
  writeOnce(root, path.join('.ensemble', 'telemetry', '.gitignore'), '*\n', { allow: true, mode: 0o644 });
}

if (require.main === module) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      main(raw);
    } catch {
      // never block the session
    }
    process.exit(0);
  });
  process.stdin.on('error', () => process.exit(0));
}

module.exports = { extract, main };
