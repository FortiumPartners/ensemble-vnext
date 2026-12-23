#!/usr/bin/env bash
#
# scaffold-project.sh - Create directory structure for Ensemble vNext
#
# Creates the vendored runtime directory structure for AI-augmented development.
# This script is extracted from init-project.md Step 3.
#
# Usage:
#   ./scaffold-project.sh [--plugin-dir DIR] [--copy-skills] [--force] [project-directory]
#   ./scaffold-project.sh --refresh --plugin-dir DIR [project-directory]
#   ./scaffold-project.sh --agent-status --plugin-dir DIR [project-directory]
#   ./scaffold-project.sh --sync-agents [--new-only] --plugin-dir DIR [project-directory]
#   ./scaffold-project.sh --stamp-version --plugin-dir DIR [project-directory]
#   ./scaffold-project.sh --git-files [project-directory]
#   ./scaffold-project.sh --records-cutover [--no-push] [project-directory]
#   ./scaffold-project.sh --rebase --plugin-dir DIR [--dry-run] [--preserve-all] [project-directory]
#
# Options:
#   --plugin-dir DIR   Plugin directory containing agents, skills, hooks. A relative
#                       path is resolved against the caller's directory. An empty value,
#                       an unreadable directory or one holding no plugin content exits 1
#                       before anything is written (--stamp-version needs only the
#                       plugin manifest).
#   --copy-skills      Copy skills listed in .claude/selected-skills.txt
#   --force            Overwrite existing files (for "Replace All" scenarios)
#   --refresh          Replace only components already present under the target's
#                       .claude/ (per docs/TRD/runtime-refresh.md §2.2/§3.2). Never
#                       creates a component that is absent, never deletes one the
#                       plugin no longer carries. Mutually exclusive with --force.
#   --agent-status     Read-only: print "<state>\t<name>" per agent (new, updated,
#                       unchanged, custom), ignoring generated skill preloads.
#   --sync-agents      Copy new and updated agents from the plugin, then re-inject
#                       skill preloads. Prints the --agent-status lines, except
#                       that an unchanged agent whose preloads were rewritten
#                       prints `refreshed`.
#   --stamp-version    Strict whole-run mode: write ensemble.version (plus refreshed_at,
#                       rebased_at, and previous_version when it changed) into
#                       .claude/settings.json. Exits 1 if it cannot stamp. Exclusive with
#                       --refresh, --force, --agent-status, --sync-agents.
#   --git-files        Strict standalone mode: add the framework's ignore lines
#                       (templates/gitignore-framework.txt) and merge-union lines
#                       (templates/gitattributes-additions.txt) to the project's
#                       .gitignore/.gitattributes, and untrack (index only, staged,
#                       never committed) any listed path that is tracked. Needs no
#                       --plugin-dir. Exclusive with --refresh, --force, --agent-status,
#                       --sync-agents, --stamp-version. --refresh never touches the index.
#   --records-cutover  Strict standalone mode (/rebase-project Step 4.7b): deliver the ignore and
#                       merge-union lines as --git-files does, untrack (index only, staged, never
#                       committed) every tracked path under .trd-state/ that is now ignored, and
#                       seed the records ref of each in-flight feature (records-cutover.js).
#                       Files stay on disk. Needs no --plugin-dir. Exclusive with every other
#                       mode. Only this mode untracks records; scaffold, --refresh and --git-files
#                       leave them tracked.
#   --no-push          With --records-cutover: keep seeded refs local (tests, offline use).
#   --new-only         With --sync-agents: copy only new agents (--preserve-all).
#   --rebase           Deterministic rebase of the vendored runtime (docs/TRD/
#                       deterministic-rebase-engine.md). Renders the plugin as a scaffold
#                       would install it, outside the target. Requires --plugin-dir.
#                       Exclusive with every other mode, --force, --copy-skills and --new-only.
#   --dry-run          With --rebase: report what would change; write nothing.
#   --preserve-all     With --rebase: add new files only for agents and skills, never
#                       replace framework rules, remove nothing.
#
# If project-directory is not provided, uses current directory.
#
# TRD Reference: TRD-TEST-016, docs/TRD/runtime-refresh.md (RUNTIME-B007..B010)
#

set -euo pipefail

# Script directory (for finding templates)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TEMPLATES_DIR="${SCRIPT_DIR}/../templates"

# Default values
PLUGIN_DIR=""
PLUGIN_DIR_GIVEN=false
COPY_SKILLS=false
FORCE=false
REFRESH=false
AGENT_STATUS=false
SYNC_AGENTS=false
STAMP_VERSION=false
GIT_FILES=false
RECORDS_CUTOVER=false
NO_PUSH=false
NEW_ONLY=false
REBASE=false
DRY_RUN=false
PRESERVE_ALL=false
PROJECT_DIR=""

# The framework-owned skills ship to EVERY project regardless of stack selection
# or --copy-skills. Which skills, and their roles, live in ONE list --
# packages/skills/framework-skills.txt (D14, docs/TRD/verification-fix-loop.md
# §3.8) -- read at runtime by load_framework_skills() below into this array.
# Adding a skill means editing that list file alone; no other file changes.
FRAMEWORK_SKILLS=()

# Parse arguments
while [[ $# -gt 0 ]]; do
    case "$1" in
        --plugin-dir)
            if [[ $# -lt 2 ]]; then
                echo "Error: --plugin-dir needs a value" >&2
                if [[ "$REBASE" == "true" ]]; then
                    echo 'REBASE_RESULT {"error": "--plugin-dir needs a value"}'
                fi
                exit 1
            fi
            PLUGIN_DIR="$2"
            PLUGIN_DIR_GIVEN=true
            shift 2
            ;;
        --copy-skills)
            COPY_SKILLS=true
            shift
            ;;
        --force)
            FORCE=true
            shift
            ;;
        --refresh)
            REFRESH=true
            shift
            ;;
        --agent-status)
            AGENT_STATUS=true
            shift
            ;;
        --sync-agents)
            SYNC_AGENTS=true
            shift
            ;;
        --stamp-version)
            STAMP_VERSION=true
            shift
            ;;
        --git-files)
            GIT_FILES=true
            shift
            ;;
        --records-cutover)
            RECORDS_CUTOVER=true
            shift
            ;;
        --no-push)
            NO_PUSH=true
            shift
            ;;
        --new-only)
            NEW_ONLY=true
            shift
            ;;
        --rebase)
            REBASE=true
            shift
            ;;
        --dry-run)
            DRY_RUN=true
            shift
            ;;
        --preserve-all)
            PRESERVE_ALL=true
            shift
            ;;
        -*)
            echo "Unknown option: $1" >&2
            exit 1
            ;;
        *)
            if [[ -z "$PROJECT_DIR" ]]; then
                PROJECT_DIR="$1"
            fi
            shift
            ;;
    esac
done

# --refresh and --force answer different questions ("replace only what's
# already there" vs "overwrite everything, create what's missing") and
# combining them silently would have to pick one meaning. Fail loudly
# instead of guessing.
if [[ "$REFRESH" == "true" && "$FORCE" == "true" ]]; then
    echo "Error: --refresh and --force are mutually exclusive" >&2
    exit 1
fi

# --agent-status and --sync-agents are whole-run modes that own only the agent
# step for /rebase-project. Each is exclusive with the other and with the modes
# above, for the same reason: combining would have to pick one meaning.
if [[ "$AGENT_STATUS" == "true" || "$SYNC_AGENTS" == "true" ]]; then
    if [[ "$AGENT_STATUS" == "true" && "$SYNC_AGENTS" == "true" ]]; then
        echo "Error: --agent-status and --sync-agents are mutually exclusive" >&2
        exit 1
    fi
    if [[ "$REFRESH" == "true" || "$FORCE" == "true" ]]; then
        echo "Error: --agent-status/--sync-agents cannot be combined with --refresh or --force" >&2
        exit 1
    fi
    if [[ -z "$PLUGIN_DIR" ]]; then
        echo "Error: --agent-status/--sync-agents require --plugin-dir" >&2
        exit 1
    fi
fi
# --stamp-version is a strict whole-run mode that owns only the version stamp
# (used by /rebase-project Step 4.8 and /init-project).
if [[ "$STAMP_VERSION" == "true" ]]; then
    if [[ "$REFRESH" == "true" || "$FORCE" == "true" || "$AGENT_STATUS" == "true" || "$SYNC_AGENTS" == "true" || "$REBASE" == "true" ]]; then
        echo "Error: --stamp-version cannot be combined with --refresh, --force, --agent-status, --sync-agents or --rebase" >&2
        exit 1
    fi
    if [[ -z "$PLUGIN_DIR" ]]; then
        echo "Error: --stamp-version requires --plugin-dir" >&2
        exit 1
    fi
fi
# --git-files is a strict standalone mode, for the same reason as the above.
if [[ "$GIT_FILES" == "true" ]]; then
    if [[ "$REFRESH" == "true" || "$FORCE" == "true" || "$AGENT_STATUS" == "true" || "$SYNC_AGENTS" == "true" || "$STAMP_VERSION" == "true" || "$REBASE" == "true" ]]; then
        echo "Error: --git-files cannot be combined with --refresh, --force, --agent-status, --sync-agents, --stamp-version or --rebase" >&2
        exit 1
    fi
fi
# --records-cutover is strict and standalone too.
if [[ "$RECORDS_CUTOVER" == "true" ]]; then
    if [[ "$REFRESH" == "true" || "$FORCE" == "true" || "$AGENT_STATUS" == "true" || "$SYNC_AGENTS" == "true" || "$STAMP_VERSION" == "true" || "$GIT_FILES" == "true" || "$REBASE" == "true" ]]; then
        echo "Error: --records-cutover cannot be combined with --refresh, --force, --agent-status, --sync-agents, --stamp-version, --git-files or --rebase" >&2
        exit 1
    fi
fi
if [[ "$NO_PUSH" == "true" && "$RECORDS_CUTOVER" != "true" ]]; then
    echo "Error: --no-push is only valid with --records-cutover" >&2
    exit 1
fi
if [[ "$NEW_ONLY" == "true" && "$SYNC_AGENTS" != "true" ]]; then
    echo "Error: --new-only is only valid with --sync-agents" >&2
    exit 1
fi

# --rebase is a strict whole-run mode: exclusive with every other mode and with
# --force, --copy-skills and --new-only (the render passes --copy-skills to its own
# subprocess; the caller never does). --dry-run and --preserve-all mean nothing
# without it.
if [[ "$REBASE" == "true" ]]; then
    if [[ "$REFRESH" == "true" || "$FORCE" == "true" || "$COPY_SKILLS" == "true" || "$AGENT_STATUS" == "true" || "$SYNC_AGENTS" == "true" || "$STAMP_VERSION" == "true" || "$GIT_FILES" == "true" || "$RECORDS_CUTOVER" == "true" || "$NO_PUSH" == "true" || "$NEW_ONLY" == "true" ]]; then
        echo "Error: --rebase cannot be combined with --refresh, --force, --copy-skills, --agent-status, --sync-agents, --stamp-version, --git-files, --records-cutover, --no-push or --new-only" >&2
        exit 1
    fi
    if [[ -z "$PLUGIN_DIR" ]]; then
        echo "Error: --rebase requires --plugin-dir" >&2
        echo 'REBASE_RESULT {"error": "--rebase requires --plugin-dir"}'
        exit 1
    fi
else
    if [[ "$DRY_RUN" == "true" ]]; then
        echo "Error: --dry-run is only valid with --rebase" >&2
        exit 1
    fi
    if [[ "$PRESERVE_ALL" == "true" ]]; then
        echo "Error: --preserve-all is only valid with --rebase" >&2
        exit 1
    fi
fi

# Fail on a bad --plugin-dir: <message> <value as given>. --rebase callers parse
# the last stdout line, so they also get it as a REBASE_RESULT.
plugin_dir_error() {
    echo "Error: $1: '$2'" >&2
    if [[ "$REBASE" == "true" ]]; then
        echo "REBASE_RESULT {\"error\": \"$1\"}"
    fi
    exit 1
}

# scaffold_project() and refresh_project() cd into their target before copying,
# so a given --plugin-dir is resolved against the caller's directory once, here,
# and refused before anything is written if it could install nothing.
if [[ "$PLUGIN_DIR_GIVEN" == "true" ]]; then
    # `cd ""` can succeed, so empty is tested explicitly. CDPATH is cleared so it
    # cannot redirect a relative path or print into the substitution. -P reads `..`
    # as the filesystem does (and as the -r test does), not by trimming a symlink's name.
    if [[ -z "$PLUGIN_DIR" || ! -r "$PLUGIN_DIR" ]] \
        || ! resolved_plugin_dir="$(CDPATH='' cd -P -- "$PLUGIN_DIR" 2>/dev/null && pwd)"; then
        plugin_dir_error "--plugin-dir is not a readable directory" "$PLUGIN_DIR"
    fi
    # --stamp-version reads only .claude-plugin/plugin.json and reports its own
    # absence, so it needs no plugin content.
    if [[ "$STAMP_VERSION" != "true" ]]; then
        holds_plugin=false
        for content_dir in agents-lib agents hooks commands skills-lib skills ../core/commands; do
            if [[ -d "$resolved_plugin_dir/$content_dir" ]]; then
                holds_plugin=true
            fi
        done
        if [[ "$holds_plugin" != "true" ]]; then
            plugin_dir_error "--plugin-dir holds no plugin" "$PLUGIN_DIR"
        fi
    fi
    PLUGIN_DIR="$resolved_plugin_dir"
fi

# Default project directory to current directory if not specified
PROJECT_DIR="${PROJECT_DIR:-.}"

# Colors for output (disabled if not a terminal)
if [[ -t 1 ]]; then
    GREEN='\033[0;32m'
    YELLOW='\033[0;33m'
    RED='\033[0;31m'
    NC='\033[0m'
else
    GREEN=''
    YELLOW=''
    RED=''
    NC=''
fi

# Output functions
info() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[WARN]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" >&2
}

# --refresh is "replace what is PRESENT; never create, never delete". A component
# whose destination directory does not exist was never installed here, so refresh
# skips it entirely rather than bringing it into being.
#
# Without this, refresh on a tree with no .claude/ ran `cp` into a non-existent
# directory and died with `cp: .../.claude/commands: No such file or directory`,
# exit 1 — and components that `mkdir -p "$dest"` first silently CREATED the
# directory they were supposed to leave alone. Found 2026-08-21: three tests
# (RUNTIME-T001, ITR-B014) were written for exactly this and had been failing
# unseen, because a missing @test header stopped the whole file from gathering.
#
# Note this is about the DIRECTORY, not the files in it. Once a component
# directory is present, refresh does add files new to this version — deliberate,
# 2026-08-16: withholding them handed projects the new implement-trd.md without
# the audit-build.md it hands off to.
#
# One exception (D18, split-implement-trd): contracts/ is keyed on commands/, not on
# itself. A split command's step files live in contracts/, so wherever commands are
# installed contracts are installed with them, and copy_contracts creates the folder.
# A project scaffolded before contracts/ shipped would otherwise receive the new
# command core and none of the step files it reads.
#
# Returns 0 when the caller should skip, 1 when it should proceed.
refresh_skips_absent() {
    local dest="$1" label="$2"
    if [[ "${REFRESH:-false}" == "true" && ! -d "$dest" ]]; then
        info "Skipped $label: not installed here (refresh never creates)"
        return 0
    fi
    return 1
}

# Create directory if it doesn't exist
create_dir() {
    local dir="$1"
    if [[ -d "$dir" ]]; then
        info "Directory exists: $dir"
    else
        mkdir -p "$dir"
        info "Created: $dir"
    fi
}

# Copy template file (overwrites if --force)
copy_template() {
    local template="$1"
    local dest="$2"
    local template_path="${TEMPLATES_DIR}/${template}"

    if [[ -f "$dest" && "$FORCE" != "true" ]]; then
        info "File exists: $dest"
    elif [[ -f "$template_path" ]]; then
        cp "$template_path" "$dest"
        if [[ "$FORCE" == "true" ]]; then
            info "Replaced from template: $dest"
        else
            info "Created from template: $dest"
        fi
    else
        warn "Template not found: $template_path"
    fi
}

# Directory holding the plugin's agent files: agents-lib/, falling back to the
# pre-rename agents/. Prints the path (it may not exist); shared by copy_agents
# and the --agent-status/--sync-agents modes so they cannot disagree.
plugin_agents_src() {
    local src="$PLUGIN_DIR/agents-lib"
    if [[ ! -d "$src" && -d "$PLUGIN_DIR/agents" ]]; then
        src="$PLUGIN_DIR/agents"
    fi
    echo "$src"
}

