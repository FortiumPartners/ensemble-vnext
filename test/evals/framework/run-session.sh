#!/bin/bash
# =============================================================================
# run-session.sh - Claude Session Wrapper for Evaluation Framework
# =============================================================================
# Task: TRD-TEST-068
# Purpose: Execute Claude sessions for evaluations with fixture cloning,
#          session ID generation and tracking, and workspace isolation.
#
# Usage:
#   ./run-session.sh [options] <prompt>
#
# Arguments:
#     prompt             The prompt to execute (or use --prompt-file)
#
# Options:
#     --fixture PATH     Fixture path in ensemble-vnext-test-fixtures repo
#     --variant NAME     Variant name for metadata tracking
#     --session-id UUID  Use specific session ID (default: auto-generated)
#     --output-dir DIR   Output directory (default: ../../results)
#     --timeout SECONDS  Execution timeout (default: 300)
#     --keep             Keep workspace after completion
#     --local            Use local execution (--print) instead of --remote
#     --prompt-file FILE Read prompt from file
#     --quiet            Suppress progress output
#     --dry-run          Show what would be executed without running
#     --help             Show this help
#
# Output Files:
#   Session output saved to: <output-dir>/<session-id>/
#   - session.jsonl  - Claude's stream-json event stream (local mode); remote session info otherwise
#   - stderr.log     - Claude's stderr (local mode)
#   - metadata.json  - Session metadata (variant, fixture, timing, cost_usd, num_turns,
#                      model, invoked_skills)
#   - workspace/     - Cloned fixture (if --keep)
#
# Environment Variables:
#   FIXTURE_REPO_BASE    - GitHub org/repo base (default: ensemble-vnext-test-fixtures)
#   CLAUDE_TIMEOUT       - Default timeout override
#   OTEL_EXPORTER_OTLP_ENDPOINT - OTLP endpoint (loaded from test/.env)
#   OTEL_EXPORTER_OTLP_HEADERS  - OTLP auth headers (loaded from test/.env)
#
# Examples:
#   ./run-session.sh "Build a CLI calculator"
#
#   ./run-session.sh \
#       --fixture "user-stories/python-cli" \
#       --variant "with-skill" \
#       --session-id "abc123" \
#       --output-dir "../results/eval_20260113/" \
#       "Use the Skill tool to invoke developing-with-python, then build a calculator"
#
# Dependencies:
#   - claude CLI installed and available in PATH
#   - git for fixture cloning
#   - uuidgen or equivalent for session ID generation
# =============================================================================

set -euo pipefail

# -----------------------------------------------------------------------------
# Configuration
# -----------------------------------------------------------------------------

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# smoke_timeout: portable timeout (timeout, else gtimeout, else perl); neither
# command exists on stock macOS. One shared definition, see test/lib/.
# shellcheck source=../../lib/portable-timeout.sh
source "${SCRIPT_DIR}/../../lib/portable-timeout.sh"

# Default values
DEFAULT_OUTPUT_DIR="${SCRIPT_DIR}/../../results"
DEFAULT_TIMEOUT="${CLAUDE_TIMEOUT:-300}"
FIXTURE_REPO_BASE="${FIXTURE_REPO_BASE:-ensemble-vnext-test-fixtures}"

# GitHub repo URL for fixture cloning
FIXTURE_GITHUB_URL="https://github.com/ensemble-ai/${FIXTURE_REPO_BASE}.git"

# -----------------------------------------------------------------------------
# OpenTelemetry Environment Setup
# -----------------------------------------------------------------------------

# Load .env file from test/ directory if it exists
ENV_FILE="${SCRIPT_DIR}/../../.env"
if [[ -f "$ENV_FILE" ]]; then
    # Export all variables from .env file (skip comments and empty lines)
    set -a
    # shellcheck source=/dev/null
    source "$ENV_FILE"
    set +a
fi

