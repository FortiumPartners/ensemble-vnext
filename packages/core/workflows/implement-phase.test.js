/**
 * implement-phase.js test suite.
 *
 * implement-phase.js is not a CommonJS/ESM module -- it's a prompt-DSL body executed by the
 * platform's `Workflow` tool. See __tests__/harness.js for how it's loaded and run here.
 *
 * Run with: npx jest packages/core/workflows/__tests__/implement-phase.test.js
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { contractFiles } = require('../../../test/helpers/command-text');
const { readScript, runWorkflow, makeAgentStub, makeParallelStub, unpinnedLabels } = require('./test-harness');

const SOURCE = readScript('implement-phase.js');
const REPO = path.join(__dirname, '..', '..', '..');

function baseArgs(overrides = {}) {
  return {
    trd: 'docs/TRD/example.md',
    phase: 1,
    contractDir: '.claude/contracts',
    tasks: { waves: [['A']], records: [{ id: 'A', brief: '.trd-state/example/briefs/A.md' }] },
    gate: { verifyPrompt: 'verify', simplifyPrompt: 'simplify', reviewPrompt: 'review' },
    ...overrides,
  };
}

// A plan that makes every task succeed and every gate pass cleanly -- the common "everything
// worked" baseline other tests deviate from.
function happyPlan() {
  return (prompt, opts) => {
    if (opts.label.startsWith('task:')) return { status: 'success', filesChanged: [] };
    if (opts.label === 'gate:verify-app') return { status: 'pass' };
    if (opts.label === 'gate:code-simplifier') return { changed: false };
    if (opts.label === 'gate:review') return { findings: 0 };
    return null;
  };
}

describe('implement-phase: wave sequencing', () => {
  it('dispatches tasks within a wave in parallel and waves sequentially, later wave never starting before an earlier one finishes', async () => {
    // Track resolve order relative to when each wave's parallel() call started, using a manual
    // ordering log rather than timers -- deterministic even under CI scheduling jitter.
    const events = [];
    let releaseWaveOne;
    const waveOneGate = new Promise((resolve) => {
      releaseWaveOne = resolve;
    });

    const agent = makeAgentStub(async (prompt, opts) => {
      const label = opts.label;
      if (label === 'task:A' || label === 'task:B') {
        events.push(`start:${label}`);
        await waveOneGate; // wave 1 tasks block until explicitly released
        events.push(`end:${label}`);
        return { status: 'success', filesChanged: [] };
      }
      if (label === 'task:C') {
        // Wave 2's single task -- if this fires before wave 1 released, sequencing is broken.
        events.push('start:task:C');
        events.push('end:task:C');
        return { status: 'success', filesChanged: [] };
      }
      if (label === 'gate:verify-app') return { status: 'pass' };
      if (label === 'gate:code-simplifier') return { changed: false };
      if (label === 'gate:review') return { findings: 0 };
      return null;
    });
    const parallel = makeParallelStub();

    const runPromise = runWorkflow(SOURCE, {
      agent,
      parallel,
      args: baseArgs({
        tasks: {
          waves: [['A', 'B'], ['C']],
          records: [
            { id: 'A', brief: '.trd-state/example/briefs/A.md' },
            { id: 'B', brief: '.trd-state/example/briefs/B.md' },
            { id: 'C', brief: '.trd-state/example/briefs/C.md' },
          ],
        },
      }),
    });

    // Give wave 1's two tasks a microtask turn to both start before we release them -- proves
    // A and B dispatch concurrently (both "start" events land before either "end").
    await new Promise((r) => setImmediate(r));
    expect(events).toEqual(['start:task:A', 'start:task:B']);
    expect(events).not.toContain('start:task:C');

    releaseWaveOne();
    const { result } = await runPromise;

    expect(events).toEqual([
      'start:task:A',
      'start:task:B',
      'end:task:A',
      'end:task:B',
      'start:task:C',
      'end:task:C',
    ]);
    expect(parallel.waves.map((w) => w.size)).toEqual([2, 1]);
    expect(result.status).toBe('complete');
  });
});

describe('implement-phase: agentType passthrough', () => {
  it('forwards record.agentType to opts.agentType when present', async () => {
    const agent = makeAgentStub(happyPlan());
    await runWorkflow(SOURCE, {
      agent,
      parallel: makeParallelStub(),
      args: baseArgs({
        tasks: {
          waves: [['A']],
          records: [{ id: 'A', brief: '.trd-state/example/briefs/A.md', agentType: 'backend-implementer' }],
        },
      }),
    });

    const call = agent.calls.find((c) => c.opts.label === 'task:A');
    expect(call.opts.agentType).toBe('backend-implementer');
  });

  // Behaviour CHANGED 2026-08-28. This previously asserted that an absent agentType was
  // passed through as absent, letting the platform pick. That is not a neutral default: the
  // generic workflow subagent inherits the SESSION model, so an unrouted task in an Opus-led
  // session runs implementation on Opus -- slower, and ~5x the price of the Sonnet
  // implementer that should have taken it. implement-trd.md's routing rule already forbade
  // leaving it unset, but only in prose; the smoke harness caught the prose being ignored
  // (implement-one-task's "an implementer agent invoked" assertion went red, with the task
  // dispatched to the generic subagent). The fallback is now enforced in code.
  it('defaults opts.agentType to backend-implementer when the record has none', async () => {
    const agent = makeAgentStub(happyPlan());
    await runWorkflow(SOURCE, {
      agent,
      parallel: makeParallelStub(),
      args: baseArgs(),
    });

    const call = agent.calls.find((c) => c.opts.label === 'task:A');
    expect(call.opts.agentType).toBe('backend-implementer');
  });

  it('gives every agent() call an explicit agentType or model — none may inherit the session model', async () => {
    // Extends audit-trd.test.js's "gives every agent an explicit agentType" pattern
    // (packages/core/workflows/audit-trd.test.js:70-75) to this file's two call sites:
    // task:<id> (opts.agentType set AFTER the object literal, per implement-phase.js:188 --
    // exactly the shape a source-scanning test would miss) and gate:verify-app.
    const agent = makeAgentStub(happyPlan());
    await runWorkflow(SOURCE, { agent, parallel: makeParallelStub(), args: baseArgs() });

    expect(agent.calls.length).toBeGreaterThan(0);
    const unpinned = unpinnedLabels(agent);
    expect(unpinned).toEqual([]);
  });
});

describe('implement-phase: dead task agent', () => {
  it('records a dead task agent (agent() -> null) as a failure rather than dropping it, and fails the phase', async () => {
    const agent = makeAgentStub((prompt, opts) => {
      if (opts.label === 'task:A') return undefined; // -> null via the stub's contract
      if (opts.label === 'gate:verify-app') return { status: 'pass' };
      if (opts.label === 'gate:code-simplifier') return { changed: false };
      if (opts.label === 'gate:review') return { findings: 0 };
      return null;
    });

    const { result } = await runWorkflow(SOURCE, {
      agent,
      parallel: makeParallelStub(),
      args: baseArgs(),
    });

    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0]).toMatchObject({ id: 'A', status: 'failed' });
    expect(result.tasks[0].error).toMatch(/agent returned nothing/i);
    expect(result.status).toBe('failed');
  });
});

describe('implement-phase: gate fallbacks (dead gate agents)', () => {
  it('defaults a dead verify-app to fail', async () => {
    const agent = makeAgentStub((prompt, opts) => {
      if (opts.label === 'task:A') return { status: 'success', filesChanged: [] };
      if (opts.label === 'gate:verify-app') return undefined; // dead
      if (opts.label === 'gate:code-simplifier') return { changed: false };
      if (opts.label === 'gate:review') return { findings: 0 };
      return null;
    });

    const { result } = await runWorkflow(SOURCE, {
      agent,
      parallel: makeParallelStub(),
      args: baseArgs(),
    });

    expect(result.gate.verifyApp).toBe('fail');
    expect(result.status).toBe('failed');
  });

  // PINNED, NOT ENDORSED: a dead code-simplifier is recorded as 'no-change', which reads
  // identically to "the simplifier ran and found nothing to change" -- there is no way for a
  // reader of the phase result to distinguish "simplifier died" from "simplifier had no work."
  // This is a known reporting fail-open (see the team-lead's brief); this test documents current
  // behaviour so a future change to it is a deliberate diff, not a silent regression.
  it('reports simplify as skipped, not no-change, now that the stage is removed', async () => {
    const agent = makeAgentStub((prompt, opts) => {
      if (opts.label === 'task:A') return { status: 'success', filesChanged: [] };
      if (opts.label === 'gate:verify-app') return { status: 'pass' };
      if (opts.label === 'gate:review') return { findings: 0 };
      return null;
    });
    const { result } = await runWorkflow(SOURCE, {
      agent, parallel: makeParallelStub(), args: baseArgs(),
    });
    // 'skipped' is deliberately distinct from 'no-change': one means the stage does not exist,
    // the other meant a simplifier ran and found nothing. Collapsing them would hide the removal.
    expect(result.gate.simplify).toBe('skipped');
  });

  // FIXED 2026-08-16. findings still defaults to 0 (there is no honest alternative number),
  // but `reviewReported: false` now says the reviewer never answered. Without that flag a
  // dead reviewer's 0 was byte-identical to a clean review and propagated into the
  // checkpoint commit message and PHASE banner as though a review had passed.
  // REPLACED 2026-08-28 (plan item 14): there is no gate:review stage to die. The
  // reviewReported flag stays in the return shape and is now permanently false, so a consumer
  // reading it can still tell "no review happened here" -- which is now always true, by design,
  // because review moved to the end-of-run pass.
  it('reports review as not-reported now that the stage is removed', async () => {
    const agent = makeAgentStub((prompt, opts) => {
      if (opts.label === 'task:A') return { status: 'success', filesChanged: [] };
      if (opts.label === 'gate:verify-app') return { status: 'pass' };
      return null;
    });

    const { result } = await runWorkflow(SOURCE, {
      agent,
      parallel: makeParallelStub(),
      args: baseArgs(),
    });

    expect(result.gate.reviewReported).toBe(false);
    expect(result.gate.review.findings).toBe(0);
    expect(result.status).toBe('complete');
  });
});

describe('implement-phase: the simplifier stages are GONE', () => {
  // REMOVED 2026-08-18, owner decision. gate:code-simplifier reported `no-change` in every
  // phase of every measured run, and gate:verify-app (post-simplify) fires only when the
  // simplifier changed something -- so it never fired. 1-2 of the gate's 4 agents for zero
  // observed benefit, paid once per phase forever.
  //
  // These tests replace the ones that pinned those stages. They assert ABSENCE, which is the
  // only thing that catches a silent reintroduction.
  it('dispatches exactly ONE gate agent: verify-app', async () => {
    // Was two (verify-app then review) until 2026-08-28. Per-phase review is gone -- review
    // happens once, at the end of the run, over the whole branch diff. Evidence: 279 tasks
    // across 11 features with zero gate failures and zero retries, so the per-phase gate was
    // paying for a failure path that never fired.
    const agent = makeAgentStub((prompt, opts) => {
      if (opts.label === 'task:A') return { status: 'success', filesChanged: [] };
      if (opts.label === 'gate:verify-app') return { status: 'pass' };
      return null;
    });

    const { result } = await runWorkflow(SOURCE, {
      agent, parallel: makeParallelStub(), args: baseArgs(),
    });

    const gateLabels = agent.calls.map((c) => c.opts.label).filter((l) => l.startsWith('gate:'));
    expect(gateLabels).toEqual(['gate:verify-app']);
    expect(gateLabels).not.toContain('gate:review');
    expect(result.status).toBe('complete');
  });

  it('never dispatches code-simplifier or a post-simplify re-verify', async () => {
    const agent = makeAgentStub((prompt, opts) => {
      if (opts.label === 'task:A') return { status: 'success', filesChanged: [] };
      if (opts.label === 'gate:verify-app') return { status: 'pass' };
      if (opts.label === 'gate:review') return { findings: 2 };
      return null;
    });

    await runWorkflow(SOURCE, { agent, parallel: makeParallelStub(), args: baseArgs() });

    const labels = agent.calls.map((c) => c.opts.label);
    expect(labels.some((l) => l.includes('simplif'))).toBe(false);
    expect(labels.filter((l) => l === 'gate:verify-app')).toHaveLength(1);
  });

  it('reports simplify as skipped in the returned gate shape', async () => {
    const agent = makeAgentStub((prompt, opts) => {
      if (opts.label === 'task:A') return { status: 'success', filesChanged: [] };
      if (opts.label === 'gate:verify-app') return { status: 'pass' };
      if (opts.label === 'gate:review') return { findings: 0 };
      return null;
    });

    const { result } = await runWorkflow(SOURCE, {
      agent, parallel: makeParallelStub(), args: baseArgs(),
    });

    // Kept in the shape rather than deleted so a consumer sees an explicit skipped/null
    // instead of an absent key it might read as undefined-means-passed.
    expect(result.gate.simplify).toBe('skipped');
    expect(result.gate.simplifyReported).toBe(false);
    expect(result.gate.postSimplify).toBeNull();
  });
});

// REMOVED 2026-08-28 (plan item 14): the "review findings are applied, not merely counted"
// suite covered gate:review's applied/reported/summary plumbing. That stage no longer exists;
// the end-of-run hardening pass owns review now, and its findings are reported there.
describe('implement-phase: empty waves', () => {
  // FIXED 2026-08-16. An empty waves array is a legitimate state, not an error: every task in
  // the phase already succeeded, which is what --resume sees after a crash between this
  // workflow returning and the command writing its checkpoint. Throwing turned an ordinary
  // resume into an unhandled workflow error the command has no catch for.
  it('skips the phase (rather than throwing) when every task already succeeded', async () => {
    const { result } = await runWorkflow(SOURCE, {
      agent: makeAgentStub(happyPlan()),
      parallel: makeParallelStub(),
      args: baseArgs({ tasks: { waves: [], records: [] } }),
    });

    expect(result.status).toBe('complete');
    expect(result.skipped).toBe(true);
    expect(result.tasks).toEqual([]);
    // The gate is marked skipped so nothing downstream mistakes it for a gate that ran green.
    expect(result.gate.verify).toBe('skipped');
    expect(result.gate.reviewReported).toBe(false);
  });

  it('still throws when waves is not an array at all', async () => {
    await expect(
      runWorkflow(SOURCE, {
        agent: makeAgentStub(happyPlan()),
        parallel: makeParallelStub(),
        args: baseArgs({ tasks: { waves: 'nope', records: [] } }),
      })
    ).rejects.toThrow(/must be an array of waves/i);
  });
});

describe('every record must appear in a wave', () => {
  // Regression for the 2026-09-23 silent drop. A 13-task TRD reached this workflow with a
  // 6-task wave list because a graph cycle dropped 7 tasks. Nothing caught it: the four
  // bad-result shapes all concern tasks the workflow WAS given, so tasks it was never given
  // produced nothing to report, and the phase would have returned `complete`.
  it('throws when a record appears in no wave, naming the dropped ids', async () => {
    await expect(
      runWorkflow(SOURCE, {
        agent: makeAgentStub(happyPlan()),
        parallel: makeParallelStub(),
        args: baseArgs({
          tasks: {
            waves: [['A']],
            records: [{ id: 'A', brief: '.trd-state/example/briefs/A.md' }, { id: 'B', brief: '.trd-state/example/briefs/B.md' }, { id: 'C', brief: '.trd-state/example/briefs/C.md' }],
          },
        }),
      })
    ).rejects.toThrow(/have a record but appear in no wave.*B, C/s);
  });

  it('does not fire when the wave partition covers every record', async () => {
    await expect(
      runWorkflow(SOURCE, {
        agent: makeAgentStub(happyPlan()),
        parallel: makeParallelStub(),
        args: baseArgs({
          tasks: {
            waves: [['A', 'B'], ['C']],
            records: [{ id: 'A', brief: '.trd-state/example/briefs/A.md' }, { id: 'B', brief: '.trd-state/example/briefs/B.md' }, { id: 'C', brief: '.trd-state/example/briefs/C.md' }],
          },
        }),
      })
    ).resolves.toBeDefined();
  });

  it('leaves the legitimate empty-resume path alone', async () => {
    const { result } = await runWorkflow(SOURCE, {
      agent: makeAgentStub(happyPlan()),
      parallel: makeParallelStub(),
      args: baseArgs({ tasks: { waves: [], records: [] } }),
    });
    expect(result.skipped).toBe(true);
    expect(result.status).toBe('complete');
  });
});

describe('implement-phase: gate coverage', () => {
  const run = (verify) =>
    runWorkflow(SOURCE, {
      agent: makeAgentStub((prompt, opts) => {
        if (opts.label === 'gate:verify-app') return verify;
        return happyPlan()(prompt, opts);
      }),
      parallel: makeParallelStub(),
      args: baseArgs(),
    });

  it('returns the coverage the verify-app agent reported', async () => {
    const coverage = { unit: 80, integration: 55, reason: null };
    const { result } = await run({ status: 'pass', coverage });
    expect(result.gate.coverage).toEqual(coverage);
  });

  it('defaults to nulls with a reason when verify-app reports no coverage', async () => {
    const { result } = await run({ status: 'pass' });
    expect(result.gate.coverage).toEqual({ unit: null, integration: null, reason: 'gate did not report coverage' });
  });

  // Coverage is recorded, never gated on: a passing verify-app keeps the phase 'complete'
  // whatever coverage it reports (including zero or unmeasured).
  it('stays complete when verify-app passes with 0% coverage', async () => {
    const { result } = await run({ status: 'pass', coverage: { unit: 0, integration: 0, reason: null } });
    expect(result.gate.verifyApp).toBe('pass');
    expect(result.status).toBe('complete');
  });

  it('stays complete when verify-app passes with unmeasured coverage', async () => {
    const { result } = await run({
      status: 'pass',
      coverage: { unit: null, integration: null, reason: 'no coverage tool' },
    });
    expect(result.gate.verifyApp).toBe('pass');
    expect(result.status).toBe('complete');
  });

  it('stays complete when verify-app passes with no coverage field', async () => {
    const { result } = await run({ status: 'pass' });
    expect(result.status).toBe('complete');
  });

  // The other direction: full coverage never rescues a failing verify-app.
  it('stays failed when verify-app fails with 100% coverage', async () => {
    const coverage = { unit: 100, integration: 100, reason: null };
    const { result } = await run({ status: 'fail', coverage });
    expect(result.gate.verifyApp).toBe('fail');
    expect(result.gate.coverage).toEqual(coverage);
    expect(result.status).toBe('failed');
  });

  it('defaults to nulls with a reason when verify-app is dead', async () => {
    const { result } = await run(undefined);
    expect(result.gate.coverage).toEqual({ unit: null, integration: null, reason: 'gate agent returned nothing' });
  });

  it('requires coverage in the gate schema and allows null values', async () => {
    const agent = makeAgentStub(happyPlan());
    await runWorkflow(SOURCE, { agent, parallel: makeParallelStub(), args: baseArgs() });
    const call = agent.calls.find((c) => c.opts.label === 'gate:verify-app');
    const schema = call.opts.schema;
    expect(schema.required).toEqual(expect.arrayContaining(['coverage']));
    const cov = schema.properties.coverage;
    expect(cov.required).toEqual(['unit', 'integration', 'reason']);
    expect(cov.properties.unit.type).toEqual(['number', 'null']);
    expect(cov.properties.integration.type).toEqual(['number', 'null']);
  });
});

// Contracts and briefs by path (BYPATH-B009: D1, D5, D12, D14, D20, D23).
describe('implement-phase: briefs and contracts by path', () => {
  const BRIEF = (id) => '.trd-state/example/briefs/' + id + '.md';

  // ROLE_FILES is read as text, the way workflow-inputs.js reads it.
  function roleFiles() {
    const body = SOURCE.match(/const ROLE_FILES = \{([\s\S]*?)\n\}/)[1];
    return [...body.match(/implementer:\s*\[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  }

  async function implementerPrompts(args = baseArgs()) {
    const agent = makeAgentStub(happyPlan());
    await runWorkflow(SOURCE, { agent, parallel: makeParallelStub(), args });
    return agent.calls.filter((c) => c.opts.label.startsWith('task:')).map((c) => c.prompt);
  }

  const threeTasks = () =>
    baseArgs({
      tasks: {
        waves: [['A', 'B'], ['C']],
        records: ['A', 'B', 'C'].map((id) => ({ id, brief: BRIEF(id) })),
      },
    });

  it('each implementer prompt names the contract file, its own brief path and the brief-unreadable return', async () => {
    const prompts = await implementerPrompts(threeTasks());
    expect(prompts).toHaveLength(3);
    for (const [i, id] of ['A', 'B', 'C'].entries()) {
      const p = prompts[i];
      expect(p).toContain('.claude/contracts/task-implementer.md');
      expect(p).toContain(BRIEF(id));
      expect(p).toContain('brief unreadable: ' + BRIEF(id));
      expect(p).toContain('"status": "failed"');
      expect(p).toContain('"filesChanged": []');
      // O10: a brief that is missing, empty or another task's makes the task fail, not guess.
      expect(p).toContain('If the brief is missing or empty, or its <task><id> is not ' + id + ', change nothing and return');
    }
  });

  it('the prompt names every ROLE_FILES.implementer file under contractDir, and a trailing slash is tolerated', async () => {
    const prompts = await implementerPrompts(baseArgs({ contractDir: 'custom/dir/' }));
    expect(roleFiles().length).toBeGreaterThan(0);
    for (const f of roleFiles()) expect(prompts[0]).toContain('custom/dir/' + f);
    expect(prompts[0]).not.toContain('custom/dir//');
  });

  it("ROLE_FILES equals task-delegation.md's Role files rows that name the implementer (D14)", () => {
    const core = fs.readFileSync(path.join(REPO, 'packages/core/contracts/task-delegation.md'), 'utf8');
    const rows = core
      .slice(core.lastIndexOf('\n## Role files'))
      .split('\n')
      .filter((l) => l.startsWith('| ' + String.fromCharCode(96)))
      .map((l) => l.split('|').map((c) => c.trim()))
      .map(([, file, readBy]) => ({ file: file.replace(/\x60/g, '').split('/').pop(), roles: readBy.split(',').map((r) => r.trim()) }));
    expect(roleFiles()).toEqual(rows.filter((r) => r.roles.includes('implementer')).map((r) => r.file));
    const joined = contractFiles('task-delegation').map((f) => path.basename(f));
    for (const f of roleFiles()) expect(joined).toContain(f);
  });

  // D23: a sentence another test pins in both a sampled file and the prompt goes here, with that
  // test. None today; the brief check is worded apart from task-implementer.md on purpose.
  const EXEMPT = [];
  const norm = (s) => s.replace(/\s+/g, ' ');
  const WINDOW = 120;
  function sharedRun(prompt, text) {
    let p = norm(prompt);
    for (const e of EXEMPT) p = p.split(norm(e)).join('\u0001');
    for (const segment of p.split('\u0001')) {
      for (let i = 0; i + WINDOW <= segment.length; i += 1) {
        if (text.includes(segment.slice(i, i + WINDOW))) return segment.slice(i, i + WINDOW);
      }
    }
    return null;
  }

  it('no implementer prompt holds a 120-character run of task-delegation.md or task-implementer.md', async () => {
    const text = ['task-delegation.md', 'task-implementer.md']
      .map((f) => norm(fs.readFileSync(path.join(REPO, 'packages/core/contracts', f), 'utf8')))
      .join('\u0000');
    const prompts = await implementerPrompts(threeTasks());
    expect(prompts.length).toBeGreaterThan(0);
    for (const p of prompts) expect(sharedRun(p, text)).toBeNull();
  });

  it("records carrying prompt and no contractDir throw naming args.contractDir, 'predates contracts by path' and /rebase-project", async () => {
    const old = baseArgs({ tasks: { waves: [['A']], records: [{ id: 'A', prompt: 'do A' }] } });
    delete old.contractDir;
    const err = await runWorkflow(SOURCE, { agent: makeAgentStub(happyPlan()), parallel: makeParallelStub(), args: old }).catch((e) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toMatch(/args\.contractDir/);
    expect(err.message).toMatch(/predates contracts by path/);
    expect(err.message).toMatch(/\/rebase-project/);
  });

  it('refuses a missing contractDir even when no waves remain (an old command resuming)', async () => {
    const old = baseArgs({ tasks: { waves: [], records: [] } });
    delete old.contractDir;
    await expect(
      runWorkflow(SOURCE, { agent: makeAgentStub(happyPlan()), parallel: makeParallelStub(), args: old })
    ).rejects.toThrow(/args\.contractDir[\s\S]*predates contracts by path[\s\S]*\/rebase-project/);
  });

  it.each([7, ''])('a contractDir of %j throws', async (value) => {
    await expect(
      runWorkflow(SOURCE, { agent: makeAgentStub(happyPlan()), parallel: makeParallelStub(), args: baseArgs({ contractDir: value }) })
    ).rejects.toThrow(/args\.contractDir/);
  });

  it.each([
    ['no brief', { id: 'B' }],
    ['an empty brief', { id: 'B', brief: '' }],
    ['a prompt instead of a brief', { id: 'B', prompt: 'do B' }],
  ])('a record with %s is a failed task, is not dispatched, and the gate still runs', async (_n, bad) => {
    const agent = makeAgentStub(happyPlan());
    const { result } = await runWorkflow(SOURCE, {
      agent,
      parallel: makeParallelStub(),
      args: baseArgs({ tasks: { waves: [['A', 'B']], records: [{ id: 'A', brief: BRIEF('A') }, bad] } }),
    });
    const b = result.tasks.find((x) => x.id === 'B');
    expect(b).toEqual({ id: 'B', status: 'failed', filesChanged: [], error: 'no brief path for this task id in args.tasks.records' });
    expect(agent.calls.some((c) => c.opts.label === 'task:B')).toBe(false);
    expect(agent.calls.some((c) => c.opts.label === 'task:A')).toBe(true);
    expect(agent.calls.some((c) => c.opts.label === 'gate:verify-app')).toBe(true);
    expect(result.status).toBe('failed');
  });

  it('whenToUse describes briefs by path, not prompts the command pre-assembled (3.4)', () => {
    const when = SOURCE.match(/whenToUse: '((?:[^'\\]|\\.)*)'/)[1];
    expect(when).toMatch(/written a brief file for each task/);
    expect(when).toMatch(/the contract and each brief arrive as paths, never as text/);
    expect(when).not.toMatch(/pre-assembled every prompt/);
  });

  it('the source no longer reads rec.prompt or carries the old record-with-a-prompt message', () => {
    expect(SOURCE).not.toMatch(/rec\.prompt/);
    expect(SOURCE).not.toMatch(/no record with a prompt/);
  });

  it("the installed copy passes workflow-inputs.js check against this repository's own .claude/ (IC-8)", () => {
    const r = spawnSync('node', [path.join(REPO, 'packages/core/lib/workflow-inputs.js'), 'check', 'implement-phase', '--root', REPO], { encoding: 'utf8' });
    expect(r.stdout).toBe('');
    expect(r.status).toBe(0);
  });
});
