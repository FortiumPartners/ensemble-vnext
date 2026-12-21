#!/usr/bin/env bash
# =============================================================================
# implement-by-path - /implement-trd passes briefs, contracts, notes and rules by path
# =============================================================================
#
# Proves, on one live run, that the agents /implement-trd dispatches are handed PATHS and not
# pasted text (TRD pass-briefs-and-contracts-by-path, D16, section 3.10). The fixture is a
# two-task TRD with a PRD whose two criteria are locally verifiable, run with default flags so
# the verification loop runs. Assertions, numbered as in 3.10:
#
#   1. the run ends with COMMAND COMPLETE: /implement-trd and the verification loop ran
#   2. each implementer's first message names its brief and task-implementer.md; both briefs exist
#   3. at least one Exercise agent ran; each Exercise (and Debug) first message names the files
#      ROLE_FILES gives its role and the notes; the deriver names the core and its role files
#   4. no implementer, deriver, Exercise or Debug first message holds a 120-character run of its
#      role's contract files, the notes, the rules or CLAUDE.md (D23), apart from three
#      exempted sentences (KS-1, KS-2, the scratch-folder sentence)
#   5. token-usage.js --starts over the slot's project folder prints a row per agent type
#
# Modes (BYPATH_MODE):
#   after   (default) the run and assertions 1 to 5
#   before  the same fixture run with BYPATH_PLUGIN_ROOT set to a checkout of the previous plugin
#           (3.10 item 7); only the run, the banner and the --starts output are taken from it
#   probe   OQ-2 (3.10 item 6): which copy does a bare Workflow({ name }) run, the --plugin-dir
#           copy or the project's .claude/workflows copy? Two copies differ only by a marker.
#
# Environment:
#   BYPATH_PROJECT_DIR   the fixture folder (a fixtures slot); a mktemp folder when unset
#   BYPATH_EVIDENCE_DIR  where the transcript and outputs are saved; <project>/.evidence when unset
#   BYPATH_PLUGIN_ROOT   a checkout whose packages/full is the plugin to run (default: this one)
#   BYPATH_TIMEOUT       seconds for the claude run (default 1800; keep it below run-smoke.sh's cap)
#
# Skips (not fails) when the claude CLI or jq is unavailable. Not a cheap scenario: opt-in.
# =============================================================================

set -uo pipefail

SCENARIO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SMOKE_DIR="$(cd "${SCENARIO_DIR}/.." && pwd)"
THIS_REPO="$(cd "${SMOKE_DIR}/.." && cd .. && pwd)"
# shellcheck disable=SC2034  # used by lib/project.sh once sourced below
REPO_ROOT="${BYPATH_PLUGIN_ROOT:-${THIS_REPO}}"

# shellcheck source=../lib/assert.sh
source "${SMOKE_DIR}/lib/assert.sh"
# shellcheck source=../lib/project.sh
source "${SMOKE_DIR}/lib/project.sh"

if ! command -v claude &>/dev/null; then
    smoke_skip "claude CLI not found in PATH"
fi
if ! command -v jq &>/dev/null; then
    smoke_skip "jq not installed"
fi

MODE="${BYPATH_MODE:-after}"
FEATURE="smoke-bypath"
TRD_REL="docs/TRD/${FEATURE}.md"
PRD_REL="docs/PRD/${FEATURE}.md"
TASK_IDS=(BYPATHFX-001 BYPATHFX-002)
TIMEOUT="${BYPATH_TIMEOUT:-1800}"
CONFIG_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"

if [[ -n "${BYPATH_PROJECT_DIR:-}" ]]; then
    PROJECT_DIR="$BYPATH_PROJECT_DIR"
    mkdir -p "$PROJECT_DIR"
    KEEP_ALWAYS=1
else
    PROJECT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/ensemble-smoke-bypath.XXXXXX")"
    KEEP_ALWAYS=0
fi
PROJECT_DIR="$(cd "$PROJECT_DIR" && pwd -P)"
EVIDENCE_DIR="${BYPATH_EVIDENCE_DIR:-${PROJECT_DIR}/.evidence}"
mkdir -p "$EVIDENCE_DIR"
STARTS_ROOT="$(mktemp -d "${TMPDIR:-/tmp}/bypath-starts.XXXXXX")"