# Directory holding the plugin's skill library: skills-lib/, falling back to the
# pre-rename skills/. Prints the path (it may not exist); shared by copy_skills,
# copy_framework_skills and reconcile_selected_skills so they cannot disagree.
plugin_skills_src() {
    local src="$PLUGIN_DIR/skills-lib"
    if [[ ! -d "$src" && -d "$PLUGIN_DIR/skills" ]]; then
        src="$PLUGIN_DIR/skills"
    fi
    echo "$src"
}

# Copy agents from plugin directory
copy_agents() {
    local dest="$1/.claude/agents"
    refresh_skips_absent "$dest" "agents" && return 0

    if [[ -z "$PLUGIN_DIR" ]]; then
        warn "No plugin directory specified, skipping agents"
        return 0
    fi

    # The agent roster ships as agents-lib/ and is deliberately NOT registered in
    # plugin.json -- registering it would make Claude Code discover the directory on
    # its own and load every agent's frontmatter into every session on the machine,
    # the same always-on cost the skills fix (8dc88ec) eliminated for the skill
    # library. Fall back to agents/ so installs predating the rename still scaffold
    # correctly.
    local src
    src="$(plugin_agents_src)"
    if [[ "$src" == "$PLUGIN_DIR/agents" ]]; then
        info "Using legacy agents/ source (plugin predates agents-lib)"
    fi

    if [[ ! -d "$src" ]]; then
        warn "Agents directory not found: $src"
        return 0
    fi

    local count=0
    for agent in "$src"/*.md; do
        [[ -f "$agent" ]] || continue
        local basename
        basename="$(basename "$agent")"
        if [[ "$REFRESH" == "true" ]]; then
            # Refresh: replace only if this agent already exists in the
            # target. Never create — that stays /rebase-project's job.
            if [[ -f "$dest/$basename" ]]; then
                cp "$agent" "$dest/"
                info "Refreshed agent: $basename"
                ((count++)) || true
            fi
            continue
        fi
        if [[ -f "$dest/$basename" && "$FORCE" != "true" ]]; then
            info "Agent exists: $basename"
        else
            cp "$agent" "$dest/"
            if [[ "$FORCE" == "true" && -f "$dest/$basename" ]]; then
                info "Replaced agent: $basename"
            else
                info "Copied agent: $basename"
            fi
            ((count++)) || true
        fi
    done
    if [[ "$REFRESH" == "true" ]]; then
        info "Refreshed $count agents"
    else
        info "Copied $count agents"
    fi
    REFRESH_AGENTS_COUNT=$count
}

# Copy authoring contracts (.claude/contracts/*.md).
# These are what the create-prd / create-trd AUTHOR agents read instead of the full command
# file -- measured at ~10.5k tokens re-cached every turn vs ~5.9k for the contract. A
# project that gets the commands but not these has authors reading a path that does not
# exist, which is the same delivery gap that left five hook files unshipped before 4.1.1.
copy_contracts() {
    local dest="$1/.claude/contracts"
    # Keyed on commands/, not $dest: see the exception above refresh_skips_absent.
    refresh_skips_absent "$1/.claude/commands" "contracts" && return 0
    local src=""
    if [[ -z "$PLUGIN_DIR" ]]; then warn "No plugin directory specified, skipping contracts"; return 0; fi
    if [[ -d "$PLUGIN_DIR/contracts" ]]; then src="$PLUGIN_DIR/contracts"
    elif [[ -d "$PLUGIN_DIR/../core/contracts" ]]; then src="$PLUGIN_DIR/../core/contracts"
    else warn "No contracts directory found in plugin, skipping"; REFRESH_CONTRACTS_COUNT=0; return 0; fi

    mkdir -p "$dest"

    local count=0 c_path c
    for c_path in "$src"/*.md; do
        [[ -f "$c_path" ]] || continue
        c="$(basename "$c_path")"
        if [[ "$REFRESH" == "true" ]]; then
            if [[ -f "$dest/$c" ]]; then cp "$c_path" "$dest/"; info "Refreshed contract: $c"
            else cp "$c_path" "$dest/"; info "Added contract: $c"; fi
            ((count++)) || true
            continue
        fi
        if [[ -f "$dest/$c" && "$FORCE" != "true" ]]; then info "Contract exists: $c"
        else cp "$c_path" "$dest/"; info "Copied contract: $c"; ((count++)) || true; fi
    done
    if [[ "$REFRESH" == "true" ]]; then info "Refreshed $count contracts"; else info "Copied $count contracts"; fi
    REFRESH_CONTRACTS_COUNT=$count
}

# The vendored .js files are CommonJS. Node takes a .js file's module type from
# the nearest package.json, so in a project that declares "type": "module" every
# require() in them fails without this marker. An existing file is left alone.
write_commonjs_marker() {
    local marker="$1/package.json"
    [[ -f "$marker" ]] && return 0
    printf '{"type":"commonjs"}\n' > "$marker"
    info "Added CommonJS marker: $marker"
}

# Copy the shared project-level helper library (.claude/lib/*.js) from
# packages/core/lib. Hooks running from the vendored .claude/hooks/ tree
# `require('../lib/<module>')` to reach these (e.g. status.js's
# implement-state.js) -- without this function .claude/lib/ is never
# created and every such require fails on a scaffolded project (ITR-B014).
#
# Source resolution, corrected 2026-08-16. The previous version resolved ONLY
# "$PLUGIN_DIR/../core/lib" on the reasoning that packages/full/lib held just
# plugin-config.sh and globbing it would find no *.js. That reasoning was right
# about the directory and wrong about the consequence: a real plugin-cache
# install has NO core sibling at all. The cache layout is
# ~/.claude/plugins/cache/<mp>/full/<version>/, so "$PLUGIN_DIR/../core/lib"
# resolves to ".../full/core/lib" and does not exist -- copy_libs warned once
# and returned 0, .claude/lib/ came out EMPTY, and every hook require plus the
# reworked /implement-trd's three require()s failed on first use.
#
# Verified against the real cache on 2026-08-16 (only `full/<version>/` present,
# no core) and reproduced by scaffolding from a copy with the sibling removed:
# workflows 9 files, contracts 3, audit-build.md present, lib EMPTY.
#
# packages/full/lib/ now carries per-file symlinks to the three modules -- the
# same pattern hooks/ and agents-lib/ use, which demonstrably survives packaging.
# So check "$PLUGIN_DIR/lib" FIRST, but only when it actually contains *.js, and
# keep the monorepo path as the dev-checkout fallback.
# REFRESH SEMANTICS, corrected 2026-08-16. `--refresh` used to update only files
# that ALREADY existed, and returned immediately when the destination directory
# was absent. That is right for user-authored content and wrong for
# framework-owned artifacts, because a version upgrade that ADDS files could
# never deliver them.
#
# Measured: a 4.1.15-era project refreshed against 4.2.0 reported "Refreshed 13
# commands" and exit 0 while delivering lib=0, workflows=0, and neither
# audit-build.md nor task-delegation.md. The refreshed commands INCLUDED
# implement-trd.md -- so the upgrade replaced the command with the version that
# requires those exact files, without shipping them. The project came out
# strictly worse than before the refresh, silently.
#
# These four directories are framework-owned: the plugin is the only author, so
# re-adding a missing file cannot clobber user work. New files are reported as
# "Added" rather than "Refreshed" so the distinction stays visible in the log.
copy_libs() {
    local dest="$1/.claude/lib"
    refresh_skips_absent "$dest" "lib" && return 0
    local src=""
    if [[ -z "$PLUGIN_DIR" ]]; then warn "No plugin directory specified, skipping lib"; return 0; fi
    if compgen -G "$PLUGIN_DIR/lib/*.js" > /dev/null 2>&1; then src="$PLUGIN_DIR/lib"
    elif [[ -d "$PLUGIN_DIR/../core/lib" ]]; then src="$PLUGIN_DIR/../core/lib"
    else warn "No lib directory found in plugin, skipping"; REFRESH_LIBS_COUNT=0; return 0; fi

    mkdir -p "$dest"
    write_commonjs_marker "$dest"

    local count=0 l_path l
    for l_path in "$src"/*.js; do
        [[ -f "$l_path" || -L "$l_path" ]] || continue
        l="$(basename "$l_path")"
        # Skip test files -- packages/core/lib/ mixes *.test.js alongside the
        # modules themselves (unlike hooks/lib/, which has no test files at
        # all), and a scaffolded project has no test runner wired up to run
        # them.
        [[ "$l" == *.test.js ]] && continue
        if [[ "$REFRESH" == "true" ]]; then
            if [[ -f "$dest/$l" ]]; then cp -L "$l_path" "$dest/"; info "Refreshed lib: $l"
            else cp -L "$l_path" "$dest/"; info "Added lib: $l"; fi
            ((count++)) || true
            continue
        fi
        if [[ -f "$dest/$l" && "$FORCE" != "true" ]]; then info "Lib exists: $l"
        else cp -L "$l_path" "$dest/"; info "Copied lib: $l"; ((count++)) || true; fi
    done
    if [[ "$REFRESH" == "true" ]]; then info "Refreshed $count libs"; else info "Copied $count libs"; fi
    REFRESH_LIBS_COUNT=$count
}

# Copy workflow scripts (.claude/workflows/*.js) from plugin directory.
# These are the executors the create-prd / create-trd commands invoke. A project that
# receives the commands but not these silently falls back to the prose path -- the exact
# delivery gap that left five hook files unshipped before 4.1.1.
copy_workflows() {
    local dest="$1/.claude/workflows"
    refresh_skips_absent "$dest" "workflows" && return 0
    local src=""

    if [[ -z "$PLUGIN_DIR" ]]; then
        warn "No plugin directory specified, skipping workflows"
        return 0
    fi

    if [[ -d "$PLUGIN_DIR/workflows" ]]; then
        src="$PLUGIN_DIR/workflows"
    elif [[ -d "$PLUGIN_DIR/../core/workflows" ]]; then
        src="$PLUGIN_DIR/../core/workflows"
    else
        warn "No workflows directory found in plugin, skipping"
        REFRESH_WORKFLOWS_COUNT=0
        return 0
    fi

    # --refresh updates what is present AND adds framework-owned files that are
    # missing (see the note above copy_libs). It still never REMOVES anything.
    mkdir -p "$dest"

    local count=0
    local wf_path wf
    for wf_path in "$src"/*.js; do
        [[ -f "$wf_path" ]] || continue
        wf="$(basename "$wf_path")"
        # Never ship test files or their harness into a user's project. copy_libs
        # already skips *.test.js for the same reason; workflows/ gained tests on
        # 2026-08-16 and this filter did not exist, so a scaffold delivered
        # audit-build.test.js, implement-phase.test.js and test-harness.js --
        # dead weight in a tree with no runner wired up to execute them.
        [[ "$wf" == *.test.js || "$wf" == test-harness.js ]] && continue

        if [[ "$REFRESH" == "true" ]]; then
            if [[ -f "$dest/$wf" ]]; then
                cp "$wf_path" "$dest/"
                info "Refreshed workflow: $wf"
            else
                cp "$wf_path" "$dest/"
                info "Added workflow: $wf"
            fi
            ((count++)) || true
            continue
        fi

        if [[ -f "$dest/$wf" && "$FORCE" != "true" ]]; then
            info "Workflow exists: $wf"
        else
            cp "$wf_path" "$dest/"
            info "Copied workflow: $wf"
            ((count++)) || true
        fi
    done

    if [[ "$REFRESH" == "true" ]]; then
        info "Refreshed $count workflows"
    else
        info "Copied $count workflows"
    fi
    REFRESH_WORKFLOWS_COUNT=$count
}

# Copy workflow commands from plugin directory
copy_commands() {
    local dest="$1/.claude/commands"
    refresh_skips_absent "$dest" "commands" && return 0

    if [[ -z "$PLUGIN_DIR" ]]; then
        warn "No plugin directory specified, skipping commands"
        return 0
    fi

    # Try plugin cache structure first, then monorepo structure
    local src=""
    if [[ -d "$PLUGIN_DIR/commands/core" ]]; then
        src="$PLUGIN_DIR/commands/core"
    elif [[ -d "$PLUGIN_DIR/../core/commands" ]]; then
        src="$PLUGIN_DIR/../core/commands"
    fi

    if [[ -z "$src" || ! -d "$src" ]]; then
        warn "Commands directory not found (tried plugin cache and monorepo paths)"
        return 0
    fi

    info "Commands source: $src"

    # Plugin-only commands that should NOT be vendored into projects
    local exclude_commands=(
        "init-project.md"
        "rebase-project.md"
    )

    # Dynamically discover all .md commands in plugin source
    local count=0
    for cmd_path in "$src"/*.md; do
        [[ -f "$cmd_path" ]] || continue
        local cmd
        cmd="$(basename "$cmd_path")"

        # Skip excluded plugin-only commands
        local excluded=false
        for excl in "${exclude_commands[@]}"; do
            if [[ "$cmd" == "$excl" ]]; then
                excluded=true
                break
            fi
        done
        if [[ "$excluded" == "true" ]]; then
            info "Skipped plugin-only command: $cmd"
            continue
        fi

        if [[ "$REFRESH" == "true" ]]; then
            # Refresh replaces what exists and ADDS what a version upgrade
            # introduced. Withholding new commands meant an upgrade could hand a
            # project the new implement-trd.md while withholding the audit-build.md
            # it hands off to -- measured 2026-08-16 on a 4.1.15 -> 4.2.0 refresh.
            if [[ -f "$dest/$cmd" ]]; then
                cp "$cmd_path" "$dest/"
                info "Refreshed command: $cmd"
            else
                cp "$cmd_path" "$dest/"
                info "Added command: $cmd"
            fi
            ((count++)) || true
            continue
        fi

        if [[ -f "$dest/$cmd" && "$FORCE" != "true" ]]; then
            info "Command exists: $cmd"
        else
            cp "$cmd_path" "$dest/"
            if [[ "$FORCE" == "true" ]]; then
                info "Replaced command: $cmd"
            else
                info "Copied command: $cmd"
            fi
            ((count++)) || true
        fi
    done
    if [[ "$REFRESH" == "true" ]]; then
        info "Refreshed $count commands"
    else
        info "Copied $count commands"
    fi
    REFRESH_COMMANDS_COUNT=$count
}

# Locate a JSON sidecar that ships alongside a package subdirectory
# (hooks/hooks.manifest.json, agents-lib/skill-affinity.json). Echoes the first
# existing candidate and returns 0; returns 1 if none exist.
#
# Every such sidecar must be reachable from BOTH install layouts, so the
# search order is the same in all cases: plugin-cache layout first (a cache
# install ships only packages/full/, so the file is symlinked into
# packages/full/<subdir>/), then the monorepo layout, then a script-relative
# fallback for when --plugin-dir was not passed.
find_plugin_json() {
    local subdir="$1"
    local filename="$2"
    local candidate
    for candidate in \
        "$PLUGIN_DIR/$subdir/$filename" \
        "$PLUGIN_DIR/../core/$subdir/$filename" \
        "$SCRIPT_DIR/../$subdir/$filename"; do
        [[ -f "$candidate" ]] && { echo "$candidate"; return 0; }
    done
    return 1
}

# Emit "<file>\t<subpath>" for every shippable hook in the manifest, one per
# line. <subpath> is the hook's location relative to the monorepo's
# packages/ directory (e.g. "core/hooks/formatter.sh", "router/hooks/router.py"),
# derived from the manifest's "source" field when present (cross-package
# hooks) or defaulting to "core/hooks/<file>".
#
# SECURITY: "file" and "source" are validated here, at the single point
# every downstream consumer (copy_hooks, ensure_hooks_executable) reads the
# manifest through. "file" must be a flat basename — hook names are flat by
# design, so any "/" or ".." is rejected outright (a manifest entry like
# {"file": "../../../outside/victim.sh"} must never reach a path-join).
# "source" legitimately contains "/" (e.g. "packages/router/hooks/router.py")
# but must never contain a ".." component, an absolute path, or normalize
# outside of a "packages/..." prefix. A bad manifest entry fails loudly here
# instead of being silently skipped or, worse, followed.
manifest_shippable_hooks() {
    local manifest="$1"
    python3 - "$manifest" <<'PY'
import json, os, sys

def fail(msg):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)

def validate_file(file):
    # Hook file names are flat basenames by design. Reject any path
    # separator or traversal component so a manifest entry can never be
    # used to escape the hooks destination directory.
    if not file or "/" in file or "\\" in file or ".." in file:
        fail(f"manifest hook 'file' must be a flat basename (no '/', '\\\\', or '..'): {file!r}")
    if file != os.path.basename(file):
        fail(f"manifest hook 'file' must be a flat basename: {file!r}")

def validate_source(source):
    # "source" legitimately contains "/" (cross-package hooks), but must
    # stay a relative path rooted at "packages/" with no ".." components —
    # anything else could resolve outside the repo/plugin root.
    if not source or os.path.isabs(source) or source.startswith("~"):
        fail(f"manifest hook 'source' must be a relative path: {source!r}")
    parts = source.split("/")
    if ".." in parts or any(p in ("", ".") for p in parts):
        fail(f"manifest hook 'source' must not contain '..' or empty/'.' components: {source!r}")
    normalized = os.path.normpath(source)
    if normalized.startswith("..") or os.path.isabs(normalized) or not normalized.startswith("packages/"):
        fail(f"manifest hook 'source' must resolve under the repo's packages/ root: {source!r}")

manifest = json.load(open(sys.argv[1]))
# A hook file may have MORE THAN ONE manifest entry when it registers on
# several events (dispatch-ledger.js: SubagentStart + SubagentStop). The copy
# list is per-FILE, so dedupe — otherwise the file is copied twice and every
# hook-count assertion downstream is off by the number of extra registrations.
seen = {}
for h in manifest.get("hooks", []):
    if not h.get("shippable"):
        continue
    # A hookType:"prompt" entry ships its promptFile (manifest_shippable_prompts(),
    # copy_hook_prompts()), not a runtime script at .claude/hooks/<file> — there
    # is nothing for copy_hooks() to deliver for it under this function. Its
    # "file" is an entry identifier, not a path: no such source file exists
    # as of 4.1.11 (DISC-B009).
    if h.get("hookType") == "prompt":
        continue
    file = h["file"]
    validate_file(file)
    source = h.get("source") or f"packages/core/hooks/{file}"
    validate_source(source)
    if file in seen:
        # Same file declared twice must resolve to the same source, or the
        # copy would be order-dependent and silently pick one at random.
        if seen[file] != source:
            fail(
                f"manifest declares hook {file!r} with conflicting sources: "
                f"{seen[file]!r} and {source!r}"
            )
        continue
    seen[file] = source
    subpath = source[len("packages/"):] if source.startswith("packages/") else source
    print(f"{file}\t{subpath}")
PY
}

# Emit "<promptFile>" for every shippable hookType:"prompt" entry's prompt
# file, one per line, deduped (mirrors manifest_shippable_hooks()'s dedupe —
# the same prompt file could in principle be reused across manifest entries).
# promptFile always resolves under packages/core/hooks/prompts/ (see the
# manifest's own $comment) — there is no cross-package "source" for prompt
# text the way hook scripts have one, so unlike manifest_shippable_hooks()
# there is only one column to emit.
#
# SECURITY: same discipline as validate_file() above — promptFile must be a
# flat basename, or a manifest entry could be used to escape the prompts
# destination directory.
manifest_shippable_prompts() {
    local manifest="$1"
    python3 - "$manifest" <<'PY'
import json, os, sys

def fail(msg):
    print(f"ERROR: {msg}", file=sys.stderr)
    sys.exit(1)

def validate_prompt_file(name):
    if not name or "/" in name or "\\" in name or ".." in name or name != os.path.basename(name):
        fail(f"manifest hook 'promptFile' must be a flat basename (no '/', '\\\\', or '..'): {name!r}")

manifest = json.load(open(sys.argv[1]))
seen = set()
for h in manifest.get("hooks", []):
    if not h.get("shippable") or h.get("hookType") != "prompt":
        continue
    name = h.get("promptFile")
    if not name:
        fail(f"manifest hook {h.get('file')!r} has hookType:\"prompt\" and shippable:true but no 'promptFile'")
    validate_prompt_file(name)
    if name in seen:
        continue
    seen.add(name)
    print(name)
PY
}

# Copy prompt-hook text files (packages/core/hooks/prompts/*.md) declared by
# shippable hookType:"prompt" manifest entries into <dest>/prompts/. Mirrors
# copy_hook_libs() immediately below: same two source layouts (plugin cache
# vs monorepo checkout), same --refresh/--force semantics as copy_hooks()
# itself — refresh never creates <dest>/prompts/, it only overwrites prompt
# files already present there.
copy_hook_prompts() {
    local manifest="$1"
    local src_prompts="$2"
    local dest="$3"

    [[ -d "$src_prompts" ]] || return 0

    local prompt_names
    prompt_names="$(manifest_shippable_prompts "$manifest")"

    local count=0
    local name src

    if [[ "$REFRESH" == "true" ]]; then
        REFRESH_HOOK_PROMPTS_COUNT=0
        [[ -d "$dest/prompts" ]] || return 0
        while IFS= read -r name; do
            [[ -z "$name" ]] && continue
            src="$src_prompts/$name"
            [[ -f "$src" || -L "$src" ]] || continue
            if [[ -f "$dest/prompts/$name" ]]; then
                cp -L "$src" "$dest/prompts/"
                info "Refreshed hook prompt: prompts/$name"
                ((count++)) || true
            fi
        done <<< "$prompt_names"
        REFRESH_HOOK_PROMPTS_COUNT=$count
        return 0
    fi

    while IFS= read -r name; do
        [[ -z "$name" ]] && continue
        src="$src_prompts/$name"
        [[ -f "$src" || -L "$src" ]] || continue
        if [[ -f "$dest/prompts/$name" && "$FORCE" != "true" ]]; then
            info "Hook prompt exists: prompts/$name"
            continue
        fi
        mkdir -p "$dest/prompts"
        cp -L "$src" "$dest/prompts/"
        info "Copied hook prompt: prompts/$name"
        ((count++)) || true
    done <<< "$prompt_names"

    info "Copied $count hook prompts"
}

# Copy the shared hook helper library (hooks/lib/*.js) from whichever layout
# copy_hooks resolved. No-op when the source directory is absent.
copy_hook_libs() {
    local src_lib="$1"
    local dest="$2"

    [[ -d "$src_lib" ]] || return 0

    local lib_file lib_basename
    REFRESH_HOOK_LIBS_COUNT=0

    if [[ "$REFRESH" == "true" ]]; then
        # Refresh: never create dest/lib/, and never add a lib file that
        # wasn't already there.
        [[ -d "$dest/lib" ]] || return 0
        local libs_count=0
        for lib_file in "$src_lib"/*.js; do
            [[ -f "$lib_file" || -L "$lib_file" ]] || continue
            lib_basename="$(basename "$lib_file")"
            if [[ -f "$dest/lib/$lib_basename" ]]; then
                cp -L "$lib_file" "$dest/lib/"
                info "Refreshed hook lib: lib/$lib_basename"
                ((libs_count++)) || true
            fi
        done
        REFRESH_HOOK_LIBS_COUNT=$libs_count
        return 0
    fi

    mkdir -p "$dest/lib"
    for lib_file in "$src_lib"/*.js; do
        [[ -f "$lib_file" || -L "$lib_file" ]] || continue
        lib_basename="$(basename "$lib_file")"
        if [[ ! -f "$dest/lib/$lib_basename" || "$FORCE" == "true" ]]; then
            # Dereference symlinks when copying (cache layout symlinks these).
            cp -L "$lib_file" "$dest/lib/"
            info "Copied hook lib: lib/$lib_basename"
        fi
    done
}

# Ensure all copied hook files have executable permissions.
# hook_files: newline-separated list of destination paths (from copy_hooks).
ensure_hooks_executable() {
    local hooks_dir="$1"
    local hook_files="$2"

    info "Ensuring hooks are executable..."

    local count=0
    local hook
    while IFS= read -r hook; do
        [[ -z "$hook" ]] && continue
        local path="$hooks_dir/$hook"
        if [[ -f "$path" && ! -x "$path" ]]; then
            chmod +x "$path"
            info "Made executable: $hook"
            ((count++)) || true
        fi
    done <<< "$hook_files"

    if [[ $count -gt 0 ]]; then
        info "Made $count hooks executable"
    else
        info "All hooks already executable"
    fi
}

# Copy hooks from plugin directory, driven by hooks.manifest.json's
# "shippable" set (packages/core/hooks/hooks.manifest.json — see
# find_hooks_manifest()). This is the single declaration; do not
# reintroduce a hardcoded hook list here (see docs/TRD/runtime-refresh.md
# RUNTIME-B001).
copy_hooks() {
    local dest="$1/.claude/hooks"
    refresh_skips_absent "$dest" "hooks" && return 0

    if [[ -z "$PLUGIN_DIR" ]]; then
        warn "No plugin directory specified, skipping hooks"
        return 0
    fi

    local manifest
    if ! manifest="$(find_plugin_json hooks hooks.manifest.json)"; then
        warn "Hooks manifest not found (tried plugin cache, monorepo, and script-relative paths) — skipping hooks"
        return 0
    fi
    info "Hooks manifest: $manifest"

    local hooks_to_copy
    hooks_to_copy="$(manifest_shippable_hooks "$manifest")"

    # Two source layouts, one copy loop:
    #   plugin cache — every hook is a symlink directly in $PLUGIN_DIR/hooks/
    #   monorepo     — hooks live at packages/<subpath> per the manifest
    # Only the src path and the lib/ location differ between them.
    local cache_layout=false
    local libs_src="$PLUGIN_DIR/../core/hooks/lib"
    local prompts_src="$PLUGIN_DIR/../core/hooks/prompts"
    if [[ -d "$PLUGIN_DIR/hooks" ]]; then
        cache_layout=true
        libs_src="$PLUGIN_DIR/hooks/lib"
        prompts_src="$PLUGIN_DIR/hooks/prompts"
    fi

    local count=0
    local hook subpath src
    while IFS=$'\t' read -r hook subpath; do
        [[ -z "$hook" ]] && continue
        if [[ "$cache_layout" == "true" ]]; then
            src="$PLUGIN_DIR/hooks/$hook"
        else
            src="$PLUGIN_DIR/../$subpath"
        fi
        [[ -f "$src" || -L "$src" ]] || continue

        if [[ "$REFRESH" == "true" ]]; then
            # Refresh: replace only if this hook already exists in the
            # target. Never create — that stays /rebase-project's job.
            if [[ -f "$dest/$hook" ]]; then
                cp -L "$src" "$dest/"
                info "Refreshed hook: $hook"
                ((count++)) || true
            fi
            continue
        fi

        if [[ -f "$dest/$hook" && "$FORCE" != "true" ]]; then
            info "Hook exists: $hook"
            continue
        fi
        # Dereference symlinks when copying (cache layout ships symlinks).
        cp -L "$src" "$dest/"
        info "Copied hook: $hook"
        ((count++)) || true
    done <<< "$hooks_to_copy"

    [[ -d "$dest" ]] && write_commonjs_marker "$dest"
    copy_hook_libs "$libs_src" "$dest"
    copy_hook_prompts "$manifest" "$prompts_src" "$dest"

    if [[ "$REFRESH" == "true" ]]; then
        info "Refreshed $count hooks, ${REFRESH_HOOK_LIBS_COUNT:-0} hook libs, and ${REFRESH_HOOK_PROMPTS_COUNT:-0} hook prompts"
        # Hooks only — shared lib/*.js helpers are reported separately above.
        # Folding them in here made the summary the user actually reads
        # ("3 hooks updated") overstate by the lib count.
        REFRESH_HOOKS_COUNT=$count
    else
        info "Copied $count hooks"
    fi

    # Ensure all manifest-declared hooks are executable (not just the ones
    # copied this run — pre-existing files from an earlier scaffold may
    # still need the bit set).
    local hook_names
    hook_names="$(cut -f1 <<< "$hooks_to_copy")"
    ensure_hooks_executable "$dest" "$hook_names"
}

# Read framework-skills.txt (D14, docs/TRD/verification-fix-loop.md §3.8): one
# skill per line as "<name> <role>", '#' comments and blank lines allowed -- the
# same tolerance copy_skills() already gives selected-skills.txt, below. Sets
# the global FRAMEWORK_SKILLS to every listed name, any role: this script ships
# every listed skill regardless of role. Only a check-selection reader
# (trd-authoring.md, audit-trd.js, /implement-trd, /verify-build) distinguishes
# "check" from "support" and "design" (the third role: craft skills and style
# packs the design commands read). $1 is the already-resolved skills source directory
# (skills-lib/, falling back to skills/) -- the list file sits beside the
# skill directories there, not inside one.
load_framework_skills() {
    local src="$1"
    local list_file="$src/framework-skills.txt"
    FRAMEWORK_SKILLS=()

    if [[ ! -f "$list_file" ]]; then
        warn "Framework skill list not found: $list_file"
        return 0
    fi

    local line name
    while IFS= read -r line || [[ -n "$line" ]]; do
        [[ -z "$line" || "$line" =~ ^[[:space:]]*# ]] && continue
        read -r name _ <<< "$line"
        [[ -n "$name" ]] && FRAMEWORK_SKILLS+=("$name")
    done < "$list_file"
}

# Copy the framework-owned skills named in framework-skills.txt into every
# project, independent of --copy-skills and selected-skills.txt -- those gate the
# stack-selected library, not this fixed set (D10, D14).
#
# On scaffold, copies each named skill that isn't already there (regardless of
# --copy-skills), then ships framework-skills.txt itself. On --refresh, never
# creates .claude/skills/ (refresh_skips_absent), but adds any listed skill
# missing from it and refreshes the list file in place. This must run AFTER
# copy_skills() in refresh_project(): copy_skills()'s refresh loop already re-copies
# every skill directory already present under dest -- including a framework skill a
# prior run installed -- so this function only needs to add what's still missing,
# never to handle a stale copy itself. It never deletes anything.
copy_framework_skills() {
    local target_dir="$1"
    local dest="$target_dir/.claude/skills"
    refresh_skips_absent "$dest" "framework skills" && return 0

    if [[ -z "$PLUGIN_DIR" ]]; then
        warn "No plugin directory specified, skipping framework skills"
        return 0
    fi

    # Same skills-lib/ (falling back to skills/) resolution copy_skills() uses.
    local src
    src="$(plugin_skills_src)"

    if [[ ! -d "$src" ]]; then
        warn "Skills directory not found: $src"
        return 0
    fi

    load_framework_skills "$src"

    mkdir -p "$dest"

    if [[ -f "$src/framework-skills.txt" ]]; then
        cp "$src/framework-skills.txt" "$dest/framework-skills.txt"
    fi

    local count=0
    local skill
    for skill in "${FRAMEWORK_SKILLS[@]}"; do
        if [[ ! -d "$src/$skill" ]]; then
            warn "Framework skill not found in plugin: $skill"
            continue
        fi
        if [[ -d "$dest/$skill" ]]; then
            # Already installed. On refresh, copy_skills() (called before this
            # function) already refreshed it. On scaffold, replace it only under
            # --force, matching copy_skills()' handling of a selected skill.
            if [[ "$FORCE" == "true" && "$REFRESH" != "true" ]]; then
                rm -rf "${dest:?}/${skill:?}"
                cp -RL "$src/$skill" "$dest/"
                info "Replaced framework skill: $skill"
            fi
            continue
        fi
        cp -RL "$src/$skill" "$dest/"
        info "Added framework skill: $skill"
        ((count++)) || true
    done

    if [[ "$REFRESH" == "true" ]]; then
        # copy_skills() assigns REFRESH_SKILLS_COUNT before this runs; add to it
        # rather than overwrite, so the REFRESH_SUMMARY line's skills= count
        # reflects both what it refreshed and what this function added.
        REFRESH_SKILLS_COUNT=$((${REFRESH_SKILLS_COUNT:-0} + count))
    fi
}

# Copy skills from plugin directory based on selection file
copy_skills() {
    local target_dir="$1"
    local selection_file="$target_dir/.claude/selected-skills.txt"
    local dest="$target_dir/.claude/skills"
    refresh_skips_absent "$dest" "skills" && return 0

    if [[ -z "$PLUGIN_DIR" ]]; then
        warn "No plugin directory specified, skipping skills"
        return 0
    fi

    # The skill library ships as skills-lib/ and is deliberately NOT registered in
    # plugin.json — registering it would load all 61 skills into every session on the
    # machine (~12.4k tok always-on) and defeat /init-project's per-project curation.
    # Fall back to skills/ so installs predating the rename still scaffold correctly.
    local src
    src="$(plugin_skills_src)"
    if [[ "$src" == "$PLUGIN_DIR/skills" ]]; then
        info "Using legacy skills/ source (plugin predates skills-lib)"
    fi

    if [[ ! -d "$src" ]]; then
        warn "Skills directory not found: $src"
        return 0
    fi

    if [[ "$REFRESH" == "true" ]]; then
        # Refresh: never create .claude/skills/, and never add a skill
        # directory that wasn't already selected. The directories already
        # present under dest ARE the "already selected" set — adding or
        # removing selections stays /rebase-project's job. One exception:
        # copy_framework_skills(), which runs after this function returns,
        # adds any skill named in framework-skills.txt still missing from dest
        # even though it wasn't already selected — those ship to every project
        # regardless (D10, D14). It never replaces one already present under
        # --refresh (that's the loop just below); --force only
        # replaces an already-present framework skill outside --refresh.
        REFRESH_SKILLS_COUNT=0
        if [[ ! -d "$dest" ]]; then
            info "No existing skills directory — skipping skill refresh"
            return 0
        fi
        local count=0
        local skill_dir skill
        for skill_dir in "$dest"/*/; do
            [[ -d "$skill_dir" ]] || continue
            skill="$(basename "$skill_dir")"
            if [[ -d "$src/$skill" ]]; then
                rm -rf "${dest:?}/${skill:?}"
                cp -RL "$src/$skill" "$dest/"
                info "Refreshed skill: $skill"
                ((count++)) || true
            fi
        done
        info "Refreshed $count skills"
        REFRESH_SKILLS_COUNT=$count
        return 0
    fi

    if [[ ! -f "$selection_file" ]]; then
        info "No skill selection file found: $selection_file"
        return 0
    fi

    local count=0
    while IFS= read -r skill || [[ -n "$skill" ]]; do
        # Skip empty lines and comments
        [[ -z "$skill" || "$skill" =~ ^[[:space:]]*# ]] && continue
        # Trim whitespace
        skill="${skill// /}"

        if [[ -d "$src/$skill" ]]; then
            if [[ -d "$dest/$skill" && "$FORCE" != "true" ]]; then
                info "Skill exists: $skill"
            else
                if [[ "$FORCE" == "true" && -d "$dest/$skill" ]]; then
                    rm -rf "${dest:?}/${skill:?}"
                fi
                cp -RL "$src/$skill" "$dest/"
                if [[ "$FORCE" == "true" ]]; then
                    info "Replaced skill: $skill"
                else
                    info "Copied skill: $skill"
                fi
                ((count++)) || true
            fi
        else
            warn "Skill not found: $skill"
        fi
    done < "$selection_file"

    info "Copied $count skills"
}

# The Python program behind inject_agent_skills and the --agent-status mode.
# Printed rather than run here so both modes execute the SAME strip_skills /
# strip_body_block code -- a second copy of the marker and frontmatter logic would
# drift the first time the generated section changed shape, and every agent would
# then read as "updated".
#
#   inject <manifest> <selection> <agents_dir> <skills_dir>   rewrite agents in place
#   status <plugin_agents_dir> <project_agents_dir>           print "<state>\t<name>"
#   normhash <agents_dir>                                     print "<name>\t<git blob id>" of
#                                                             each agent, generated content stripped
#   inject takes optional trailing agent names to leave untouched (a conflicted agent).
agent_skills_program() {
    cat <<'PY'
import json, os, re, sys, tempfile

mode = sys.argv[1]

BEGIN = "<!-- ENSEMBLE:SKILLS:BEGIN — generated by scaffold-project.sh; edits are overwritten -->"
END = "<!-- ENSEMBLE:SKILLS:END -->"

def skill_description(name):
    """First line of the skill's frontmatter description, for the body block."""
    path = os.path.join(skills_dir, name, "SKILL.md")
    if not os.path.isfile(path):
        return ""
    try:
        lines = open(path).read().split("\n")
    except OSError:
        return ""
    if not lines or lines[0].strip() != "---":
        return ""
    close = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
    if close is None:
        return ""
    for i in range(1, close):
        m = re.match(r'^description:\s*(.*)$', lines[i])
        if not m:
            continue
        val = m.group(1).strip()
        if val in ("|", ">", "|-", ">-"):          # block scalar: take first content line
            for j in range(i + 1, close):
                if lines[j].strip():
                    val = lines[j].strip()
                    break
            else:
                return ""
        val = val.strip('"').strip("'")
        val = val.split(". ")[0].rstrip(".")        # first sentence only
        return val[:180]
    return ""

def strip_body_block(text):
    """Remove a previously generated block so re-runs re-derive rather than stack."""
    pattern = re.compile(
        re.escape(BEGIN) + r".*?" + re.escape(END) + r"\n?",
        re.DOTALL,
    )
    return pattern.sub("", text)

def strip_skills(fm_lines):
    out, i = [], 0
    while i < len(fm_lines):
        if re.match(r'^skills:', fm_lines[i]):
            i += 1
            while i < len(fm_lines) and re.match(r'^\s+-\s', fm_lines[i]):
                i += 1
            continue
        out.append(fm_lines[i])
        i += 1
    return out

def build_body_block(relevant, others):
    out = [BEGIN, "", "## Project Skills", ""]
    if relevant:
        out += [
            "Skills installed in this project that bear most directly on your work.",
            "Invoke one with the Skill tool when it applies — reading the skill first is",
            "normally cheaper and more accurate than re-deriving its conventions.",
            "",
        ]
        for name in relevant:
            desc = skill_description(name)
            out.append(f"- **{name}**" + (f" — {desc}" if desc else ""))
        out.append("")
    else:
        out += [
            "No installed skill maps specifically to this agent's role in this project.",
            "",
        ]
    if others:
        out += [
            "Also installed and available whenever the task calls for them: "
            + ", ".join(f"`{o}`" for o in others)
            + ".",
            "",
        ]
    out += [
        "This list is a starting point, not a restriction — it does not exclude any other",
        "skill in the project, and it is regenerated whenever the skill selection changes.",
        "",
        END,
    ]
    return "\n".join(out)



def normalise(text):
    """The agent with everything this script generates removed: the skills:
    frontmatter list and the marked body section. Only whitespace at the very end
    of the file is dropped (inject writes it differently from the plugin source);
    whitespace anywhere else is a real difference and is kept."""
    lines = text.split("\n")
    close = None
    if lines and lines[0].strip() == "---":
        close = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
    if close is None:
        return strip_body_block(text).rstrip()
    fm = strip_skills(lines[1:close])
    body = strip_body_block("\n".join(lines[close + 1:]))
    return ("\n".join([lines[0]] + fm + [lines[close]]) + "\n" + body).rstrip()

def read_agents(directory):
    out = {}
    if os.path.isdir(directory):
        for fname in sorted(os.listdir(directory)):
            if fname.endswith(".md") and os.path.isfile(os.path.join(directory, fname)):
                with open(os.path.join(directory, fname)) as fh:
                    out[fname[:-3]] = fh.read()
    return out

if mode == "normhash":
    # Read-only. The git blob id of the normalised text, so a listed hash equals
    # `git hash-object` of the same bytes and a preload-only difference never shows.
    import hashlib
    for name, text in sorted(read_agents(sys.argv[2]).items()):
        data = normalise(text).encode("utf-8")
        print(name + "\t" + hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest())
    sys.exit(0)

if mode == "status":
    # Read-only. Needs neither the skill selection nor the affinity manifest.
    plugin = read_agents(sys.argv[2])
    project = read_agents(sys.argv[3])
    for name in sorted(set(plugin) | set(project)):
        if name not in project:
            state = "new"
        elif name not in plugin:
            state = "custom"
        elif normalise(plugin[name]) == normalise(project[name]):
            state = "unchanged"
        else:
            state = "updated"
        print(f"{state}\t{name}")
    sys.exit(0)

manifest_path, selection_path, agents_dir = sys.argv[2:5]
skills_dir = sys.argv[5] if len(sys.argv) > 5 else ""
excluded = set(sys.argv[6:])

selected = []
with open(selection_path) as fh:
    for line in fh:
        line = line.strip()
        if line and not line.startswith("#"):
            selected.append(line)
selected_set = set(selected)

pools = json.load(open(manifest_path)).get("agents", {})

injected = 0
for fname in sorted(os.listdir(agents_dir)):
    if not fname.endswith(".md"):
        continue
    name = fname[:-3]
    if name in excluded:
        continue
    pool = pools.get(name)
    if pool is None:
        continue
    # Preserve the pool's ordering; it encodes rough relevance priority.
    resolved = [s for s in pool if s in selected_set]

    path = os.path.join(agents_dir, fname)
    with open(path) as fh:
        text = fh.read()
    lines = text.split("\n")
    if not lines or lines[0].strip() != "---":
        continue
    close = next((i for i in range(1, len(lines)) if lines[i].strip() == "---"), None)
    if close is None:
        continue

    fm = strip_skills(lines[1:close])
    if resolved:
        fm = fm + ["skills:"] + [f"  - {s}" for s in resolved]

    # Body block. Frontmatter preloads do NOT reach Agent({team_name}) teammates —
    # teammates read skills from the project instead. A body reference is the only
    # channel that reaches both spawn styles, so the guidance is written twice on
    # purpose: as a preload for subagents, and as prose for teammates.
    body = strip_body_block("\n".join(lines[close + 1:])).rstrip("\n")
    others = [s for s in selected if s not in resolved]
    body = body + "\n\n" + build_body_block(resolved, others) + "\n"

    new_text = "\n".join([lines[0]] + fm + [lines[close]]) + "\n" + body
    if new_text != text:
        perm = os.stat(path).st_mode & 0o7777
        fd, tmp = tempfile.mkstemp(dir=agents_dir, suffix=".tmp")
        try:
            with os.fdopen(fd, "w") as fh:
                fh.write(new_text)
            os.chmod(tmp, perm)
            os.replace(tmp, path)
        except BaseException:
            os.path.exists(tmp) and os.unlink(tmp)
            raise
    if resolved:
        injected += 1

print(f"AGENT_SKILLS_INJECTED agents={injected} selected={len(selected)}")
PY
}

# Inject per-project skill preloads into the vendored agents.
#
# Agents ship WITHOUT a skills: field — a hardcoded list cannot be correct across
# projects, because skills are curated per project. The affinity manifest declares
# which skills are plausibly relevant to each agent (CANDIDATES); this function
# intersects each pool with the project's own selected-skills.txt and writes the
# result as that agent's skills: frontmatter.
#
# This is deliberately a script and not a prompt instruction. Before 4.0.0 the
# intersection happened only because /init-project's model chose to prune the
# shipped pools — nothing instructed it to, so an equally valid run would have
# preserved them verbatim and produced preloads naming skills the project never
# selected. Determinism is the whole point.
#
# Idempotent: any existing skills: block is stripped before the new one is written,
# so re-running (or --refresh) re-derives from the current selection rather than
# accumulating. An agent whose pool shares nothing with the selection gets no
# skills: field at all.
inject_agent_skills() {
    local target_dir="$1"
    shift
    # Remaining arguments: agent names to leave untouched (optional; `"$@"` is
    # safe when empty under set -u).
    local selection_file="$target_dir/.claude/selected-skills.txt"
    local agents_dir="$target_dir/.claude/agents"
    local manifest=""

    # agents-lib/ is the current source (see copy_agents' rationale above); fall back
    # to the pre-rename agents/ for installs from an older plugin version.
    manifest="$(find_plugin_json agents-lib skill-affinity.json)" || \
        manifest="$(find_plugin_json agents skill-affinity.json)" || manifest=""

    if [[ -z "$manifest" ]]; then
        info "No skill-affinity manifest found — skipping agent skill preloads"
        return 0
    fi
    if [[ ! -f "$selection_file" ]]; then
        info "No skill selection file — skipping agent skill preloads"
        return 0
    fi
    if [[ ! -d "$agents_dir" ]]; then
        info "No agents directory — skipping agent skill preloads"
        return 0
    fi

    python3 -c "$(agent_skills_program)" inject "$manifest" "$selection_file" "$agents_dir" "$target_dir/.claude/skills" "$@"
}

# Render what the plugin would install into <target>, into <render-dir>, without
# touching <target> (--rebase, D4). Runs this same script as a subprocess so the
# scaffold's layout resolution and copy-loop exclusions are the single definition
# of what ships. <render-dir>/.claude/selected-skills.txt names every skill folder
# installed in the target (D13: the installed folder is the truth), so the render
# holds exactly those library skills plus the framework skills. The owner-governed
# rules are removed from the render (D15). Output goes to stderr; returns non-zero
# when the scaffold fails or the render holds no command, agent or hook.
render_plugin_tree() {
    local target_dir="$1" render_dir="$2" derived="${3:-}"
    local skills_dir="$target_dir/.claude/skills" d

    mkdir -p "$render_dir/.claude"
    : > "$render_dir/.claude/selected-skills.txt"
    if [[ -d "$skills_dir" ]]; then
        for d in "$skills_dir"/*/; do
            [[ -d "$d" ]] || continue
            basename "$d" >> "$render_dir/.claude/selected-skills.txt"
        done
    fi
    # A dry run has not copied the derived skills yet; the render still holds them.
    [[ -z "$derived" ]] || printf '%s\n' "$derived" >> "$render_dir/.claude/selected-skills.txt"

    # GIT_CEILING_DIRECTORIES: a TMPDIR inside a repository must not let the
    # scaffold's git steps find it and untrack anything.
    local render_parent
    render_parent="$(cd "$(dirname "$render_dir")" && pwd)"
    if ! GIT_CEILING_DIRECTORIES="$render_parent" \
        bash "$SCRIPT_DIR/scaffold-project.sh" --plugin-dir "$PLUGIN_DIR" --copy-skills "$render_dir" >&2; then
        error "Rendering the plugin failed" >&2
        return 1
    fi

    local rule
    while IFS= read -r rule; do
        rm -f "$render_dir/.claude/rules/$rule"
    done < <(authored_rules)

    local category have=false
    for category in commands agents hooks; do
        if [[ -n "$(find "$render_dir/.claude/$category" -type f -print -quit 2>/dev/null)" ]]; then
            have=true
        else
            have=false
            break
        fi
    done
    if [[ "$have" != "true" ]]; then
        error "The rendered plugin holds no command, agent or hook" >&2
        return 1
    fi
    return 0
}

# Print "<state>\t<name>" for every agent, comparing plugin to project with the
# generated content (skills: list, marked body section) removed. Read-only.
# stdout carries status lines only; anything chatty goes to stderr.
agent_status() {
    local target_dir="$1"
    local src
    src="$(plugin_agents_src)"
    if [[ ! -d "$src" ]]; then
        error "Plugin agents directory not found: $src"
        return 1
    fi
    if [[ ! -d "$target_dir" ]]; then
        error "Target directory does not exist: $target_dir"
        return 1
    fi
    python3 -c "$(agent_skills_program)" status "$src" "$target_dir/.claude/agents"
}

# Print "<name>\t<git blob id>" per agent in <agents_dir>, generated content
# (skills: list, marked body section) stripped first. Read-only.
agent_normhash() {
    python3 -c "$(agent_skills_program)" normhash "$1"
}

# Keep .claude/selected-skills.txt in step with the skill folders actually
# installed under .claude/skills/, so the preload step (inject_agent_skills)
# reads the outcome of /rebase-project's skill step instead of a stale list.
# Rule: drop a line naming a plugin-library skill whose folder is gone; append
# each installed plugin-library skill not listed yet (sorted, after the existing
# lines); keep comments, blanks, line order and any name not in the library.
# Framework skills (framework-skills.txt) are never appended -- no affinity pool
# names one, except frontend-design (role design): skill-affinity.json names it
# for code-reviewer, frontend-implementer and mobile-implementer, so it stays in
# the stack-based selection (skill-selection-instructions.md Step 4) to keep
# preloading; a line already in selected-skills.txt is kept, as its folder exists. Does nothing without a selection file or a skills directory.
# Messages go to stderr: --sync-agents stdout carries status lines only.
reconcile_selected_skills() {
    local target_dir="$1"
    local selection_file="$target_dir/.claude/selected-skills.txt"
    local dest="$target_dir/.claude/skills"
    [[ -f "$selection_file" && -d "$dest" && -n "$PLUGIN_DIR" ]] || return 0

    local src
    src="$(plugin_skills_src)"
    [[ -d "$src" ]] || return 0

    # warn() writes to stdout, which --sync-agents reserves for status lines.
    load_framework_skills "$src" >&2
    local fw_set=$'\n' fw
    for fw in ${FRAMEWORK_SKILLS[@]+"${FRAMEWORK_SKILLS[@]}"}; do
        fw_set+="$fw"$'\n'
    done

    local -a kept=()
    local listed=$'\n'
    local line name changed=false
    while IFS= read -r line || [[ -n "$line" ]]; do
        # Strip ALL whitespace (tabs, CR too), matching the Python reader in
        # inject_agent_skills -- otherwise a CRLF line is never dropped.
        name="${line//[[:space:]]/}"
        if [[ -n "$name" && ! "$name" =~ ^# ]]; then
            if [[ -d "$src/$name" && ! -d "$dest/$name" ]]; then
                echo "Selection: dropped $name (no longer installed)" >&2
                changed=true
                continue
            fi
            listed+="$name"$'\n'
        fi
        kept+=("$line")
    done < "$selection_file"

    local d
    local -a added=()
    while IFS= read -r name; do
        [[ -n "$name" && -d "$src/$name" && "$listed" != *$'\n'"$name"$'\n'* ]] || continue
        [[ "$fw_set" == *$'\n'"$name"$'\n'* ]] && continue
        added+=("$name")
        echo "Selection: added $name (installed)" >&2
        changed=true
    done < <(for d in "$dest"/*/; do [[ -d "$d" ]] && basename "$d"; done | LC_ALL=C sort)

    [[ "$changed" == "true" ]] || return 0

    # Atomic: a half-written selection file would lose the project's skills.
    local tmp="$selection_file.tmp.$$"
    {
        # Quoted loops: a comment line holds spaces and must stay one line.
        for line in ${kept[@]+"${kept[@]}"}; do printf '%s\n' "$line"; done
        for line in ${added[@]+"${added[@]}"}; do printf '%s\n' "$line"; done
    } > "$tmp"
    mv "$tmp" "$selection_file"
}

# Do the whole agent step for /rebase-project: classify, copy new and updated
# agents from the plugin, then re-run inject_agent_skills so the copied files get
# the project's skill preloads back (a bare copy strips them). Custom agents are
# never touched. With --new-only (/rebase-project --preserve-all) only new agents
# are copied; existing ones keep their bodies and only have their generated
# preloads re-derived.
# Prints "<state>\t<name>" per agent, the --agent-status classification made
# BEFORE the copy, with one change: a line that classification calls `unchanged`
# prints `refreshed` when the file's bytes differ after the preload step. The
# body matched the plugin, so `updated` would be wrong; only the generated
# preloads moved (e.g. a skill was added to or removed from the selection).
# Bytes are hashed (cksum) before the copy loop -- the preload step rewrites every
# agent, so a hash taken later would see nothing. A `new` agent has no
# before-state and stays `new`. `--agent-status` itself never prints `refreshed`.
# Everything else goes to stderr.
sync_agents() {
    local target_dir="$1"
    local report state name src f
    local before=$'\n' after
    report="$(agent_status "$target_dir")" || return 1
    src="$(plugin_agents_src)"
    mkdir -p "$target_dir/.claude/agents"
    while IFS=$'\t' read -r state name; do
        f="$target_dir/.claude/agents/$name.md"
        [[ "$state" == "unchanged" && -f "$f" ]] && before+="$name $(cksum < "$f")"$'\n'
    done <<< "$report"
    reconcile_selected_skills "$target_dir"
    while IFS=$'\t' read -r state name; do
        if [[ "$state" == "new" || ( "$state" == "updated" && "${NEW_ONLY:-false}" != "true" ) ]]; then
            cp "$src/$name.md" "$target_dir/.claude/agents/$name.md"
        fi
    done <<< "$report"
    inject_agent_skills "$target_dir" >&2
    while IFS=$'\t' read -r state name; do
        [[ -n "$state" ]] || continue
        f="$target_dir/.claude/agents/$name.md"
        if [[ "$state" == "unchanged" && -f "$f" ]]; then
            after="$name $(cksum < "$f")"
            [[ "$before" == *$'\n'"$after"$'\n'* ]] || state="refreshed"
        fi
        printf '%s\t%s\n' "$state" "$name"
    done <<< "$report"
    return 0
}

# Stamp the plugin version into the target's .claude/settings.json.
#
# /rebase-project's version detection reads settings.json's ensemble.version;
# without the stamp it always falls through to "unknown -> full sync", and the
# runtime-refresh monotonic gate has nothing to compare against. Stamped on
# initial scaffold and on every successful --refresh.
#
# Merges into the "ensemble" key. Permissions, env, and hook registrations are
# user-owned and are never touched here — with one exception, backfilled only
# when absent: env.CLAUDE_CODE_STOP_HOOK_BLOCK_CAP (see below). Neither are the other ensemble
# sub-keys (skills_dir, rules_dir, state_dir, docs_dir, prd_dir, trd_dir shipped
# by the settings template; rebased_at / previous_version written by
# /rebase-project). Only ensemble.version is (re)written, plus refreshed_at in strict
# mode: the non-strict stamp must not write a timestamp, so two branches refreshing
# to the same plugin version make byte-identical edits to settings.json.
#
# Second argument "strict" (--stamp-version only): every condition that would
# otherwise warn-and-skip becomes an error on stderr and return 1, and the
# stamp also records rebased_at and, when an older version existed,
# previous_version. Without it, behaviour is unchanged (warn, return 0).
stamp_ensemble_version() {
    local target_dir="$1"
    local strict="${2:-}"
    local settings="$target_dir/.claude/settings.json"

    if [[ ! -f "$settings" ]]; then
        if [[ "$strict" == "strict" ]]; then error "No settings.json to stamp: $settings"; return 1; fi
        warn "No settings.json to stamp: $settings"
        return 0
    fi

    local plugin_manifest="$PLUGIN_DIR/.claude-plugin/plugin.json"
    if [[ -z "$PLUGIN_DIR" || ! -f "$plugin_manifest" ]]; then
        if [[ "$strict" == "strict" ]]; then error "No readable plugin manifest: $plugin_manifest"; return 1; fi
        info "No plugin manifest available — skipping version stamp"
        return 0
    fi

    local version
    # The path goes in as an argument: spliced into the program, a quote in any
    # parent folder's name would break it.
    version="$(python3 -c '
import json, sys
print(json.load(open(sys.argv[1])).get("version", ""))
' "$plugin_manifest" 2>/dev/null)" || version=""

    if [[ -z "$version" ]]; then
        if [[ "$strict" == "strict" ]]; then error "Could not read plugin version from $plugin_manifest"; return 1; fi
        warn "Could not read plugin version — skipping version stamp"
        return 0
    fi

    # Rewrite atomically: a half-written settings.json breaks every hook.
    if python3 - "$settings" "$version" "$strict" <<'PY'
import copy, json, os, sys, tempfile, collections
from datetime import datetime, timezone

path, version, strict = sys.argv[1], sys.argv[2], sys.argv[3] == "strict"
with open(path) as fh:
    data = json.load(fh, object_pairs_hook=collections.OrderedDict)
# Kept to compare against below: a merge that changes nothing leaves the file's
# bytes alone, so an owner's own formatting, key order and values all survive.
original = copy.deepcopy(data)

# Merge — never replace. The template ships skills_dir/rules_dir/state_dir/
# docs_dir/prd_dir/trd_dir here, and /rebase-project writes rebased_at and
# previous_version; clobbering the object would silently drop all of them.
ensemble = data.get("ensemble")
if not isinstance(ensemble, dict):
    ensemble = collections.OrderedDict()
old_version = ensemble.get("version")
ensemble["version"] = version
if strict:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    ensemble["refreshed_at"] = now
    # Rebase fields belong to --stamp-version only; --refresh and the initial
    # scaffold must not claim a rebase happened. Nor does strict mode when no
    # version was stamped before: that is /init-project recovering a missing
    # first stamp, not a rebase.
    if old_version:
        ensemble["rebased_at"] = now
        if old_version != version:
            ensemble["previous_version"] = old_version
ensemble.setdefault("agents_dir", ".claude/agents")
# Backfill for projects scaffolded before the key existed. True means "the
# per-kind default" (artifacts.js PUBLISH_DEFAULTS decides which kinds
# publish); it is not a blanket on. setdefault, never assignment: an owner's
# false (every publish off) and an owner's object (per-kind choices such as
# {"prd": true, "trd": false}) both survive every refresh unchanged.
ensemble.setdefault("publishArtifacts", True)
# Same backfill rule for the PR-at-cycle-end switch: shipped default "never".
# setdefault, never assignment: an owner who chose "auto" must keep it
# across every refresh.
ensemble.setdefault("openPullRequest", "never")
# Where a feature's records are written: "ref" (refs/ensemble/records/<slug>).
# Informational; setdefault so an owner's "branch" survives every refresh.
ensemble.setdefault("records", "ref")
# Verification runs allowed per feature before a ruling is needed. setdefault,
# never assignment: an owner who raised or lowered it keeps it across refreshes.
ensemble.setdefault("verificationRunLimit", 2)
# Sunstone-form output switch: shipped default False (off). setdefault, never
# assignment: an owner who turned it on (True) keeps it across every refresh.
ensemble.setdefault("sunstoneMetrics", False)
# Beads tracking switch: shipped default False (off). setdefault, never
# assignment: an owner who turned it on (True) keeps it across every refresh.
ensemble.setdefault("beads", False)
data["ensemble"] = ensemble

# The one env key this touches, and only when absent. The Stop-hook judge was
# measured ignoring its own "allow once stop_hook_active" instruction (2 of 3
# offline, five consecutive live blocks against a correct ask), so the bound on
# consecutive blocks has to be the platform's, not the prompt's. 1 = one
# corrective turn. setdefault: an owner's own value is theirs and survives.
env = data.get("env")
if not isinstance(env, dict):
    env = collections.OrderedDict()
env.setdefault("CLAUDE_CODE_STOP_HOOK_BLOCK_CAP", "1")
data["env"] = env

# Nothing to stamp or backfill (OrderedDict equality is order-sensitive, so a
# key added anywhere still counts): leave the file byte-for-byte as it is.
if data == original:
    sys.exit(0)

directory = os.path.dirname(path) or "."
# Preserve the original mode: mkstemp creates 0600, and os.replace would carry
# that onto settings.json, making it unreadable to anyone but the owner.
mode = os.stat(path).st_mode & 0o7777
fd, tmp = tempfile.mkstemp(dir=directory, suffix=".tmp")
try:
    with os.fdopen(fd, "w") as fh:
        json.dump(data, fh, indent=2)
        fh.write("\n")
    os.chmod(tmp, mode)
    os.replace(tmp, path)
except BaseException:
    os.path.exists(tmp) and os.unlink(tmp)
    raise
PY
    then
        info "Stamped ensemble.version = $version"
    else
        if [[ "$strict" == "strict" ]]; then error "Failed to stamp version into $settings (left unchanged)"; return 1; fi
        warn "Failed to stamp version into $settings (left unchanged)"
    fi
}

# The rule files the project owns: written by /init-project and the setup skills,
# never by the framework. Prints one name per line. ONE list, read by refresh_rules()
# (which refuses to touch them) and by the --rebase render and applier (which never
# plan a write or delete of them). Keep the array on one line, in exactly this form:
# several tests read the quoted names off it.
authored_rules() {
    local AUTHORED_RULES=("constitution.md" "stack.md" "process.md" "verification.md" "design.md" "ship.md")
    printf '%s\n' "${AUTHORED_RULES[@]}"
}

# Refresh the framework-shipped rule files under .claude/rules/, driven from
# packages/core/templates/claude-directory/rules/ — the same directory
# scaffold_project()'s "Framework-Shipped Rules" step copies-if-missing from.
#
# Project-authored governance (constitution.md, stack.md, process.md) must
# NEVER be touched by refresh (RUNTIME-B009). Rather than hardcoding that
# exclusion list a second time here, this derives it structurally: a rule is
# "framework-shipped" exactly when it exists in rules_src_dir, and the
# authored files never appear there — they are generated once at
# /init-project time and live only in the target. Only rules already present
# in the target are replaced; none are created.
refresh_rules() {
    local target_dir="$1"
    local rules_src_dir="$TEMPLATES_DIR/claude-directory/rules"
    local dest_dir="$target_dir/.claude/rules"

    if [[ ! -d "$rules_src_dir" ]]; then
        info "No framework rules template directory — skipping rules refresh"
        return 0
    fi
    if [[ ! -d "$dest_dir" ]]; then
        info "No existing rules directory — skipping rules refresh"
        return 0
    fi

    # Defence in depth. The structural derivation above (refreshable == exists in
    # the framework rules template dir) is correct for the rules that are purely
    # framework prose, but its safety rests on an invariant nothing enforces:
    # that nobody ever adds an owner-governed filename to that template
    # directory. verification.md already breaks the "authored files never
    # appear there" assumption on purpose — it ships a template shape the owner
    # fills in (environments, credentials, tooling) and its own header says
    # "Owner-governed, like stack.md. It changes only when the owner runs
    # /verification-setup, which asks, then writes; running it is the
    # approval. No autonomous run edits this file." Without this entry, an
    # unattended --refresh (SessionStart hook) would silently overwrite that
    # owner-filled copy with the blank template. Make the invariant refuse to
    # break rather than break quietly.
    local authored_names=() authored_name
    while IFS= read -r authored_name; do
        authored_names+=("$authored_name")
    done < <(authored_rules)

    local count=0
    local rule_file rule_basename authored skip
    for rule_file in "$rules_src_dir"/*.md; do
        [[ -f "$rule_file" ]] || continue
        rule_basename="$(basename "$rule_file")"
        skip=false
        for authored in "${authored_names[@]}"; do
            if [[ "$rule_basename" == "$authored" ]]; then
                warn "Refusing to refresh project-authored rule: $rule_basename"
                skip=true
                break
            fi
        done
        [[ "$skip" == "true" ]] && continue
        if [[ -f "$dest_dir/$rule_basename" ]]; then
            cp "$rule_file" "$dest_dir/$rule_basename"
            info "Refreshed rule: $rule_basename"
            ((count++)) || true
        fi
    done
    info "Refreshed $count framework rules"
}

# Owner-ruled exception to refresh's "never creates what is absent" rule: a
# project's .gitattributes must carry the record-file merge lines (today: a
# union merge for .claude/verification-notes.md) so two branches appending to
# the same record file do not clash at merge time. Runs in scaffold AND
# --refresh, so projects scaffolded before the line existed gain it.
# Lines come from templates/gitattributes-additions.txt, matched whole; any
# other line in the target's .gitattributes is left exactly as it was. A write
# failure warns and returns 0: a missing merge hint must not fail a refresh.
# Callers have already cd'd into the target.
ensure_gitattributes() {
    local template="${TEMPLATES_DIR}/gitattributes-additions.txt"
    local target=".gitattributes"
    local line

    if [[ ! -f "$template" ]]; then
        warn "gitattributes template missing — skipping .gitattributes"
        return 0
    fi

    while IFS= read -r line || [[ -n "$line" ]]; do
        [[ -z "$line" || "$line" == \#* ]] && continue
        append_missing_line "$target" "$line" || return 0
    done < "$template"
    return 0
}

# Append $2 to file $1 unless a whole line already equals it; creates $1 when
# absent. A file without a trailing newline would otherwise glue our line onto
# its last one. Returns 1 (after a warning) only when the write fails.
append_missing_line() {
    local target="$1" line="$2"
    if [[ -f "$target" ]] && grep -qxF -- "$line" "$target"; then
        return 0
    fi
    {
        if [[ -s "$target" && -n "$(tail -c1 "$target")" ]]; then
            printf '\n'
        fi
        printf '%s\n' "$line"
    } >> "$target" 2>/dev/null || {
        warn "Could not write $target — skipping"
        return 1
    }
    info "Added to $target: $line"
}

# Append the framework's ignore lines (templates/gitignore-framework.txt) to
# .gitignore, whole-line matched, other lines untouched. With "untrack" as $1,
# also run `git rm --cached` (index only, staged, never committed) on each
# listed path that is tracked. Only scaffold and --git-files pass "untrack":
# --refresh runs unattended at session start on whatever branch is checked out,
# and a staged deletion there would conflict with sibling branches.
# Errors warn and return 0. Callers have already cd'd into the target.
ensure_gitignore() {
    local untrack="${1:-}"
    local template="${TEMPLATES_DIR}/gitignore-framework.txt"
    local target=".gitignore"
    local line

    if [[ ! -f "$template" ]]; then
        warn "gitignore template missing — skipping .gitignore"
        return 0
    fi

    # Untracking needs a work tree; checked once, not per line.
    if [[ "$untrack" == "untrack" ]] && ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        untrack=""
    fi

    local ignore_only=0
    while IFS= read -r line || [[ -n "$line" ]]; do
        # The marker must be seen before the comment skip. Lines after it are
        # ignored but never untracked: records already tracked stay tracked
        # until /rebase-project's cutover.
        if [[ "$line" == "# @ignore-only" ]]; then
            ignore_only=1
            continue
        fi
        [[ -z "$line" || "$line" == \#* ]] && continue
        append_missing_line "$target" "$line" || return 0

        [[ "$untrack" == "untrack" ]] || continue
        [[ "$ignore_only" -eq 0 && "$line" != '!'* ]] || continue
        # :(glob) gives the pathspec .gitignore's semantics (`*` never crosses
        # `/`), so only paths the line actually ignores are untracked. Quoted:
        # the glob is git's to expand, never the shell's. A glob pathspec that
        # ends in `/` and holds a wildcard matches nothing, so a directory line
        # gets `**` on the pathspec only; the .gitignore line stays as written.
        local spec=":(glob)$line"
        [[ "$line" == */ ]] && spec="${spec}**"
        if [[ -n "$(git ls-files -- "$spec" 2>/dev/null || true)" ]]; then
            if git rm --cached -r --quiet --ignore-unmatch -- "$spec" >/dev/null 2>&1; then
                info "Untracked $line (index only); commit this removal on the base branch"
            else
                warn "Could not untrack $line"
            fi
        fi
    done < "$template"
    return 0
}

