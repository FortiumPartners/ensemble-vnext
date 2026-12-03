#!/usr/bin/env python3
"""
UserPromptSubmit Router Hook for Claude Code.

Injects a framework-orientation reminder on qualifying user prompts, and — as of
AJCS-B003 — an `ENSEMBLE_COMMAND` command-state marker ahead of it. The marker
carries the session's command-run state (`active` / `none` / `unknown`) across
to the `Stop` judge via `additionalContext`, so the autonomy-discipline judgment
can be scoped to turns where a workflow command is actually running
(`docs/TRD/autonomy-judge-command-scope.md`).

This hook used to perform keyword matching against router-rules.json to suggest
specific subagents/skills per prompt. That approach predates Claude Code's native
description-based skill/agent selection, and it misfired on analysis/planning turns
(e.g. recommending an implementer + test skill for a pure research question).

It is now a lightweight, deterministic focus nudge: it reminds the model to prefer
the ensemble framework's machinery (subagents, skills, commands, rules) and to use
judgment about when that applies. Native selection — driven by agent/skill
`description` + `when_to_use` frontmatter — does the actual routing.

Zero dependencies - uses only Python stdlib.

Environment Variables:
    ROUTER_DEBUG:   Enable debug logging to stderr (default: 0)
    ROUTER_DISABLE: Set to 1/true to suppress the reminder entirely (default: 0)

Exit Codes:
    Always exits with 0 to never block user prompts.
"""

import json
import os
import re
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from datetime import datetime, timezone


# === The reminder injected on qualifying prompts ===
#
# Purpose, re-confirmed from the original design: turn a raw request like
# "build me a login page" into guidance down the framework's core path, without
# the user having to remember the flow or re-state it every session.
#
# What this deliberately does NOT do: name specific agents or skills by keyword.
# That was the original behaviour and it misfired — recommending an implementer
# and a test skill for a pure research question. Native description-based
# selection routes better than any keyword table. This names the CHOICE to make,
# not the answer.
# Appended to FRAMEWORK_HINT only when `.trd-state/current.json` names a feature.
IN_FLIGHT_HINT = """

* IN FLIGHT: {feature}. An issue found while reviewing, testing or implementing THIS
  feature, and sitting in ITS path, is an AMENDMENT to this TRD — not a new /plan,
  which would reproduce and re-design something already understood and fork the work into a
  second TRD. Two weights:
    ONE change  -> `/amend <what>` — grounded, recorded as a TRD row, verified, no new TRD.
    SEVERAL, or found by an audit -> record it
    (`discovered.record(..., blocksFeature: true)`) and let `/implement-trd --reconcile`
    pick it up.
  Same counterfactual as everywhere else: would THIS feature's objectives be satisfied with
  the issue left alone? No -> amendment. Yes -> report it, or a separate /plan LATER,
  once this feature is done."""

FRAMEWORK_HINT = """ENSEMBLE — orient before answering:

* FLOW. Bug, minor enhancement, or refactor - anything where the full PRD/TRD
  pipeline is overkill for the risk? -> /plan <what>: it looks into the problem, then
  writes whatever the work earns - a light TRD for a contained fix, or a fully
  authored, grounded and audited TRD when the scope turns out to span several tasks -
  then implements and verifies when it is demonstrably safe, and only with
  --implement. PROPOSE /plan instead of prompting-and-editing - an unplanned edit is
  the commonest source of bad code here.
  A LIST of small unrelated fixes (a walkthrough's findings, a bug backlog) -> /sweep <list>:
  triages them, fixes the independent ones in parallel, checks each against disk. No TRD --
  a TRD earns its cost when the parts depend on each other, not when they arrived together.
  One change to the feature ALREADY in flight -> /amend <what>: grounded, recorded as a
  TRD row before the work, verified against disk. No new TRD. It is the middle weight
  between /plan (which forks a second TRD) and raw prompting.
  A job whose output is findings or a report, not code (a re-check, a spike, a data
  capture) -> /task <prompt|brief>: steps run once, outputs recorded, closed. No TRD.
  Finished work to push, merge or release -> /ship-build: runs the steps your ship.md
  lists, in order (fill it with the ship-setup skill).
  New feature -> /create-prd -> /create-trd -> /implement-trd (review, audit and
  verification run INSIDE it; the functional loop runs by default, --no-verify
  skips it; it closes the feature when the audit passed and verification
  is satisfied).
  A standalone /audit-build re-audits on its own; /close-feature closes one on your say-so. If verification ends anything but satisfied:
  /refine-verification [--auto] writes a plan -> /verify-build (builds and
  re-verifies whenever a plan exists; --no-fix for a report-only pass) -> repeat
  until satisfied, which closes the feature.
  /implement-trd --reconcile re-attests delivered work against the TRD and re-opens
  anything only claimed done; /audit-prd and /audit-trd verify an artifact,
  /refine-prd and /refine-trd iterate one. Check .trd-state/current.json first.

* SKILLS + SUBAGENTS. Scan the available skills for one that fits this task and
  invoke it rather than reasoning from memory. Then decide deliberately whether this
  is subagent work - the orchestrator holds the plan, subagents do the work and
  return results - or small enough to do inline.

* GOVERNANCE. Check project memory and .claude/rules/ (constitution.md, stack.md,
  process.md). Assess the request against them, and say so plainly if it conflicts
  rather than quietly proceeding.

* SAY IT PLAINLY. Technical, not cryptic. An id is a lookup key, not a description --
  write "the clamp-order defect (FIX-001)", never "FIX-001" alone. Gloss an internal
  term the first time you use it, or use ordinary words instead. If a sentence needs
  the reader to go and look something up before it parses, rewrite it. Brevity is not
  the goal; being followable is.

* PROPORTION. This is orientation, not ceremony. Conversational, informational and
  trivial turns need none of it - answer directly and move on.

* CLOSE THE TURN. End with clear, actionable next steps - unless there genuinely
  aren't any, in which case say so rather than inventing work to look thorough.

* DECIDE, DON'T DEFER. Do not dress an obvious, low-risk next step up as a question.
  If you can make the call from what is in front of you, make it, state what you did
  and why, and move on. Ask only when you genuinely need something only the user has:
  a real ambiguity, missing information you cannot derive, or an irreversible action."""


