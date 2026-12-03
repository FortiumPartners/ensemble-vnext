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
 * This file is ported from this Sunstone file at commit c9a147fe, and it was modified
 * here (readInventory reads this repository's layout; the program name is usage-stats):
 *   packages/telemetry/bin/ensemble-stats.js
 */
'use strict';

/**
 * usage-stats: summarise local usage telemetry.
 *
 * Usage: usage-stats [--dir <project>] [--inventory [--repo <root>]] [--json]
 */

const fs = require('fs');
const path = require('path');

const KINDS = ['command', 'skill', 'agent'];

function parseArgs(argv) {
  const opts = { dir: process.cwd(), inventory: false, json: false, repo: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--json') opts.json = true;
    else if (a === '--inventory') opts.inventory = true;
    else if (a === '--dir') opts.dir = argv[++i];
    else if (a === '--repo') opts.repo = argv[++i];
    else if (a === '-h' || a === '--help') opts.help = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

// "ensemble:foo" and "ensemble-development:foo" both count as "foo".
function normalize(name) {
  const i = name.lastIndexOf(':');
  return i === -1 ? name : name.slice(i + 1);
}

function readUsage(dir) {
  const file = path.join(dir, '.ensemble', 'telemetry', 'usage.jsonl');
  const counts = { command: new Map(), skill: new Map(), agent: new Map() };
  if (!fs.existsSync(file)) return counts;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    if (!rec || !counts[rec.kind] || typeof rec.name !== 'string') continue;
    const n = normalize(rec.name);
    counts[rec.kind].set(n, (counts[rec.kind].get(n) || 0) + 1);
  }
  return counts;
}

function ranking(map) {
  return [...map.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

// Frontmatter `name:` of a markdown file, else the file's basename without .md.
function mdName(file) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8'));
  const m = fm && /^name:\s*["']?([^"'\n]+?)["']?\s*$/m.exec(fm[1]);
  return m ? m[1].trim() : path.basename(file, '.md');
}

function mdNames(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => normalize(mdName(path.join(dir, f))));
}

// This repository's layout: commands in packages/core/commands, agents in
// packages/full/agents-lib, skills named once in packages/skills/framework-skills.txt.
function readInventory(repo) {
  const pkgRoot = path.join(repo, 'packages');
  if (!fs.existsSync(pkgRoot)) throw new Error(`No packages/ directory under ${repo}`);
  const inv = {
    command: new Set(mdNames(path.join(pkgRoot, 'core', 'commands'))),
    agent: new Set(mdNames(path.join(pkgRoot, 'full', 'agents-lib'))),
    skill: new Set(),
  };
  const list = path.join(pkgRoot, 'skills', 'framework-skills.txt');
  if (fs.existsSync(list)) {
    for (const line of fs.readFileSync(list, 'utf8').split('\n')) {
      const t = line.trim();
      if (t && !t.startsWith('#')) inv.skill.add(normalize(t.split(/\s+/)[0]));
    }
  }
  return inv;
}

function build(opts) {
  const usage = readUsage(opts.dir);
  const result = { usage: {}, zeroUse: null };
  for (const k of KINDS) result.usage[k] = ranking(usage[k]);
  if (opts.inventory) {
    const inv = readInventory(opts.repo || opts.dir);
    result.zeroUse = {};
    for (const k of KINDS) result.zeroUse[k] = [...inv[k]].filter((n) => !usage[k].has(n)).sort();
  }
  return result;
}

function render(result) {
  const lines = [];
  for (const k of KINDS) {
    lines.push(`${k}s (by use):`);
    if (!result.usage[k].length) lines.push('  (none)');
    for (const { name, count } of result.usage[k]) lines.push(`  ${String(count).padStart(5)}  ${name}`);
  }
  if (result.zeroUse) {
    for (const k of KINDS) {
      lines.push(`zero-use ${k}s (${result.zeroUse[k].length}):`);
      for (const n of result.zeroUse[k]) lines.push(`  ${n}`);
    }
  }
  return lines.join('\n') + '\n';
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write('Usage: usage-stats [--dir <project>] [--inventory [--repo <root>]] [--json]\n');
    return;
  }
  const result = build(opts);
  process.stdout.write(opts.json ? JSON.stringify(result, null, 2) + '\n' : render(result));
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    process.stderr.write(`usage-stats: ${err.message}\n`);
    process.exit(1);
  }
}

module.exports = { build, readUsage, readInventory, normalize };
