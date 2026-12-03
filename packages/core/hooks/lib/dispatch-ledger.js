/**
 * dispatch-ledger.js (lib) — append-only record of subagent dispatches.
 *
 * WHY THIS EXISTS
 *
 * `.claude/rules/async-discipline.md` documents a scheduled-nudge pattern: the
 * orchestrator dispatches background subagents, schedules a wake, and on wake
 * nudges anything still running via `SendMessage`. The weak point is that on
 * wake the orchestrator has to REMEMBER what it dispatched — and that memory is
 * exactly what degrades across compaction, which is the case the pattern exists
 * to survive. A lead that has been compacted mid-loop cannot reliably enumerate
 * its own in-flight agents.
 *
 * This ledger moves that knowledge to disk, written by hooks that fire whether
 * or not the lead remembers anything.
 *
 * WHAT THE PLATFORM ACTUALLY PROVIDES (probed 2026-08-12, not taken from docs —
 * the hooks reference has been wrong or silent on every payload question this
 * project has asked of it):
 *
 *   SubagentStart payload keys:
 *     session_id, transcript_path, cwd, prompt_id, agent_id, agent_type,
 *     hook_event_name
 *
 *   SubagentStop payload keys:
 *     session_id, transcript_path, cwd, prompt_id, agent_id, agent_type,
 *     agent_transcript_path, last_assistant_message, background_tasks,
 *     session_crons, stop_hook_active, permission_mode, effort, hook_event_name
 *
 * Two consequences drove this design:
 *
 *   1. There is no `name` field on either event, but a name given to
 *      `Agent({name: "probe-alpha"})` arrives as `agent_type` instead
 *      (corrected 2026-08-13 -- see async-discipline.md). The ledger still
 *      keys on `agent_id`, which IS addressable: the lead renders agents as
 *      `probe-alpha (ae5ed58fc661530ad)` and `SendMessage` accepts an id or a
 *      name. `agent_id` is also the SAFER key — the CLI changelog records
 *      `SendMessage` misrouting when a re-spawned agent reused a previous
 *      agent's name, a collision an opaque id cannot have.
 *
 *   2. `agent_transcript_path` (SubagentStop only) is distinct from
 *      `transcript_path` (the lead's). It is how an orchestrator can inspect
 *      what a suspect agent actually did, so it is recorded.
 *
 * DERIVING THE OPEN SET
 *
 * The file is append-only JSONL; state is the LAST event per `agent_id`:
 *
 *   start   → running
 *   blocked → running  (see below)
 *   stop    → finished
 *
 * A `blocked` row was written by `subagent-discipline.js`, which blocked a
 * SubagentStop to continue the same subagent, reopening the row so the
 * ledger would not report a still-running agent as finished. That hook was
 * deleted in 4.1.11 (there is no SubagentStop judge any more), so nothing
 * writes a `blocked` row today, and a subagent that was blocked and resumed
 * under the old judge would have read as finished. This is a known gap,
 * carried here as history rather than current behaviour.
 *
 * CONCURRENCY
 *
 * Subagents start concurrently, so several hook processes append at once. Each
 * row is a single `appendFileSync` of one short line; with O_APPEND, writes
 * under PIPE_BUF (4096 bytes on Linux/macOS) do not interleave. Rows are kept
 * small deliberately, and `agent_transcript_path` — the only field that can get
 * long — is truncated to keep the line under that bound.
 *
 * FAILURE POSTURE
 *
 * Bookkeeping must never break a session. Every function here swallows its own
 * errors and degrades to a no-op or an empty result; a hook that cannot write
 * its ledger row still exits 0 and lets the subagent proceed.
 */

'use strict';

const fs = require('fs');
const path = require('path');

/** Keep a single appended line comfortably under PIPE_BUF (4096) so
 *  concurrent O_APPEND writes cannot interleave. */
const MAX_LINE_BYTES = 2048;

/** Rotate at 1 MB (~5k dispatches). Bounded without needing a reader/writer
 *  lock: rotation is a rename, and a lost row under a rotation race costs one
 *  ledger entry, not correctness of the session. */
const MAX_LEDGER_BYTES = 1024 * 1024;

/**
 * The directory `.trd-state/current.json`'s `trd` names, `<root>/.trd-state/<feature>`, or null
 * when current.json is absent, unreadable, all-null or names an unusable value.
 *
 * The one place the feature-name rule lives: basename of `trd`, `.md` stripped, and anything
 * that is not a plain name rejected. Callers that need "the shared fallback" (the ledger) or
 * "no feature, so skip" (the beads mirror) decide that themselves; `dirname(ledgerPath())` is
 * NOT a substitute, since in the shared case it is `.trd-state/` itself.
 */