@dataclass
class Config:
    debug: bool = False
    disabled: bool = False


def _is_truthy(value: str) -> bool:
    return value.strip().lower() in ("1", "true", "yes", "on")


def load_config() -> Config:
    """Read configuration from environment variables."""
    return Config(
        debug=_is_truthy(os.environ.get("ROUTER_DEBUG", "0")),
        disabled=_is_truthy(os.environ.get("ROUTER_DISABLE", "0")),
    )


def log_debug(config: Config, message: str) -> None:
    if config.debug:
        timestamp = time.strftime("%H:%M:%S")
        print(f"[ROUTER DEBUG {timestamp}] {message}", file=sys.stderr)


def log_error(message: str) -> None:
    timestamp = time.strftime("%H:%M:%S")
    print(f"[ROUTER ERROR {timestamp}] {message}", file=sys.stderr)


def read_input() -> dict:
    """Read and parse the hook's JSON input from stdin. Returns {} on any problem."""
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            return {}
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except (json.JSONDecodeError, ValueError):
        return {}


def write_output(output: dict) -> None:
    """Emit the hook's JSON output on stdout."""
    print(json.dumps(output))


def build_output(additional_context: str) -> dict:
    """Wrap context in the UserPromptSubmit hook output envelope."""
    return {
        "hookSpecificOutput": {
            "hookEventName": "UserPromptSubmit",
            "additionalContext": additional_context,
        }
    }


def is_empty_prompt(prompt: str) -> bool:
    """True when the prompt is blank (resumed or empty submission)."""
    return not prompt.strip()


def is_slash_command(prompt: str) -> bool:
    """True when the prompt is a slash-command invocation."""
    return prompt.lstrip().startswith("/")


def is_scaffolded(cwd: str) -> bool:
    """True when `cwd` looks like an ensemble-scaffolded project.

    A falsy `cwd` can't be checked, so it's treated as scaffolded — this
    matches the historical `should_skip` behaviour of skipping the check
    entirely when `cwd` is absent.
    """
    if not cwd:
        return True
    root = os.path.abspath(cwd)
    markers = (
        os.path.join(root, ".claude", "rules"),
        os.path.join(root, ".trd-state"),
    )
    return any(os.path.isdir(m) for m in markers)


def should_skip(prompt: str, cwd: str) -> str:
    """Return a reason string when the FRAMEWORK_HINT should be suppressed, else "".

    Three deterministic conditions, checked via the helpers above. Deliberately
    no keyword matching - that is what misfired before and got the original
    routing removed.

    1. Empty prompt (resumed or blank submission) - nothing to orient.
    2. Slash-command prompt - the command carries its own instructions, often
       hundreds of lines of them. Injecting "prefer the framework's machinery"
       alongside /implement-trd is pure redundancy on exactly the turns where
       the framework is already driving.
    3. No ensemble scaffolding in the project - nothing to drift away from, so
       the reminder would describe a workflow that does not exist here.

    NOTE: this function's short-circuit (condition 2 returns before condition 3
    is ever evaluated) is correct for the HINT decision, but must NOT be reused
    to decide whether the ENSEMBLE_COMMAND marker is suppressed — see
    `main()`, which evaluates `is_empty_prompt` / `is_scaffolded` independently
    of `is_slash_command` for that reason.
    """
    if is_empty_prompt(prompt):
        return "empty prompt"

    if is_slash_command(prompt):
        return "slash command carries its own instructions"

    if not is_scaffolded(cwd):
        return "no ensemble scaffolding in project"

    return ""


# === Command-state marker (AJCS-B003) ===
#
# `.trd-state/_command-runs/<session-id>.json` is the only signal that
# distinguishes "a workflow command is running now" from "this feature is
# current" (`current.json` and `phase_cursor` are persistent pointers that
# can name completed work). router.py is one of its two writers: it records
# a run OPENING when the submitted prompt is a slash command.
# `notify-complete.sh` (AJCS-B004) is the other writer; it records the run
# CLOSING on the command's COMPLETE/STUCK turn. Neither writer reads the
# other's history — the file holds current state, not a log.

_SESSION_ID_RE = re.compile(r"^[A-Za-z0-9_.\-]+$")