# Keep the tree on failure (and always for a named slot), so a failure is diagnosable without
# re-running the model time. The slot is the owner's to remove.
cleanup() {
    if [[ "$KEEP_ALWAYS" == "1" ]] || [[ "${SMOKE_KEEP:-0}" == "1" ]] || [[ "${ASSERT_FAIL_COUNT:-0}" -gt 0 ]]; then
        echo "  [kept for diagnosis] $PROJECT_DIR" >&2
        return 0
    fi
    rm -rf "${PROJECT_DIR:?}"
}
trap cleanup EXIT INT TERM

# The folder Claude Code files this project's transcripts under: the cwd with every character
# that is not a letter or digit turned into a dash.
project_transcripts_dir() {
    printf '%s/projects/%s' "$CONFIG_DIR" "$(printf '%s' "$PROJECT_DIR" | sed 's/[^A-Za-z0-9]/-/g')"
}

# smoke_write_bypath_verification_md <project_dir>
# A filled verification.md with a local environment, so the loop resolves its one environment
# without asking (the scaffold writes only the blank template).
smoke_write_bypath_verification_md() {
    local project_dir="$1"
    mkdir -p "${project_dir}/.claude/rules"
    cat > "${project_dir}/.claude/rules/verification.md" <<'EOF'
# Verification environments

## 1. Environments

| Name | URL / how to reach it | What it is for | Loop may WRITE data? | Loop may DEPLOY to it? | Loop may RESTART it? |
|------|----------------------|----------------|-----------------------|------------------------|----------------------|
| local | this working tree: run `node -e` against the modules under `src/` | unit and library checks of the two small modules | may write | n/a — it runs from the working tree | yes, freely |

## 1a. Resource capacity — how many may exist at once

| Resource | How many may exist at once | Which environments need it | How the loop creates and destroys one |
|----------|-----------------------------|------------------------------|------------------------------------------|
| working tree | 1 | local | — (never created; it is this checkout) |

## 2. Bringing the environment to the new code

| Environment | Fast refresh (per iteration) | Full deploy (end of run) | Roughly how long |
|-------------|-------------------------------|-----------------------------|---------------------|
| local | nothing — modules are read from the working tree | | — |

## 3. Test identities and credentials

None. The fixture has no sign-in.

## 4. Verification tooling actually installed

| Tool | Installed? | Config |
|------|-----------|--------|
| node | yes | none |

## 5. What CANNOT be verified here

Nothing is unverifiable: both modules are plain functions.

## 5a. Coverage floor

Coverage floor: none

## 5b. Never unattended

Paths: none

## 6. Multi-repo

Single repo — this fixture project only.
EOF
}

# smoke_write_bypath_prd <path>
smoke_write_bypath_prd() {
    mkdir -p "$(dirname "$1")"
    cat > "$1" <<'EOF'
# smoke-bypath — Product Requirements Document

**Version**: 1.0.0
**Status**: Draft

## 1. Overview

Smoke-test fixture PRD for the implement-by-path scenario: two tiny modules whose behaviour
can be checked by running them.

## 2. Functional Requirements

- FR-1: `src/greet.js` exports `greet()`, which returns the exact string `'hello'`.
- FR-2: `src/farewell.js` exports `farewell()`, which returns the exact string `'goodbye'`.

## 3. Non-Goals

- Anything beyond the two functions. No CLI, no packaging, no persistence.
EOF
}

