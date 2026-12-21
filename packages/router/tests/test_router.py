#!/usr/bin/env python3
"""
Tests for the slimmed UserPromptSubmit router hook.

The router no longer does keyword matching; it injects a single static
"leverage the framework" reminder. These tests cover the retained helpers and
drive the hook end-to-end as a real hook (subprocess + stdin), so they stay
decoupled from internal implementation details.

Run with: python -m pytest tests/test_router.py -v
"""

import ast
import json
import os
import re
from datetime import datetime, timedelta, timezone
import subprocess
import sys

import pytest

HOOKS_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "hooks"
)
ROUTER_PATH = os.path.join(HOOKS_DIR, "router.py")
sys.path.insert(0, HOOKS_DIR)

from router import (  # noqa: E402
    record_command_usage,
    ACTIVE_RUN_CEILING_SECONDS,
    Config,
    FRAMEWORK_HINT,
    IN_FLIGHT_HINT,
    build_marker,
    build_output,
    command_run_state_path,
    derive_feature,
    feature_in_flight,
    is_empty_prompt,
    is_scaffolded,
    is_slash_command,
    load_config,
    read_command_run_state,
    read_input,
    resolve_marker_fields,
    sanitize_session_id,
    should_skip,
    write_command_run_state,
)


def run_hook(stdin: str, env_overrides=None):
    """Invoke router.py as a real hook; return (exit_code, parsed_stdout_json)."""
    env = os.environ.copy()
    # Clear router env so the parent's settings don't leak into the test.
    for key in ("ROUTER_DEBUG", "ROUTER_DISABLE"):
        env.pop(key, None)
    if env_overrides:
        env.update(env_overrides)
    proc = subprocess.run(
        [sys.executable, ROUTER_PATH],
        input=stdin,
        capture_output=True,
        text=True,
        env=env,
    )
    parsed = json.loads(proc.stdout) if proc.stdout.strip() else None
    return proc.returncode, parsed


def context_of(output: dict) -> str:
    return output["hookSpecificOutput"]["additionalContext"]


def add_framework_command(root, name):
    """Vendor a framework command file (one that closes its own run)."""
    commands = root / ".claude" / "commands"
    commands.mkdir(parents=True, exist_ok=True)
    (commands / f"{name}.md").write_text("run .claude/hooks/notify-complete.sh\n")


@pytest.fixture
def scaffolded_project(tmp_path):
    """A tmp_path that satisfies `is_scaffolded()` (has `.claude/rules/`)."""
    (tmp_path / ".claude" / "rules").mkdir(parents=True)
    add_framework_command(tmp_path, "implement-trd")
    return tmp_path


# === load_config ===
class TestConfig:
    def test_defaults(self, monkeypatch):
        monkeypatch.delenv("ROUTER_DEBUG", raising=False)
        monkeypatch.delenv("ROUTER_DISABLE", raising=False)
        cfg = load_config()
        assert cfg.debug is False
        assert cfg.disabled is False

    @pytest.mark.parametrize("val", ["1", "true", "TRUE", "yes", "on"])
    def test_debug_truthy(self, monkeypatch, val):
        monkeypatch.setenv("ROUTER_DEBUG", val)
        assert load_config().debug is True

    @pytest.mark.parametrize("val", ["0", "false", "", "no"])
    def test_debug_falsy(self, monkeypatch, val):
        monkeypatch.setenv("ROUTER_DEBUG", val)
        assert load_config().debug is False

    def test_disable_truthy(self, monkeypatch):
        monkeypatch.setenv("ROUTER_DISABLE", "1")
        assert load_config().disabled is True


# === read_input ===
class _Stdin:
    def __init__(self, data):
        self._data = data

    def read(self):
        return self._data


class TestReadInput:
    def test_valid_json(self, monkeypatch):
        monkeypatch.setattr("sys.stdin", _Stdin('{"prompt": "hi", "cwd": "/x"}'))
        assert read_input() == {"prompt": "hi", "cwd": "/x"}

    def test_empty(self, monkeypatch):
        monkeypatch.setattr("sys.stdin", _Stdin(""))
        assert read_input() == {}

    def test_invalid_json(self, monkeypatch):
        monkeypatch.setattr("sys.stdin", _Stdin("{not json"))
        assert read_input() == {}

    def test_non_object_json(self, monkeypatch):
        monkeypatch.setattr("sys.stdin", _Stdin("[1, 2, 3]"))
        assert read_input() == {}


# === build_output ===
class TestBuildOutput:
    def test_envelope(self):
        out = build_output("hello")
        assert out == {
            "hookSpecificOutput": {
                "hookEventName": "UserPromptSubmit",
                "additionalContext": "hello",
            }
        }


# === is_empty_prompt / is_slash_command / is_scaffolded ===
class TestPromptPredicates:
    @pytest.mark.parametrize("prompt", ["", "   ", "\n\t  \n"])
    def test_is_empty_prompt_true(self, prompt):
        assert is_empty_prompt(prompt) is True

    @pytest.mark.parametrize("prompt", ["hi", "  /implement-trd  ", "x"])
    def test_is_empty_prompt_false(self, prompt):
        assert is_empty_prompt(prompt) is False

    @pytest.mark.parametrize("prompt", ["/implement-trd", "  /fix now"])
    def test_is_slash_command_true(self, prompt):
        assert is_slash_command(prompt) is True

    @pytest.mark.parametrize("prompt", ["implement the login page", "not / a command"])
    def test_is_slash_command_false(self, prompt):
        assert is_slash_command(prompt) is False

    def test_is_scaffolded_true_with_rules_dir(self, scaffolded_project):
        assert is_scaffolded(str(scaffolded_project)) is True

    def test_is_scaffolded_true_with_trd_state_dir(self, tmp_path):
        (tmp_path / ".trd-state").mkdir()
        assert is_scaffolded(str(tmp_path)) is True

    def test_is_scaffolded_false_when_neither_marker_present(self, tmp_path):
        assert is_scaffolded(str(tmp_path)) is False

    def test_is_scaffolded_true_when_cwd_falsy(self):
        # Historical should_skip behaviour: an absent cwd can't be checked,
        # so it is treated as scaffolded rather than blocking the hint/marker.
        assert is_scaffolded("") is True


# === should_skip (unchanged FRAMEWORK_HINT-suppression contract) ===
class TestShouldSkip:
    def test_empty_prompt_skipped(self):
        assert should_skip("", "/x") == "empty prompt"

    def test_slash_command_skipped(self):
        assert should_skip("/implement-trd", "/x") == (
            "slash command carries its own instructions"
        )

    def test_unscaffolded_skipped(self, tmp_path):
        assert should_skip("hello", str(tmp_path)) == (
            "no ensemble scaffolding in project"
        )

    def test_scaffolded_plain_prompt_not_skipped(self, scaffolded_project):
        assert should_skip("hello", str(scaffolded_project)) == ""


# === sanitize_session_id ===
class TestSanitizeSessionId:
    @pytest.mark.parametrize(
        "session_id",
        ["8f3c1a2b-0000-0000-0000-000000000000", "sess_01.abc-9", "a", "A1_b.2-C"],
    )
    def test_valid_ids_pass_through(self, session_id):
        assert sanitize_session_id(session_id) == session_id

    @pytest.mark.parametrize(
        "session_id",
        [
            "../../etc/passwd",
            "a/b",
            "a b",
            "sess;rm -rf",
            "$(whoami)",
            "",
            None,
            12345,
            ["a"],
        ],
    )
    def test_invalid_ids_rejected(self, session_id):
        assert sanitize_session_id(session_id) == ""


# === command_run_state_path ===
class TestCommandRunStatePath:
    def test_path_shape(self, tmp_path):
        path = command_run_state_path(str(tmp_path), "sess-1")
        assert path == str(
            tmp_path / ".trd-state" / "_command-runs" / "sess-1.json"
        )

    def test_falls_back_to_getcwd_when_cwd_falsy(self, monkeypatch, tmp_path):
        monkeypatch.chdir(tmp_path)
        path = command_run_state_path("", "sess-1")
        assert path == str(
            tmp_path / ".trd-state" / "_command-runs" / "sess-1.json"
        )