# --records-cutover entry point. Delivers the ignore/merge-union lines, untracks every tracked
# path under .trd-state/ that the ignore lines now cover (`git ls-files -ci --exclude-standard`
# is exactly "tracked and now ignored", and honours the _docs-audit negation), then seeds the
# records ref of each in-flight feature and prints its JSON line, after the Untracked lines.
# Seeding reads the folders on disk (never the index), which untracking leaves in place, so the
# order does not change what is seeded. Errors warn and return 0. Never commits.
records_cutover() {
    local target_dir="$1"
    local lib="${SCRIPT_DIR}/../lib/records-cutover.js"

    cd "$target_dir" || { warn "Cannot access $target_dir — skipping cutover"; return 0; }
    ensure_gitignore
    ensure_gitattributes

    if ! git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
        warn "Not a git work tree — lines delivered, nothing untracked or seeded"
        return 0
    fi

    local -a paths=()
    local p
    while IFS= read -r -d '' p; do
        paths+=("$p")
    done < <(git ls-files -z -ci --exclude-standard -- .trd-state ':(exclude).trd-state/_docs-audit' 2>/dev/null || true)
    if [[ ${#paths[@]} -gt 0 ]]; then
        # `git rm` is all-or-nothing per call: one path with staged content that differs from both
        # HEAD and the file fails its whole chunk, so a failed chunk is retried one path at a time.
        # --literal-pathspecs: these are file names from ls-files, never globs (a `[` or `*` in a
        # record's name must not match its neighbours).
        local i=0 chunk=200 done_count=0 failed=0 q
        while [[ $i -lt ${#paths[@]} ]]; do
            if git --literal-pathspecs rm --cached --quiet --ignore-unmatch -- "${paths[@]:i:chunk}" >/dev/null 2>&1; then
                for q in "${paths[@]:i:chunk}"; do
                    info "Untracked $q"
                    done_count=$((done_count + 1))
                done
            else
                for q in "${paths[@]:i:chunk}"; do
                    if git --literal-pathspecs rm --cached --quiet --ignore-unmatch -- "$q" >/dev/null 2>&1; then
                        info "Untracked $q"
                        done_count=$((done_count + 1))
                    else
                        warn "Could not untrack $q"
                        failed=$((failed + 1))
                    fi
                done
            fi
            i=$((i + chunk))
        done
        info "Untracked ${done_count} record path(s) under .trd-state/ (index only); commit this removal on the base branch"
        [[ $failed -eq 0 ]] || warn "Could not untrack ${failed} .trd-state/ path(s)"
    fi

    if ! command -v node >/dev/null 2>&1; then
        warn "node not found — skipping records ref seeding"
    elif [[ ! -f "$lib" ]]; then
        warn "records-cutover.js missing — skipping records ref seeding"
    else
        local args=(seed) out
        [[ "$NO_PUSH" == "true" ]] && args+=(--no-push)
        out="$(node "$lib" "${args[@]}" 2>/dev/null || true)"
        if [[ -n "$out" ]]; then
            info "Records seed: $out"
        else
            warn "Records ref seeding produced no result"
        fi
    fi
    return 0
}

# --refresh entry point (RUNTIME-B007..B010).
#
# Replaces only components already present under the target's .claude/,
# sourced from $PLUGIN_DIR. Never creates a component that is absent and
# never deletes one the plugin no longer carries — that property is what
# lets this run unattended from a SessionStart hook without risk of
# un-curating a project or surprising anyone with a new component. Adding or
# removing components stays /rebase-project's job (docs/TRD/runtime-refresh.md
# §2.2).
#
# Consequently this function intentionally skips everything scaffold_project()
# does that creates or that refresh must never touch: no directory creation,
# no CLAUDE.md / current.json templating, no .trd-state/ writes, and no
# constitution.md/stack.md/process.md writes (see refresh_rules() above).
refresh_project() {
    local target_dir="$1"

    if [[ -z "$PLUGIN_DIR" ]]; then
        error "--refresh requires --plugin-dir"
        return 1
    fi

    if [[ ! -d "$target_dir" ]]; then
        error "Target directory does not exist: $target_dir"
        return 1
    fi

    local original_dir
    original_dir="$(pwd)"
    cd "$target_dir" || {
        error "Cannot access target directory: $target_dir"
        return 1
    }

    echo "========================================"
    echo " Refreshing Ensemble Runtime"
    echo "========================================"
    echo ""
    echo "Target Directory: $(pwd)"
    echo "Plugin directory: $PLUGIN_DIR"
    echo "Mode: REFRESH (replace present-only; never create, never delete)"
    echo ""

    REFRESH_COMMANDS_COUNT=0
    REFRESH_AGENTS_COUNT=0
    REFRESH_HOOKS_COUNT=0
    REFRESH_HOOK_LIBS_COUNT=0
    REFRESH_SKILLS_COUNT=0

    echo "--- Commands ---"
    copy_commands "$(pwd)"
    copy_workflows "$(pwd)"
    copy_contracts "$(pwd)"
    copy_libs "$(pwd)"
    echo ""

    echo "--- Agents ---"
    copy_agents "$(pwd)"
    echo ""

    echo "--- Hooks ---"
    copy_hooks "$(pwd)"
    echo ""

    echo "--- Skills ---"
    copy_skills "$(pwd)"
    copy_framework_skills "$(pwd)"
    echo ""

    # Runs unconditionally, same as scaffold_project(): an agent file that
    # was just replaced from the plugin arrives with no skills: frontmatter
    # and no body block, so skipping this would silently strip a project's
    # preloads. Only agents actually present in agents_dir are touched —
    # copy_agents above never created new ones, so this can't inject into an
    # agent that was absent before the refresh.
    echo "--- Agent Skill Preloads ---"
    inject_agent_skills "$(pwd)"
    echo ""

    echo "--- Framework-Shipped Rules ---"
    refresh_rules "$(pwd)"
    echo ""

    # Owner-ruled exception to "never create" above: see ensure_gitattributes().
    echo "--- Git Attributes ---"
    ensure_gitattributes
    # No untracking here: refresh never changes the git index.
    ensure_gitignore
    echo ""

    # Stamped only once every copy step above has completed successfully.
    # `set -euo pipefail` already enforces this — any failure above exits
    # the script before this line is reached — but the ordering is
    # deliberate: docs/TRD/runtime-refresh.md §7 flags "partial copy leaves
    # a mixed runtime" as a risk, and stamping first would make a
    # half-applied refresh look complete.
    echo "--- Version Stamp ---"
    stamp_ensemble_version "$(pwd)"
    echo ""

    cd "$original_dir"

    echo "========================================"
    echo " Refresh Complete"
    echo "========================================"
    echo ""

    # Machine-readable tally, parsed by the runtime-refresh.sh SessionStart
    # hook (RUNTIME-B011+). MUST be the final line of stdout — nothing may
    # print after this.
    echo "REFRESH_SUMMARY commands=${REFRESH_COMMANDS_COUNT} workflows=${REFRESH_WORKFLOWS_COUNT:-0} contracts=${REFRESH_CONTRACTS_COUNT:-0} libs=${REFRESH_LIBS_COUNT:-0} agents=${REFRESH_AGENTS_COUNT} hooks=${REFRESH_HOOKS_COUNT} skills=${REFRESH_SKILLS_COUNT}"

    return 0
}

# Main scaffolding function
scaffold_project() {
    local target_dir="$1"

    # Ensure target directory exists and is accessible
    if [[ ! -d "$target_dir" ]]; then
        error "Target directory does not exist: $target_dir"
        return 1
    fi

    # Store original directory and change to target
    local original_dir
    original_dir="$(pwd)"
    cd "$target_dir" || {
        error "Cannot access target directory: $target_dir"
        return 1
    }

    echo "========================================"
    echo " Scaffolding Ensemble Runtime"
    echo "========================================"
    echo ""
    echo "Target Directory: $(pwd)"
    if [[ "$FORCE" == "true" ]]; then
        echo "Mode: FORCE (overwriting existing files)"
    else
        echo "Mode: Safe (preserving existing files)"
    fi
    echo ""

    # Create .claude/ directory structure
    echo "--- .claude/ Directory Structure ---"
    create_dir ".claude/agents"
    create_dir ".claude/rules"
    create_dir ".claude/skills"
    create_dir ".claude/commands"
    create_dir ".claude/workflows"
    create_dir ".claude/contracts"
    create_dir ".claude/hooks"
    create_dir ".claude/lib"
    echo ""

    # Create docs structure
    echo "--- docs/ Directory Structure ---"
    create_dir "docs/PRD"
    create_dir "docs/TRD"
    create_dir "docs/standards"
    echo ""

    # Create .trd-state structure
    echo "--- .trd-state/ Directory Structure ---"
    create_dir ".trd-state"
    echo ""

    # Copy template files
    echo "--- Template Files ---"
    copy_template "CLAUDE.md.template" "CLAUDE.md"
    copy_template "claude-directory/settings.json" ".claude/settings.json"
    copy_template "trd-state/current.json.template" ".trd-state/current.json"
    echo ""

    # Copy framework-shipped rule files (distinct from user-owned governance:
    # constitution.md / stack.md / process.md — those are generated at init and
    # never modified by rebase. Framework rules are copied-if-missing on both
    # init AND rebase so behavioral guarantees enforced by hooks have their
    # accompanying explanation in the project.)
    echo "--- Framework-Shipped Rules ---"
    local rules_src_dir
    rules_src_dir="$TEMPLATES_DIR/claude-directory/rules"
    if [[ -d "$rules_src_dir" ]]; then
        local copied_count=0
        for rule_file in "$rules_src_dir"/*.md; do
            [[ -f "$rule_file" ]] || continue
            local rule_basename
            rule_basename="$(basename "$rule_file")"
            local target=".claude/rules/$rule_basename"
            # Script has cd'd into the target dir; paths are relative from here.
            if [[ -f "$target" ]]; then
                echo "  - $target (already exists — preserved)"
            else
                cp "$rule_file" "$target"
                echo "  ✓ Copied $rule_basename → $target"
                ((copied_count++)) || true
            fi
        done
        echo "  ($copied_count framework rule(s) installed)"
    else
        echo "  (no framework rules template directory — skipping)"
    fi
    echo ""

    echo "--- Git Attributes ---"
    ensure_gitattributes
    ensure_gitignore untrack
    echo ""

    # Copy plugin content if plugin directory specified
    if [[ -n "$PLUGIN_DIR" ]]; then
        echo "--- Copying Plugin Content ---"
        echo "Plugin directory: $PLUGIN_DIR"
        echo ""

        echo "--- Agents ---"
        copy_agents "$(pwd)"
        echo ""

        echo "--- Commands ---"
        copy_commands "$(pwd)"
    copy_workflows "$(pwd)"
    copy_contracts "$(pwd)"
    copy_libs "$(pwd)"
        echo ""

        echo "--- Hooks ---"
        copy_hooks "$(pwd)"
        echo ""

        # Copy skills only if --copy-skills flag was set
        if [[ "$COPY_SKILLS" == "true" ]]; then
            echo "--- Skills ---"
            copy_skills "$(pwd)"
            echo ""
        fi

        # Framework-owned verification skills ship to every project regardless of
        # --copy-skills and selected-skills.txt (D2/D10).
        echo "--- Framework Skills ---"
        copy_framework_skills "$(pwd)"
        echo ""

        # Runs unconditionally: the selection file may already exist from an
        # earlier invocation even when --copy-skills was not passed this time.
        echo "--- Agent Skill Preloads ---"
        inject_agent_skills "$(pwd)"
        echo ""

        echo "--- Version Stamp ---"
        stamp_ensemble_version "$(pwd)"
        echo ""
    fi

    # Return to original directory
    cd "$original_dir"

    echo "========================================"
    echo " Scaffolding Complete"
    echo "========================================"
    echo ""
    echo "Created directories:"
    echo "  .claude/agents/"
    echo "  .claude/rules/"
    echo "  .claude/skills/"
    echo "  .claude/commands/"
    echo "  .claude/workflows/"
    echo "  .claude/contracts/"
    echo "  .claude/hooks/"
    echo "  .claude/lib/"
    echo "  docs/PRD/"
    echo "  docs/TRD/"
    echo "  docs/standards/"
    echo "  .trd-state/"
    echo ""
    echo "Created files from templates:"
    echo "  CLAUDE.md"
    echo "  .claude/settings.json"
    echo "  .trd-state/current.json"
    echo ""

    if [[ -n "$PLUGIN_DIR" ]]; then
        echo "Copied from plugin:"
        echo "  Agents: $(ls -1 "$target_dir/.claude/agents/"*.md 2>/dev/null | wc -l) files"
        echo "  Commands: $(ls -1 "$target_dir/.claude/commands/"*.md 2>/dev/null | wc -l) files"
        echo "  Hooks: $(ls -1 "$target_dir/.claude/hooks/" 2>/dev/null | wc -l) files/dirs"
        if [[ "$COPY_SKILLS" == "true" ]]; then
            echo "  Skills: $(ls -1d "$target_dir/.claude/skills/"*/ 2>/dev/null | wc -l) skills"
        fi
        echo ""
    fi

    return 0
}

# The Python program behind --rebase (docs/TRD/deterministic-rebase-engine.md, D3).
# Printed rather than run here, as agent_skills_program() is.
#
#   plan  <render> <target> <plan-file> <retired.json> <shipped-hashes.json>
#         <render-normhash> <target-normhash> <plugin-dir> <mode> <preserve-all>
#         <plugin-settings.json> <manifest-hook-files, newline-joined> <owner-rule>...
#         Classify every framework file (§3.2) and merge settings.json (D11, D12, D14);
#         write the plan file; print the result JSON. Reads the target, writes nothing in
#         it. Exit 1 with "error" in the result when the run must stop before any write.
#   apply <plan-file>
#         Perform the plan's copies and deletes and its one settings write; print the
#         result JSON. Exit 1 on a failure.
#   guard <plugin-settings.json> <merged-settings.json>
#         Exit 1, printing both pairs of counts, when the merged hooks hold fewer
#         registrations or fewer prompt entries than the plugin's (D12).
#
# Only apply writes the target, and bash runs it only after the --dry-run exit (D2).
rebase_engine_program() {
    cat <<'PY'
import collections, copy, hashlib, json, os, re, shutil, stat, sys, tempfile

CATEGORIES = ["commands", "agents", "hooks", "hook-libs", "hook-prompts",
              "workflows", "libs", "contracts", "skills", "rules"]
TOP_DIRS = {"commands": "commands", "agents": "agents", "hooks": "hooks",
            "workflows": "workflows", "lib": "libs", "contracts": "contracts",
            "skills": "skills", "rules": "rules"}
TOTALS = ["added", "replaced", "removed", "preserved", "conflicts", "gitFiles"]
STEPS = ["modes", "selection", "preloads", "gitFiles", "recordsCutover", "stamp"]
# Left to the strict stamp that runs after the merge (D11 5).
VERSION_KEYS = {"version", "refreshed_at", "rebased_at", "previous_version"}
HOOK_PATH = re.compile(r"\.claude/hooks/([A-Za-z0-9_./-]+)")


class Stop(Exception):
    """The run must stop before any write; the message becomes the result's error."""


def category(rel):
    parts = rel.split("/")
    if parts[0] == "hooks" and len(parts) > 2:
        if parts[1] == "lib":
            return "hook-libs"
        if parts[1] == "prompts":
            return "hook-prompts"
    return TOP_DIRS.get(parts[0])


def blob_id(data):
    return hashlib.sha1(b"blob %d\0" % len(data) + data).hexdigest()


def file_hash(path):
    try:
        with open(path, "rb") as fh:
            return blob_id(fh.read())
    except OSError:
        return None  # a directory or unreadable: reads as "differs", never as listed


def read_json(path, what):
    try:
        with open(path) as fh:
            return json.load(fh)
    except (OSError, ValueError) as exc:
        raise Stop("%s is not readable JSON: %s (%s)" % (what, path, exc))


def read_tsv(path):
    out = {}
    with open(path) as fh:
        for line in fh:
            line = line.rstrip("\n")
            if "\t" in line:
                name, digest = line.split("\t", 1)
                out[name] = digest
    return out


def real_inside(path, claude_real):
    """True when path (or its nearest existing ancestor) resolves under .claude/.
    Both sides are resolved: on macOS /tmp is /private/tmp, so raw prefixes differ."""
    probe = os.path.dirname(path)
    while not os.path.lexists(probe) and probe != os.path.dirname(probe):
        probe = os.path.dirname(probe)
    real = os.path.realpath(probe)
    return real == claude_real or real.startswith(claude_real + os.sep)


def leaves(root):
    """Relative paths of every file and every symlink under root (a symlink is a leaf,
    never followed)."""
    out = []
    for base, dirs, files in os.walk(root):
        for d in list(dirs):
            if os.path.islink(os.path.join(base, d)):
                dirs.remove(d)
                out.append(os.path.relpath(os.path.join(base, d), root))
        for f in files:
            out.append(os.path.relpath(os.path.join(base, f), root))
    return sorted(out)


def empty_lists():
    return {"added": [], "replaced": [], "removed": [], "preserved": [],
            "unchanged": 0, "conflicts": []}


class Conflict(Exception):
    """A shape the engine does not understand; the model resolves it, not the engine."""


def count_hooks(settings):
    """(registrations, prompt entries) in settings["hooks"]. One registration is one
    entry of a group's hooks list, the unit rebase-project.md §4.6 step 4 counts."""
    total = prompts = 0
    hooks = settings.get("hooks") if isinstance(settings, dict) else None
    if not isinstance(hooks, dict):
        return 0, 0
    for groups in hooks.values():
        for group in groups if isinstance(groups, list) else []:
            for entry in group.get("hooks", []) if isinstance(group, dict) else []:
                total += 1
                prompts += isinstance(entry, dict) and entry.get("type") == "prompt"
    return total, prompts


def guard_check(plugin, merged):
    """Return (ok, message). Fails when either merged count is below the plugin's."""
    want, got = count_hooks(plugin), count_hooks(merged)
    msg = ("plugin: %d registrations, %d prompt; merged: %d registrations, %d prompt"
           % (want[0], want[1], got[0], got[1]))
    return got[0] >= want[0] and got[1] >= want[1], msg


def guard_mode(argv):
    try:
        with open(argv[0]) as fh:
            plugin = json.load(fh)
        with open(argv[1]) as fh:
            merged = json.load(fh)
    except (OSError, ValueError) as exc:
        print("guard: unreadable settings: %s" % exc)
        sys.exit(1)
    ok, msg = guard_check(plugin, merged)
    print(("guard ok - " if ok else "guard refused - ") + msg)
    sys.exit(0 if ok else 1)


def entry_label(event, entry):
    if not isinstance(entry, dict):
        # Not a registration the engine understands; it is the user's and is carried as is.
        return "hooks.%s: %s" % (event, json.dumps(entry)[:70])
    text = entry.get("command") if entry.get("type") == "command" else entry.get("prompt")
    return "hooks.%s: %s" % (event, str(text if text is not None else entry.get("type"))[:70])


def merge_hooks(local, plugin, is_owned, sres):
    """The plugin's groups, then the user's registrations on their own events (D11 2-3)."""
    if not isinstance(local, dict):
        raise Conflict("hooks is not an object")
    in_plugin = {(ev, json.dumps(h, sort_keys=True))
                 for ev, groups in plugin.items() for g in groups for h in g["hooks"]}
    carried = collections.OrderedDict()
    for event, groups in local.items():
        if not isinstance(groups, list):
            raise Conflict("hooks.%s is not a list of groups" % event)
        kept = []
        for group in groups:
            if not isinstance(group, dict) or not isinstance(group.get("hooks"), list):
                raise Conflict("hooks.%s holds a group without a hooks list" % event)
            mine = []
            for entry in group["hooks"]:
                if is_owned(entry):
                    if (event, json.dumps(entry, sort_keys=True)) not in in_plugin:
                        sres["removed"].append(entry_label(event, entry))
                else:
                    mine.append(entry)
                    sres["preserved"].append(entry_label(event, entry))
            if mine or not group["hooks"]:
                kept_group = collections.OrderedDict(group)
                kept_group["hooks"] = mine
                kept.append(kept_group)
        carried[event] = kept
    merged = collections.OrderedDict()
    for event, groups in plugin.items():
        merged[event] = copy.deepcopy(groups) + carried.pop(event, [])
    for event, groups in carried.items():
        if groups or not local[event]:
            merged[event] = groups
    return merged


def merge_keys(local, plugin, path, preserve_all, sres):
    """Add the plugin's absent keys; an existing local value is never overwritten (D11 4)."""
    for key, pval in plugin.items():
        dotted = path + key
        if (path == "ensemble." and key in VERSION_KEYS) or (not path and key == "hooks"):
            continue
        if key not in local:
            if path and preserve_all:
                continue  # D14: only absent top-level keys are added
            local[key] = copy.deepcopy(pval)
            sres["added"].append(dotted)
            continue
        lval = local[key]
        if isinstance(lval, dict) and isinstance(pval, dict):
            if not preserve_all:
                merge_keys(lval, pval, dotted + ".", preserve_all, sres)
        elif isinstance(lval, dict) != isinstance(pval, dict):
            sres["conflicts"].append({"path": dotted, "reason": "local and plugin values differ in kind"})


def plan_settings(claude, plugin_settings_path, hook_files, shipped, retired_paths,
                  preserve_all, sres):
    """Merge settings.json (D11-D12, D14). Returns the plan's settings entry; the merged
    text goes into the plan file and only apply writes it."""
    plugin = read_json(plugin_settings_path, "plugin settings")
    if not isinstance(plugin, dict) or not isinstance(plugin.get("hooks"), dict):
        raise Stop("plugin settings has no hooks object: %s" % plugin_settings_path)
    path = os.path.join(claude, "settings.json")
    entry = {"path": path, "pluginPath": plugin_settings_path, "content": None, "mode": None}
    sres["written"] = False
    sres["would_write"] = False
    sres["counts"] = {"plugin": dict(zip(("registrations", "prompts"), count_hooks(plugin))),
                      "merged": None}
    pj = collections.OrderedDict
    plugin_prompts = {h["prompt"] for g in (g for gs in plugin["hooks"].values() for g in gs)
                      for h in g["hooks"] if h.get("type") == "prompt" and isinstance(h.get("prompt"), str)}
    listed_prompts = set(shipped.get("promptHooks") or [])

    def owned_file(name):
        rel = "hooks/" + name
        return name in hook_files or any(rel == p or (p.endswith("/") and rel.startswith(p))
                                         for p in retired_paths)

    def is_owned(entry):
        if not isinstance(entry, dict):
            return False
        if entry.get("type") == "command" and isinstance(entry.get("command"), str):
            return any(owned_file(m.group(1)) for m in HOOK_PATH.finditer(entry["command"]))
        if entry.get("type") == "prompt" and isinstance(entry.get("prompt"), str):
            text = entry["prompt"]
            return text in plugin_prompts or blob_id(text.encode("utf-8")) in listed_prompts
        return False

    if not os.path.lexists(path):
        data = copy.deepcopy(plugin)
        sres["added"].extend(data.keys())
        sres["counts"]["merged"] = dict(sres["counts"]["plugin"])
    else:
        try:
            with open(path) as fh:
                local = json.load(fh, object_pairs_hook=pj)
            if not isinstance(local, dict):
                raise ValueError("top level is not an object")
        except (OSError, ValueError) as exc:
            sres["conflicts"].append({"path": "settings.json", "reason": "not an object in valid JSON: %s" % exc})
            return entry
        data = copy.deepcopy(local)
        try:
            hooks = merge_hooks(local["hooks"], plugin["hooks"], is_owned, sres) if "hooks" in local \
                else merge_hooks({}, plugin["hooks"], is_owned, sres)
        except Conflict as exc:
            sres["removed"], sres["preserved"] = [], []
            sres["conflicts"].append({"path": "hooks", "reason": str(exc)})
            return entry  # D12: a settings conflict writes nothing
        merge_keys(data, plugin, "", preserve_all, sres)
        if "hooks" not in local:
            sres["added"].append("hooks")
        elif hooks != local["hooks"]:
            sres["replaced"].append("hooks")
        data["hooks"] = hooks
        # D16: the count of top-level keys left as they were.
        sres["unchanged"] = sum(1 for k in local if k in data and data[k] == local[k])
        sres["counts"]["merged"] = dict(zip(("registrations", "prompts"), count_hooks(data)))
        if data == local:
            return entry  # D11 7: nothing changed, leave the bytes alone
        mode = stat.S_IMODE(os.stat(path).st_mode)
        entry["mode"] = mode
    entry["content"] = json.dumps(data, indent=2) + "\n"
    # Planning only decides; "written" turns true in write_settings, so a dry run says false.
    sres["would_write"] = True
    return entry


def write_settings(entry, sres):
    """THE settings write. The guard runs first; on a refusal nothing is written (D12)."""
    if entry["content"] is None:
        return
    merged = json.loads(entry["content"])
    with open(entry["pluginPath"]) as fh:
        ok, msg = guard_check(json.load(fh), merged)
    if not ok:
        sres["written"] = False
        sres["refused"] = msg
        return
    directory = os.path.dirname(entry["path"])
    fd, tmp = tempfile.mkstemp(dir=directory, suffix=".tmp")
    try:
        with os.fdopen(fd, "w") as fh:
            fh.write(entry["content"])
        os.chmod(tmp, entry["mode"] if entry["mode"] is not None else 0o644)
        os.replace(tmp, entry["path"])
    except BaseException:
        if os.path.lexists(tmp):
            os.unlink(tmp)
        raise
    sres["written"] = True


def plan(argv):
    (render, target, plan_file, retired_file, shipped_file, render_nh_file,
     target_nh_file, plugin_dir, mode, preserve_flag, plugin_settings, hook_list) = argv[:12]
    authored = set(argv[12:])
    preserve_all = preserve_flag == "true"
    res = {"mode": mode, "preserveAll": preserve_all, "pluginVersion": None,
           "categories": {c: empty_lists() for c in CATEGORIES},
           "settings": dict(empty_lists(), written=False, would_write=False, refused=None, counts=None),
           "totals": dict.fromkeys(TOTALS, 0),
           "steps": {s: "not run" for s in STEPS}}
    try:
        build(res, render, target, plan_file, retired_file, shipped_file,
              render_nh_file, target_nh_file, plugin_dir, preserve_all, authored,
              plugin_settings, set(hook_list.split("\n")) - {""})
    except Stop as exc:
        res["error"] = str(exc)
        print(json.dumps(res))
        sys.exit(1)
    print(json.dumps(res))


def build(res, render, target, plan_file, retired_file, shipped_file,
          render_nh_file, target_nh_file, plugin_dir, preserve_all, authored,
          plugin_settings, hook_files):
    manifest = read_json(os.path.join(plugin_dir, ".claude-plugin", "plugin.json"), "plugin manifest")
    res["pluginVersion"] = manifest.get("version")

    retired = read_json(retired_file, "retired-files.json")
    entries = retired.get("entries") if isinstance(retired, dict) else None
    if not isinstance(entries, list):
        raise Stop("retired-files.json has no entries list")
    retired_paths = []
    for entry in entries:
        p = entry.get("path") if isinstance(entry, dict) else None
        # Validated before anything else: an entry the engine would delete must never
        # leave .claude/ (D9).
        if (not isinstance(p, str) or not p or p.startswith("/") or "\\" in p
                or ".." in p.split("/") or category(p) is None):
            raise Stop("retired entry is absolute, contains .., or is outside the framework directories: %r" % (p,))
        if p.split("/", 1)[0] == "rules" and os.path.basename(p.rstrip("/")) in authored:
            raise Stop("retired entry names an owner-governed rule: %s" % p)
        retired_paths.append(p)

    shipped = read_json(shipped_file, "shipped-hashes.json")
    listed = shipped.get("files") if isinstance(shipped, dict) else None
    if not isinstance(listed, dict):
        raise Stop("shipped-hashes.json has no files map")

    claude = os.path.join(target, ".claude")
    if not os.path.isdir(claude):
        raise Stop("target has no .claude/ directory: %s" % target)
    claude_real = os.path.realpath(claude)
    render_claude = os.path.join(render, ".claude")
    render_nh, target_nh = read_tsv(render_nh_file), read_tsv(target_nh_file)

    def covered(rel):
        return any(rel == p or (p.endswith("/") and rel.startswith(p)) for p in retired_paths)

    def hashes(rel, src_path, table):
        if category(rel) == "agents" and rel.count("/") == 1 and rel.endswith(".md"):
            return table.get(rel[len("agents/"):-3])
        return file_hash(src_path)

    # The render's files, by relative path, in the ten categories.
    render_files = {}
    for rel in leaves(render_claude):
        if category(rel) is not None:
            render_files[rel] = os.path.join(render_claude, rel)
    for rel in render_files:
        if rel.startswith("rules/") and os.path.basename(rel) in authored:
            raise Stop("the render holds an owner-governed rule: %s" % rel)

    # Every category directory in the target must itself stay inside .claude/.
    for top in TOP_DIRS:
        path = os.path.join(claude, top)
        if os.path.lexists(path) and not real_inside(path + os.sep + "x", claude_real):
            raise Stop("path resolves outside .claude/: %s" % top)

    actions = []
    cats = res["categories"]

    def guard(rel):
        if not real_inside(os.path.join(claude, rel.rstrip("/")), claude_real):
            raise Stop("path resolves outside .claude/: %s" % rel)

    for rel in sorted(render_files):
        cat = category(rel)
        dst = os.path.join(claude, rel)
        guard(rel)
        if not os.path.lexists(dst):
            cats[cat]["added"].append(rel)
            actions.append({"op": "copy", "rel": rel, "src": render_files[rel], "replace": False})
            continue
        new_hash = hashes(rel, render_files[rel], render_nh)
        old_hash = hashes(rel, dst, target_nh)
        if new_hash is not None and new_hash == old_hash:
            cats[cat]["unchanged"] += 1
        elif preserve_all and cat in ("agents", "skills", "rules"):
            cats[cat]["preserved"].append(rel)
        elif old_hash is not None and old_hash in listed.get(rel, []):
            cats[cat]["replaced"].append(rel)
            actions.append({"op": "copy", "rel": rel, "src": render_files[rel], "replace": True})
        else:
            cats[cat]["conflicts"].append({"path": rel, "reason": "owner edit"})

    # Retired entries: removed in default mode only (D14 removes nothing under preserve-all).
    if not preserve_all:
        for p in retired_paths:
            dst = os.path.join(claude, p.rstrip("/"))
            if not os.path.lexists(dst):
                continue
            if p in render_files or any(r.startswith(p) for r in render_files if p.endswith("/")):
                continue  # the plugin still ships it; the retired test forbids this
            guard(p)
            cats[category(p)]["removed"].append(p)
            actions.append({"op": "delete", "rel": p})

    # Whatever else the target holds in a category directory is the owner's.
    folders_in_render = {rel.split("/")[1] for rel in render_files if rel.startswith("skills/")}
    skill_folders_done = set()
    for top in TOP_DIRS:
        top_path = os.path.join(claude, top)
        if not os.path.isdir(top_path):
            continue
        for sub in leaves(top_path):
            rel = top + "/" + sub
            cat = category(rel)
            if rel in render_files or (covered(rel) and not preserve_all):
                continue
            if cat == "skills" and rel.split("/")[1] not in folders_in_render:
                folder = "skills/" + rel.split("/")[1]
                if folder not in skill_folders_done:
                    skill_folders_done.add(folder)
                    cats[cat]["preserved"].append(folder)
                continue
            cats[cat]["preserved"].append(rel)
    for c in CATEGORIES:
        cats[c]["preserved"].sort()

    for act in actions:
        if act["rel"].startswith("rules/") and os.path.basename(act["rel"].rstrip("/")) in authored:
            raise Stop("refusing to write or delete an owner-governed rule: %s" % act["rel"])

    guard("settings.json")
    settings_entry = plan_settings(claude, plugin_settings, hook_files, shipped,
                                   retired_paths, preserve_all, res["settings"])

    for key in TOTALS[:-1]:
        res["totals"][key] = sum(len(cats[c][key]) for c in CATEGORIES)

    with open(plan_file, "w") as fh:
        json.dump({"claude": claude, "claudeReal": claude_real,
                   "authored": sorted(authored), "actions": actions,
                   "settings": settings_entry, "result": res}, fh)


def write_file(src, dst, replace):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    mode = stat.S_IMODE(os.stat(src).st_mode)
    # A replaced file keeps its mode; a replaced symlink takes the source's; an added
    # file takes the rendered mode. mkstemp creates 0600, so the mode is set explicitly.
    if replace and os.path.lexists(dst) and not os.path.islink(dst):
        mode = stat.S_IMODE(os.lstat(dst).st_mode)
    with open(src, "rb") as fh:
        data = fh.read()
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(dst), prefix=".rebase-")
    try:
        with os.fdopen(fd, "wb") as out:
            out.write(data)
        os.chmod(tmp, mode)
        os.replace(tmp, dst)  # a symlink at dst is replaced, never written through
    except BaseException:
        if os.path.lexists(tmp):
            os.unlink(tmp)
        raise


def apply(argv):
    with open(argv[0]) as fh:
        plan_data = json.load(fh)
    claude, claude_real = plan_data["claude"], plan_data["claudeReal"]
    authored = set(plan_data["authored"])
    res = plan_data["result"]
    try:
        # Re-checked here, before the first write: the plan file is not trusted blindly.
        for act in plan_data["actions"]:
            rel = act["rel"]
            if rel.startswith("rules/") and os.path.basename(rel.rstrip("/")) in authored:
                raise Stop("refusing to write or delete an owner-governed rule: %s" % rel)
            if ".." in rel.split("/") or rel.startswith("/") or not real_inside(os.path.join(claude, rel.rstrip("/")), claude_real):
                raise Stop("path resolves outside .claude/: %s" % rel)
    except Stop as exc:
        res["error"] = str(exc)
        print(json.dumps(res))
        sys.exit(1)
    for act in plan_data["actions"]:
        dst = os.path.join(claude, act["rel"].rstrip("/"))
        try:
            if act["op"] == "copy":
                write_file(act["src"], dst, act["replace"])
            elif os.path.islink(dst) or os.path.isfile(dst):
                os.unlink(dst)
            elif os.path.isdir(dst):
                shutil.rmtree(dst)
        except OSError as exc:
            res["error"] = "%s failed for %s: %s" % (act["op"], act["rel"], exc)
            print(json.dumps(res))
            sys.exit(1)
    try:
        write_settings(plan_data["settings"], res["settings"])
    except OSError as exc:
        res["error"] = "settings write failed: %s" % exc
        print(json.dumps(res))
        sys.exit(1)
    print(json.dumps(res))


{"plan": plan, "apply": apply, "guard": guard_mode}[sys.argv[1]](sys.argv[2:])
PY
}

# Print REBASE_RESULT carrying only <message> as its error, and nothing else on stdout.
rebase_emit_error() {
    python3 -c 'import json, sys; print("REBASE_RESULT " + json.dumps({"mode": sys.argv[2], "error": sys.argv[1]}))' "$1" "$2"
}

# Stack-to-skill table for a project with no .claude/selected-skills.txt (--rebase). Built from
# the Common Skill Mappings in templates/skill-selection-instructions.md: "<word>=<skill>", matched
# case-insensitively as a whole word against stack.md. Framework skills never appear here.
STACK_SKILL_TABLE=(
    "python=developing-with-python" "typescript=developing-with-typescript"
    "php=developing-with-php" "react=developing-with-react"
    "laravel=developing-with-laravel" "flutter=developing-with-flutter"
    "nestjs=nestjs" "jest=jest" "pytest=pytest" "rspec=rspec"
    "playwright=writing-playwright-tests" "prisma=using-prisma"
    "railway=managing-railway" "vercel=managing-vercel" "supabase=managing-supabase"
    "anthropic=using-anthropic-platform" "openai=using-openai-platform"
    "langgraph=building-langgraph-agents"
)

# Print the library skills the project's stack.md names, one per line, in table order. Prints
# nothing without a stack.md or a skill library; a skill whose folder is not in the library is skipped.
derive_stack_skills() {
    local target_dir="$1"
    local stack="$target_dir/.claude/rules/stack.md" src entry word skill
    [[ -f "$stack" ]] || return 0
    src="$(plugin_skills_src)"
    [[ -d "$src" ]] || return 0
    for entry in "${STACK_SKILL_TABLE[@]}"; do
        word="${entry%%=*}"
        skill="${entry#*=}"
        [[ -d "$src/$skill" ]] || continue
        if grep -qiw -- "$word" "$stack"; then
            printf '%s\n' "$skill"
        fi
    done
}

# --rebase entry point (D1-D3, D16). Render, plan, then (unless --dry-run) apply. The
# last stdout line is REBASE_RESULT <json>; everything else goes to stderr.
rebase_project() {
    local target_dir="$1"
    local mode="apply"
    [[ "$DRY_RUN" == "true" ]] && mode="dry-run"
    if [[ ! -d "$target_dir" ]]; then
        error "Target directory does not exist: $target_dir"
        rebase_emit_error "Target directory does not exist: $target_dir" "$mode"
        return 1
    fi
    target_dir="$(cd "$target_dir" && pwd)"

    # The render and the plan live outside the target and are removed on exit (D2).
    local work_dir render_dir plan_file
    work_dir="$(mktemp -d)"
    # shellcheck disable=SC2064
    trap "rm -rf '$work_dir'" EXIT
    render_dir="$work_dir/render"
    plan_file="$work_dir/plan.json"
    mkdir -p "$render_dir"

    # No selection file: derive one from stack.md. An apply writes it and copies the folders
    # now, so the render and the steps below see them; a dry run only reports them.
    local derived=""
    if [[ ! -f "$target_dir/.claude/selected-skills.txt" ]]; then
        derived="$(derive_stack_skills "$target_dir")"
        if [[ -n "$derived" && "$DRY_RUN" != "true" ]]; then
            local dname lib_src
            lib_src="$(plugin_skills_src)"
            mkdir -p "$target_dir/.claude/skills"
            printf '%s\n' "$derived" > "$target_dir/.claude/selected-skills.txt"
            while IFS= read -r dname; do
                [[ -d "$target_dir/.claude/skills/$dname" ]] || cp -R "$lib_src/$dname" "$target_dir/.claude/skills/$dname"
            done <<< "$derived"
        fi
    fi
    local render_extra=""
    [[ "$DRY_RUN" == "true" ]] && render_extra="$derived"

    if ! render_plugin_tree "$target_dir" "$render_dir" "$render_extra"; then
        rebase_emit_error "Rendering the plugin failed or the render is empty" "$mode"
        return 1
    fi
    # Under set -e a failed hash (an agent that is not UTF-8) would end the run with no
    # REBASE_RESULT line; report it instead.
    if ! agent_normhash "$render_dir/.claude/agents" > "$work_dir/render-normhash.tsv" \
        || ! agent_normhash "$target_dir/.claude/agents" > "$work_dir/target-normhash.tsv"; then
        rebase_emit_error "Hashing the agents failed" "$mode"
        return 1
    fi

    local -a rules=()
    local rule
    while IFS= read -r rule; do rules+=("$rule"); done < <(authored_rules)

    # The manifest's hook file names: what makes a settings registration ensemble-owned (D11 2a).
    local manifest hook_files
    if ! manifest="$(find_plugin_json hooks hooks.manifest.json)" \
        || ! hook_files="$(manifest_shippable_hooks "$manifest" | cut -f1)"; then
        rebase_emit_error "Hooks manifest not found or invalid" "$mode"
        return 1
    fi

    local result rc=0
    result="$(python3 -c "$(rebase_engine_program)" plan "$render_dir" "$target_dir" "$plan_file" \
        "$TEMPLATES_DIR/retired-files.json" "$TEMPLATES_DIR/shipped-hashes.json" \
        "$work_dir/render-normhash.tsv" "$work_dir/target-normhash.tsv" \
        "$PLUGIN_DIR" "$mode" "$PRESERVE_ALL" \
        "$TEMPLATES_DIR/claude-directory/settings.json" "$hook_files" "${rules[@]}")" || rc=$?
    if [[ $rc -ne 0 ]]; then
        # A crash (traceback on stderr) prints no JSON; the last line must still parse.
        if [[ -z "$result" ]]; then
            rebase_emit_error "The rebase planner failed unexpectedly (see stderr)" "$mode"
        else
            printf 'REBASE_RESULT %s\n' "$result"
        fi
        return 1
    fi

    if [[ "$DRY_RUN" != "true" ]]; then
        result="$(python3 -c "$(rebase_engine_program)" apply "$plan_file")" || rc=$?
        if [[ $rc -ne 0 && -z "$result" ]]; then
            rebase_emit_error "The rebase applier failed unexpectedly (see stderr)" "$mode"
            return "$rc"
        fi
        # A failed file write stops the run: the post-copy steps would act on a half-applied tree.
        if [[ $rc -eq 0 ]]; then
            result="$(rebase_post_steps "$target_dir" "$manifest" "$result")"
        fi
    fi
    if [[ -n "$derived" ]]; then
        result="$(printf '%s' "$result" | python3 -c 'import json, sys
res = json.load(sys.stdin)
res["derivedSkills"] = sys.argv[1].split()
print(json.dumps(res))' "$derived")"
    fi
    # Warn when CLAUDE.md is over the size limit. Report-only: any failure here (no node, no
    # library, a failed merge) leaves the result exactly as it was, and rc is never touched.
    local size_lib="${SCRIPT_DIR}/../lib/claude-md-size.js" size_warn="" merged=""
    if command -v node >/dev/null 2>&1 && [[ -f "$size_lib" ]]; then
        # Output is used only when node exited 0; a failing node's stdout is not a warning.
        if size_warn="$(node "$size_lib" "$target_dir" 2>/dev/null)" && [[ -n "$size_warn" ]]; then
            if merged="$(printf '%s' "$result" | python3 -c 'import json, sys
res = json.load(sys.stdin)
res["claudeMdWarning"] = sys.argv[1].strip()
print(json.dumps(res))' "$size_warn" 2>/dev/null)" && [[ -n "$merged" ]]; then
                result="$merged"
            fi
        fi
    fi
    printf 'REBASE_RESULT %s\n' "$result"
    return "$rc"
}

# Run one post-copy step with every line it prints sent to a variable, never to stdout (the
# last stdout line must stay REBASE_RESULT). Sets STEP_OUT; returns the step's status.
# Return codes cannot tell ok from skipped (most steps return 0 either way), so the caller
# reads STEP_OUT's [WARN] lines and the step's preconditions instead.
_rebase_step() {
    local rc=0
    STEP_OUT="$("$@" 2>&1)" || rc=$?
    return "$rc"
}

# First [WARN] line of STEP_OUT with the tag and colour codes stripped, or empty.
_rebase_first_warn() {
    printf '%s\n' "$STEP_OUT" | sed -n 's/\x1b\[[0-9;]*m//g; s/^\[WARN\] *//p' | head -n 1
}

# The post-copy steps in D17's order, after the files and settings.json are written. Prints
# <result json> with "steps" filled from what each step did. Only the version stamp is strict
# and fails on a bad return code; the rest are judged by their preconditions and their [WARN]
# lines. Conflicted agents are excluded from the preload step so an owner's edit keeps its bytes.
rebase_post_steps() {
    local target_dir="$1" manifest="$2" result="$3"
    local steps_file
    steps_file="$(mktemp)"
    local claude="$target_dir/.claude" warn_line

    # modes: the execute bit on every manifest hook.
    local hook_names
    hook_names="$(manifest_shippable_hooks "$manifest" | cut -f1)"
    if [[ ! -d "$claude/hooks" ]]; then
        printf 'modes\tskipped: no .claude/hooks directory\n' >> "$steps_file"
    else
        if _rebase_step ensure_hooks_executable "$claude/hooks" "$hook_names"; then
            printf 'modes\tok\n' >> "$steps_file"
        else
            printf 'modes\tfailed: ensure_hooks_executable returned non-zero\n' >> "$steps_file"
        fi
    fi

    # selection: selected-skills.txt follows the installed skill folders.
    if [[ ! -f "$claude/selected-skills.txt" || ! -d "$claude/skills" ]]; then
        printf 'selection\tskipped: no selected-skills.txt or skills directory\n' >> "$steps_file"
    elif _rebase_step reconcile_selected_skills "$target_dir"; then
        printf 'selection\tok\n' >> "$steps_file"
    else
        printf 'selection\tfailed: reconcile_selected_skills returned non-zero\n' >> "$steps_file"
    fi

    # preloads: skills: lists and generated blocks, leaving the agents the plan calls conflicts.
    local -a excluded=()
    local name
    while IFS= read -r name; do
        [[ -n "$name" ]] && excluded+=("$name")
    done < <(printf '%s' "$result" | python3 -c 'import json, sys
for c in json.load(sys.stdin)["categories"]["agents"]["conflicts"]:
    print(c["path"].split("/")[-1][:-3] if c["path"].endswith(".md") else c["path"])')
    if [[ ! -f "$claude/selected-skills.txt" || ! -d "$claude/agents" ]]; then
        printf 'preloads\tskipped: no selected-skills.txt or agents directory\n' >> "$steps_file"
    elif _rebase_step inject_agent_skills "$target_dir" ${excluded[@]+"${excluded[@]}"}; then
        if printf '%s\n' "$STEP_OUT" | grep -q 'No skill-affinity manifest'; then
            printf 'preloads\tskipped: no skill-affinity manifest\n' >> "$steps_file"
        else
            printf 'preloads\tok\n' >> "$steps_file"
        fi
    else
        printf 'preloads\tfailed: inject_agent_skills returned non-zero\n' >> "$steps_file"
    fi

    # gitFiles: ignore and merge-union lines; failures are warnings, not return codes.
    local git_before_ignore git_before_attr git_files=0
    git_before_ignore="$(cksum < "$target_dir/.gitignore" 2>/dev/null || true)"
    git_before_attr="$(cksum < "$target_dir/.gitattributes" 2>/dev/null || true)"
    _rebase_step _rebase_git_files "$target_dir" || true
    [[ "$(cksum < "$target_dir/.gitignore" 2>/dev/null || true)" == "$git_before_ignore" ]] || git_files=$((git_files + 1))
    [[ "$(cksum < "$target_dir/.gitattributes" 2>/dev/null || true)" == "$git_before_attr" ]] || git_files=$((git_files + 1))
    warn_line="$(_rebase_first_warn)"
    if [[ -n "$warn_line" ]]; then
        printf 'gitFiles\tfailed: %s\n' "$warn_line" >> "$steps_file"
    else
        printf 'gitFiles\tok\n' >> "$steps_file"
    fi

    # recordsCutover: untrack records, seed the records refs (best effort push; no origin is fine).
    _rebase_step _rebase_records_cutover "$target_dir" || true
    warn_line="$(_rebase_first_warn)"
    if [[ "$warn_line" == *"Not a git work tree"* ]]; then
        printf 'recordsCutover\tskipped: not a git work tree\n' >> "$steps_file"
    elif [[ -n "$warn_line" ]]; then
        printf 'recordsCutover\tfailed: %s\n' "$warn_line" >> "$steps_file"
    else
        printf 'recordsCutover\tok\n' >> "$steps_file"
    fi

    # stamp: strictly last, so a half-applied rebase never reads as complete. A settings
    # write the guard refused leaves the old hooks block in place: that is half-applied.
    local refused
    refused="$(printf '%s' "$result" | python3 -c 'import json, sys
print(json.load(sys.stdin)["settings"].get("refused") or "")')"
    if [[ -n "$refused" ]]; then
        printf 'stamp\tskipped: settings write refused by the guard\n' >> "$steps_file"
    elif _rebase_step stamp_ensemble_version "$target_dir" strict; then
        printf 'stamp\tok\n' >> "$steps_file"
    else
        warn_line="$(printf '%s\n' "$STEP_OUT" | sed 's/\x1b\[[0-9;]*m//g; s/^\[[A-Z]*\] *//' | grep -v '^$' | head -n 1)"
        printf 'stamp\tfailed: %s\n' "${warn_line:-stamp_ensemble_version returned non-zero}" >> "$steps_file"
    fi

    printf '%s' "$result" | python3 -c 'import json, sys
res = json.load(sys.stdin)
for line in open(sys.argv[1]):
    key, _, status = line.rstrip("\n").partition("\t")
    res["steps"][key] = status
res.setdefault("totals", {})["gitFiles"] = int(sys.argv[2])
print(json.dumps(res))' "$steps_file" "$git_files"
    rm -f "$steps_file"
}

# Subshell forms: ensure_gitignore and ensure_gitattributes use paths relative to the cwd, and
# records_cutover cd's into the target without returning.
_rebase_git_files() { (cd "$1" && ensure_gitignore untrack && ensure_gitattributes); }
_rebase_records_cutover() { (records_cutover "$1"); }

# Run if executed directly (not sourced)
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
    if [[ "$RECORDS_CUTOVER" == "true" ]]; then
        records_cutover "$PROJECT_DIR"
    elif [[ "$GIT_FILES" == "true" ]]; then
        (cd "$PROJECT_DIR" && ensure_gitignore untrack && ensure_gitattributes)
    elif [[ "$STAMP_VERSION" == "true" ]]; then
        stamp_ensemble_version "$PROJECT_DIR" strict
    elif [[ "$REBASE" == "true" ]]; then
        rebase_project "$PROJECT_DIR"
    elif [[ "$AGENT_STATUS" == "true" ]]; then
        agent_status "$PROJECT_DIR"
    elif [[ "$SYNC_AGENTS" == "true" ]]; then
        sync_agents "$PROJECT_DIR"
    elif [[ "$REFRESH" == "true" ]]; then
        refresh_project "$PROJECT_DIR"
    else
        scaffold_project "$PROJECT_DIR"
    fi
fi