def sanitize_session_id(session_id: object) -> str:
    """Return `session_id` if it is a safe path component, else "".

    Mirrors the sanitisation `session-context.js` already applies before
    exporting `CLAUDE_SESSION_ID` (`/^[A-Za-z0-9_.\\-]+$/`) — session ids
    reach the filesystem as part of a path, so anything else is rejected
    rather than used.
    """
    if isinstance(session_id, str) and _SESSION_ID_RE.match(session_id):
        return session_id
    return ""


def command_run_state_path(cwd: str, session_id: str) -> str:
    """Path to the per-session command-run state file."""
    root = os.path.abspath(cwd) if cwd else os.getcwd()
    return os.path.join(root, ".trd-state", "_command-runs", f"{session_id}.json")


# How long an `active` run-state record stays believable. Beyond this it degrades
# to "unknown" (the pause check is skipped). 30 minutes matches the staleness window
# `/implement-trd` already uses for implement.lock, so the framework has one
# answer to "how long before we stop believing a lock" rather than two.
ACTIVE_RUN_CEILING_SECONDS = 1800

# How long an OPEN agent (dispatched, no `stop` row yet) counts as a live sign
# of the command it belongs to, even though its own start may be older than
# ACTIVE_RUN_CEILING_SECONDS. Bounds a crashed agent without cutting off a
# genuinely long one — the longest single phase observed at authoring time was
# 28 minutes (docs/TRD/command-run-liveness.md, OQ-1).
OPEN_AGENT_LIVENESS_CEILING_SECONDS = 4 * 60 * 60


def read_command_run_state(path: str, cwd: str = None, session_id: str = None) -> tuple:
    """Read the run-state file at `path`.

    Returns a (state, command, feature) tuple:
    - Missing file -> ("none", None, None): no run has ever been recorded for
      this session, which reads the same as "nothing is running".
    - Unreadable or malformed content -> ("unknown", None, None), which the
      Stop judge treats as "skip the pause check", so a bad record never
      blocks a turn (D12).

    `cwd` and `session_id` are used only for the liveness extension below
    (FIX-001); omitting them reproduces the pre-FIX-001 behaviour exactly
    (a stale `active` record always degrades to "unknown").
    """
    try:
        with open(path, "r", encoding="utf-8") as f:
            raw = f.read()
    except FileNotFoundError:
        return "none", None, None
    except OSError:
        return "unknown", None, None

    try:
        data = json.loads(raw)
    except (ValueError, TypeError):
        return "unknown", None, None

    if not isinstance(data, dict) or data.get("state") not in ("active", "none"):
        return "unknown", None, None

    if data.get("state") == "active":
        # A stale `active` is the guard-stuck-ON failure, and it is the COMMON case,
        # not an edge one: the router opens a run for ANY prompt starting with "/",
        # but only the ensemble commands call notify-complete.sh to close it. One
        # `/code-review`, `/simplify`, `/loop` or `/run` therefore opens a run that
        # nothing ever closes, so the pause check would stay on for the whole
        # session — the exact inversion D12 exists to prevent.
        #
        # An allowlist of ensemble commands would fix that one cause and miss the
        # others (TR2's crash and interrupt). Age covers every cause uniformly, so
        # a run older than the ceiling degrades to "unknown", which switches the
        # pause check off (reversed 2026-09-24) -- UNLESS the command is one of
        # this framework's own AND its session still shows dispatch-ledger
        # activity since the record opened (FIX-001): a long `/implement-trd`
        # phase workflow has no Stop between dispatch and result, so age alone
        # would otherwise switch the pause check off mid-command.
        if _active_is_stale(data.get("ts")):
            command = data.get("command")
            if _is_framework_owned_command(command, cwd) and _last_sign_of_life_is_fresh(
                cwd, session_id, data.get("ts"), data.get("feature")
            ):
                return "active", command, data.get("feature")
            return "unknown", None, None
        return "active", data.get("command"), data.get("feature")
    return "none", None, None


def _is_framework_owned_command(command: object, cwd: str) -> bool:
    """True when `command` is one of this framework's own, i.e. it closes its own run.

    Read from the command's own file rather than a hand-kept allowlist (per the
    TRD's Decision): `.claude/commands/<name>.md` under the project root exists
    and calls `notify-complete.sh`. A command this framework does not own
    (`/code-review`, `/loop`, ...) never writes `none`, so ledger activity must
    never extend ITS run -- that would keep it `active` for as long as the
    session keeps dispatching agents at all, which is the "an unclosed run must
    still lapse" outcome (O2 in the TRD) this check exists to protect.

    A plugin-namespaced invocation (`/ensemble-vnext:implement-trd`) resolves
    to the same vendored file as the bare name.
    """
    if not isinstance(command, str) or not command:
        return False
    name = command.lstrip("/").rsplit(":", 1)[-1]
    if not name or "/" in name or "\\" in name or ".." in name:
        return False
    root = os.path.abspath(cwd) if cwd else os.getcwd()
    file_path = os.path.join(root, ".claude", "commands", f"{name}.md")
    try:
        with open(file_path, "r", encoding="utf-8") as f:
            content = f.read()
    except OSError:
        return False
    return "notify-complete.sh" in content


# How long the router waits for `command-log.js start`. 3s when lifecycle hooks
# are off (unchanged); 45s when `ensemble.sunstoneMetrics` is true, because
# handlers may run inside `start` and the registration timeout is 60s (the
# router's other bounded work, up to 3s of usage telemetry before and the 2s git
# calls after, must still fit).
START_WAIT_SECONDS = 3
LIFECYCLE_START_WAIT_SECONDS = 45