# === read_command_run_state ===
class TestReadCommandRunState:
    def test_missing_file_reads_as_none(self, tmp_path):
        path = str(tmp_path / "nope.json")
        assert read_command_run_state(path) == ("none", None, None)

    def test_active_file_reads_back(self, tmp_path):
        path = tmp_path / "state.json"
        path.write_text(
            json.dumps(
                {
                    "state": "active",
                    "command": "/implement-trd",
                    "feature": "auth",
                    "ts": datetime.now(timezone.utc).isoformat(),
                }
            )
        )
        assert read_command_run_state(str(path)) == (
            "active",
            "/implement-trd",
            "auth",
        )

    def test_none_file_reads_back(self, tmp_path):
        path = tmp_path / "state.json"
        path.write_text(json.dumps({"state": "none"}))
        assert read_command_run_state(str(path)) == ("none", None, None)

    def test_malformed_json_reads_as_unknown(self, tmp_path):
        path = tmp_path / "state.json"
        path.write_text("{ not json at all")
        assert read_command_run_state(str(path)) == ("unknown", None, None)

    def test_non_object_json_reads_as_unknown(self, tmp_path):
        path = tmp_path / "state.json"
        path.write_text(json.dumps([1, 2, 3]))
        assert read_command_run_state(str(path)) == ("unknown", None, None)

    def test_unrecognised_state_value_reads_as_unknown(self, tmp_path):
        path = tmp_path / "state.json"
        path.write_text(json.dumps({"state": "definitely-not-a-real-state"}))
        assert read_command_run_state(str(path)) == ("unknown", None, None)


# === write_command_run_state ===
class TestWriteCommandRunState:
    def test_writes_and_is_readable(self, tmp_path):
        path = str(tmp_path / "_command-runs" / "sess.json")
        ok = write_command_run_state(
            path,
            {
                "state": "active",
                "command": "/x",
                "ts": datetime.now(timezone.utc).isoformat(),
            },
        )
        assert ok is True
        assert read_command_run_state(path) == ("active", "/x", None)

    def test_stale_active_degrades_to_unknown(self, tmp_path):
        """A run older than the ceiling is not believable — guard back ON (D12).

        This is the common case, not an edge one: the router opens a run for ANY
        "/" prompt, but only ensemble commands close it. Without this, one
        /code-review suppresses Judgment B for the rest of the session.
        """
        path = tmp_path / "state.json"
        old = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 60)
        path.write_text(
            json.dumps({"state": "active", "command": "/code-review", "ts": old.isoformat()})
        )
        assert read_command_run_state(str(path)) == ("unknown", None, None)

    def test_fresh_active_is_honoured(self, tmp_path):
        path = tmp_path / "state.json"
        fresh = datetime.now(timezone.utc) - timedelta(seconds=5)
        path.write_text(
            json.dumps({"state": "active", "command": "/implement-trd", "ts": fresh.isoformat()})
        )
        assert read_command_run_state(str(path)) == ("active", "/implement-trd", None)

    def test_active_without_ts_degrades_to_unknown(self, tmp_path):
        """Cannot be shown current, so it is not treated as current."""
        path = tmp_path / "state.json"
        path.write_text(json.dumps({"state": "active", "command": "/x"}))
        assert read_command_run_state(str(path)) == ("unknown", None, None)

    def test_active_with_unparseable_ts_degrades_to_unknown(self, tmp_path):
        path = tmp_path / "state.json"
        path.write_text(json.dumps({"state": "active", "command": "/x", "ts": "not-a-date"}))
        assert read_command_run_state(str(path)) == ("unknown", None, None)

    def test_closed_state_is_unaffected_by_age(self, tmp_path):
        """`none` means closed; age is irrelevant and must not flip it to unknown."""
        path = tmp_path / "state.json"
        old = datetime.now(timezone.utc) - timedelta(days=30)
        path.write_text(json.dumps({"state": "none", "ts": old.isoformat()}))
        assert read_command_run_state(str(path)) == ("none", None, None)

    def test_leaves_no_temp_file_behind(self, tmp_path):
        directory = tmp_path / "_command-runs"
        path = str(directory / "sess.json")
        write_command_run_state(path, {"state": "none"})
        assert sorted(os.listdir(directory)) == ["sess.json"]

    def test_failure_to_create_directory_returns_false(self, tmp_path):
        # A FILE sits where a directory needs to be created, so os.makedirs
        # fails deterministically on every platform.
        blocker = tmp_path / "blocked"
        blocker.write_text("not a directory")
        path = str(blocker / "sub" / "sess.json")
        ok = write_command_run_state(path, {"state": "active"})
        assert ok is False