# Only enable telemetry if OTEL endpoint is explicitly configured
# This prevents errors when no collector is running
if [[ -n "${OTEL_EXPORTER_OTLP_ENDPOINT:-}" ]]; then
    export CLAUDE_CODE_ENABLE_TELEMETRY="${CLAUDE_CODE_ENABLE_TELEMETRY:-1}"
    export OTEL_EXPORTER_OTLP_PROTOCOL="${OTEL_EXPORTER_OTLP_PROTOCOL:-grpc}"
    export OTEL_METRICS_EXPORTER="${OTEL_METRICS_EXPORTER:-otlp}"
    export OTEL_LOGS_EXPORTER="${OTEL_LOGS_EXPORTER:-otlp}"
    export OTEL_EXPORTER_OTLP_HEADERS="${OTEL_EXPORTER_OTLP_HEADERS:-}"
    export OTEL_SERVICE_NAME="${OTEL_SERVICE_NAME:-ensemble-vnext-eval}"
    export OTEL_RESOURCE_ATTRIBUTES="${OTEL_RESOURCE_ATTRIBUTES:-service.version=1.0.0,test.type=eval}"
else
    # Disable telemetry if no endpoint configured
    export CLAUDE_CODE_ENABLE_TELEMETRY=0
fi

# -----------------------------------------------------------------------------
# Variables
# -----------------------------------------------------------------------------

PROMPT=""
PROMPT_FILE=""
FIXTURE_PATH=""
VARIANT_NAME=""
SESSION_ID=""
OUTPUT_DIR="$DEFAULT_OUTPUT_DIR"
TIMEOUT="$DEFAULT_TIMEOUT"
KEEP_WORKSPACE=false
USE_LOCAL=false
QUIET=false
DRY_RUN=false
PLUGIN_DIR=""

# -----------------------------------------------------------------------------
# Functions
# -----------------------------------------------------------------------------

usage() {
    cat <<'EOF'
Usage: run-session.sh [options] <prompt>

Execute Claude sessions for evaluations with fixture cloning, session ID
generation and tracking, and workspace isolation.

Arguments:
    prompt             The prompt to execute (or use --prompt-file)

Options:
    --fixture PATH     Fixture path in ensemble-vnext-test-fixtures repo
    --variant NAME     Variant name for metadata tracking
    --session-id UUID  Use specific session ID (default: auto-generated, local only)
    --output-dir DIR   Output directory (default: ../../results)
    --timeout SECONDS  Execution timeout (default: 300)
    --keep             Keep workspace after completion
    --local            Use local execution (--print) instead of --remote
    --plugin-dir DIR   Plugin directory for local mode
    --prompt-file FILE Read prompt from file
    --quiet            Suppress progress output
    --dry-run          Show what would be executed without running
    --help             Show this help

Execution Modes:

    LOCAL (--local):
        - Runs: echo '<prompt>' | claude --print --dangerously-skip-permissions ...
        - Session ID can be specified
        - Supports --plugin-dir and --setting-sources
        - Session logs stored locally in ~/.claude/projects/

    REMOTE (default):
        - Runs: claude --remote '<prompt>'
        - Session ID auto-generated (cannot override)
        - Requires workspace to be a git repo pushed to GitHub
        - Output contains session URL and teleport command
        - Use 'claude --teleport <session_id>' to retrieve session locally

Output Files:
    Session output saved to: <output-dir>/<session-id>/
    - session.jsonl  - Claude's stream-json event stream (local), or remote session info
    - stderr.log     - Claude's stderr (local mode)
    - metadata.json  - Session metadata (variant, fixture, timing, cost_usd, num_turns,
                       model, invoked_skills; cost and turns are null when claude
                       reports no result line, model is null with no system/init)
    - workspace/     - Cloned fixture (if --keep)

Examples:
    # Local execution with fixture
    ./run-session.sh --local \
        --fixture "variants/full/python-cli" \
        --variant "with-skill" \
        "Build a CLI calculator"

    # Remote execution (requires git repo pushed to GitHub)
    cd /path/to/github-repo
    ./run-session.sh "Build a CLI calculator"
EOF
    exit 0
}

log_info() {
    if [[ "$QUIET" != "true" ]]; then
        echo "[INFO] $*" >&2
    fi
}

log_error() {
    echo "[ERROR] $*" >&2
}

log_debug() {
    if [[ "${DEBUG:-false}" == "true" ]]; then
        echo "[DEBUG] $*" >&2
    fi
}

