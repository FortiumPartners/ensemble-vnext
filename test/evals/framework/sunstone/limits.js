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
 * modified here (the process-launching half of exec.js is not ported; the limits file defaults to the repository-root evals/limits.json):
 *   evals/lib/exec.js   (loadLimits, reservationFor, runSuite, the spend scheduler)
 */
'use strict';

/**
 * Spend limits and the suite scheduler that enforces the cost cap with per-run reservations under concurrency.
 * Limits (cap, timeout, per-run and judge reservations, concurrency) are read from evals/limits.json.
 */

const fs = require('fs');
const path = require('path');

const LIMITS_FILE = path.resolve(__dirname, '..', '..', '..', '..', 'evals', 'limits.json');
const FALLBACK_LIMITS = { maxUsdPerSuite: 50, timeoutSec: 900, maxTimeoutSec: 900, runReserveUsd: 5, maxRunUsd: 5, judgeReserveUsd: 0.5, concurrency: 4, repeats: 5, bar: 4 };
const EPS = 1e-9;

/** Defaults from limits.json (fallback constants when the file is absent). */
function loadLimits(file = LIMITS_FILE) {
  if (!fs.existsSync(file)) return { ...FALLBACK_LIMITS };
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { throw new Error(`limits file ${file} is not valid JSON: ${e.message}`); }
  const limits = { ...FALLBACK_LIMITS, ...parsed };
  for (const k of Object.keys(FALLBACK_LIMITS)) {
    if (typeof limits[k] !== 'number' || !(limits[k] >= 0)) throw new Error(`limits file ${file}: "${k}" must be a non-negative number`);
  }
  if (!(limits.maxUsdPerSuite > 0) || !(limits.timeoutSec > 0) || !(limits.concurrency >= 1)) {
    throw new Error(`limits file ${file}: maxUsdPerSuite, timeoutSec and concurrency must be positive`);
  }
  // Ceilings an eval may raise its own `timeoutSec` / `runUsd` to; never below the default they raise.
  if (!(limits.maxTimeoutSec >= limits.timeoutSec)) throw new Error(`limits file ${file}: "maxTimeoutSec" must be at least "timeoutSec"`);
  if (!(limits.maxRunUsd >= limits.runReserveUsd)) throw new Error(`limits file ${file}: "maxRunUsd" must be at least "runReserveUsd"`);
  for (const k of ['repeats', 'bar']) {
    if (!Number.isInteger(limits[k]) || limits[k] < 1) throw new Error(`limits file ${file}: "${k}" must be a positive integer`);
  }
  if (limits.bar > limits.repeats) throw new Error(`limits file ${file}: "bar" cannot exceed "repeats"`);
  return limits;
}

/**
 * USD reserved while a run is in flight: the per-run budget, plus the judge allowance when the eval has an
 * active judged check. `agent` runs only; runs that call no model reserve nothing. Never above the cap.
 */
function reservationFor({ model = true, judged = false }, { runReserveUsd, judgeReserveUsd, capUsd }) {
  if (!model && !judged) return 0;
  return Math.min((model ? runReserveUsd : 0) + (judged ? judgeReserveUsd : 0), capUsd);
}

/**
 * Run `items` in order, at most `concurrency` at a time. A run starts only when spend + in-flight reservations
 * + its own reservation fit under `capUsd`; the first item that does not fit stops all starts (later items are
 * not reordered around it). When nothing is in flight and the next still does not fit, the rest are unstarted.
 *
 * `reserve(item)` -> USD, `run(item)` -> Promise of a result with `costUsd`. A null/missing `costUsd` (or `costEstimated: true`) is charged
 * at the item's full reservation, so timed-out and crashed runs consume the cap.
 * Returns { done: [{ item, result }], unstarted: [item], spent, peakCommitted }.
 */
async function runSuite(items, { concurrency, capUsd, reserve, run, onSettle }) {
  const done = [];
  const queue = [...items];
  const active = new Map(); // item -> reservation
  const inflight = new Set();
  let spent = 0;
  let reserved = 0;
  let peakCommitted = 0;

  const startNext = () => {
    const item = queue[0];
    const r = Math.min(reserve(item), capUsd);
    if (spent + reserved + r > capUsd + EPS) return false;
    queue.shift();
    active.set(item, r);
    reserved += r;
    peakCommitted = Math.max(peakCommitted, spent + reserved);
    const settle = (result) => {
      active.delete(item);
      reserved -= r;
      // Unknown cost (no reported figure: timeout, crash, error) is charged at the full reservation, never $0.
      // An estimated result is never charged below what it reported.
      const reported = (result && result.costUsd) || 0;
      const unknown = !result || result.costUsd === null || result.costUsd === undefined || result.costEstimated;
      const charge = unknown && r > 0 ? Math.max(reported, r) : reported;
      if (unknown && r > 0) result = { ...result, costUsd: charge, costEstimated: true };
      spent += charge;
      done.push({ item, result });
      if (onSettle) onSettle(item, result, spent);
    };
    const p = Promise.resolve().then(() => run(item)).then(settle, (e) => settle({ error: e && e.message ? e.message : String(e), costUsd: null }));
    const tracked = p.then(() => inflight.delete(tracked));
    inflight.add(tracked);
    return true;
  };

  while (queue.length) {
    while (queue.length && active.size < concurrency && startNext()) { /* fill free slots */ }
    if (!queue.length) break;
    if (active.size === 0) break; // next item can never fit
    await Promise.race(inflight);
  }
  await Promise.all(inflight);
  return { done, unstarted: queue, spent, peakCommitted };
}

module.exports = { LIMITS_FILE, FALLBACK_LIMITS, EPS, loadLimits, reservationFor, runSuite };