# === read_command_run_state: liveness extension (FIX-001) ===
#
# A stale `active` record (older than ACTIVE_RUN_CEILING_SECONDS) is normally
# demoted to "unknown". These tests cover the one exception: a framework-owned
# command (one whose `.claude/commands/<name>.md` calls notify-complete.sh)
# whose session still shows dispatch-ledger activity since the record's `ts`
# stays "active" instead — see docs/TRD/command-run-liveness.md, FIX-001.
class TestReadCommandRunStateLiveness:
    """Nine cases from the FIX-001 acceptance criteria, plus a read-only proof."""

    @staticmethod
    def _make_project(tmp_path, command="/implement-trd", owned=True):
        """A tmp_path scaffolded project with (optionally) a framework-owned command file."""
        (tmp_path / ".claude" / "commands").mkdir(parents=True)
        if owned:
            name = command.lstrip("/")
            (tmp_path / ".claude" / "commands" / f"{name}.md").write_text(
                "... calls .claude/hooks/notify-complete.sh at the end ...\n"
            )
        return tmp_path

    @staticmethod
    def _state_path(tmp_path, session_id="sess-1"):
        return tmp_path / ".trd-state" / "_command-runs" / f"{session_id}.json"

    @staticmethod
    def _write_state(tmp_path, command, ts, session_id="sess-1", state="active"):
        path = TestReadCommandRunStateLiveness._state_path(tmp_path, session_id)
        path.parent.mkdir(parents=True, exist_ok=True)
        record = {"state": state, "command": command, "ts": ts.isoformat()}
        path.write_text(json.dumps(record))
        return path

    @staticmethod
    def _write_ledger_row(tmp_path, ts, session_id="sess-1", event="stop", agent_id="a1"):
        ledger = tmp_path / ".trd-state" / "_dispatch.jsonl"
        ledger.parent.mkdir(parents=True, exist_ok=True)
        row = {
            "ts": ts.isoformat().replace("+00:00", "Z"),
            "event": event,
            "agent_id": agent_id,
            "session_id": session_id,
        }
        with open(ledger, "a", encoding="utf-8") as f:
            f.write(json.dumps(row) + "\n")

    def _snapshot(self, path):
        return path.read_bytes() if path.exists() else None

    def test_1_recent_ledger_row_after_ts_reads_active(self, tmp_path):
        self._make_project(tmp_path)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/implement-trd", stale_ts)
        recent = datetime.now(timezone.utc) - timedelta(minutes=5)
        self._write_ledger_row(tmp_path, recent)
        before = self._snapshot(path)

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("active", "/implement-trd", None)
        assert self._snapshot(path) == before

    def test_2_ledger_row_older_than_ceiling_reads_unknown(self, tmp_path):
        self._make_project(tmp_path)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/implement-trd", stale_ts)
        too_old = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 60)
        self._write_ledger_row(tmp_path, too_old)
        before = self._snapshot(path)

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("unknown", None, None)
        assert self._snapshot(path) == before

    def test_3_open_agent_started_after_ts_under_4h_reads_active(self, tmp_path):
        self._make_project(tmp_path)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/implement-trd", stale_ts)
        # Started 45 minutes ago (older than the 30-min ceiling) but still
        # running (no stop row) and less than 4 hours old -> counts as alive now.
        started = datetime.now(timezone.utc) - timedelta(minutes=45)
        self._write_ledger_row(tmp_path, started, event="start", agent_id="open-1")
        before = self._snapshot(path)

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("active", "/implement-trd", None)
        assert self._snapshot(path) == before

    def test_4_open_agent_started_before_ts_reads_unknown(self, tmp_path):
        self._make_project(tmp_path)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/implement-trd", stale_ts)
        # This agent's start predates the run's own ts -- a stranded row from
        # an earlier command, must not revive this run.
        started_before_ts = stale_ts - timedelta(minutes=10)
        self._write_ledger_row(tmp_path, started_before_ts, event="start", agent_id="stale-1")
        before = self._snapshot(path)

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("unknown", None, None)
        assert self._snapshot(path) == before

    def test_5_recent_rows_for_a_different_session_read_unknown(self, tmp_path):
        self._make_project(tmp_path)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/implement-trd", stale_ts)
        recent = datetime.now(timezone.utc) - timedelta(minutes=5)
        self._write_ledger_row(tmp_path, recent, session_id="sess-OTHER")
        before = self._snapshot(path)

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("unknown", None, None)
        assert self._snapshot(path) == before

    def test_6_foreign_command_with_recent_rows_reads_unknown(self, tmp_path):
        self._make_project(tmp_path, command="/code-review", owned=False)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/code-review", stale_ts)
        recent = datetime.now(timezone.utc) - timedelta(minutes=5)
        self._write_ledger_row(tmp_path, recent)
        before = self._snapshot(path)

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("unknown", None, None)
        assert self._snapshot(path) == before

    def test_7_none_record_with_recent_rows_stays_none(self, tmp_path):
        self._make_project(tmp_path)
        old_ts = datetime.now(timezone.utc) - timedelta(days=1)
        path = self._write_state(tmp_path, "/implement-trd", old_ts, state="none")
        recent = datetime.now(timezone.utc) - timedelta(minutes=5)
        self._write_ledger_row(tmp_path, recent)
        before = self._snapshot(path)

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("none", None, None)
        assert self._snapshot(path) == before

    def test_8_no_ledger_file_reads_unknown(self, tmp_path):
        self._make_project(tmp_path)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/implement-trd", stale_ts)
        before = self._snapshot(path)

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("unknown", None, None)
        assert self._snapshot(path) == before

    def test_9_run_state_file_is_never_written_by_the_read_path(self, tmp_path):
        """Byte-for-byte proof across every case above, run once more here."""
        self._make_project(tmp_path)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/implement-trd", stale_ts)
        recent = datetime.now(timezone.utc) - timedelta(minutes=5)
        self._write_ledger_row(tmp_path, recent)
        before_bytes = path.read_bytes()
        before_mtime = path.stat().st_mtime_ns

        read_command_run_state(str(path), str(tmp_path), "sess-1")
        read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert path.read_bytes() == before_bytes
        assert path.stat().st_mtime_ns == before_mtime

    def test_agent_resumed_after_a_stop_counts_as_open(self, tmp_path):
        """Last event wins, as in openAgents(): start, stop, start again = running."""
        self._make_project(tmp_path)
        now = datetime.now(timezone.utc)
        stale_ts = now - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/implement-trd", stale_ts)
        self._write_ledger_row(tmp_path, now - timedelta(minutes=80), event="start", agent_id="r1")
        self._write_ledger_row(tmp_path, now - timedelta(minutes=70), event="stop", agent_id="r1")
        self._write_ledger_row(tmp_path, now - timedelta(minutes=45), event="start", agent_id="r1")

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("active", "/implement-trd", None)

    def test_open_agent_in_the_ledger_the_run_opened_under_counts(self, tmp_path):
        """current.json repointed mid-run: the old feature's ledger is still read."""
        self._make_project(tmp_path)
        now = datetime.now(timezone.utc)
        stale_ts = now - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._state_path(tmp_path)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps({
            "state": "active", "command": "/implement-trd",
            "ts": stale_ts.isoformat(), "feature": "old-feature",
        }))
        (tmp_path / ".trd-state" / "current.json").write_text(
            json.dumps({"trd": "docs/TRD/new-feature.md"})
        )
        old_ledger = tmp_path / ".trd-state" / "old-feature" / "dispatch.jsonl"
        old_ledger.parent.mkdir(parents=True)
        old_ledger.write_text(json.dumps({
            "ts": (now - timedelta(minutes=45)).isoformat().replace("+00:00", "Z"),
            "event": "start", "agent_id": "o1", "session_id": "sess-1",
        }) + "\n")

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("active", "/implement-trd", "old-feature")

    def test_plugin_namespaced_command_is_framework_owned(self, tmp_path):
        self._make_project(tmp_path)
        stale_ts = datetime.now(timezone.utc) - timedelta(seconds=ACTIVE_RUN_CEILING_SECONDS + 3600)
        path = self._write_state(tmp_path, "/ensemble-vnext:implement-trd", stale_ts)
        self._write_ledger_row(tmp_path, datetime.now(timezone.utc) - timedelta(minutes=5))

        result = read_command_run_state(str(path), str(tmp_path), "sess-1")

        assert result == ("active", "/ensemble-vnext:implement-trd", None)


# === derive_feature ===
class TestDeriveFeature:
    def test_reads_feature_from_current_json(self, tmp_path):
        (tmp_path / ".trd-state").mkdir()
        (tmp_path / ".trd-state" / "current.json").write_text(
            json.dumps({"trd": "docs/TRD/user-auth.md"})
        )
        assert derive_feature(str(tmp_path)) == "user-auth"

    def test_missing_current_json_returns_empty(self, tmp_path):
        assert derive_feature(str(tmp_path)) == ""

    def test_current_json_with_no_trd_key_returns_empty(self, tmp_path):
        (tmp_path / ".trd-state").mkdir()
        (tmp_path / ".trd-state" / "current.json").write_text(json.dumps({}))
        assert derive_feature(str(tmp_path)) == ""

    def test_malformed_current_json_returns_empty(self, tmp_path):
        (tmp_path / ".trd-state").mkdir()
        (tmp_path / ".trd-state" / "current.json").write_text("{ nope")
        assert derive_feature(str(tmp_path)) == ""


# === build_marker ===
class TestBuildMarker:
    def test_active_with_command_and_feature(self):
        assert build_marker("sid", "active", "/implement-trd", "auth") == (
            "ENSEMBLE_COMMAND state=active session=sid "
            "command=/implement-trd feature=auth"
        )

    def test_active_without_feature(self):
        assert build_marker("sid", "active", "/implement-trd", None) == (
            "ENSEMBLE_COMMAND state=active session=sid command=/implement-trd"
        )

    def test_none_state_omits_command_and_feature(self):
        assert build_marker("sid", "none", "/implement-trd", "auth") == (
            "ENSEMBLE_COMMAND state=none session=sid"
        )

    def test_unknown_state_omits_command_and_feature(self):
        assert build_marker("unknown", "unknown") == (
            "ENSEMBLE_COMMAND state=unknown session=unknown"
        )

    @pytest.mark.parametrize(
        "feature",
        [
            "auth state=none session=sid",  # forges a second state/session pair
            "auth\nstate=none session=sid",
            "a=b",
        ],
    )
    def test_feature_that_would_split_the_line_is_dropped(self, feature):
        # `feature` is the basename of a path read from current.json, so a
        # crafted TRD filename must not be able to append extra key=value
        # fields to the one line the judge parses (D2/D3).
        marker = build_marker("sid", "active", "/implement-trd", feature)
        assert marker == (
            "ENSEMBLE_COMMAND state=active session=sid command=/implement-trd"
        )
        assert marker.count("state=") == 1
        assert marker.count("session=") == 1


# === resolve_marker_fields ===
class TestResolveMarkerFields:
    def test_invalid_session_id_yields_unknown_and_writes_nothing(self, tmp_path):
        state, command, feature, session_marker = resolve_marker_fields(
            "/implement-trd", str(tmp_path), "../etc/passwd"
        )
        assert (state, command, feature, session_marker) == (
            "unknown",
            None,
            None,
            "unknown",
        )
        assert not (tmp_path / ".trd-state").exists()

    def test_non_framework_slash_command_does_not_write_active(self, tmp_path):
        add_framework_command(tmp_path, "implement-trd")
        state, command, feature, session_marker = resolve_marker_fields(
            "/forge-inbox", str(tmp_path), "sess-1"
        )
        assert (state, command, feature) == ("none", None, None)
        assert not (tmp_path / ".trd-state" / "_command-runs" / "sess-1.json").exists()

    def test_plugin_prefixed_framework_command_writes_active(self, tmp_path):
        add_framework_command(tmp_path, "plan")
        state, command, _, _ = resolve_marker_fields(
            "/ensemble-vnext:plan x", str(tmp_path), "sess-1"
        )
        assert state == "active"
        assert command == "/ensemble-vnext:plan"

    def test_slash_prompt_writes_active_state(self, tmp_path):
        add_framework_command(tmp_path, "implement-trd")
        state, command, feature, session_marker = resolve_marker_fields(
            "/implement-trd foo", str(tmp_path), "sess-1"
        )
        assert state == "active"
        assert command == "/implement-trd"
        assert session_marker == "sess-1"
        written = json.loads(
            (tmp_path / ".trd-state" / "_command-runs" / "sess-1.json").read_text()
        )
        assert written["state"] == "active"
        assert written["command"] == "/implement-trd"

    def test_non_slash_prompt_reads_existing_state(self, tmp_path):
        state_dir = tmp_path / ".trd-state" / "_command-runs"
        state_dir.mkdir(parents=True)
        (state_dir / "sess-1.json").write_text(json.dumps({"state": "none"}))
        state, command, feature, session_marker = resolve_marker_fields(
            "what's next?", str(tmp_path), "sess-1"
        )
        assert (state, command, feature, session_marker) == (
            "none",
            None,
            None,
            "sess-1",
        )