# Validate session ID format for security
validate_session_id() {
    local session_id="$1"

    # UUID format: xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
    local uuid_pattern='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'

    # Web session format: session_<alphanumeric>
    local web_pattern='^session_[a-zA-Z0-9]+$'

    # Custom format: alphanumeric with dashes and underscores only (no path chars)
    local custom_pattern='^[a-zA-Z0-9_-]+$'

    if [[ "$session_id" =~ $uuid_pattern ]]; then
        return 0
    elif [[ "$session_id" =~ $web_pattern ]]; then
        return 0
    elif [[ "$session_id" =~ $custom_pattern ]]; then
        # Additional check: no path traversal
        if [[ "$session_id" != *".."* ]] && [[ "$session_id" != *"/"* ]]; then
            return 0
        fi
    fi

    return 1
}

generate_uuid() {
    # Try multiple methods for UUID generation
    if command -v uuidgen &>/dev/null; then
        uuidgen | tr '[:upper:]' '[:lower:]'
    elif [[ -f /proc/sys/kernel/random/uuid ]]; then
        cat /proc/sys/kernel/random/uuid
    elif command -v python3 &>/dev/null; then
        python3 -c "import uuid; print(uuid.uuid4())"
    else
        # Fallback: generate a pseudo-UUID from /dev/urandom
        od -x /dev/urandom | head -1 | awk '{OFS="-"; print $2$3,$4,$5,$6,$7$8$9}'
    fi
}