def lifecycle_hooks_on(root: str) -> bool:
    """True only when `ensemble.sunstoneMetrics` is literally `true`.

    Mirrors `sunstoneEnabled` in `packages/core/lib/sunstone-mode.js`: a string
    `"true"`, `1`, a missing key and a read or parse error all read as off.
    """
    try:
        with open(
            os.path.join(root, ".claude", "settings.json"), encoding="utf-8"
        ) as f:
            data = json.load(f)
        ensemble = data.get("ensemble") if isinstance(data, dict) else None
        value = ensemble.get("sunstoneMetrics") if isinstance(ensemble, dict) else None
        return value is True
    except Exception:
        return False


def _parse_start_reply(stdout: object) -> "dict | None":
    """The start reply `command-log.js start` printed, or None.

    Only a JSON object counts. `systemMessage` is kept when a string;
    `decision` is kept only when exactly "block" (with its `reason`, a string).
    Anything else is dropped, so empty or non-JSON output reads as no reply.
    """
    if not isinstance(stdout, str) or not stdout.strip():
        return None
    try:
        parsed = json.loads(stdout)
    except ValueError:
        return None
    if not isinstance(parsed, dict):
        return None
    reply = {}
    if isinstance(parsed.get("systemMessage"), str):
        reply["systemMessage"] = parsed["systemMessage"]
    if parsed.get("decision") == "block":
        reply["decision"] = "block"
        reason = parsed.get("reason")
        reply["reason"] = reason if isinstance(reason, str) else ""
    return reply or None


def log_command_start(
    cwd: str, session_id: str, command: str, prompt: str
) -> "dict | None":
    """Hand a framework command's start to the Node run-log entry on stdin.

    The router does not log itself (see the persistent-command-run-log TRD):
    `command-log.js` owns redaction, rotation and the open-run pointer. Skipped
    when the script is absent. Returns the reply the entry printed (a dict with
    `systemMessage`, or `decision`/`reason` on a block) or None when there is
    none. With `ensemble.sunstoneMetrics` on, the payload carries `deadline_ms`
    (epoch ms, now + 45s) and the router waits up to 45s; otherwise it adds
    nothing and waits 3s. Never raises.
    """
    try:
        root = os.path.abspath(cwd) if cwd else os.getcwd()
        script = os.path.join(root, ".claude", "hooks", "command-log.js")
        if not os.path.isfile(script):
            return None
        parts = prompt.strip().split(None, 1)
        payload = {
            "cwd": root,
            "session_id": session_id,
            "command": command,
            "arguments": parts[1].strip() if len(parts) > 1 else "",
        }
        wait = START_WAIT_SECONDS
        if lifecycle_hooks_on(root):
            wait = LIFECYCLE_START_WAIT_SECONDS
            # One clock reading serves both the library's budget and the wait.
            payload["deadline_ms"] = int(time.time() * 1000) + wait * 1000
        proc = subprocess.run(
            ["node", script, "start"],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            timeout=wait,
        )
        return _parse_start_reply(getattr(proc, "stdout", None))
    except Exception:
        return None


def record_command_usage(cwd: str, raw_session_id: object, prompt: str) -> None:
    """Hand a typed framework slash command to usage-telemetry.js as a `command` line.

    Node owns the line (name check, on/off decision, append), so the router never
    writes JSON itself. Only the prompt's first word travels, so arguments never
    reach the telemetry process. Framework commands only (OQ-1: not every slash
    command, unlike Sunstone). Skipped when the script is absent; output is
    captured so the hook's stdout is untouched. Never raises.
    """
    try:
        if not is_slash_command(prompt):
            return
        first_word = prompt.split(None, 1)[0]
        if not _is_framework_owned_command(first_word, cwd):
            return
        root = os.path.abspath(cwd) if cwd else os.getcwd()
        script = os.path.join(root, ".claude", "hooks", "usage-telemetry.js")
        if not os.path.isfile(script):
            return
        payload = {
            "hook_event_name": "UserPromptSubmit",
            "cwd": root,
            "prompt": first_word,
        }
        if isinstance(raw_session_id, str):
            payload["session_id"] = raw_session_id
        subprocess.run(
            ["node", script],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            timeout=3,
        )
    except Exception:
        pass


def _parse_iso_ts(ts: object):
    """Parse an ISO-8601 timestamp, accepting both `Z` and `+00:00` suffixes.

    Returns a tz-aware `datetime`, or `None` if `ts` isn't a parseable string.
    Naive results (no offset at all) are assumed UTC, matching `_active_is_stale`.
    """
    if not isinstance(ts, str):
        return None
    s = ts[:-1] + "+00:00" if ts.endswith("Z") else ts
    try:
        parsed = datetime.fromisoformat(s)
    except (ValueError, TypeError):
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed


def _tail_read(path: str, max_bytes: int = 65536) -> str:
    """Read the last `max_bytes` of `path`, dropping a partial first line.

    Bounded and cheap by design: the router runs on every prompt, and this is
    only reached at all when an `active` record has already aged past the
    ceiling. Any failure (missing file, unreadable) degrades to "" rather than
    raising -- consistent with this hook's never-block posture.
    """
    try:
        size = os.path.getsize(path)
        with open(path, "rb") as f:
            if size > max_bytes:
                # Read one byte before the window so a window that starts exactly
                # on a line boundary keeps that (complete) first line.
                f.seek(size - max_bytes - 1)
                data = f.read()
                nl = data.find(b"\n")
                data = data[nl + 1 :] if nl != -1 else b""
            else:
                data = f.read()
        return data.decode("utf-8", errors="replace")
    except OSError:
        return ""


def _safe_feature_dir(name: object) -> str:
    """`name` as a single safe path component (`ledgerPath()`'s rule), else ""."""
    if not isinstance(name, str) or not name:
        return ""
    base = os.path.basename(name)
    if base.lower().endswith(".md"):
        base = base[: -len(".md")]
    if base and base not in (".", "..") and "/" not in base and "\\" not in base:
        return base
    return ""


def _ledger_paths(cwd: str, record_feature: object = None) -> list:
    """Ledger file paths to read, mirroring `dispatch-ledger.js`'s `ledgerPath()`.

    Per-feature (`.trd-state/<feature>/dispatch.jsonl`) when `current.json`
    names a TRD whose basename is a safe single path component, PLUS the
    feature the run-state record was opened under (a command such as
    `/create-trd` or `/plan` repoints `current.json` mid-run, so rows written
    before the switch -- including an open agent's `start` -- live in the
    previous feature's ledger), PLUS the shared `.trd-state/_dispatch.jsonl`
    always -- the same agent's start/stop rows can land in any of these.
    """
    root = os.path.abspath(cwd) if cwd else os.getcwd()
    state_dir = os.path.join(root, ".trd-state")
    paths = []
    try:
        with open(os.path.join(state_dir, "current.json"), "r", encoding="utf-8") as f:
            current = json.load(f)
        base = _safe_feature_dir(current.get("trd") if isinstance(current, dict) else None)
        if base:
            paths.append(os.path.join(state_dir, base, "dispatch.jsonl"))
    except Exception:
        pass  # absent or unreadable current.json -> record's feature + shared ledger
    opened_under = _safe_feature_dir(record_feature)
    if opened_under:
        opened_path = os.path.join(state_dir, opened_under, "dispatch.jsonl")
        if opened_path not in paths:
            paths.append(opened_path)
    shared = os.path.join(state_dir, "_dispatch.jsonl")
    if shared not in paths:
        paths.append(shared)
    return paths


def _read_ledger_rows(cwd: str, session_id: str, record_feature: object = None) -> list:
    """Rows from every ledger path, filtered to `session_id`.

    Malformed lines are skipped, not raised on -- a truncated final line from
    a killed process must not blind the reader to every row before it (same
    posture as `dispatch-ledger.js`'s `readRows()`).
    """
    rows = []
    for ledger_path in _ledger_paths(cwd, record_feature):
        text = _tail_read(ledger_path)
        if not text:
            continue
        for line in text.split("\n"):
            line = line.strip()
            if not line:
                continue
            try:
                row = json.loads(line)
            except ValueError:
                continue
            if isinstance(row, dict) and row.get("session_id") == session_id:
                rows.append(row)
    return rows


def _last_sign_of_life_is_fresh(
    cwd: str, session_id: str, ts: object, record_feature: object = None
) -> bool:
    """True when this session's dispatch ledger shows the command still alive.

    The last sign of life is the later of `ts` (the record's own open time,
    never rewritten) and the newest ledger row for this session timestamped at
    or after `ts`. An agent whose LAST row since `ts` is a `start` (the same
    "last event wins" reading as `dispatch-ledger.js`'s `openAgents()`, so an
    agent resumed after a `stop` counts as running again) additionally counts
    as alive RIGHT NOW, provided that start is less than
    OPEN_AGENT_LIVENESS_CEILING_SECONDS old -- a stranded row from before `ts`
    is excluded by the `ts` filter itself, so it cannot revive an unrelated
    later run.
    """
    record_ts = _parse_iso_ts(ts)
    if record_ts is None or not session_id:
        return False

    relevant = []
    for row in _read_ledger_rows(cwd, session_id, record_feature):
        row_ts = _parse_iso_ts(row.get("ts"))
        agent_id = row.get("agent_id")
        event = row.get("event")
        if row_ts is None or row_ts < record_ts or not agent_id or not event:
            continue
        relevant.append((row_ts, agent_id, event))

    if not relevant:
        return False

    now = datetime.now(timezone.utc)

    # Rows come from up to three files; order by time so "last event" is real.
    relevant.sort(key=lambda r: r[0])
    last_by_agent = {}
    for row_ts, agent_id, event in relevant:
        last_by_agent[agent_id] = (row_ts, event)

    for row_ts, event in last_by_agent.values():
        open_for = abs((now - row_ts).total_seconds())
        if event == "start" and open_for < OPEN_AGENT_LIVENESS_CEILING_SECONDS:
            return True

    last_sign_of_life = max(record_ts, relevant[-1][0])
    age = (now - last_sign_of_life).total_seconds()
    return abs(age) <= ACTIVE_RUN_CEILING_SECONDS