# === command run log start line ===
REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(ROUTER_PATH))))


def install_command_log(root):
    """Copy the Node entry and its lib into a tmp project's .claude/hooks/."""
    import shutil

    src = os.path.join(REPO_ROOT, "packages", "core", "hooks")
    dst = root / ".claude" / "hooks"
    dst.mkdir(parents=True, exist_ok=True)
    shutil.copy(os.path.join(src, "command-log.js"), dst / "command-log.js")
    shutil.copytree(os.path.join(src, "lib"), dst / "lib", dirs_exist_ok=True)


def read_log(root):
    path = root / ".trd-state" / "_command-log.jsonl"
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line]


class TestCommandLogStart:
    @pytest.fixture(autouse=True)
    def _isolate(self, monkeypatch):
        monkeypatch.delenv("CLAUDE_PROJECT_DIR", raising=False)

    def test_framework_command_writes_one_redacted_start_line(self, scaffolded_project):
        install_command_log(scaffolded_project)
        resolve_marker_fields(
            "/ensemble-vnext:implement-trd --token=sk-abcdefghijklmnop1234",
            str(scaffolded_project),
            "sess-1",
        )
        lines = read_log(scaffolded_project)
        assert len(lines) == 1
        assert lines[0]["event"] == "start"
        assert lines[0]["command"] == "implement-trd"
        assert "sk-abcdefghijklmnop1234" not in lines[0]["arguments"]

    def test_state_and_return_identical_with_script_absent(self, tmp_path_factory):
        results = []
        for with_script in (True, False):
            root = tmp_path_factory.mktemp("proj")
            (root / ".claude" / "rules").mkdir(parents=True)
            add_framework_command(root, "implement-trd")
            if with_script:
                install_command_log(root)
            ret = resolve_marker_fields("/implement-trd foo", str(root), "sess-1")
            state = json.loads(
                (root / ".trd-state" / "_command-runs" / "sess-1.json").read_text()
            )
            state.pop("ts")
            results.append((ret, state))
        assert results[0] == results[1]

    def test_non_framework_slash_command_writes_no_line(self, scaffolded_project):
        install_command_log(scaffolded_project)
        resolve_marker_fields("/code-review", str(scaffolded_project), "sess-1")
        assert read_log(scaffolded_project) == []

    def test_plain_prompt_writes_no_line(self, scaffolded_project):
        install_command_log(scaffolded_project)
        resolve_marker_fields("what next?", str(scaffolded_project), "sess-1")
        assert read_log(scaffolded_project) == []

    def test_missing_node_leaves_result_unchanged(self, scaffolded_project, monkeypatch):
        install_command_log(scaffolded_project)

        def boom(*a, **k):
            raise FileNotFoundError("node")

        monkeypatch.setattr(subprocess, "run", boom)
        state, command, _f, _m = resolve_marker_fields(
            "/implement-trd x", str(scaffolded_project), "sess-1"
        )
        assert (state, command) == ("active", "/implement-trd")

    def test_hook_stdout_identical_with_and_without_script(self, tmp_path_factory):
        outs = []
        for with_script in (True, False):
            root = tmp_path_factory.mktemp("proj")
            (root / ".claude" / "rules").mkdir(parents=True)
            add_framework_command(root, "implement-trd")
            if with_script:
                install_command_log(root)
            payload = json.dumps(
                {"prompt": "/implement-trd x", "cwd": str(root), "session_id": "s1"}
            )
            _code, out = run_hook(payload, {"CLAUDE_PROJECT_DIR": ""})
            outs.append(out)
        assert outs[0] == outs[1]


class TestStartReply:
    """The start reply `command-log.js start` prints reaches the router output."""

    @pytest.fixture(autouse=True)
    def _isolate(self, monkeypatch):
        monkeypatch.delenv("CLAUDE_PROJECT_DIR", raising=False)

    @staticmethod
    def stub(root, printed):
        hooks = root / ".claude" / "hooks"
        hooks.mkdir(parents=True, exist_ok=True)
        (hooks / "command-log.js").write_text(
            f"process.stdout.write({json.dumps(printed)});\n"
        )

    @staticmethod
    def hook(root, prompt="/implement-trd x"):
        payload = json.dumps(
            {"prompt": prompt, "cwd": str(root), "session_id": "s1"}
        )
        return run_hook(payload, {"CLAUDE_PROJECT_DIR": ""})[1]

    @staticmethod
    def set_setting(root, value):
        (root / ".claude" / "settings.json").write_text(
            json.dumps({"ensemble": {"sunstoneMetrics": value}})
        )

    def test_system_message_goes_to_top_level(self, scaffolded_project):
        self.stub(scaffolded_project, '{"systemMessage":"x"}')
        out = self.hook(scaffolded_project)
        assert out["systemMessage"] == "x"
        assert "decision" not in out
        assert context_of(out).startswith("ENSEMBLE_COMMAND state=active")

    def test_system_message_leaves_context_unchanged(self, tmp_path_factory):
        outs = []
        for printed in ('{"systemMessage":"x"}', ""):
            root = tmp_path_factory.mktemp("proj")
            (root / ".claude" / "rules").mkdir(parents=True)
            add_framework_command(root, "implement-trd")
            self.stub(root, printed)
            outs.append(self.hook(root))
        assert context_of(outs[0]) == context_of(outs[1])

    def test_block_reply_blocks_and_resets_state(self, scaffolded_project):
        self.stub(
            scaffolded_project, '{"decision":"block","reason":"no go"}'
        )
        out = self.hook(scaffolded_project)
        assert out["decision"] == "block"
        assert out["reason"] == "no go"
        state_file = (
            scaffolded_project / ".trd-state" / "_command-runs" / "s1.json"
        )
        assert json.loads(state_file.read_text()) == {"state": "none"}

    @pytest.mark.parametrize("printed", ["", "not json", "[1]", '"x"'])
    def test_empty_or_non_json_output_is_unchanged(
        self, tmp_path_factory, printed
    ):
        outs = []
        for with_stub in (True, False):
            root = tmp_path_factory.mktemp("proj")
            (root / ".claude" / "rules").mkdir(parents=True)
            add_framework_command(root, "implement-trd")
            if with_stub:
                self.stub(root, printed)
            payload = json.dumps(
                {"prompt": "/implement-trd x", "cwd": str(root), "session_id": "s1"}
            )
            env = os.environ.copy()
            env["CLAUDE_PROJECT_DIR"] = ""
            proc = subprocess.run(
                [sys.executable, ROUTER_PATH],
                input=payload,
                capture_output=True,
                text=True,
                env=env,
            )
            outs.append(proc.stdout.replace(str(root), "ROOT"))
        assert outs[0] == outs[1]

    def test_ignores_unknown_decision_and_non_string_message(
        self, scaffolded_project
    ):
        self.stub(
            scaffolded_project,
            '{"decision":"approve","systemMessage":5,"other":1}',
        )
        out = self.hook(scaffolded_project)
        assert set(out) == {"hookSpecificOutput"}

    @pytest.mark.parametrize(
        "setting", [None, False, "true", 1, "absent-file"]
    )
    def test_setting_not_true_keeps_3s_and_no_deadline(
        self, scaffolded_project, monkeypatch, setting
    ):
        install_command_log(scaffolded_project)
        if setting != "absent-file":
            self.set_setting(scaffolded_project, setting)
        calls = []

        def fake(argv, **kw):
            calls.append((argv, kw))
            return subprocess.CompletedProcess(argv, 0, "", "")

        monkeypatch.setattr(subprocess, "run", fake)
        resolve_marker_fields("/implement-trd x", str(scaffolded_project), "s1")
        (argv, kw), = [c for c in calls if c[0][-1] == "start"]
        assert kw["timeout"] == 3
        assert "deadline_ms" not in json.loads(kw["input"])

    def test_setting_true_waits_45s_with_deadline(
        self, scaffolded_project, monkeypatch
    ):
        import time

        install_command_log(scaffolded_project)
        self.set_setting(scaffolded_project, True)
        calls = []

        def fake(argv, **kw):
            calls.append((argv, kw))
            return subprocess.CompletedProcess(argv, 0, "", "")

        monkeypatch.setattr(subprocess, "run", fake)
        before = time.time()
        resolve_marker_fields("/implement-trd x", str(scaffolded_project), "s1")
        after = time.time()
        (argv, kw), = [c for c in calls if c[0][-1] == "start"]
        assert kw["timeout"] == 45
        deadline = json.loads(kw["input"])["deadline_ms"]
        assert isinstance(deadline, int)
        assert before * 1000 + 45000 - 1000 <= deadline <= after * 1000 + 45000 + 1000