validate_dependencies() {
    local missing=()

    if ! command -v claude &>/dev/null; then
        missing+=("claude CLI")
    fi

    if ! command -v git &>/dev/null; then
        missing+=("git")
    fi

    if [[ ${#missing[@]} -gt 0 ]]; then
        log_error "Missing required dependencies: ${missing[*]}"
        exit 1
    fi
}

validate_timeout() {
    local value="$1"
    if ! [[ "$value" =~ ^[0-9]+$ ]]; then
        log_error "Timeout must be a numeric value, got: $value"
        exit 1
    fi
}

clone_fixture() {
    local fixture_path="$1"
    local target_dir="$2"

    log_info "Cloning fixture: $fixture_path"

    # First, check prepared fixtures in /tmp (output of prepare-all-fixtures.sh)
    local prepared_fixture_base="/tmp/ensemble-test-fixtures"
    if [[ -d "$prepared_fixture_base/$fixture_path" ]]; then
        log_info "Using prepared fixture from: $prepared_fixture_base/$fixture_path"
        # Use /. to copy ALL files including hidden ones (.claude/, .gitignore, etc.)
        cp -r "$prepared_fixture_base/$fixture_path/." "$target_dir/" 2>/dev/null || true
        return 0
    fi

    # Fall back to project directory (raw fixtures without .claude/)
    local local_fixture_base="${SCRIPT_DIR}/../../../ensemble-vnext-test-fixtures"
    if [[ -d "$local_fixture_base/$fixture_path" ]]; then
        log_info "Using local fixture from: $local_fixture_base/$fixture_path (WARNING: may not have .claude/)"
        # Use /. to copy ALL files including hidden ones
        cp -r "$local_fixture_base/$fixture_path/." "$target_dir/" 2>/dev/null || true
        return 0
    fi

    # Clone from GitHub if not available locally
    local temp_clone
    temp_clone="$(mktemp -d)"

    if git clone --depth 1 --quiet "$FIXTURE_GITHUB_URL" "$temp_clone" 2>/dev/null; then
        if [[ -d "$temp_clone/$fixture_path" ]]; then
            cp -r "$temp_clone/$fixture_path/"* "$target_dir/" 2>/dev/null || true
            log_info "Fixture cloned successfully"
        else
            log_error "Fixture path not found in repo: $fixture_path"
            rm -rf "$temp_clone"
            return 1
        fi
        rm -rf "$temp_clone"
    else
        log_error "Failed to clone fixture repository"
        rm -rf "$temp_clone"
        return 1
    fi
}

create_metadata() {
    local session_dir="$1"
    local session_id="$2"
    local variant="$3"
    local fixture="$4"
    local start_time="$5"
    local prompt="$6"

    local metadata_file="$session_dir/metadata.json"

    # Escape special JSON characters in prompt preview
    # Replace backslashes first, then newlines, quotes, tabs
    local escaped_prompt="${prompt:0:200}"
    escaped_prompt="${escaped_prompt//\\/\\\\}"
    escaped_prompt="${escaped_prompt//$'\n'/\\n}"
    escaped_prompt="${escaped_prompt//$'\r'/\\r}"
    escaped_prompt="${escaped_prompt//$'\t'/\\t}"
    escaped_prompt="${escaped_prompt//\"/\\\"}"

    cat > "$metadata_file" <<EOF
{
  "session_id": "$session_id",
  "variant": "$variant",
  "fixture": "$fixture",
  "start_time": "$start_time",
  "prompt_preview": "$escaped_prompt",
  "execution_mode": "$( [[ "$USE_LOCAL" == "true" ]] && echo "local" || echo "remote" )",
  "timeout_seconds": $TIMEOUT,
  "framework_version": "1.0.0"
}
EOF

    log_debug "Created metadata at: $metadata_file"
}

# extract_result_fields <session.jsonl>
# Prints one JSON object read from claude's stream-json:
#   {"cost_usd":..., "num_turns":..., "model":..., "invoked_skills":[...]}
# cost_usd and num_turns come from the LAST type:"result" line (total_cost_usd,
# else cost_usd; Sunstone's rule), model from the first system/init line that
# names one, invoked_skills = the sorted, distinct names passed to the Skill tool.
# A missing file, a missing result line, a malformed line or a non-numeric field
# gives null (never 0); no Skill tool_use gives []. Never fails.
NULL_RESULT_FIELDS='{"cost_usd":null,"num_turns":null,"model":null,"invoked_skills":[]}'
extract_result_fields() {
    local file="$1" fields=""
    if [[ -f "$file" ]]; then
        if command -v jq &>/dev/null; then
            fields="$(jq -R -s -c '
                [split("\n")[] | fromjson? | select(type == "object")] as $ev
                | ([$ev[] | select(.type == "result")] | last) as $r
                | {
                    cost_usd: (if $r == null then null else (($r.total_cost_usd | numbers) // ($r.cost_usd | numbers) // null) end),
                    num_turns: (if $r == null then null else (($r.num_turns | numbers) // null) end),
                    model: ([$ev[] | select(.type == "system" and .subtype == "init") | .model | strings
                             | gsub("^\\s+|\\s+$"; "") | select(length > 0 and length <= 200)] | first),
                    invoked_skills: ([$ev[] | (.message | objects | .content | arrays | .[])
                             | select(type == "object" and .type == "tool_use" and .name == "Skill")
                             | .input | objects | (.skill // .name) | strings | select(length > 0)] | unique)
                  }' "$file" 2>/dev/null)" || fields=""
        elif command -v node &>/dev/null; then
            fields="$(node -e '
                const fs = require("fs");
                let last = null, model = null;
                const skills = new Set();
                for (const l of fs.readFileSync(process.argv[1], "utf8").split("\n")) {
                    let o;
                    try { o = JSON.parse(l); } catch (e) { continue; }
                    if (!o || typeof o !== "object") continue;
                    if (o.type === "result") last = o;
                    if (model === null && o.type === "system" && o.subtype === "init" && typeof o.model === "string") {
                        const m = o.model.trim();
                        if (m && m.length <= 200) model = m;
                    }
                    const content = o.message && typeof o.message === "object" && Array.isArray(o.message.content) ? o.message.content : [];
                    for (const b of content) {
                        if (b && b.type === "tool_use" && b.name === "Skill" && b.input && typeof b.input === "object") {
                            const n = b.input.skill || b.input.name;
                            if (typeof n === "string" && n) skills.add(n);
                        }
                    }
                }
                const n = (v) => (typeof v === "number" ? v : null);
                console.log(JSON.stringify({
                    cost_usd: last ? (n(last.total_cost_usd) !== null ? n(last.total_cost_usd) : n(last.cost_usd)) : null,
                    num_turns: last ? n(last.num_turns) : null,
                    model,
                    invoked_skills: [...skills].sort()
                }));
            ' "$file" 2>/dev/null)" || fields=""
        fi
    fi
    [[ -n "$fields" ]] || fields="$NULL_RESULT_FIELDS"
    echo "$fields"
}

# update_metadata_completion <metadata.json> <end_time> <exit_code> [<fields JSON>]
# Merges end_time, exit_code and the fields object from extract_result_fields
# (cost_usd, num_turns, model, invoked_skills) into metadata.json, 2-space JSON.
update_metadata_completion() {
    local metadata_file="$1"
    local end_time="$2"
    local exit_code="$3"
    local fields="${4:-$NULL_RESULT_FIELDS}"

    if [[ -f "$metadata_file" ]]; then
        local temp_file
        temp_file="$(mktemp)"
        if command -v jq &>/dev/null; then
            jq --arg end_time "$end_time" \
               --arg exit_code "$exit_code" \
               --argjson fields "$fields" \
               '. + {end_time: $end_time, exit_code: ($exit_code | tonumber)}
                  + {cost_usd: $fields.cost_usd, num_turns: $fields.num_turns, model: $fields.model, invoked_skills: $fields.invoked_skills}' \
               "$metadata_file" > "$temp_file" && mv "$temp_file" "$metadata_file"
        elif command -v node &>/dev/null; then
            node -e '
                const fs = require("fs");
                const [f, endTime, exitCode, fieldsText, out] = process.argv.slice(1);
                const m = JSON.parse(fs.readFileSync(f, "utf8"));
                const x = JSON.parse(fieldsText);
                Object.assign(m, { end_time: endTime, exit_code: Number(exitCode),
                    cost_usd: x.cost_usd, num_turns: x.num_turns, model: x.model, invoked_skills: x.invoked_skills });
                fs.writeFileSync(out, JSON.stringify(m, null, 2) + "\n");
            ' "$metadata_file" "$end_time" "$exit_code" "$fields" "$temp_file" \
                && mv "$temp_file" "$metadata_file"
        else
            rm -f "$temp_file"
            log_error "Neither jq nor node found; metadata.json not updated"
        fi
    fi
}

execute_claude_session() {
    local prompt="$1"
    local session_id="$2"
    local workspace_dir="$3"
    local output_file="$4"

    log_info "Executing Claude session..."
    log_debug "Working directory: $workspace_dir"

    local exit_code=0

    if [[ "$USE_LOCAL" == "true" ]]; then
        # Local execution with --print
        # - Prompt is piped via stdin
        # - Supports --dangerously-skip-permissions
        # - Supports --session-id for tracking
        # - Supports --plugin-dir and --setting-sources
        local claude_args=(
            "--print"
            "--dangerously-skip-permissions"
            "--setting-sources" "local"
            "--session-id" "$session_id"
            "--output-format" "stream-json"
            "--verbose"
        )

        # Add plugin directory if specified
        if [[ -n "$PLUGIN_DIR" ]]; then
            claude_args+=("--plugin-dir" "$PLUGIN_DIR")
        fi

        log_debug "Local mode args: ${claude_args[*]}"

        # Clear CLAUDECODE env vars to prevent nested session interference.
        # smoke_timeout is the OUTER command: env exec's its argument, so a
        # function cannot follow it. stdout (the event stream) and stderr are
        # kept apart: session.jsonl must stay parseable JSON lines.
        local stderr_file
        stderr_file="$(dirname "$output_file")/stderr.log"
        (
            cd "$workspace_dir"
            echo "$prompt" | smoke_timeout "$TIMEOUT" env -u CLAUDECODE -u CLAUDE_CODE_ENTRYPOINT \
                claude "${claude_args[@]}"
        ) > "$output_file" 2> "$stderr_file"
        exit_code=$?
    else
        # Remote execution with --remote
        # - Prompt MUST be the argument to --remote (not piped)
        # - Does NOT support --dangerously-skip-permissions
        # - Does NOT support --session-id (remote generates its own)
        # - Does NOT support --setting-sources or --plugin-dir
        # - Requires working directory to be a git repo pushed to GitHub
        # - Must run from the CURRENT directory (the git repo), not workspace

        log_debug "Remote mode: claude --remote \"<prompt>\""
        log_info "Note: Remote sessions require git repo pushed to GitHub"
        log_info "Running from current directory (must be git repo): $(pwd)"

        # Remote runs from current dir (the git repo), not the workspace
        # Note: --remote requires a TTY, so we use 'script' to capture output
        # while maintaining pseudo-terminal
        if command -v script &>/dev/null; then
            # Use script to capture output (works on Linux)
            script -q -c "timeout $TIMEOUT claude --remote \"$prompt\"" "$output_file"
            exit_code=$?
        else
            # Fallback: run without capture, output goes to terminal
            log_info "Warning: 'script' not found, remote output will go to terminal"
            timeout "$TIMEOUT" claude --remote "$prompt"
            exit_code=$?
            echo "Remote session started - check terminal output for session URL" > "$output_file"
        fi
    fi

    return $exit_code
}

# -----------------------------------------------------------------------------
# Argument Parsing
# -----------------------------------------------------------------------------

while [[ $# -gt 0 ]]; do
    case "$1" in
        --fixture)
            FIXTURE_PATH="$2"
            shift 2
            ;;
        --variant)
            VARIANT_NAME="$2"
            shift 2
            ;;
        --session-id)
            SESSION_ID="$2"
            shift 2
            ;;
        --output-dir)
            OUTPUT_DIR="$2"
            shift 2
            ;;
        --timeout)
            validate_timeout "$2"
            TIMEOUT="$2"
            shift 2
            ;;
        --keep)
            KEEP_WORKSPACE=true
            shift
            ;;
        --local)
            USE_LOCAL=true
            shift
            ;;
        --plugin-dir)
            PLUGIN_DIR="$2"
            shift 2
            ;;
        --prompt-file)
            PROMPT_FILE="$2"
            shift 2
            ;;
        --quiet)
            QUIET=true
            shift
            ;;
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        --help|-h)
            usage
            ;;
        -*)
            log_error "Unknown option: $1"
            echo "Use --help for usage information" >&2
            exit 1
            ;;
        *)
            if [[ -z "$PROMPT" ]]; then
                PROMPT="$1"
            else
                log_error "Multiple prompts provided. Use quotes for multi-word prompts."
                exit 1
            fi
            shift
            ;;
    esac