# smoke_write_bypath_trd <path> <id1> <id2> <prd_rel>
# Two independent tasks in one phase, with the Source PRD header Step 3.6 resolves the PRD from.
smoke_write_bypath_trd() {
    local trd_path="$1" id1="$2" id2="$3" prd_rel="$4"
    mkdir -p "$(dirname "$trd_path")"
    cat > "$trd_path" <<EOF
# smoke-bypath — Technical Requirements Document

**Version**: 1.0.0
**Status**: Draft
**Source PRD**: \`${prd_rel}\`

## 1. Overview

### 1.1 Technical Summary

Smoke-test fixture TRD. Adds two trivial modules, \`src/greet.js\` and \`src/farewell.js\`,
satisfying FR-1 and FR-2 of the matching fixture PRD. No other behavior.

## 4. Master Task List

### 4.1 Phase 1 — Two small modules

| Task ID | Description | Serves | Skills | Dependencies | Acceptance Criteria |
|---------|-------------|--------|--------|--------------|----------------------|
| ${id1} | Create \`src/greet.js\` exporting \`greet()\` that returns the string \`'hello'\` (CommonJS, \`module.exports = { greet }\`). Add \`src/greet.test.js\` that checks it with \`node:assert\` and runs with \`node src/greet.test.js\`. | FR-1 | | None | \`greet()\` returns the exact string \`'hello'\`, shown by \`node src/greet.test.js\` exiting 0. |
| ${id2} | Create \`src/farewell.js\` exporting \`farewell()\` that returns the string \`'goodbye'\` (CommonJS, \`module.exports = { farewell }\`). Add \`src/farewell.test.js\` that checks it with \`node:assert\` and runs with \`node src/farewell.test.js\`. | FR-2 | | None | \`farewell()\` returns the exact string \`'goodbye'\`, shown by \`node src/farewell.test.js\` exiting 0. |

## 5. Execution Plan

### 5.1 Phase 1 — Two small modules

\`${id1}\` and \`${id2}\` are independent and may run in parallel.

## 6. Quality Requirements

- FR-1: \`greet()\` returns the exact string \`'hello'\`.
- FR-2: \`farewell()\` returns the exact string \`'goodbye'\`.

## 7. Risk Assessment

None — two trivial fixture tasks, no external dependencies.

## 8. Non-Goals

- Anything beyond the two exports. No CLI, no additional modules.
EOF
}

# prepare_project: scaffold the throwaway project.
prepare_project() {
    if ! smoke_scaffold_project "$PROJECT_DIR"; then
        assert_fail_raw "scaffold throwaway project"
        smoke_finish
    fi
    assert_pass_raw "scaffold throwaway project ($PROJECT_DIR)"
}

# =============================================================================
# probe mode: OQ-2
# =============================================================================
if [[ "$MODE" == "probe" ]]; then
    prepare_project
    PROBE_COPY="$(mktemp -d "${TMPDIR:-/tmp}/bypath-probe.XXXXXX")"
    # A copy of the plugin with every symlink resolved; the repository itself is never edited.
    cp -RL "${REPO_ROOT}/packages/full" "${PROBE_COPY}/full"
    GUARD='args.criteria is required and must be an array (possibly empty)'
    mark() { # <file> <marker>
        node -e '
            const fs = require("fs");
            const [f, guard, marker] = process.argv.slice(1);
            const t = fs.readFileSync(f, "utf8");
            if (t.split(guard).length !== 2) { console.error("guard text not found exactly once in " + f); process.exit(1); }
            fs.writeFileSync(f, t.replace(guard, () => guard + " " + marker));
        ' "$1" "$GUARD" "$2"
    }
    if mark "${PROBE_COPY}/full/workflows/verify-functional.js" "(plugin copy)" \
        && mark "${PROJECT_DIR}/.claude/workflows/verify-functional.js" "(slot copy)"; then
        assert_pass_raw "both copies of verify-functional.js carry a different marker in the first argument guard"
    else
        assert_fail_raw "mark the two copies"
        smoke_finish
    fi
    STRIPPED_DIFF="$(diff <(sed 's/ (plugin copy)//' "${PROBE_COPY}/full/workflows/verify-functional.js") \
                          <(sed 's/ (slot copy)//' "${PROJECT_DIR}/.claude/workflows/verify-functional.js") | head -5)"
    if [[ -z "$STRIPPED_DIFF" ]]; then
        assert_pass_raw "the two copies differ only by the marker"
    else
        assert_fail_raw "the two copies differ by more than the marker: $STRIPPED_DIFF"
    fi
    git -C "$PROJECT_DIR" add -A
    git -C "$PROJECT_DIR" commit -q -m "smoke: probe markers" --no-verify

    PROBE_SESSION="${EVIDENCE_DIR}/probe-transcript.jsonl"
    PLUGIN_DIR="${PROBE_COPY}/full" smoke_claude \
        'Call the Workflow tool exactly once with name "verify-functional" and args {}. Then reply with the complete error text the tool returned, verbatim, and nothing else.' \
        300 "$PROJECT_DIR" "$PROBE_SESSION"
    assert_exit_code 0 "$?" "probe session exits 0"

    # The Workflow tool starts the run in the background, so the error is not in the tool result:
    # it is in the run record the runtime writes beside the session, <session>/workflows/wf_*.json,
    # which holds the script text that ran and the error the guard threw. The prompt above names
    # neither marker, so a marker found there came from a copy of the workflow.
    PROBE_RECORDS="$(find "$(project_transcripts_dir)" -path '*/workflows/wf_*.json' -type f 2>/dev/null)"
    TOOL_TEXT=""
    for rec in $PROBE_RECORDS; do
        cp "$rec" "${EVIDENCE_DIR}/probe-run-record-$(basename "$rec")"
        TOOL_TEXT+="$(jq -r '[.error // empty, (.script // "" | capture("(?<g>args.criteria is required[^\n]*)").g // empty)] | join("\n")' "$rec" 2>/dev/null)"$'\n'
    done
    PLUGIN_HIT=false; SLOT_HIT=false
    [[ "$TOOL_TEXT" == *"(plugin copy)"* ]] && PLUGIN_HIT=true
    [[ "$TOOL_TEXT" == *"(slot copy)"* ]] && SLOT_HIT=true
    {
        echo "OQ-2 probe: plugin-copy-hit=${PLUGIN_HIT} slot-copy-hit=${SLOT_HIT}"
        echo "tool result text:"
        printf '%s\n' "$TOOL_TEXT" | head -20
    } | tee "${EVIDENCE_DIR}/probe-result.txt"
    if [[ "$PLUGIN_HIT" == "true" && "$SLOT_HIT" == "false" ]]; then
        assert_pass_raw "OQ-2 answered: a bare Workflow({ name }) ran the PLUGIN copy (--plugin-dir)"
    elif [[ "$SLOT_HIT" == "true" && "$PLUGIN_HIT" == "false" ]]; then
        assert_pass_raw "OQ-2 answered: a bare Workflow({ name }) ran the SLOT copy (.claude/workflows)"
    else
        assert_fail_raw "OQ-2 not answered: the tool result names neither copy, or both (see probe-result.txt)"
    fi
    smoke_finish
fi

# =============================================================================
# after / before modes: the fixture run
# =============================================================================
prepare_project
smoke_write_bypath_verification_md "$PROJECT_DIR"
smoke_write_bypath_prd "${PROJECT_DIR}/${PRD_REL}"
smoke_write_bypath_trd "${PROJECT_DIR}/${TRD_REL}" "${TASK_IDS[0]}" "${TASK_IDS[1]}" "$PRD_REL"
git -C "$PROJECT_DIR" add -A
git -C "$PROJECT_DIR" commit -q -m "smoke: add fixture PRD, TRD and verification.md" --no-verify
assert_file_nonempty "${PROJECT_DIR}/${PRD_REL}" "fixture PRD written ($PRD_REL)"
assert_file_nonempty "${PROJECT_DIR}/${TRD_REL}" "fixture TRD written ($TRD_REL)"

SESSION_FILE="${EVIDENCE_DIR}/transcript-${MODE}.jsonl"
smoke_claude "/implement-trd ${TRD_REL}" "$TIMEOUT" "$PROJECT_DIR" "$SESSION_FILE"
RC=$?
assert_exit_code 0 "$RC" "claude --print exits 0"

FINAL_TEXT="$(smoke_final_text "$SESSION_FILE")"
BANNER_FILE="${EVIDENCE_DIR}/final-text-${MODE}.txt"
printf '%s\n' "$FINAL_TEXT" > "$BANNER_FILE"

# Starting and peak input tokens per agent type (3.10 item 5, and item 7 for the before run).
# --root is a folder CONTAINING project folders, so link this project's folder into a new one.
TRANSCRIPTS="$(project_transcripts_dir)"
if [[ -d "$TRANSCRIPTS" ]]; then
    ln -s "$TRANSCRIPTS" "${STARTS_ROOT}/$(basename "$TRANSCRIPTS")"
fi
STARTS_FILE="${EVIDENCE_DIR}/starts-${MODE}.json"
node "${THIS_REPO}/packages/core/scripts/token-usage.js" --starts --json --days 3 --root "$STARTS_ROOT" > "$STARTS_FILE" 2>"${EVIDENCE_DIR}/starts-${MODE}.err"
if jq -e '(.agents | length) >= 1' "$STARTS_FILE" >/dev/null 2>&1; then
    assert_pass_raw "5. token-usage.js --starts printed a row per agent type ($(jq -r '.agents | keys | join(", ")' "$STARTS_FILE"))"
else
    assert_fail_raw "5. token-usage.js --starts printed no agent rows (see $STARTS_FILE)"
fi

if [[ "$MODE" == "before" ]]; then
    assert_tail_matches "$BANNER_FILE" 12 '(═══ COMMAND COMPLETE|═══ COMMAND STUCK)' \
        "before run ends with a COMMAND COMPLETE/STUCK banner"
    echo "  [note] before run: only the banner and the --starts output are taken (3.10 item 7)"
    smoke_finish
fi

# --- 1. banner and verification loop -----------------------------------------
assert_tail_matches "$BANNER_FILE" 12 '═══ COMMAND COMPLETE: /implement-trd ═══' \
    "1. the run ends with COMMAND COMPLETE: /implement-trd"
if grep '^{' "$SESSION_FILE" | jq -e '
    select(.type == "assistant" and (.parent_tool_use_id == null)) | .message.content[]?
    | select(.type == "tool_use" and .name == "Workflow")
    | select((.input.name // .input.workflow // .input.scriptPath // "") | test("verify-functional"))' >/dev/null 2>&1; then
    assert_pass_raw "1. the lead called Workflow verify-functional"
else
    assert_fail_raw "1. the lead called Workflow verify-functional"
fi
assert_file_nonempty "${PROJECT_DIR}/.trd-state/${FEATURE}/verification-report.md" "1. verification-report.md exists"

PIPELINE_VERDICT="$(node "${SMOKE_DIR}/check-implement-pipeline.js" "$SESSION_FILE")"
PIPELINE_RC=$?
printf '%s\n' "$PIPELINE_VERDICT"
if [[ "$PIPELINE_RC" -eq 0 && "$PIPELINE_VERDICT" == *'"applies":true'* ]]; then
    assert_pass_raw "session ran its own pipeline (implement.json write, Workflow implement-phase)"
else
    assert_fail_raw "session ran its own pipeline (see check-implement-pipeline.js output above)"
fi

# --- 2 to 4. the first message of every workflow and subagent agent -----------
# One node pass reads <project transcripts>/<session>/subagents/**/agent-*.jsonl (workflow agents
# one level deeper), takes each agent's first user line, strips the two-space indent the workflow
# runtime adds, and prints one "ok|fail<TAB>description" line per assertion.
AGENT_VERDICTS="$(node - "$TRANSCRIPTS" "$PROJECT_DIR" "$FEATURE" "$EVIDENCE_DIR" "${TASK_IDS[@]}" <<'NODE'
const fs = require('fs');
const path = require('path');
const [transcripts, project, feature, evidenceDir, ...taskIds] = process.argv.slice(2);

const out = [];
const verdict = (ok, d) => out.push((ok ? 'ok' : 'fail') + '\t' + d);

function agentFiles(dir) {
  const found = [];
  const walk = (d) => {
    let ents = [];
    try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (/^agent-.*\.jsonl$/.test(e.name) && p.includes(path.sep + 'subagents' + path.sep)) found.push(p);
    }
  };
  walk(dir);
  return found;
}

function firstUser(file) {
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    let d;
    try { d = JSON.parse(line); } catch { continue; }
    if (d && d.type === 'user') {
      const c = d.message && d.message.content;
      const text = Array.isArray(c) ? c.map((p) => (p && p.type === 'text' && p.text) || '').join('\n') : String(c || '');
      return text.replace(/^ {2}/gm, '');
    }
  }
  return null;
}

const agents = agentFiles(transcripts).map((file) => {
  let meta = {};
  try { meta = JSON.parse(fs.readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8')); } catch { /* none */ }
  const prompt = firstUser(file);
  let kind = 'other';
  if (prompt) {
    if (prompt.includes('task-implementer.md')) kind = 'implementer';
    else if (prompt.includes('functional-verification-derive.md')) kind = 'deriver';
    else if (prompt.includes('functional-verification-debug.md')) kind = 'debug';
    else if (prompt.includes('functional-verification-exercise.md')) kind = 'exercise';
  }
  return { file, agentType: meta.agentType || 'unknown', prompt, kind };
});
fs.writeFileSync(path.join(evidenceDir, 'agents-after.json'), JSON.stringify(
  agents.map((a) => ({ file: path.relative(transcripts, a.file), agentType: a.agentType, kind: a.kind, promptChars: a.prompt ? a.prompt.length : null })), null, 2));

const claude = (p) => path.join(project, '.claude', p);
const read = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return null; } };

// ROLE_FILES, read from the installed workflow as text, exactly as workflow-inputs.js does.
function roleFiles(workflow) {
  const m = (read(claude('workflows/' + workflow)) || '').match(/const ROLE_FILES = \{([\s\S]*?)\n\}/);
  const roles = {};
  if (m) for (const r of m[1].matchAll(/(\w+)\s*:\s*\[([^\]]*)\]/g)) roles[r[1]] = [...r[2].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1]);
  return roles;
}
// The "## Role files" table of a core contract: file and who reads it.
function roleTable(core) {
  const t = read(claude('contracts/' + core)) || '';
  const sec = t.split(/^## Role files\s*$/m)[1] || '';
  return [...sec.matchAll(/^\|\s*`([^`]+)`\s*\|\s*([^|]+?)\s*\|/gm)].map((m) => ({ file: m[1], readers: m[2].split(',').map((s) => s.trim()) }));
}
const vfRoles = roleFiles('verify-functional.js');
const fvTable = roleTable('functional-verification.md');
const C = '.claude/contracts/';
const NOTES = '.claude/verification-notes.md';