# === end-to-end (subprocess) ===
class TestEndToEnd:
    def test_non_empty_prompt_injects_marker_and_hint(self, tmp_path):
        # Isolated cwd: with no "cwd" in the payload, the router falls back to
        # os.getcwd(), which — unpinned — is this repo's own working directory
        # and its real .trd-state/current.json. Whenever a feature is actually
        # in flight there (as it usually is during development), that appends
        # IN_FLIGHT_HINT after FRAMEWORK_HINT and breaks the endswith below.
        # Pin cwd to an empty, scaffolded tmp dir so the test is deterministic.
        (tmp_path / ".claude" / "rules").mkdir(parents=True)
        code, out = run_hook(
            json.dumps(
                {"prompt": "implement the login endpoint", "cwd": str(tmp_path)}
            )
        )
        assert code == 0
        assert out["hookSpecificOutput"]["hookEventName"] == "UserPromptSubmit"
        ctx = context_of(out)
        assert ctx.startswith("ENSEMBLE_COMMAND state=")
        assert ctx.endswith(FRAMEWORK_HINT)

    def test_empty_prompt_no_hint(self):
        code, out = run_hook('{"prompt": ""}')
        assert code == 0
        assert context_of(out) == ""

    def test_whitespace_prompt_no_hint(self):
        code, out = run_hook('{"prompt": "   \\n  "}')
        assert code == 0
        assert context_of(out) == ""

    def test_missing_prompt_key_no_hint(self):
        code, out = run_hook('{"cwd": "/x"}')
        assert code == 0
        assert context_of(out) == ""

    def test_disable_suppresses_hint(self):
        code, out = run_hook(
            '{"prompt": "do something"}', env_overrides={"ROUTER_DISABLE": "1"}
        )
        assert code == 0
        assert context_of(out) == ""

    def test_invalid_stdin_exits_clean(self):
        code, out = run_hook("{ totally not json")
        assert code == 0
        assert context_of(out) == ""

    def test_empty_stdin_exits_clean(self):
        code, out = run_hook("")
        assert code == 0
        assert context_of(out) == ""

    def test_output_is_valid_json(self):
        proc = subprocess.run(
            [sys.executable, ROUTER_PATH],
            input='{"prompt": "x"}',
            capture_output=True,
            text=True,
        )
        assert proc.returncode == 0
        json.loads(proc.stdout)  # parseable

    def test_hint_mentions_framework_machinery(self):
        # Guard the reminder's intent without pinning exact wording too tightly.
        assert "subagents" in FRAMEWORK_HINT.lower()
        assert "skill" in FRAMEWORK_HINT.lower()
        assert ".claude/rules" in FRAMEWORK_HINT


# === end-to-end: command-state marker (AJCS-B003) ===
class TestEndToEndCommandMarker:
    def test_marker_present_on_slash_prompt_with_no_hint(self, scaffolded_project):
        payload = json.dumps(
            {
                "prompt": "/implement-trd feature-x",
                "cwd": str(scaffolded_project),
                "session_id": "sess-slash01",
            }
        )
        code, out = run_hook(payload)
        ctx = context_of(out)
        assert code == 0
        assert ctx == (
            "ENSEMBLE_COMMAND state=active session=sess-slash01 "
            "command=/implement-trd"
        )
        assert "ENSEMBLE - orient" not in ctx

    def test_marker_plus_hint_on_plain_prompt(self, scaffolded_project):
        payload = json.dumps(
            {
                "prompt": "what should I work on next",
                "cwd": str(scaffolded_project),
                "session_id": "sess-plain01",
            }
        )
        code, out = run_hook(payload)
        ctx = context_of(out)
        assert code == 0
        first_line, rest = ctx.split("\n", 1)
        assert first_line == "ENSEMBLE_COMMAND state=none session=sess-plain01"
        assert rest.lstrip("\n") == FRAMEWORK_HINT

    def test_active_state_written_then_read_back(self, scaffolded_project):
        sid = "sess-readback01"
        run_hook(
            json.dumps(
                {
                    "prompt": "/implement-trd",
                    "cwd": str(scaffolded_project),
                    "session_id": sid,
                }
            )
        )
        code, out = run_hook(
            json.dumps(
                {
                    "prompt": "is it done yet",
                    "cwd": str(scaffolded_project),
                    "session_id": sid,
                }
            )
        )
        ctx = context_of(out)
        assert code == 0
        assert ctx.split("\n")[0] == (
            f"ENSEMBLE_COMMAND state=active session={sid} command=/implement-trd"
        )

    def test_state_none_read_from_a_closed_state_file(self, scaffolded_project):
        sid = "sess-closed01"
        state_dir = scaffolded_project / ".trd-state" / "_command-runs"
        state_dir.mkdir(parents=True)
        (state_dir / f"{sid}.json").write_text(json.dumps({"state": "none"}))
        code, out = run_hook(
            json.dumps(
                {
                    "prompt": "any status?",
                    "cwd": str(scaffolded_project),
                    "session_id": sid,
                }
            )
        )
        ctx = context_of(out)
        assert code == 0
        assert ctx.split("\n")[0] == f"ENSEMBLE_COMMAND state=none session={sid}"

    def test_state_unknown_on_unreadable_state_file(self, scaffolded_project):
        sid = "sess-corrupt01"
        state_dir = scaffolded_project / ".trd-state" / "_command-runs"
        state_dir.mkdir(parents=True)
        (state_dir / f"{sid}.json").write_text("{ this is not valid json")
        code, out = run_hook(
            json.dumps(
                {
                    "prompt": "any status?",
                    "cwd": str(scaffolded_project),
                    "session_id": sid,
                }
            )
        )
        ctx = context_of(out)
        assert code == 0
        assert ctx.split("\n")[0] == f"ENSEMBLE_COMMAND state=unknown session={sid}"

    def test_rejected_session_id_does_not_reach_filesystem(self, scaffolded_project):
        code, out = run_hook(
            json.dumps(
                {
                    "prompt": "/implement-trd",
                    "cwd": str(scaffolded_project),
                    "session_id": "../../../etc/passwd",
                }
            )
        )
        ctx = context_of(out)
        assert code == 0
        assert ctx == "ENSEMBLE_COMMAND state=unknown session=unknown"
        assert not (scaffolded_project / ".trd-state" / "_command-runs").exists()

    def test_unscaffolded_project_slash_prompt_emits_nothing(self, tmp_path):
        # Regression guard for the ordering hazard called out in the TRD: the
        # scaffolding check must be evaluated independently of the
        # slash-command hint suppression, or a slash prompt in an
        # unscaffolded project would emit a marker (and create
        # .trd-state/_command-runs/) having never checked for scaffolding.
        code, out = run_hook(
            json.dumps(
                {
                    "prompt": "/implement-trd",
                    "cwd": str(tmp_path),
                    "session_id": "sess-unscaffolded01",
                }
            )
        )
        ctx = context_of(out)
        assert code == 0
        assert ctx == ""
        assert not (tmp_path / ".trd-state").exists()

    def test_missing_session_id_reads_as_unknown(self, scaffolded_project):
        code, out = run_hook(
            json.dumps({"prompt": "hello", "cwd": str(scaffolded_project)})
        )
        ctx = context_of(out)
        assert code == 0
        assert ctx.split("\n")[0] == "ENSEMBLE_COMMAND state=unknown session=unknown"

    def test_non_string_cwd_hits_exception_handler_but_exits_clean(self):
        # cwd=123 makes os.path.abspath() raise inside main()'s try block;
        # the existing top-level exception handler (NFR-1) must still
        # produce a valid envelope and exit 0.
        code, out = run_hook(json.dumps({"prompt": "hello", "cwd": 123}))
        assert code == 0
        assert out["hookSpecificOutput"]["hookEventName"] == "UserPromptSubmit"
        assert context_of(out) == ""

    def test_disable_suppresses_marker_too(self):
        code, out = run_hook(
            json.dumps(
                {"prompt": "/implement-trd", "session_id": "sess-disabled01"}
            ),
            env_overrides={"ROUTER_DISABLE": "1"},
        )
        assert code == 0
        assert context_of(out) == ""


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-v"]))