def _active_is_stale(ts: object) -> bool:
    """True when an `active` record is older than ACTIVE_RUN_CEILING_SECONDS.

    An unparseable or absent timestamp counts as stale: the record cannot be
    shown to be current, so it is treated as stale ("unknown", pause check
    skipped) per D12.
    """
    recorded = _parse_iso_ts(ts)
    if recorded is None:
        return True
    age = (datetime.now(timezone.utc) - recorded).total_seconds()
    return age > ACTIVE_RUN_CEILING_SECONDS or age < -ACTIVE_RUN_CEILING_SECONDS


def write_command_run_state(path: str, state: dict) -> bool:
    """Atomically write `state` to `path` (temp file + rename).

    Returns True on success, False on any failure — the caller degrades to
    `state=unknown` rather than propagating the exception (NFR-1 keeps the
    single exception handler in `main()` reserved for the truly unexpected).
    """
    try:
        directory = os.path.dirname(path)
        os.makedirs(directory, exist_ok=True)
        fd, tmp_path = tempfile.mkstemp(dir=directory, prefix=".tmp-", suffix=".json")
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump(state, f)
            os.replace(tmp_path, path)
        except Exception:
            try:
                os.unlink(tmp_path)
            except OSError:
                pass
            raise
        return True
    except Exception:
        return False


def derive_feature(cwd: str) -> str:
    """Return the in-flight feature name from `.trd-state/current.json`, or "".

    Matches the convention already used by `notify-complete.sh`'s
    `NOTIFY_FEATURE`: the basename of the `trd` path, minus its extension.
    """
    try:
        root = os.path.abspath(cwd) if cwd else os.getcwd()
        current_path = os.path.join(root, ".trd-state", "current.json")
        with open(current_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        trd = data.get("trd", "") if isinstance(data, dict) else ""
        if not trd:
            return ""
        name, _ext = os.path.splitext(os.path.basename(trd))
        return name
    except Exception:
        return ""


# --- local records ref fallback (readers-fall-back-to-the-ref) -------------------------
# `.trd-state/<slug>/` may be absent in a fresh checkout while the feature's records live
# on the local ref `refs/ensemble/records/<slug>` (see packages/core/lib/record-ref.js).
# This hook reads that ref in memory, local only: it never fetches and never fails.

_RECORDS_REF_PREFIX = "refs/ensemble/records/"
_SAFE_SLUG_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]*$")  # Forge's slug rule
_GIT_TIMEOUT_SECONDS = 2
_NON_RECORD_NAMES = ("dispatch.jsonl", "implement.lock", ".DS_Store")
_TMP_FILE_RE = re.compile(r"\.tmp\.\d+\.\d+$")  # implement-state.js atomic-save temps
_MAX_RECORD_BYTES = 10 * 1024 * 1024  # record-ref.js MAX_FILE_BYTES: larger files never ride a ref


def _git_out(root: str, args: list) -> "bytes | None":
    """stdout of `git <args>` run in `root`, or None on any failure (missing git, timeout, non-zero)."""
    try:
        env = {
            k: v
            for k, v in os.environ.items()
            if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")
        }
        r = subprocess.run(
            ["git", *args],
            cwd=root,
            env=env,
            capture_output=True,
            timeout=_GIT_TIMEOUT_SECONDS,
        )
        return r.stdout if r.returncode == 0 else None
    except Exception:
        return None


def _folder_has_records(folder: str) -> bool:
    """True when `folder` holds a record file -- record-ref.js `selectFolder`'s definition:
    not dispatch.jsonl, implement.lock, .DS_Store, a top-level record.json, findings/, evidence/,
    temp files, symlinks, or files over 10 MB."""
    try:
        for dirpath, dirnames, filenames in os.walk(folder):
            top = os.path.abspath(dirpath) == os.path.abspath(folder)
            if top:
                dirnames[:] = [d for d in dirnames if d not in ("findings", "evidence")]
            for name in filenames:
                if name in _NON_RECORD_NAMES or _TMP_FILE_RE.search(name):
                    continue
                if top and name == "record.json":
                    continue
                full = os.path.join(dirpath, name)
                if os.path.islink(full) or not os.path.isfile(full):
                    continue
                if os.path.getsize(full) <= _MAX_RECORD_BYTES:
                    return True
    except Exception:
        return False
    return False


def _non_empty(v: object) -> "str | None":
    return v if isinstance(v, str) and v != "" else None


def _ref_json(root: str, ref: str, name: str) -> "dict | None":
    """A JSON object blob `name` from the local ref, or None."""
    raw = _git_out(root, ["cat-file", "blob", f"{ref}:{name}"])
    if raw is None:
        return None
    try:
        j = json.loads(raw.decode("utf-8"))
    except Exception:
        return None
    return j if isinstance(j, dict) else None


def _ref_matches_session(root: str, ref: str) -> bool:
    """record-ref.js `sameFeature`: same non-null forge_feature_id, or -- when either id is
    null -- the same non-null branch. A ref with no readable record.json matches nothing."""
    tip = _ref_json(root, ref, "record.json")
    if tip is None:
        return False
    ti = _non_empty(tip.get("forge_feature_id"))
    mi = _non_empty(os.environ.get("FORGE_FEATURE_ID"))
    if ti and mi:
        return ti == mi
    tb = _non_empty(tip.get("branch"))
    out = _git_out(root, ["symbolic-ref", "-q", "HEAD"])
    head = out.decode("utf-8", "replace").strip() if out else ""
    mb = head[len("refs/heads/"):] if head.startswith("refs/heads/") else None
    return bool(tb and mb and tb == mb)