done

# -----------------------------------------------------------------------------
# Validation
# -----------------------------------------------------------------------------

# Read prompt from file if specified
if [[ -n "$PROMPT_FILE" ]]; then
    if [[ ! -f "$PROMPT_FILE" ]]; then
        log_error "Prompt file not found: $PROMPT_FILE"
        exit 1
    fi
    PROMPT="$(cat "$PROMPT_FILE")"
fi

# Validate prompt is provided
if [[ -z "$PROMPT" ]]; then
    log_error "Prompt is required. Provide as argument or via --prompt-file"
    echo "Use --help for usage information" >&2
    exit 1
fi

# Generate session ID if not provided
if [[ -z "$SESSION_ID" ]]; then
    SESSION_ID="$(generate_uuid)"
fi

# Validate session ID format for security
if [[ -n "$SESSION_ID" ]]; then
    if ! validate_session_id "$SESSION_ID"; then
        log_error "Invalid session ID format: $SESSION_ID"
        log_error "Session ID must be UUID, session_xxx, or alphanumeric with - and _"
        exit 1
    fi
fi

# -----------------------------------------------------------------------------
# Dry Run Mode
# -----------------------------------------------------------------------------

if [[ "$DRY_RUN" == "true" ]]; then
    echo "=== DRY RUN MODE ==="
    echo "Session ID: $SESSION_ID"
    echo "Variant: ${VARIANT_NAME:-<none>}"
    echo "Fixture: ${FIXTURE_PATH:-<none>}"
    echo "Output Dir: $OUTPUT_DIR"
    echo "Timeout: ${TIMEOUT}s"
    echo "Keep Workspace: $KEEP_WORKSPACE"
    echo "Execution Mode: $( [[ "$USE_LOCAL" == "true" ]] && echo "local (--print)" || echo "remote (--remote)" )"
    echo "Prompt Preview: ${PROMPT:0:100}..."
    echo ""
    if [[ "$USE_LOCAL" == "true" ]]; then
        echo "Command: echo '<prompt>' | claude --print --dangerously-skip-permissions --setting-sources local --session-id $SESSION_ID --output-format stream-json --verbose"
    else
        echo "Command: claude --remote '<prompt>'"
        echo ""
        echo "NOTE: Remote mode limitations:"
        echo "  - Requires working directory to be a git repo pushed to GitHub"
        echo "  - Session ID is auto-generated (cannot override)"
        echo "  - Output will contain session URL, not session content"
        echo "  - Use 'claude --teleport <session_id>' to retrieve session locally"
    fi
    echo ""
    echo "Would create: $OUTPUT_DIR/$SESSION_ID/"
    echo "  - session.jsonl"
    [[ "$USE_LOCAL" == "true" ]] && echo "  - stderr.log"
    echo "  - metadata.json"
    [[ "$KEEP_WORKSPACE" == "true" ]] && echo "  - workspace/"
    exit 0
