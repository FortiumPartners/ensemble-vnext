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
 * modified here (the shipped-skill list is packages/skills/framework-skills.txt, evaluated means an eval spec under
 * test/evals/specs names the skill):
 *   evals/lib/coverage.js   (parseExemptions, loadExemptions, cleanReason, computeCoverage, formatCoverage)
 */
'use strict';

/**
 * Skill coverage: every skill listed in packages/skills/framework-skills.txt appears exactly once as `evaluated`, `exempt`
 * or `missing`; only `missing` counts against coverage.
 *   evaluated  an eval spec under test/evals/specs (loads and validates) names it: its `sunstone.skill`, else its `name`.
 *   exempt     `evals/exemptions.json` maps the skill to a non-empty reason. A blank reason is `missing`.
 *   missing    neither.
 * Errors (the report must not be trusted until fixed): an unreadable or malformed exemptions file, a duplicate key, an
 * exemption for a skill that is not listed (stale) or that already has an eval, an invalid skill name.
 */

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { isValidSpec } = require('../schema');
const { frameworkSkillRoles } = require('../../../../packages/core/lib/fix-audit');

const SKILL_NAME = /^[A-Za-z0-9._-]+$/;
const isSkillName = (v) => typeof v === 'string' && SKILL_NAME.test(v) && v !== '.' && v !== '..';
const REPO_ROOT = path.resolve(__dirname, '..', '..', '..', '..');

class CoverageError extends Error {
  constructor(message) { super(message); this.name = 'CoverageError'; }
}

/** The skill an eval spec evaluates (D17's one rule): `sunstone.skill` when set, else the spec `name`. */
function specSkill(spec) {
  const own = spec && spec.sunstone && typeof spec.sunstone === 'object' ? spec.sunstone.skill : undefined;
  return typeof own === 'string' && own !== '' ? own : (spec && spec.name);
}

/**
 * Parse the exemptions file text: a flat JSON object `{ "<skill>": "<reason>" }`. JSON.parse keeps the last of two equal
 * keys, so the top-level keys are scanned separately and a repeat is reported. Returns `{ map, duplicates }`.
 */
function parseExemptions(text, name = 'exemptions.json') {
  let doc;
  try { doc = JSON.parse(text); } catch (e) { throw new CoverageError(`${name}: not valid JSON (${e.message})`); }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new CoverageError(`${name}: must be a JSON object mapping skill name to reason`);
  // Key scan (the text is already known to be valid JSON, so the structure is well formed).
  const keys = [];
  let depth = 0;
  let expectKey = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      if (depth === 1 && expectKey) keys.push(JSON.parse(text.slice(i, j + 1)));
      expectKey = false;
      i = j;
    } else if (c === '{' || c === '[') { depth++; expectKey = c === '{' && depth === 1; } else if (c === '}' || c === ']') depth--;
    else if (c === ',' && depth === 1) expectKey = true;
  }
  const seen = new Set();
  const duplicates = [...new Set(keys.filter((k) => (seen.has(k) ? true : (seen.add(k), false))))];
  return { map: doc, duplicates };
}

/** The exemptions file at `file`; a missing file is an empty map, an unreadable or malformed one throws. */
function loadExemptions(file) {
  try { fs.lstatSync(file); } catch (e) { if (e.code === 'ENOENT') return { map: {}, duplicates: [] }; }
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch (e) { throw new CoverageError(`${path.basename(file)}: cannot read (${e.code || e.message})`); }
  return parseExemptions(text, path.basename(file));
}

/** Every `*.yaml` under `dir`, in path order. */
function specFiles(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((x, y) => (x.name < y.name ? -1 : 1))) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...specFiles(p));
    else if (e.isFile() && /\.ya?ml$/.test(e.name)) out.push(p);
  }
  return out;
}

/** The specs under `specsDir` that load and validate: `[{ file, name, skill }]`. One that does not parse or validate evaluates nothing. */
function loadSpecs(specsDir) {
  const specs = [];
  for (const file of specFiles(specsDir)) {
    let spec;
    try { spec = yaml.load(fs.readFileSync(file, 'utf8')); } catch (e) { continue; }
    if (!spec || typeof spec !== 'object' || !isValidSpec(spec)) continue;
    specs.push({ file, name: spec.name, skill: specSkill(spec) });
  }
  return specs;
}