function featureDir(projectRoot) {
  const stateDir = path.join(projectRoot, '.trd-state');
  try {
    const current = JSON.parse(
      fs.readFileSync(path.join(stateDir, 'current.json'), 'utf-8')
    );
    const trd = current && current.trd;
    if (trd && typeof trd === 'string') {
      const base = path.basename(trd).replace(/\.md$/i, '');
      // Reject anything that isn't a plain name — current.json is
      // user/command-authored and must not be able to steer a write out of
      // .trd-state/ via "../" or an absolute path.
      if (base && base !== '.' && base !== '..' && !base.includes('/') && !base.includes('\\')) {
        return path.join(stateDir, base);
      }
    }
  } catch {
    // absent or unreadable current.json → no feature
  }
  return null;
}

const MAX_META_BYTES = 4096;

/** The subagent's .meta.json `description` (the workflow label), or null.
 *  The path comes from a payload, so: only a .jsonl sibling, and a capped read.
 *  Never throws. */
function labelFromMeta(transcriptPath) {
  try {
    if (typeof transcriptPath !== 'string' || !transcriptPath.endsWith('.jsonl')) return null;
    const metaPath = transcriptPath.slice(0, -'.jsonl'.length) + '.meta.json';
    const fd = fs.openSync(metaPath, 'r');
    try {
      const buf = Buffer.alloc(MAX_META_BYTES + 1);
      const n = fs.readSync(fd, buf, 0, buf.length, 0);
      if (n > MAX_META_BYTES) return null;
      const d = JSON.parse(buf.toString('utf8', 0, n)).description;
      return typeof d === 'string' && d ? d.slice(0, 200) : null;
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return null;
  }
}

/**
 * Resolve the ledger path for a project root.
 *
 * Mirrors precompact.js's convention: per-feature when `.trd-state/current.json`
 * names a TRD, and a shared fallback when it does not — subagent dispatches are
 * worth recording even outside an active feature (that is when an orchestrator
 * is most likely to be running ad-hoc fan-out).
 */
function ledgerPath(projectRoot) {
  const dir = featureDir(projectRoot);
  return dir
    ? path.join(dir, 'dispatch.jsonl')
    : path.join(projectRoot, '.trd-state', '_dispatch.jsonl');
}

function rotateIfLarge(file) {
  try {
    if (fs.statSync(file).size > MAX_LEDGER_BYTES) {
      fs.renameSync(file, file + '.1');
    }
  } catch {
    // missing file, or a concurrent rotation won the race — either is fine
  }
}

/**
 * Append one event row. Returns true if written.
 *
 * `event` is one of "start" | "stop" | "blocked". Unknown values are still
 * written — a future event type should degrade to "recorded but not
 * interpreted" rather than be silently dropped.
 */
function appendEvent(projectRoot, event, fields, nowIso) {
  if (!projectRoot) return false;
  const file = ledgerPath(projectRoot);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
  } catch {
    return false;
  }
  rotateIfLarge(file);

  const row = { ts: nowIso || new Date().toISOString(), event };
  for (const [k, v] of Object.entries(fields || {})) {
    if (v === undefined || v === null || v === '') continue;
    // Plain objects (currently only `extra`, the unrecognised-payload-keys bag)
    // are kept as structure. String(v) would render one "[object Object]" — a
    // row that looks populated and carries nothing, which is worse than an
    // absent field because it reads as data.
    if (typeof v === 'object' && !Array.isArray(v)) {
      if (Object.keys(v).length) row[k] = v;
      continue;
    }
    row[k] = typeof v === 'string' ? v : String(v);
  }

  let line = JSON.stringify(row);
  if (Buffer.byteLength(line) > MAX_LINE_BYTES) {
    // Shed the optional fields in order of dispensability, re-checking after each.
    // The comment here used to say agent_transcript_path was "the only realistically
    // long field" — that stopped being true when `extra` was added, and `extra` is
    // unbounded in a way the transcript path never was.
    //
    // Shedding order matters more than it looks: a dropped ROW is far worse than a
    // dropped FIELD, because openAgents() keys state off the last event per agent_id.
    // Lose a `stop` row and that agent is reported open forever — `--open` shows a
    // ghost, and an orchestrator following the documented nudge pattern SendMessages
    // an agent that finished long ago. Measured 2026-08-16: a stop payload with 20
    // unknown scalar keys dropped its row entirely and stranded the agent.
    delete row.agent_transcript_path;
    line = JSON.stringify(row);
    if (Buffer.byteLength(line) > MAX_LINE_BYTES) {
      delete row.extra;
      line = JSON.stringify(row);
    }
    if (Buffer.byteLength(line) > MAX_LINE_BYTES) {
      // Last resort: keep ONLY the fields openAgents() needs to track state, so the
      // row still lands and the agent is not stranded.
      const { ts, event, agent_id, agent_type, session_id, label } = row;
      line = JSON.stringify({ ts, event, agent_id, agent_type, session_id, label, truncated: true });
      if (Buffer.byteLength(line) > MAX_LINE_BYTES) return false;
    }
  }

  try {
    fs.appendFileSync(file, line + '\n');
    return true;
  } catch {
    return false;
  }
}