class TestInFlightCarveOut:
    """An issue in the path of an IN-FLIGHT TRD is an amendment, not a new /plan.

    FLOW sends every small defect to /plan, which reproduces, root-causes, and writes a
    SEPARATE light TRD (or a phased, audited one, once the scope earns it). Mid-feature
    that is wrong twice: it re-designs
    something already understood, and forks the work into a second TRD. The owner's account:
    "by the time we've finished it we've lost track of what we were actually working on."
    """

    def test_carve_out_names_the_in_flight_feature(self):
        text = IN_FLIGHT_HINT.format(feature="ll-state-authority")
        assert "IN FLIGHT: ll-state-authority" in text

    def test_carve_out_says_amendment_not_plan(self):
        text = IN_FLIGHT_HINT.format(feature="f")
        assert "AMENDMENT" in text
        assert "not a new /plan" in text
        assert "--reconcile" in text

    def test_the_carve_out_is_ACTUALLY_APPENDED_when_a_feature_is_in_flight(self, tmp_path):
        # The tests above only read the constant's TEXT. An ablation proved they still pass
        # with the conditional append disabled -- an assertion that cannot fail. This one
        # runs the router end to end and reads what it emits.
        state = tmp_path / ".trd-state"
        state.mkdir()
        (state / "current.json").write_text(
            json.dumps({"trd": "docs/TRD/ll-state-authority.md"}), encoding="utf-8"
        )
        (tmp_path / ".claude").mkdir()  # make it look scaffolded
        out = subprocess.run(
            [sys.executable, ROUTER_PATH],
            input=json.dumps({"prompt": "why is the total wrong?", "cwd": str(tmp_path)}),
            capture_output=True, text=True,
        )
        assert "IN FLIGHT: ll-state-authority" in out.stdout
        assert "AMENDMENT" in out.stdout

    def test_the_carve_out_is_ABSENT_when_nothing_is_in_flight(self, tmp_path):
        # With no feature there is no amendment to make and /plan is correct.
        (tmp_path / ".claude").mkdir()
        out = subprocess.run(
            [sys.executable, ROUTER_PATH],
            input=json.dumps({"prompt": "why is the total wrong?", "cwd": str(tmp_path)}),
            capture_output=True, text=True,
        )
        assert "IN FLIGHT" not in out.stdout

    def test_carve_out_carries_the_relevance_test(self):
        # Same counterfactual as discovered.blocksFeature and /plan 2f. Without it
        # the carve-out would absorb every unrelated bug into the running feature.
        text = IN_FLIGHT_HINT.format(feature="f")
        assert "objectives be satisfied with" in text
        assert "LATER" in text  # the not-blocking branch has somewhere to go

    def test_in_flight_text_does_not_tell_the_agent_to_run_a_command(self):
        # At 2b58ee6e the hint only said what picks the records up later. It is
        # injected on ordinary prompts, so "then run ..." / "/plan it" would
        # order a command nobody invoked.
        text = " ".join(IN_FLIGHT_HINT.split())
        assert "let /implement-trd --reconcile pick them up" in text
        assert not re.search(r"\brun\s+`?/", text, re.IGNORECASE)
        assert "or a separate /plan LATER" in text
        assert "/plan it" not in text

    def test_base_hint_does_not_mention_in_flight(self):
        # The carve-out must be APPENDED conditionally, never baked into the base hint --
        # with nothing in flight there is no amendment to make and /plan is correct.
        assert "IN FLIGHT" not in FRAMEWORK_HINT


CLOSED_FEATURE_FIXTURE = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
    "test", "integration", "fixtures", "closed-feature.json",
)


class TestFeatureInFlightTerminator:
    """Finding 13, /code-review 2026-09-20: the in-flight hint never stopped firing.

    Originally nothing in the framework cleared current.json when a feature shipped,
    so every conversational turn kept being told an unrelated bug was an amendment to
    a long-archived TRD. `/close-feature` (CLOSE-B001) now nulls current.json AND
    writes `.trd-state/<feature>/closed.json`, which this terminator checks first --
    the working tree that ran `/close-feature` isn't the only one that needs to see
    the feature as closed.
    """

    def _tree(self, tmp_path, trd, tasks=None, closed=False):
        (tmp_path / ".trd-state").mkdir()
        (tmp_path / ".trd-state" / "current.json").write_text(
            json.dumps({"trd": trd})
        )
        feature, _ext = os.path.splitext(os.path.basename(trd))
        feature_dir = tmp_path / ".trd-state" / feature
        if tasks is not None:
            feature_dir.mkdir(exist_ok=True)
            (feature_dir / "implement.json").write_text(json.dumps({"tasks": tasks}))
        if closed:
            feature_dir.mkdir(exist_ok=True)
            with open(CLOSED_FEATURE_FIXTURE, "r", encoding="utf-8") as f:
                record = f.read()
            (feature_dir / "closed.json").write_text(record)
        return str(tmp_path)

    def test_unfinished_work_is_in_flight(self, tmp_path):
        cwd = self._tree(tmp_path, "docs/TRD/feat.md",
                         {"A": {"status": "success"}, "B": {"status": "pending"}})
        assert feature_in_flight(cwd) == "feat"

    def test_all_tasks_success_terminates_the_hint(self, tmp_path):
        cwd = self._tree(tmp_path, "docs/TRD/feat.md",
                         {"A": {"status": "success"}, "B": {"status": "success"}})
        assert feature_in_flight(cwd) == ""

    def test_archived_trd_path_no_longer_terminates_the_hint(self, tmp_path):
        # docs/TRD/completed/ is legacy (process.md: docs stay put, kept as-built) --
        # only closed.json closes a feature now.
        cwd = self._tree(tmp_path, "docs/TRD/completed/feat.md", None)
        assert feature_in_flight(cwd) == "feat"

    def test_no_implement_json_is_still_in_flight(self, tmp_path):
        # PRD/TRD authoring stage — an amendment to the document being written is right.
        cwd = self._tree(tmp_path, "docs/TRD/feat.md", None)
        assert feature_in_flight(cwd) == "feat"

    def test_derive_feature_is_unchanged_by_this(self, tmp_path):
        # The ENSEMBLE_COMMAND marker still reports the feature after completion.
        cwd = self._tree(tmp_path, "docs/TRD/feat.md",
                         {"A": {"status": "success"}})
        assert derive_feature(cwd) == "feat"
        assert feature_in_flight(cwd) == ""

    def test_closed_feature_with_unfinished_tasks_terminates_the_hint(self, tmp_path):
        # closed.json is the third terminator, and it must win even though the
        # implement.json tasks are genuinely unfinished (in_progress + deferred).
        cwd = self._tree(
            tmp_path, "docs/TRD/closed-feature.md",
            {"TASK-A": {"status": "in_progress"}, "TASK-B": {"status": "deferred"}},
            closed=True,
        )
        assert feature_in_flight(cwd) == ""

    def test_closed_feature_with_no_implement_json_terminates_the_hint(self, tmp_path):
        # A feature closed without ever being implemented: a close record, no implement.json.
        cwd = self._tree(tmp_path, "docs/TRD/closed-feature.md", None, closed=True)
        assert feature_in_flight(cwd) == ""

    def test_same_tree_without_closed_json_is_still_in_flight(self, tmp_path):
        # Same task shape as the closed case above, minus closed.json: still in flight.
        cwd = self._tree(
            tmp_path, "docs/TRD/closed-feature.md",
            {"TASK-A": {"status": "in_progress"}, "TASK-B": {"status": "deferred"}},
        )
        assert feature_in_flight(cwd) == "closed-feature"

    def test_same_tree_without_closed_json_and_no_implement_json_is_still_in_flight(self, tmp_path):
        cwd = self._tree(tmp_path, "docs/TRD/closed-feature.md", None)
        assert feature_in_flight(cwd) == "closed-feature"


RECORD_REF_JS = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))),
    "packages", "core", "lib", "record-ref.js",
)