def _in_flight_from_ref(root: str, feature: str) -> str:
    """`feature_in_flight`'s answer from the local records ref; `feature` when there is no
    usable ref (a ref read error is "no record", never "closed")."""
    if not _SAFE_SLUG_RE.match(feature) or ".." in feature:
        return feature
    ref = _RECORDS_REF_PREFIX + feature
    if not _ref_matches_session(root, ref):
        return feature
    if _git_out(root, ["cat-file", "-e", f"{ref}:closed.json"]) is not None:
        return ""
    impl = _ref_json(root, ref, "implement.json")
    if impl is None:
        return feature
    tasks = impl.get("tasks", {}) or {}
    if tasks and all(isinstance(t, dict) and t.get("status") == "success" for t in tasks.values()):
        return ""
    return feature


def feature_in_flight(cwd: str) -> str:
    """Return the feature name ONLY while its work is genuinely unfinished, else "".

    `derive_feature()` answers "what does current.json point at", which is the right
    question for the ENSEMBLE_COMMAND marker. It is the WRONG question for the in-flight
    amendment hint: `current.json` is nulled only in the checkout where the feature
    was closed (by `/close-feature` or a passing `/audit-build`), and any other
    checkout still has it populated. Relying on `current.json` alone would keep
    steering an ordinary conversational turn toward /amend against a feature the owner
    already closed, in a different checkout, months ago.

    Two terminators, both read from disk rather than remembered:
      - `.trd-state/<feature>/closed.json` exists -- checked first, because an
        abandoned feature has a close record and no implement.json
      - every task in .trd-state/<feature>/implement.json is `success`

    `docs/TRD/completed/` is no longer a terminator: since `process.md`'s "docs are
    kept as-built rather than archived" change, TRDs stay where they are and nothing
    moves into that directory on close. `closed.json` (written by `/close-feature`
    and a passing `/audit-build`) is the only record a feature actually closed.

    A feature with NO implement.json AND no closed.json is still in flight: that is
    the PRD/TRD authoring stage, where an amendment to the document being written is
    exactly right.
    """
    feature = derive_feature(cwd)
    if not feature:
        return ""
    try:
        root = os.path.abspath(cwd) if cwd else os.getcwd()
        # Per-folder fallback: only a folder with no record file defers to the local ref.
        if not _folder_has_records(os.path.join(root, ".trd-state", feature)):
            return _in_flight_from_ref(root, feature)
        if os.path.exists(os.path.join(root, ".trd-state", feature, "closed.json")):
            return ""
        impl = os.path.join(root, ".trd-state", feature, "implement.json")
        if not os.path.exists(impl):
            return feature
        with open(impl, "r", encoding="utf-8") as f:
            tasks = (json.load(f) or {}).get("tasks", {}) or {}
        if tasks and all(
            isinstance(t, dict) and t.get("status") == "success" for t in tasks.values()
        ):
            return ""
    except Exception:
        return feature  # unreadable state is not evidence the work is done
    return feature


# A marker value must be a single whitespace-free, `=`-free token, or it stops
# being one `key=value` field and becomes several. `command` is already safe by
# construction (it is `prompt.split()[0]`), but `feature` is the basename of a
# path read from `.trd-state/current.json` — a TRD filename containing a space
# would let a crafted `feature=` value append a second, forged
# `state=... session=...` pair to the line the judge parses. Values that fail
# the check are dropped rather than escaped: the field is optional, so losing
# it degrades the marker's detail, never its structure.
_MARKER_VALUE_RE = re.compile(r"^[^\s=]+$")


def is_safe_marker_value(value: object) -> bool:
    """True when `value` can appear as a marker field value without splitting it."""
    return isinstance(value, str) and bool(_MARKER_VALUE_RE.match(value))


def build_marker(session_marker: str, state: str, command=None, feature=None) -> str:
    """Build the one-line `ENSEMBLE_COMMAND` marker (D2).

    `command=` and `feature=` are included only when `state == "active"`, the
    respective value is known, and it is a safe single token.
    """
    parts = [f"ENSEMBLE_COMMAND state={state}", f"session={session_marker}"]
    if state == "active":
        if command and is_safe_marker_value(command):
            parts.append(f"command={command}")
        if feature and is_safe_marker_value(feature):
            parts.append(f"feature={feature}")
    return " ".join(parts)