fi

# Validate dependencies for actual execution
validate_dependencies

# -----------------------------------------------------------------------------
# Main Execution
# -----------------------------------------------------------------------------

# Record start time
START_TIME="$(date -Iseconds)"

# Create session output directory
SESSION_DIR="$OUTPUT_DIR/$SESSION_ID"
mkdir -p "$SESSION_DIR"

# Create workspace directory
WORKSPACE_DIR="$SESSION_DIR/workspace"
mkdir -p "$WORKSPACE_DIR"

log_info "Starting session: $SESSION_ID"
log_info "  Variant: ${VARIANT_NAME:-<none>}"
log_info "  Fixture: ${FIXTURE_PATH:-<none>}"
log_info "  Output: $SESSION_DIR"
log_info "  Timeout: ${TIMEOUT}s"

# Clone fixture if specified
if [[ -n "$FIXTURE_PATH" ]]; then
    if ! clone_fixture "$FIXTURE_PATH" "$WORKSPACE_DIR"; then
        log_error "Failed to clone fixture, continuing without it"
    fi
fi

# Create initial metadata
create_metadata \
    "$SESSION_DIR" \
    "$SESSION_ID" \
    "${VARIANT_NAME:-}" \
    "${FIXTURE_PATH:-}" \
    "$START_TIME" \
    "$PROMPT"