class TestFeatureInFlightRecordsRefFallback:
    """FIX-008: with no record file in the feature's folder, `feature_in_flight` reads
    closed.json / implement.json from the LOCAL ref `refs/ensemble/records/<slug>` -- after
    an identity check -- and every git problem reads as "no record" (today's answer)."""

    SLUG = "feat"

    @staticmethod
    def _git(cwd, *args):
        subprocess.run(["git", *args], cwd=cwd, check=True, capture_output=True,
                       env={**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@t",
                            "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@t"})

    def _repo(self, tmp_path, monkeypatch, files, forge_id=None):
        """A real repo whose records ref holds `files`, with the worktree folder removed."""
        if forge_id:
            monkeypatch.setenv("FORGE_FEATURE_ID", forge_id)
        else:
            monkeypatch.delenv("FORGE_FEATURE_ID", raising=False)
        repo = str(tmp_path)
        self._git(repo, "init", "-q", "-b", "main")
        self._git(repo, "commit", "-q", "--allow-empty", "-m", "init")
        folder = os.path.join(repo, ".trd-state", self.SLUG)
        os.makedirs(folder)
        for name, content in files.items():
            with open(os.path.join(folder, name), "w") as f:
                f.write(json.dumps(content))
        os.makedirs(os.path.join(repo, ".trd-state"), exist_ok=True)
        with open(os.path.join(repo, ".trd-state", "current.json"), "w") as f:
            json.dump({"trd": f"docs/TRD/{self.SLUG}.md"}, f)
        r = subprocess.run(
            ["node", RECORD_REF_JS, "write", "--state-dir", f".trd-state/{self.SLUG}",
             "--command", "test", "--step", "test", "--no-push"],
            cwd=repo, capture_output=True, text=True)
        assert '"ok":true' in r.stdout.replace(" ", ""), r.stdout + r.stderr
        import shutil
        shutil.rmtree(folder)
        return repo

    def test_closed_json_on_ref_closes_the_hint(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch, {"closed.json": {"closed": True}})
        assert feature_in_flight(repo) == ""

    def test_all_success_implement_json_on_ref_closes_the_hint(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch,
                          {"implement.json": {"tasks": {"A": {"status": "success"}}}})
        assert feature_in_flight(repo) == ""

    def test_pending_task_on_ref_is_in_flight(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch, {"implement.json": {
            "tasks": {"A": {"status": "success"}, "B": {"status": "pending"}}}})
        assert feature_in_flight(repo) == self.SLUG

    def test_ref_with_neither_file_is_in_flight(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch, {"prompts.md": "x"})
        assert feature_in_flight(repo) == self.SLUG

    def test_ref_of_another_branch_is_ignored(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch, {"closed.json": {"closed": True}})
        self._git(repo, "checkout", "-q", "-b", "other")
        assert feature_in_flight(repo) == self.SLUG

    def test_forge_feature_id_decides_when_both_ids_present(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch, {"closed.json": {"closed": True}}, forge_id="f-1")
        self._git(repo, "checkout", "-q", "-b", "other")  # branch differs, id matches
        assert feature_in_flight(repo) == ""
        monkeypatch.setenv("FORGE_FEATURE_ID", "f-2")
        assert feature_in_flight(repo) == self.SLUG

    def test_folder_with_records_never_consults_the_ref(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch, {"closed.json": {"closed": True}})
        folder = os.path.join(repo, ".trd-state", self.SLUG)
        os.makedirs(folder)
        with open(os.path.join(folder, "implement.json"), "w") as f:
            json.dump({"tasks": {"B": {"status": "pending"}}}, f)
        assert feature_in_flight(repo) == self.SLUG  # worktree is authoritative

    def test_folder_with_only_dispatch_jsonl_still_falls_back(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch, {"closed.json": {"closed": True}})
        folder = os.path.join(repo, ".trd-state", self.SLUG)
        os.makedirs(folder)
        with open(os.path.join(folder, "dispatch.jsonl"), "w") as f:
            f.write("{}\n")
        assert feature_in_flight(repo) == ""

    def test_unsafe_slug_makes_no_git_call(self, tmp_path, monkeypatch):
        import router
        cwd = str(tmp_path)
        os.makedirs(os.path.join(cwd, ".trd-state"))
        with open(os.path.join(cwd, ".trd-state", "current.json"), "w") as f:
            json.dump({"trd": "docs/TRD/bad slug.md"}, f)
        calls = []
        monkeypatch.setattr(router.subprocess, "run", lambda *a, **k: calls.append(a))
        assert feature_in_flight(cwd) == "bad slug"
        assert calls == []

    def test_git_missing_from_path_gives_todays_answer(self, tmp_path, monkeypatch):
        repo = self._repo(tmp_path, monkeypatch, {"closed.json": {"closed": True}})
        monkeypatch.setenv("PATH", str(tmp_path / "nowhere"))
        assert feature_in_flight(repo) == self.SLUG

    def test_remote_only_ref_is_not_fetched(self, tmp_path, monkeypatch):
        work = tmp_path / "work"
        work.mkdir()
        repo = self._repo(work, monkeypatch, {"closed.json": {"closed": True}})
        bare = str(tmp_path / "origin.git")
        subprocess.run(["git", "init", "-q", "--bare", bare], check=True)
        self._git(repo, "remote", "add", "origin", bare)
        ref = f"refs/ensemble/records/{self.SLUG}"
        self._git(repo, "push", "-q", "origin", ref)
        self._git(repo, "update-ref", "-d", ref)
        assert feature_in_flight(repo) == self.SLUG
        listed = subprocess.run(["git", "for-each-ref", "refs/ensemble/"], cwd=repo,
                                capture_output=True, text=True).stdout
        assert listed.strip() == ""


class TestFrameworkHintNamesCloseFeature:
    """D3 / §3.4: FRAMEWORK_HINT's FLOW bullet names /close-feature after /audit-build
    as the owner's post-merge step -- discoverability for a command nothing else
    surfaces mid-session.
    """

    def test_flow_names_close_feature_after_audit_build(self):
        idx_audit = FRAMEWORK_HINT.index("/audit-build")
        idx_close = FRAMEWORK_HINT.index("/close-feature")
        assert idx_close > idx_audit

    def test_flow_names_task_for_findings_jobs(self):
        assert "/task" in FRAMEWORK_HINT
        assert "/ship-build" in FRAMEWORK_HINT


class TestHintKeepsWhatTheCutMustNotDrop:
    """fix-always-loaded-context O2 / D9: the strings the shortened hint has to keep."""

    @pytest.mark.parametrize(
        "command",
        ["/plan", "/sweep", "/amend", "/create-prd", "/create-trd", "/implement-trd"],
    )
    def test_flow_names_each_command(self, command):
        flow = FRAMEWORK_HINT.split("* FLOW.", 1)[1].split("\n* ", 1)[0]
        assert re.search(re.escape(command) + r"(?![\w-])", flow)

    def test_amend_is_for_a_change_to_the_feature_not_any_work_beside_it(self):
        assert "Change to a feature in flight -> /amend" in " ".join(FRAMEWORK_HINT.split())

    def test_keeps_the_plain_language_and_close_out_bullets(self):
        text = " ".join(FRAMEWORK_HINT.split())
        assert "SAY IT PLAINLY" in text
        assert "An id is a lookup key, not a description" in text
        assert "DECIDE AND CLOSE" in text
        # The title alone would survive losing what the three merged bullets said.
        assert "Make obvious low-risk calls yourself" in text
        assert "ask only for what only the user has" in text
        assert "End with concrete next steps, or say there are none" in text
        assert "say so if a request conflicts" in text
        assert "subagent work or small enough to do inline" in text
        assert "skip for chat and trivial turns" in text

    def test_in_flight_text_names_amend(self):
        assert "/amend" in IN_FLIGHT_HINT


# === usage telemetry command line ===
def install_usage_telemetry(root):
    """Copy usage-telemetry.js and its lib dependency into a tmp project's .claude/."""
    import shutil

    core = os.path.join(REPO_ROOT, "packages", "core")
    (root / ".claude" / "hooks").mkdir(parents=True, exist_ok=True)
    (root / ".claude" / "lib").mkdir(parents=True, exist_ok=True)
    shutil.copy(
        os.path.join(core, "hooks", "usage-telemetry.js"),
        root / ".claude" / "hooks" / "usage-telemetry.js",
    )
    shutil.copy(
        os.path.join(core, "lib", "sunstone-mode.js"),
        root / ".claude" / "lib" / "sunstone-mode.js",
    )


