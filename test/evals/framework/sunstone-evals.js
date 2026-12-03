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
 * modified here (one CLI with four verbs; write-log and coverage-tree are ours):
 *   evals/compare.js    (the `compare` verb: argument parsing, output, --json object, exit codes)
 *   evals/coverage.js   (the `coverage` verb: output and exit codes, plus --out)
 */
'use strict';

/**
 * Sunstone-form eval files, as a command line.
 *   write-log <run output dir>
 *       rebuild the suite log from a finished run directory (after judge.js has scored it): a new stamped file
 *       under evals/results/. Baselines are not touched (a judge never changes an outcome).
 *   compare [--results FILE] [--baselines DIR] [--skill NAME] [--json]
 *       the regression check: a suite log against the committed baselines. Read-only. Exit 0, 1, 2 or 4 (2 > 1 > 4).
 *   coverage [--json] [--strict] [--out FILE]
 *       every skill in packages/skills/framework-skills.txt as evaluated, exempt or missing. Exit 0, 1 (--strict and a
 *       missing skill) or 2.
 *   coverage-tree [--dir DIR]
 *       write the generated copy of the skill layout and the eval.json files that let Sunstone's own computeCoverage read our
 *       coverage (default DIR evals/sunstone-tree; evals/skills/<skill> for each evaluated skill). Writes only with
 *       ensemble.sunstoneMetrics on; never overwrites or deletes a file it did not generate. Exit 0 or 2.
 * Roots: EVALS_REPO_ROOT, EVALS_RESULTS_DIR, EVALS_BASELINES_DIR (Sunstone's names).
 */

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { sunstoneEnabled } = require('../../../packages/core/lib/sunstone-mode');
const results = require('./sunstone/results');
const cmp = require('./sunstone/compare');
const coverage = require('./sunstone/coverage');
const limitsLib = require('./sunstone/limits');
const suite = require('./sunstone/suite');
const coverageTree = require('./sunstone/coverage-tree');

const OFF = 'sunstoneMetrics is off';
const USAGE = 'usage: sunstone-evals.js <write-log|compare|coverage|coverage-tree> ...';

function parseFlags(argv, spec) {
  const o = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (spec.bool.includes(a)) o[a.slice(2)] = true;
    else if (spec.value.includes(a)) {
      const v = argv[++i];
      if (!v || v.startsWith('--')) throw new Error(`${a} needs a value`);
      o[a.slice(2)] = v;
    } else if (a.startsWith('--')) throw new Error(`unknown argument: ${a}`);
    else rest.push(a);
  }
  return { o, rest };
}

/** write-log: returns the exit code. */
function writeLog(argv, env, io) {
  let parsed;
  try { parsed = parseFlags(argv, { bool: [], value: [] }); } catch (e) { io.err(e.message); return 2; }
  if (parsed.rest.length !== 1) { io.err('usage: sunstone-evals.js write-log <run output dir>'); return 2; }
  let paths;
  try { paths = suite.sunstonePaths(env); } catch (e) { io.err(e.message); return 2; }
  if (!sunstoneEnabled(paths.root)) { io.out(`${OFF}: nothing written`); return 0; }
  const runDir = path.resolve(parsed.rest[0]);
  let sessions;
  try { sessions = JSON.parse(fs.readFileSync(path.join(runDir, 'sessions.json'), 'utf8')); } catch (e) {
    io.err(`${path.join(runDir, 'sessions.json')}: cannot read (${e.code || e.message})`);
    return 2;
  }
  if (!sessions || !sessions.sunstone || typeof sessions.sunstone.spec_path !== 'string') {
    io.err('sessions.json has no "sunstone" object: the run was made with ensemble.sunstoneMetrics off, so there is nothing to rebuild a Sunstone log from');
    return 2;
  }
  try {
    const specPath = sessions.sunstone.spec_path;
    const spec = yaml.load(fs.readFileSync(specPath, 'utf8'));
    // run-eval.js's validateSpec gives a variant with only a `name` that name as its id, and sessions.json records it so;
    // do the same here or such a variant maps to no runs.
    if (spec && Array.isArray(spec.variants)) for (const v of spec.variants) if (v && !v.id && v.name) v.id = v.name;
    const limits = limitsLib.loadLimits(paths.limitsFile);
    const secrets = results.secretValues(env, ['ANTHROPIC_API_KEY']);
    suite.produce({ spec, specPath, sessions, runDir, paths, limits, secrets, baselines: false, say: io.out, warn: io.err });
    return 0;
  } catch (e) {
    io.err(results.stripControl(e.message));
    return 2;
  }
}