# Save prompt for reference
echo "$PROMPT" > "$SESSION_DIR/prompt.txt"

# Execute Claude session
SESSION_OUTPUT_FILE="$SESSION_DIR/session.jsonl"

# Execute and capture exit code properly (disable set -e temporarily)
set +e
execute_claude_session "$PROMPT" "$SESSION_ID" "$WORKSPACE_DIR" "$SESSION_OUTPUT_FILE"
EXIT_CODE=$?
set -e

if [[ $EXIT_CODE -ne 0 ]]; then
    if [[ $EXIT_CODE -eq 124 ]]; then
        log_error "Session timed out after ${TIMEOUT}s"
    else
        log_error "Claude session failed with exit code: $EXIT_CODE"
    fi
fi

# Record end time and update metadata. Cost and turns come from the last result
# line of claude's stream (local mode only; a remote output is a URL). Read under
# set +e and never allowed to change EXIT_CODE.
END_TIME="$(date -Iseconds)"
# Remote mode records all four as null: its output is a URL, not claude's stream
RESULT_FIELDS='{"cost_usd":null,"num_turns":null,"model":null,"invoked_skills":null}'
if [[ "$USE_LOCAL" == "true" ]]; then
    set +e
    RESULT_FIELDS="$(extract_result_fields "$SESSION_OUTPUT_FILE")"
    set -e
    [[ -n "$RESULT_FIELDS" ]] || RESULT_FIELDS="$NULL_RESULT_FIELDS"
fi
update_metadata_completion "$SESSION_DIR/metadata.json" "$END_TIME" "$EXIT_CODE" "$RESULT_FIELDS"

# Cleanup workspace unless --keep specified
if [[ "$KEEP_WORKSPACE" != "true" ]] && [[ -d "$WORKSPACE_DIR" ]]; then
    rm -rf "$WORKSPACE_DIR"
    log_debug "Cleaned up workspace"
fi

# Output session ID for downstream processing
log_info "Session completed: $SESSION_ID"
echo "$SESSION_ID"

exit $EXIT_CODE