def resolve_marker_fields(
    prompt: str, cwd: str, raw_session_id: object, reply: dict = None
) -> tuple:
    """Compute (state, command, feature, session_marker) for this prompt.

    `reply` is an optional out-parameter (the return tuple is unpacked by many
    callers, so the start reply cannot ride it): when given, it is filled with
    the start reply's `systemMessage` and, on a block, `decision` and `reason`.
    On a block the run state is written back to `none`, because the command
    never runs.

    On a slash-command prompt with a usable session id, this WRITES the
    `active` run-state record (the router is the state's opening writer) and
    reflects that write back in the returned state. A write failure degrades
    to "unknown" rather than reporting a stale/incorrect "active".

    Never raises: an invalid or missing session id degrades to
    `session_marker="unknown"` / `state="unknown"`, which the Stop judge
    treats as "cannot match this session" (D5) — the session id simply never
    reaches the filesystem (OBJ-SEC1).
    """
    session_id = sanitize_session_id(raw_session_id)
    session_marker = session_id if session_id else "unknown"

    if not session_id:
        return "unknown", None, None, session_marker

    # Only this framework's own commands open a run: a command that is not one
    # of ours (`/forge-inbox`, `/code-review`) never calls notify-complete.sh, so
    # nothing would close its run and the pause check would fire on a session
    # that is not running an Ensemble command. It reads the existing state instead.
    if is_slash_command(prompt) and _is_framework_owned_command(
        prompt.strip().split()[0], cwd
    ):
        command = prompt.strip().split()[0]
        feature = derive_feature(cwd) or None
        state_record = {
            "state": "active",
            "command": command,
            "ts": datetime.now(timezone.utc).isoformat(),
        }
        if feature:
            state_record["feature"] = feature
        path = command_run_state_path(cwd, session_id)
        wrote = write_command_run_state(path, state_record)
        # Logged whether or not the state write succeeded; never alters the result.
        start_reply = log_command_start(cwd, session_id, command, prompt)
        if start_reply:
            if reply is not None:
                reply.update(start_reply)
            if start_reply.get("decision") == "block":
                write_command_run_state(path, {"state": "none"})
                return "none", None, None, session_marker
        if wrote:
            return "active", command, feature, session_marker
        return "unknown", None, None, session_marker

    path = command_run_state_path(cwd, session_id)
    state, command, feature = read_command_run_state(path, cwd, session_id)
    return state, command, feature, session_marker


def main() -> None:
    """Main entry point for the router hook."""
    config = load_config()
    start_reply = {}
    try:
        if config.disabled:
            log_debug(config, "ROUTER_DISABLE set; emitting empty context")
            write_output(build_output(""))
            sys.exit(0)

        input_data = read_input()
        prompt = input_data.get("prompt", "") if isinstance(input_data, dict) else ""
        cwd = input_data.get("cwd", "") if isinstance(input_data, dict) else ""
        raw_session_id = (
            input_data.get("session_id", "") if isinstance(input_data, dict) else ""
        )

        # The marker's own suppression conditions (empty prompt / unscaffolded
        # project) are evaluated independently of `should_skip()`'s slash-command
        # short-circuit — see the ordering note on `should_skip()`. A slash
        # prompt in an unscaffolded project must still emit nothing at all,
        # not a marker with no hint.
        if is_empty_prompt(prompt) or not is_scaffolded(cwd):
            log_debug(config, f"prompt={len(prompt)} chars; skipped (no marker)")
            write_output(build_output(""))
            sys.exit(0)

        # Outside resolve_marker_fields on purpose: that function returns early on
        # an unusable session id, and a command line is still wanted ("" session).
        record_command_usage(cwd, raw_session_id, prompt)

        state, command, feature, session_marker = resolve_marker_fields(
            prompt, cwd, raw_session_id, start_reply
        )
        marker = build_marker(session_marker, state, command, feature)

        # D11: FRAMEWORK_HINT stays suppressed on slash prompts; only the
        # marker is newly emitted there. The hint decision stays delegated to
        # `should_skip()` so that function remains the single source of truth
        # for it — the two suppression conditions already handled above are
        # simply re-checked there and cannot change the outcome.
        skip_reason = should_skip(prompt, cwd)
        # IN-FLIGHT CARVE-OUT. FLOW sends every small defect to /plan, which
        # reproduces, root-causes, writes a SEPARATE light TRD (or a phased, audited one
        # when the scope earns it). When a TRD is
        # already in flight and the issue sits in ITS path, that is wrong twice over: it
        # re-designs something already understood, and forks the work into a second TRD.
        # The owner: "by the time we've finished it we've lost track of what we were
        # actually working on."
        #
        # Derived from current.json, NOT from the `feature` above. They answer different
        # questions: the marker's `feature` comes from the command-run state and means "a
        # command is running on this feature right now", which is empty on an ordinary
        # conversational turn. This carve-out has to fire on exactly those turns -- the
        # owner finds the issue while REVIEWING or TESTING, not while a command runs.
        # Empty means nothing is in flight, and /plan is then the correct answer.
        in_flight = feature_in_flight(cwd)
        hint = FRAMEWORK_HINT + (IN_FLIGHT_HINT.format(feature=in_flight) if in_flight else "")
        context = marker if skip_reason else f"{marker}\n\n{hint}"
        log_debug(
            config,
            f"prompt={len(prompt)} chars; state={state}; "
            + (f"hint skipped ({skip_reason})" if skip_reason else "injecting hint"),
        )
        output = build_output(context)
        # Start reply keys go at the top level beside hookSpecificOutput. (The
        # except path below emits an empty context and keeps only a block.)
        output.update(start_reply)
        write_output(output)
    except Exception as e:  # a router error never blocks the prompt
        log_error(f"Unexpected error: {type(e).__name__}: {e}")
        output = build_output("")
        # A start handler that already blocked has delivered the command's failed
        # end and closed its run; letting the prompt through would run it anyway.
        if start_reply.get("decision") == "block":
            output.update(start_reply)
        write_output(output)

    sys.exit(0)


if __name__ == "__main__":
    main()