/** compare: Sunstone's root compare.js main, over our paths. */
function compare(argv, env, io) {
  let paths;
  try { paths = suite.sunstonePaths(env); } catch (e) { io.err(e.message); return 2; }
  let opts;
  try { opts = parseFlags(argv, { bool: ['--json'], value: ['--results', '--baselines', '--skill'] }).o; } catch (e) { io.err(results.stripControl(e.message)); return 2; }
  let doc;
  let file;
  try {
    file = opts.results ? path.resolve(opts.results) : cmp.latestLog(paths.resultsDir);
    doc = cmp.loadLog(file);
  } catch (e) {
    if (!(e instanceof cmp.CompareError || e instanceof results.ResultError)) throw e;
    io.err(results.stripControl(e.message));
    return 2;
  }
  const result = cmp.compareLog(doc, { baselinesDir: opts.baselines ? path.resolve(opts.baselines) : paths.baselinesDir, skill: opts.skill || null });
  const code = cmp.exitCode(result);
  io.out(opts.json ? JSON.stringify({ log: path.basename(file), ...result, exit: code }, null, 2) : `comparing ${path.basename(file)} with the committed baselines\n${cmp.formatComparison(result)}`);
  if (code === 1) io.err(results.stripControl(`${result.entries.filter((e) => e.status === 'regression').length} regression(s): ${result.entries.filter((e) => e.status === 'regression').map((e) => `${e.skill}/${e.evalId}`).join(', ')}`));
  if (code === 4 && !result.entries.length) io.err('nothing was compared: the log has no skill eval (or --skill matched none)');
  return code;
}

/** coverage: Sunstone's root coverage.js main, over framework-skills.txt. */
function coverageVerb(argv, env, io) {
  let paths;
  try { paths = suite.sunstonePaths(env); } catch (e) { io.err(e.message); return 2; }
  let opts;
  try { opts = parseFlags(argv, { bool: ['--json', '--strict'], value: ['--out'] }).o; } catch (e) { io.err(e.message); return 2; }
  let cov;
  try { cov = coverage.computeCoverage({ repoRoot: paths.root, exemptionsFile: paths.exemptionsFile }); } catch (e) { io.err(results.stripControl(e.message)); return 2; }
  io.out(opts.json ? JSON.stringify(cov, null, 2) : results.stripControl(coverage.formatCoverage(cov)));
  if (opts.out) {
    try { fs.writeFileSync(path.resolve(opts.out), JSON.stringify(cov, null, 2)); } catch (e) { io.err(`cannot write ${opts.out}: ${e.code || e.message}`); return 2; }
  }
  if (cov.errors.length) return 2;
  return opts.strict && cov.counts.missing > 0 ? 1 : 0;
}

/** coverage-tree: the folders Sunstone's computeCoverage reads, generated from ours. Returns the exit code. */
function coverageTreeVerb(argv, env, io) {
  let opts;
  try { opts = parseFlags(argv, { bool: [], value: ['--dir'] }); } catch (e) { io.err(results.stripControl(e.message)); return 2; }
  if (opts.rest.length) { io.err('usage: sunstone-evals.js coverage-tree [--dir DIR]'); return 2; }
  let paths;
  try { paths = suite.sunstonePaths(env); } catch (e) { io.err(e.message); return 2; }
  if (!sunstoneEnabled(paths.root)) { io.out(`${OFF}: nothing written`); return 0; }
  try {
    const r = coverageTree.generate({ root: paths.root, dir: opts.o.dir, exemptionsFile: paths.exemptionsFile });
    io.out(`wrote ${r.dir}: ${r.skills} skill(s); ${r.evaluated.length} evaluated eval.json folder(s) under evals/skills${r.evaluated.length ? `: ${r.evaluated.join(', ')}` : ''}`);
    for (const p of r.removed) io.out(`removed generated folder ${p}`);
    for (const n of r.notes) io.out(results.stripControl(n));
    return 0;
  } catch (e) {
    io.err(results.stripControl(e.message));
    return 2;
  }
}

const VERBS = { 'write-log': writeLog, compare, coverage: coverageVerb, 'coverage-tree': coverageTreeVerb };

/** Run a verb; returns the exit code. `io` = { out(line), err(line) } (default: the console). */
function main(argv = process.argv.slice(2), env = process.env, io = { out: (t) => console.log(t), err: (t) => console.error(t) }) {
  const [verb, ...rest] = argv;
  if (!Object.prototype.hasOwnProperty.call(VERBS, verb || '')) { io.err(USAGE); return 2; }
  try { return VERBS[verb](rest, env, io); } catch (e) { io.err(results.stripControl(e.message)); return 2; }
}

if (require.main === module) process.exitCode = main();

module.exports = { main, writeLog, compare, coverageVerb, coverageTreeVerb, VERBS };