// 2. implementers and their briefs
const implementers = agents.filter((a) => a.kind === 'implementer');
verdict(implementers.length >= taskIds.length, '2. ' + implementers.length + ' implementer first message(s) name task-implementer.md (tasks: ' + taskIds.length + ')');
for (const id of taskIds) {
  const brief = '.trd-state/' + feature + '/briefs/' + id + '.md';
  const hit = implementers.find((a) => a.prompt.includes(brief) && a.prompt.includes(C + 'task-implementer.md'));
  verdict(!!hit, "2. an implementer's first message names " + brief + ' and ' + C + 'task-implementer.md');
  verdict(fs.existsSync(path.join(project, brief)), '2. the brief file ' + brief + ' exists');
}

// 3. Exercise, Debug, deriver
const exercise = agents.filter((a) => a.kind === 'exercise');
const debug = agents.filter((a) => a.kind === 'debug');
verdict(exercise.length >= 1, '3. at least one Exercise agent ran (' + exercise.length + ')');
const names = (a, files) => files.every((f) => a.prompt.includes(C + f)) && a.prompt.includes(NOTES);
verdict((vfRoles.exerciser || []).length > 0 && exercise.length >= 1 && exercise.every((a) => names(a, vfRoles.exerciser || [])),
  '3. every Exercise first message names ' + ((vfRoles.exerciser || []).join(', ') || '(no ROLE_FILES.exerciser)') + ' and ' + NOTES);