def read_usage(root):
    path = root / ".ensemble" / "telemetry" / "usage.jsonl"
    if not path.exists():
        return []
    return [json.loads(line) for line in path.read_text().splitlines() if line]


class TestRecordCommandUsage:
    @pytest.fixture(autouse=True)
    def _isolate(self, monkeypatch):
        monkeypatch.delenv("CLAUDE_PROJECT_DIR", raising=False)
        monkeypatch.setenv("ENSEMBLE_TELEMETRY", "1")

    def run_main(self, root, prompt, session_id="sess-1"):
        payload = {"prompt": prompt, "cwd": str(root)}
        if session_id is not None:
            payload["session_id"] = session_id
        return run_hook(json.dumps(payload), {"CLAUDE_PROJECT_DIR": ""})

    @pytest.fixture
    def proj(self, scaffolded_project):
        add_framework_command(scaffolded_project, "implement-trd")
        install_usage_telemetry(scaffolded_project)
        return scaffolded_project

    def test_framework_command_records_one_line_via_main(self, proj):
        code, _out = self.run_main(proj, "/implement-trd foo --token=secret")
        assert code == 0
        lines = read_usage(proj)
        assert len(lines) == 1
        assert lines[0]["kind"] == "command"
        assert lines[0]["name"] == "implement-trd"
        assert lines[0]["session_id"] == "sess-1"
        assert "secret" not in json.dumps(lines)

    def test_namespaced_command_keeps_namespace(self, proj):
        self.run_main(proj, "/ensemble-vnext:implement-trd foo")
        lines = read_usage(proj)
        assert [l["name"] for l in lines] == ["ensemble-vnext:implement-trd"]

    def test_non_framework_command_records_nothing(self, proj):
        self.run_main(proj, "/code-review")
        assert read_usage(proj) == []

    def test_plain_prompt_records_nothing(self, proj):
        self.run_main(proj, "what next?")
        assert read_usage(proj) == []

    def test_missing_session_id_records_empty_session(self, proj):
        self.run_main(proj, "/implement-trd x", session_id=None)
        lines = read_usage(proj)
        assert len(lines) == 1
        assert lines[0]["session_id"] == ""

    def test_unsafe_session_id_still_records_raw_id_and_writes_no_run_state(self, proj):
        code, _out = self.run_main(proj, "/implement-trd x", session_id="../x")
        assert code == 0
        lines = read_usage(proj)
        assert len(lines) == 1
        assert lines[0]["kind"] == "command"
        assert lines[0]["name"] == "implement-trd"
        assert lines[0]["session_id"] == "../x"
        runs = proj / ".trd-state" / "_command-runs"
        assert not runs.exists() or list(runs.iterdir()) == []
        assert not (proj / ".trd-state" / "x.json").exists()

    def test_long_session_id_is_cut_to_100_characters(self, proj):
        self.run_main(proj, "/implement-trd x", session_id="a" * 150)
        lines = read_usage(proj)
        assert len(lines) == 1
        assert lines[0]["session_id"] == "a" * 100

    def test_long_unsafe_session_id_is_recorded_raw_and_cut_to_100(self, proj):
        raw = "../" + "b" * 150
        self.run_main(proj, "/implement-trd x", session_id=raw)
        lines = read_usage(proj)
        assert len(lines) == 1
        assert lines[0]["session_id"] == raw[:100]

    def test_non_string_session_id_records_empty_session(self, proj):
        self.run_main(proj, "/implement-trd x", session_id=12345)
        lines = read_usage(proj)
        assert len(lines) == 1
        assert lines[0]["session_id"] == ""

    def test_empty_string_session_id_records_empty_session(self, proj):
        self.run_main(proj, "/implement-trd x", session_id="")
        lines = read_usage(proj)
        assert [l["session_id"] for l in lines] == [""]

    def test_hook_script_absent_records_nothing(self, scaffolded_project):
        add_framework_command(scaffolded_project, "implement-trd")
        self.run_main(scaffolded_project, "/implement-trd x")
        assert read_usage(scaffolded_project) == []
        assert not (scaffolded_project / ".ensemble").exists()

    def test_unscaffolded_project_records_nothing(self, tmp_path):
        # A framework command file is present, so only the is_scaffolded gate can
        # keep this from recording (no .claude/rules, no .trd-state).
        add_framework_command(tmp_path, "implement-trd")
        install_usage_telemetry(tmp_path)
        code, _out = self.run_main(tmp_path, "/implement-trd x")
        assert code == 0
        assert read_usage(tmp_path) == []

    def test_empty_prompt_records_nothing(self, proj):
        self.run_main(proj, "   ")
        assert read_usage(proj) == []

    def test_each_prompt_appends_one_line(self, proj):
        self.run_main(proj, "/implement-trd a")
        self.run_main(proj, "/implement-trd b")
        assert len(read_usage(proj)) == 2

    def test_recording_off_writes_nothing(self, proj, monkeypatch):
        monkeypatch.delenv("ENSEMBLE_TELEMETRY")
        self.run_main(proj, "/implement-trd x")
        assert read_usage(proj) == []
        assert not (proj / ".ensemble").exists()

    def test_marker_fields_and_run_state_identical_with_hook_absent(
        self, tmp_path_factory
    ):
        results = []
        for with_hook in (True, False):
            root = tmp_path_factory.mktemp("proj")
            (root / ".claude" / "rules").mkdir(parents=True)
            add_framework_command(root, "implement-trd")
            if with_hook:
                install_usage_telemetry(root)
            _code, out = self.run_main(root, "/implement-trd x")
            state = json.loads(
                (root / ".trd-state" / "_command-runs" / "sess-1.json").read_text()
            )
            state.pop("ts")
            results.append((out, state))
        assert results[0] == results[1]

    def test_failing_node_leaves_output_unchanged(self, proj, tmp_path, monkeypatch):
        before = self.run_main(proj, "/implement-trd x")
        assert len(read_usage(proj)) == 1

        # The router runs as a real subprocess, so make `node` unfindable there:
        # an empty PATH means the telemetry hand-off raises inside main().
        no_node = tmp_path / "empty-bin"
        no_node.mkdir()
        payload = {"prompt": "/implement-trd x", "cwd": str(proj), "session_id": "sess-1"}
        after = run_hook(
            json.dumps(payload), {"CLAUDE_PROJECT_DIR": "", "PATH": str(no_node)}
        )
        assert before == after
        assert len(read_usage(proj)) == 1  # no line written without node

        def boom(*a, **k):
            raise FileNotFoundError("node")

        monkeypatch.setattr(subprocess, "run", boom)
        record_command_usage(str(proj), "sess-1", "/implement-trd x")  # must not raise


# === hint size budget ===
BASE_HINT_MAX_BYTES = 900
IN_FLIGHT_HINT_MAX_BYTES = 1400


def read_hint_constants(path):
    """Read the two hint constants from the router.py at `path`.

    Parsed rather than imported: `router` is already imported from
    packages/router/hooks, so the vendored copy cannot also take that name.
    """
    with open(path, "r", encoding="utf-8") as f:
        tree = ast.parse(f.read(), filename=path)
    found = {
        node.targets[0].id: ast.literal_eval(node.value)
        for node in tree.body
        if isinstance(node, ast.Assign)
        and isinstance(node.targets[0], ast.Name)
        and node.targets[0].id in ("FRAMEWORK_HINT", "IN_FLIGHT_HINT")
    }
    return found["FRAMEWORK_HINT"], found["IN_FLIGHT_HINT"]


@pytest.mark.parametrize(
    "relative_path",
    ["packages/router/hooks/router.py", ".claude/hooks/router.py"],
)
def test_hint_stays_within_its_byte_budget(relative_path):
    path = os.path.join(REPO_ROOT, relative_path)
    base, in_flight = read_hint_constants(path)
    base_bytes = len(base.encode("utf-8"))
    total_bytes = len((base + in_flight).encode("utf-8"))
    assert base_bytes <= BASE_HINT_MAX_BYTES, (
        f"{path}: FRAMEWORK_HINT is {base_bytes} bytes, "
        f"budget {BASE_HINT_MAX_BYTES}"
    )
    assert total_bytes <= IN_FLIGHT_HINT_MAX_BYTES, (
        f"{path}: FRAMEWORK_HINT + IN_FLIGHT_HINT is {total_bytes} bytes, "
        f"budget {IN_FLIGHT_HINT_MAX_BYTES}"
    )