/** The skills listed in `<repoRoot>/packages/skills/framework-skills.txt` (or its .claude/skills copy): `{ skills: [names], errors }`. */
function listedSkills(repoRoot) {
  const roles = frameworkSkillRoles(repoRoot);
  if (!roles) throw new CoverageError('framework-skills.txt not found: nothing to cover');
  const errors = [];
  const skills = [];
  for (const name of Object.keys(roles)) {
    if (!isSkillName(name)) { errors.push(`framework-skills.txt: invalid skill name "${name.slice(0, 60)}" (letters, digits, ".", "_" and "-" only)`); continue; }
    skills.push(name);
  }
  return { skills, errors };
}

/** An exemption reason as printed: ANSI escape sequences and every other control character removed (line breaks and tabs become a space). */
function cleanReason(text) {
  return String(text)
    .replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)?/g, '')
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/[\r\n\t]/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .trim();
}

/**
 * Coverage of the skills listed under `repoRoot`. Options: repoRoot, specsDir (default `<repoRoot>/test/evals/specs`),
 * exemptionsFile (default `<repoRoot>/evals/exemptions.json`).
 * Returns { rows: [{ skill, packages, status, reason?, evalId?, runtimes?, note? }], errors, counts }.
 */
function computeCoverage({ repoRoot = REPO_ROOT, specsDir, exemptionsFile } = {}) {
  const { skills, errors: skillErrors } = listedSkills(repoRoot);
  const errors = [...skillErrors];
  const specs = loadSpecs(specsDir || path.join(repoRoot, 'test', 'evals', 'specs'));
  const specsBySkill = new Map();
  for (const s of specs) specsBySkill.set(s.skill, [...(specsBySkill.get(s.skill) || []), s]);
  const { map: exemptions, duplicates } = loadExemptions(exemptionsFile || path.join(repoRoot, 'evals', 'exemptions.json'));
  const listed = new Set(skills);

  for (const d of duplicates) errors.push(`exemptions.json: duplicate exemption for "${d}"`);
  for (const [name, reason] of Object.entries(exemptions)) {
    if (!isSkillName(name)) errors.push(`exemptions.json: invalid skill name "${name.slice(0, 60)}"`);
    else if (!listed.has(name)) errors.push(`exemptions.json: stale exemption "${name}": not a listed skill`);
    else if (specsBySkill.has(name)) errors.push(`exemptions.json: stale exemption "${name}": the skill has an eval, so it cannot also be exempt`);
    if (reason !== null && typeof reason !== 'string') errors.push(`exemptions.json: the reason for "${name}" must be a string`);
  }

  const rows = [...skills].sort().map((skill) => {
    const packages = ['skills'];
    const evs = specsBySkill.get(skill);
    if (evs) return { skill, packages, status: 'evaluated', evalId: evs.map((e) => e.name).join(', '), runtimes: ['claude'] };
    const reason = Object.prototype.hasOwnProperty.call(exemptions, skill) ? exemptions[skill] : undefined;
    if (typeof reason === 'string' && cleanReason(reason) !== '') return { skill, packages, status: 'exempt', reason: cleanReason(reason) };
    const note = Object.prototype.hasOwnProperty.call(exemptions, skill) ? 'exempt but no reason is given' : 'no eval and no exemption';
    return { skill, packages, status: 'missing', note };
  });
  const counts = { evaluated: 0, exempt: 0, missing: 0, total: rows.length };
  for (const r of rows) counts[r.status]++;
  return { rows, errors, counts };
}

/** Plain-text report. `missing` is also called out as uncovered; the counts line says how many count against coverage. */
function formatCoverage(c) {
  const out = [];
  for (const status of ['evaluated', 'exempt', 'missing']) {
    const rows = c.rows.filter((r) => r.status === status);
    out.push(`${status.toUpperCase()}${status === 'missing' ? ' (uncovered)' : ''}: ${rows.length}`);
    for (const r of rows) {
      const detail = status === 'evaluated' ? `eval ${r.evalId} [${r.runtimes.join(', ')}]` : status === 'exempt' ? `reason: ${r.reason}` : r.note;
      out.push(`  ${r.skill} (${r.packages.join(', ')}): ${detail}`);
      if (r.rejection) out.push(`    REJECTED eval (the exemption does not hide it): ${r.rejection}`);
    }
  }
  out.push(`total ${c.counts.total}: ${c.counts.evaluated} evaluated, ${c.counts.exempt} exempt, ${c.counts.missing} missing`);
  for (const e of c.errors) out.push(`ERROR ${e}`);
  return out.join('\n');
}

module.exports = { cleanReason, computeCoverage, formatCoverage, listedSkills, loadExemptions, loadSpecs, parseExemptions, specSkill, isSkillName, CoverageError };