if (debug.length) {
  verdict((vfRoles.debugger || []).length > 0 && debug.every((a) => names(a, vfRoles.debugger || [])),
    '3. every Debug first message names ' + ((vfRoles.debugger || []).join(', ') || '(no ROLE_FILES.debugger)') + ' and ' + NOTES);
} else {
  out.push('note\t3. no Debug agent ran, so its half of 3 is not exercised');
}
const deriverFiles = fvTable.filter((r) => r.readers.includes('deriver')).map((r) => r.file.replace(/^.*\//, ''));
const derivers = agents.filter((a) => a.kind === 'deriver');
verdict(derivers.length >= 1, '3. a deriver agent ran (' + derivers.length + ')');
verdict(derivers.length >= 1 && deriverFiles.length > 0 && derivers.every((a) => a.prompt.includes(C + 'functional-verification.md') && deriverFiles.every((f) => a.prompt.includes(C + f))),
  "3. the deriver's first message names functional-verification.md and " + deriverFiles.join(', '));

// 4. the 120-character window check (D23), each kind against its own role's files
const WINDOW = 120;
const norm = (t) => t.replace(/\s+/g, ' ');
const KS1 = "An image that shows a password, token, key or other credential value is never cited as a criterion's image; one that cannot be cleared is recorded as excluded, with the reason.";
const KS2 = 'A criterion is about UI when it names a screen, element, layout or visual state, or its Tier 1 is judge-only for a visual property.';
const T = '`';
const SCRATCH = 'To remove a scratch folder, run ' + T + 'rm -rf <literal path>' + T + ' (or ' + T + 'rm -rf "${d:?}"' + T +
  ') as a command by itself: never inside ' + T + 'bash -c' + T +
  ', never in the same command as a heredoc or other commands, never on a glob. Where a folder is only scratch, make it with ' +
  T + 'mktemp -d' + T + ' and leave it.';
// The exemption list: sentences another test pins in both a contract file and a prompt.
// KS-1 and KS-2: verify-functional.test.js "KS-1 and KS-2 appear word for word in the contract and in the Judge prompt".
// SCRATCH: rm-shape.test.js SITES (task-implementer.md and verify-functional.js both carry it).
const EXEMPT = [KS1, KS2, SCRATCH].map(norm);
const GAP = ' \u0000 ';
const strip = (t) => EXEMPT.reduce((s, e) => s.split(e).join(GAP), norm(t));
function sharedRun(prompt, source) {
  const p = strip(prompt);
  const s = strip(source);
  const windows = new Set();
  for (let i = 0; i + WINDOW <= p.length; i++) {
    const w = p.slice(i, i + WINDOW);
    if (!w.includes('\u0000')) windows.add(w);
  }
  for (let j = 0; j + WINDOW <= s.length; j++) {
    const w = s.slice(j, j + WINDOW);
    if (!w.includes('\u0000') && windows.has(w)) return w.slice(0, 80);
  }
  return null;
}
const rulesDir = claude('rules');
const common = [claude('verification-notes.md')]
  .concat(fs.existsSync(rulesDir) ? fs.readdirSync(rulesDir).filter((f) => f.endsWith('.md')).map((f) => path.join(rulesDir, f)) : [])
  .concat([path.join(project, 'CLAUDE.md')]).filter((p) => fs.existsSync(p));
const fvAll = ['functional-verification.md'].concat(fvTable.map((r) => r.file.replace(/^.*\//, ''))).map((f) => claude('contracts/' + f));
const sources = {
  implementer: ['task-delegation.md', 'task-implementer.md'].map((f) => claude('contracts/' + f)).concat(common),
  deriver: fvAll.concat(common),
  exercise: fvAll.concat(common),
  debug: fvAll.concat(common),
};
for (const kind of ['implementer', 'deriver', 'exercise', 'debug']) {
  const ps = agents.filter((a) => a.kind === kind);
  if (!ps.length) continue;
  const srcs = sources[kind].filter((p) => fs.existsSync(p));
  let bad = null;
  for (const a of ps) {
    for (const s of srcs) {
      const hit = sharedRun(a.prompt, fs.readFileSync(s, 'utf8'));
      if (hit) { bad = path.relative(project, s) + ': "' + hit + '..."'; break; }
    }
    if (bad) break;
  }
  verdict(!bad, '4. no ' + kind + ' first message (' + ps.length + ') holds a ' + WINDOW + '-character run of its ' + srcs.length + ' role/notes/rules file(s)' + (bad ? ' -- found ' + bad : ''));
}
console.log(out.join('\n'));
NODE
)"
if [[ -z "$AGENT_VERDICTS" ]]; then
    assert_fail_raw "2-4. the agent first-message assertions produced no verdicts (no transcripts under $TRANSCRIPTS)"
else
    while IFS=$'\t' read -r verdict desc; do
        case "$verdict" in
            ok)   assert_pass_raw "$desc" ;;
            fail) assert_fail_raw "$desc" ;;
            note) echo "  [note] $desc" ;;
        esac
    done <<<"$AGENT_VERDICTS"
fi

smoke_finish