/**
 * Read all rows (current file by default; a rotated `.1` is history, not state,
 * and is read only when a caller names it, as taskTimes does).
 * Malformed lines are skipped rather than throwing — a truncated final line
 * from a killed process must not blind the reader to every row before it.
 */
function readRows(projectRoot, file) {
  try {
    const raw = fs.readFileSync(file || ledgerPath(projectRoot), 'utf-8');
    const rows = [];
    for (const line of raw.split('\n')) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row && typeof row === 'object' && row.agent_id) rows.push(row);
      } catch {
        // skip malformed line
      }
    }
    return rows;
  } catch {
    return [];
  }
}

/**
 * Agents whose last recorded event is `start` or `blocked`, oldest dispatch
 * first — i.e. the ones an orchestrator should consider nudging, with the
 * longest-running at the top.
 *
 * `session_id` filters to the current session when provided; a shared ledger
 * accumulates rows across sessions and another session's agents are not this
 * orchestrator's to nudge.
 */
function openAgents(projectRoot, sessionId) {
  const last = new Map();
  const firstSeen = new Map();
  for (const row of readRows(projectRoot)) {
    if (sessionId && row.session_id && row.session_id !== sessionId) continue;
    last.set(row.agent_id, row);
    if (row.event === 'start' && !firstSeen.has(row.agent_id)) {
      firstSeen.set(row.agent_id, row.ts);
    }
  }
  const open = [];
  for (const [agentId, row] of last) {
    if (row.event === 'stop') continue;
    open.push({
      agent_id: agentId,
      agent_type: row.agent_type || null,
      // Carried so --open can name a workflow agent by what it DOES: agent_type
      // alone cannot distinguish a task agent from a phase gate. (The label is
      // written on stop rows, so it is present here only when a payload carried it.)
      label: row.label || null,
      started_at: firstSeen.get(agentId) || row.ts || null,
      last_event: row.event,
      last_event_at: row.ts || null,
      prompt_id: row.prompt_id || null,
      agent_transcript_path: row.agent_transcript_path || null,
    });
  }
  open.sort((a, b) => String(a.started_at).localeCompare(String(b.started_at)));
  return open;
}

/**
 * Measured start and completion times of a workflow task agent, from the hook
 * rows (never a model-written figure). Matches stop rows labelled `task:<id>`
 * (the label comes from the subagent's .meta.json), at or after `since` when
 * given; takes the latest such stop, and the start row of the same agent_id.
 * Reads the current ledger and the rotated `.1`. Any failure → both null.
 */
function taskTimes(projectRoot, taskId, opts) {
  const none = { started_at: null, completed_at: null };
  try {
    if (!projectRoot || !taskId) return none;
    const since = opts && opts.since ? String(opts.since) : null;
    const file = ledgerPath(projectRoot);
    const rows = [...readRows(projectRoot, file + '.1'), ...readRows(projectRoot, file)];
    const inRange = (r) => typeof r.ts === 'string' && (!since || r.ts >= since);
    const label = `task:${taskId}`;
    let stop = null;
    for (const r of rows) {
      if (r.event === 'stop' && r.label === label && inRange(r) && (!stop || r.ts >= stop.ts)) stop = r;
    }
    if (!stop) return none;
    const start = rows.find((r) => r.event === 'start' && r.agent_id === stop.agent_id && inRange(r));
    return { started_at: start ? start.ts : null, completed_at: stop.ts };
  } catch {
    return none;
  }
}

module.exports = {
  taskTimes,
  featureDir,
  labelFromMeta,
  ledgerPath,
  appendEvent,
  readRows,
  openAgents,
  MAX_LINE_BYTES,
  MAX_LEDGER_BYTES,
};
