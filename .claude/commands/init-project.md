---
name: init-project
description: Initialize project with vendored ensemble runtime for AI-augmented development
version: 1.0.0
category: scaffolding
argument-hint: "[minimal] [force]"
# Expensive, and its description matches how a user would phrase the task —
# so it must not be picked up by description match. Scope authorization is autonomy.md's job, not this flag's.
disable-model-invocation: true
---

> **Usage:** Invoke `/init-project` from the project root to scaffold AI-augmented development infrastructure.
> Optional hints: "minimal" (skip prompts, use defaults), "force" (overwrite existing)

---

## CRITICAL: Steps 1-14 Must Be Completed

**DO NOT exit early. DO NOT skip steps. This command REQUIRES steps 1-14 to complete successfully.**

The initialization is NOT complete until:
- Step 9 (Deploy Configuration Files) creates `.claude/settings.json` and `.trd-state/current.json`
- Step 12 (Update CLAUDE.md) updates placeholders with project information
- Step 13 (Validation) confirms ALL required files exist
- Step 14 (Completion Report) outputs the summary

**Common failure point:** Exiting after Step 8 (Deploy Hooks) leaves the project in an incomplete state without CLAUDE.md updated. YOU MUST CONTINUE through Steps 9-14.

---

## User Input

```text
$ARGUMENTS
```

Examples:
- (no args) - Interactive mode with prompts
- "minimal" - Use detected defaults, skip interactive prompts
- "force" - Overwrite existing files

**Inline Configuration (optional):**
When provided after flags, use these values instead of prompting:

```
/init-project minimal
---
name: my-project
description: Brief project description
methodology: flexible|tdd|characterization
coverage: standard|high|minimal
approvals: [architecture, dependencies, schema, breaking-api, deployments, security]
skills: [skill1, skill2]  # optional: pre-select skills
```

**CRITICAL: When "minimal" flag is present (with or without inline config):**
- **DO NOT use AskUserQuestion tool** - Skip Step 2 entirely
- Use inline config if provided, otherwise use detected defaults from Step 1
- If detection confidence is low, use sensible defaults (don't ask)
- This enables fully automated/unattended initialization

---

## Goals

- Create vendored runtime in `.claude/` directory with project-tailored components
- Detect existing project structure and technology stack
- Generate governance files: constitution.md, stack.md, process.md
- Copy and customize 13 subagents for project-specific needs
- Select and copy relevant skills from plugin library
- Configure hooks (router, formatter, status, discipline, session-context, precompact)
- Set up `.trd-state/` directory with current.json
- Configure `.gitignore` for proper tracking

---

## Pre-Flight Checks

### Step 0: Brownfield Detection

**Check for existing installation:**

1. **Detect existing ENSEMBLE installation.** A bare `.claude/` directory is NOT enough —
   many tools (Claude Code itself, other plugins) create one. Require at least one of these
   **ensemble fingerprints**:

   - `.trd-state/` directory exists (ensemble state dir), OR
   - `.claude/rules/constitution.md` exists (our governance file), OR
   - `.claude/settings.json` contains a top-level `"ensemble"` key (our config block), OR
   - `.claude/agents/` contains any of our specialist filenames:
     `technical-architect.md`, `spec-planner.md`, `agent-implementer.md`,
     `product-manager.md`, `verify-app.md`.

   **If a fingerprint is found → existing ensemble installation.**
   Present the migration options (see "Migration Prompt Flow" section). If user cancels,
   abort initialization.

   **If `.claude/` exists but NO fingerprint → greenfield-with-existing-`.claude/`.**
   Do NOT show the migration prompt; do NOT treat as an upgrade. Proceed with normal
   initialization and PRESERVE the user's existing `.claude/` contents — only ADD ensemble
   files (agents, rules, hooks, settings.json's `ensemble` block); never overwrite something
   we didn't create. If a conflict arises (e.g. user already has `.claude/settings.json` with
   different content), merge the `ensemble` block in rather than replacing the file.

2. If `docs/standards/constitution.md` exists (legacy location):
   - Inform user of legacy installation
   - Offer to migrate to new `.claude/rules/` structure

3. If `.specify/` directory exists:
   - Detect speckit installation
   - Offer to incorporate existing constitution

4. If `.agent-os/` directory exists:
   - Detect agent-os patterns
   - Offer to incorporate tech-stack definitions

**Current Feature Pointer Housekeeping (if .trd-state/current.json exists):**

1. Read `.trd-state/current.json`
2. Check if `branch` field matches current git branch
3. If mismatched, offer options:
   - Update `current.json` to reflect current branch
   - Switch git branch to match `current.json`
   - Clear `current.json` (start fresh)
4. Validate that referenced files (prd, trd, status) exist
5. If files are missing, clear stale pointers

---

## Execution Steps

### Step 1: Analyze Project

**Agentic Repository Analysis**

This is a fully agentic LLM function. You (Claude) must explore the project comprehensively using your tools to understand its structure. DO NOT rely on a predefined checklist of files - instead, discover and reason about what you find.

<repository-analysis>

**Phase 1: Discover Project Structure**

Use **Glob** to discover the entire file structure:
```
**/*
```

This gives you visibility into all directories and files. Pay attention to:
- Top-level files (often contain project configuration)
- Directory names (reveal architecture: `src/`, `lib/`, `app/`, `packages/`, etc.)
- File extensions (reveal languages used)
- Configuration directories (`.github/`, `.vercel/`, `docker/`, etc.)

**Phase 2: Read and Reason About What You Find**

Based on the Glob results, read files that might indicate the technology stack. These are NOT limited to a predefined list - use your judgment:

- **Any dependency/manifest files** you discover (package.json, requirements.txt, go.mod, Cargo.toml, composer.json, Gemfile, mix.exs, pubspec.yaml, *.csproj, pom.xml, build.gradle, etc.)
- **Configuration files** that reveal frameworks or tools (next.config.*, vite.config.*, tsconfig.json, tailwind.config.*, docker-compose.yml, etc.)
- **Documentation files** that describe the project (README.md, CONTRIBUTING.md, docs/, etc.)
- **Source code samples** if dependency files are missing - infer from imports and patterns
- **Story or spec files** if present - these may describe intended technology even before implementation

**Phase 3: Reason and Infer**

As you read files, build understanding through reasoning:

1. **Primary Language(s)**: What languages are used? Look at file extensions, dependency files, and source code.

2. **Framework(s)**: What frameworks or libraries are central to the project? Reason about:
   - Direct dependencies in manifest files
   - Import statements in source code
   - Configuration files that imply frameworks
   - Directory structure patterns (e.g., `pages/` suggests Next.js or Nuxt)

3. **Testing Setup**: What testing approach is used?
   - Test directories and file naming patterns
   - Testing dependencies
   - Test configuration files

4. **Database/Data Layer**: What data storage is used?
   - Schema files (Prisma, Drizzle, migrations/)
   - Database driver dependencies
   - ORM patterns in code

5. **Infrastructure**: How is the project deployed/run?
   - Deployment config files
   - CI/CD workflows
   - Container definitions

6. **Architecture Style**: What patterns does the codebase follow?
   - Directory organization
   - Code structure (MVC, Clean Architecture, microservices, etc.)
   - Monorepo indicators (workspaces, multiple package.jsons)

**Handle Edge Cases Agentically:**

- **No dependency files found**: Read source code and infer from imports/syntax
- **Documentation only (no code)**: Infer intended stack from descriptions and stories
- **Mixed signals**: Note uncertainty and ask user for clarification in Step 2
- **Monorepo**: Explore each workspace/package to understand the full stack

**Output: Detected Stack Summary**

After your agentic exploration, synthesize your findings:
```
Primary Language: <language>
Framework: <framework>
Testing: <unit framework>, <integration framework>, <e2e framework>
Database: <database> via <orm/driver>
Infrastructure: <hosting>, <ci-cd>
Architecture: <pattern>
Confidence: <High/Medium/Low with reasoning>
```

If confidence is low for any component, note what additional information would help and prepare to ask in Step 2.

</repository-analysis>

### Step 2: Interactive Configuration

**If "minimal" flag is present: SKIP THIS ENTIRE STEP. Proceed directly to Step 3 using defaults from Step 1.**

**Otherwise, use AskUserQuestion tool to gather project-specific information:**

<interactive-configuration>

#### Question 1: Project Identity

```yaml
Questions:
  - "What is the project name?"
    Default: <directory name>
  - "Brief project description (1-2 sentences)?"
    Default: <inferred from README or package.json>
```

#### Question 2: Development Methodology

```yaml
Question: "What development methodology should be enforced?"
Options:
  - "TDD (Test-Driven Development)" - Tests before code, RED-GREEN-REFACTOR
  - "Flexible" - No strict ordering, trust developer judgment
  - "Characterization-first" - For brownfield, add tests without changing code
Default: "Flexible" for existing projects, "TDD" for new projects
```

#### Question 3: Quality Gates

```yaml
Question: "What test coverage targets?"
Options:
  - "High (80% unit, 70% integration)" - Recommended for production systems
  - "Standard (60% unit, 50% integration)" - Balanced coverage
  - "Minimal (40% unit)" - Prototypes and MVPs
  - "Custom" - Specify your own targets
Default: "Standard" for existing projects, "High" for new projects
```

#### Question 4: Approval Requirements

```yaml
Question: "What changes should require explicit approval?"
MultiSelect: true
Default: All selected
Options:
  - "Architecture changes"
  - "New dependencies"
  - "Database schema changes"
  - "Breaking API changes"
  - "Production deployments"
  - "Security-sensitive code"
```

#### Question 5: Verification Level

```yaml
Question: "What verification level does this project need?"
Options:
  - "Unit Only" - Standard unit/integration tests are sufficient
  - "Live Required" - verify-app must start services and test against running instances
  - "E2E Required" - Full end-to-end testing with browser/UI automation
  - "Manual Required" - Pause for user sign-off before approving
Default: "Unit Only" for libraries/CLI tools, "Live Required" for web apps
```

Map to constitution.md `verification_level`:
- "Unit Only" -> `unit-only`
- "Live Required" -> `live-required`
- "E2E Required" -> `e2e-required`
- "Manual Required" -> `manual-required`

</interactive-configuration>

### Step 3: Create Directory Structure and Copy Plugin Content

**Execute the scaffold script using Bash tool:**

Find the plugin path and run the scaffold script. The plugin path can be determined by:
1. Environment variable `ENSEMBLE_PLUGIN_DIR` (if set)
2. The `packages/full` directory within the ensemble-vnext project
3. The installed plugin path from `~/.claude/plugins/installed_plugins.json`

**Run the scaffold script:**
```bash
# Determine plugin path (adjust based on context)
# For ensemble-vnext development: packages/full
# For installed plugin: check ~/.claude/plugins/installed_plugins.json

PLUGIN_DIR="/path/to/packages/full"  # Set this to the actual plugin path

# Run scaffold script
"${PLUGIN_DIR}/scripts/scaffold-project.sh" --plugin-dir "$PLUGIN_DIR" .
```

The scaffold script is located at `packages/core/scripts/scaffold-project.sh` (symlinked from `packages/full/scripts/`).

**The scaffold script creates:**
- All `.claude/` subdirectories (agents, rules, skills, commands, hooks)
- All `docs/` subdirectories (PRD, TRD, standards)
- `.trd-state/` directory
- Template files: `CLAUDE.md`, `.claude/settings.json`, `.trd-state/current.json`
- **13 agent files** copied to `.claude/agents/`
- **17 command files** copied to `.claude/commands/` (every command except the plugin-only `init-project` and `rebase-project`)
- **All hooks** copied to `.claude/hooks/` (including the shared `lib/` helpers)

**Verify all directories and these files exist before proceeding:**
- `CLAUDE.md`
- `.claude/settings.json`
- `.trd-state/current.json`
- `.claude/agents/*.md` (13 files)
- `.claude/commands/*.md` (17 files)
- `.claude/hooks/` (router.py, formatter.sh, status.js, notify.sh, session-context.js, precompact.js, command-log.js, lib/, prompts/discipline-stop.prompt.md)

### Step 4: Generate Governance Files

<governance-files>

#### 4.1 Generate stack.md

Using the detected stack from Step 1, generate `.claude/rules/stack.md` using the template at `@packages/core/templates/stack.md.template`.

Fill in all placeholders with detected values:
- `{{PROJECT_NAME}}` - from user input or directory name
- `{{PRIMARY_PLATFORM}}` - detected platform
- `{{LANGUAGES}}` - detected languages with purposes
- `{{FRAMEWORKS}}` - detected frameworks
- `{{TESTING}}` - detected testing setup
- `{{GENERATED_DATE}}` - current date

#### 4.2 Generate constitution.md

Using user selections from Step 2 and the template at `@packages/core/templates/constitution.md.template`, generate `.claude/rules/constitution.md`.

Fill in all placeholders:
- `{{PROJECT_NAME}}` - from user input
- `{{PROJECT_DESCRIPTION}}` - from user input
- `{{UNIT_COVERAGE}}` - from quality gates selection
- `{{INTEGRATION_COVERAGE}}` - from quality gates selection
- `{{VERIFICATION_LEVEL}}` - from verification level selection (default: `unit-only`)
- `{{REQUIRES_APPROVAL}}` - from approval requirements selection
- `{{GENERATED_DATE}}` - current date

#### 4.3 Generate process.md

Copy and customize the template from `@packages/core/templates/process.md.template` to `.claude/rules/process.md`.

Fill in coverage placeholders from user selections.

#### 4.4 Framework-shipped rules (copied by scaffold, verify here)

The scaffold script (`scaffold-project.sh`) copies every `.md` file in
`@packages/core/templates/claude-directory/rules/` into the project's `.claude/rules/`
(skipping any that already exist). These are **framework-shipped** rules — they encode
behavioral guarantees enforced by hooks and are distinct from the user-owned governance
files generated above. Currently:

- `async-discipline.md` — paired with the model-judged `discipline-stop` Stop hook;
  documents the four async primitives (`run_in_background`, `ScheduleWakeup`, `Monitor`,
  `/goal`) and how the judge decides.
- `autonomy.md` — the autonomous-execution rule the same Stop hook's second judgment
  enforces: when a command may ask the owner a question, and when it must decide and proceed.
- `command-status.md` — the DISPATCHED / RESUMED / COMMAND COMPLETE banners and the
  four-section readout every command ends with.
- `verification.md` — copied unfilled; it describes the environments, resource
  capacity and coverage floor a functional-verification run needs and none of this
  project's own. It is owner-governed: run `/verification-setup` to fill it in.
- `ship.md` — copied unfilled; it lists the ordered steps `/ship-build` runs to ship a
  finished feature (push, open a PR, merge, release). It is owner-governed: run `/ship-setup`
  to fill it in.
- `design.md` — copied unfilled; it describes the design system, per-platform
  settings, how to reach a screen and the design rules the design commands need. It is
  owner-governed: run `/design-setup` to fill it in.

Verify each framework rule landed under `.claude/rules/`. If `async-discipline.md` is
missing, copy it manually from the template path above — the Stop hook will block
fire-and-forget claims without a paired explanation otherwise.

</governance-files>

### Step 5: Deploy Subagents

<subagent-deployment>

**Copy and Customize All 13 Subagents**

For each agent in `@packages/full/agents-lib/`:

1. Read the base agent .md file
2. Customize for the detected project stack:
   - Add project-specific framework references
   - Include detected testing framework in responsibilities
   - Reference detected database/ORM
   - Adjust examples to match project patterns
3. Write to `.claude/agents/<agent-name>.md`

**Agents to deploy:**
1. `product-manager.md` - PRD creation/refinement
2. `technical-architect.md` - TRD creation/refinement
3. `spec-planner.md` - Execution planning
4. `frontend-implementer.md` - UI/components
5. `backend-implementer.md` - APIs/services
6. `mobile-implementer.md` - Mobile apps
7. `verify-app.md` - Test execution
8. `code-simplifier.md` - Post-verification refactoring
9. `code-reviewer.md` - Security/quality review
10. `app-debugger.md` - Debug failures
11. `devops-engineer.md` - Infrastructure
12. `cicd-specialist.md` - Pipeline configuration
13. `agent-implementer.md` - AI/agent behavior, prompts, RAG, evals

**Customization Guidelines:**

- Add detected framework to "Framework Detection" section
- Include project-specific testing commands
- Reference actual project structure in examples
- Preserve core responsibilities and boundaries

**CRITICAL - Frontmatter Format Requirements:**

- **Never add a `tools:` line** - agents have all tools enabled by default
- **Never hand-author a `skills:` line.** Skill preloads are generated by
  `scaffold-project.sh` (Step 6), which intersects each agent's candidate pool in
  `packages/core/agents/skill-affinity.json` with this project's
  `.claude/selected-skills.txt`. Writing the field yourself produces a preload naming
  skills the project may not have selected — the exact defect that shipped in 4.0.0.
  Shipped agents in `packages/full/agents-lib/` deliberately carry no `skills:` field.
- **Never edit inside the `<!-- ENSEMBLE:SKILLS:BEGIN -->` / `<!-- ENSEMBLE:SKILLS:END -->`
  markers.** That block is regenerated on every scaffold and rebase; edits are
  overwritten. It exists because teammates spawned via `Agent({subagent_type, name, ...})`
  do not receive frontmatter preloads and need the guidance as body prose.
- Preserve the existing frontmatter structure (name, description, model, color)

</subagent-deployment>

### Step 6: Select and Copy Skills

<skill-selection>

**Agentic Skill Selection**

This is a reasoning task, not a lookup table. You must analyze the detected stack and reason about which skills would genuinely help this specific project.

**Phase 1: Discover Available Skills**

First, explore the skill library to understand what's available:

- Use Glob to list: `@packages/skills/*/SKILL.md`
- Read the "When to Use" section of each skill to understand its purpose

**Phase 2: Reason About Skill Relevance**

For each available skill, consider:

1. **Direct Match**: Does the detected stack explicitly use this technology?
   - Example: Project has `prisma/schema.prisma` → `using-prisma` is directly relevant

2. **Complementary Value**: Would this skill help even if not explicitly used yet?
   - Example: Project uses React but no styling detected → `styling-with-tailwind` might be valuable
   - Example: Project has API but no deployment → `managing-railway` or `managing-vercel` could help

3. **Ecosystem Fit**: Does this skill fit the project's ecosystem?
   - Example: Python/FastAPI project → `pytest` is a natural fit even if not configured yet
   - Example: TypeScript project → `developing-with-typescript` provides foundational patterns

4. **Future Needs**: Based on project structure, what will likely be needed?
   - Example: Project has AI-related code → AI platform skills may be relevant
   - Example: Project has background job patterns → `using-celery` or similar may help

**Phase 3: Categorize by Confidence**

Group your selections:

- **High Confidence (Auto-include)**: Direct dependency/technology match found in codebase
- **Medium Confidence (Include with note)**: Strong ecosystem fit or likely to be needed
- **Low Confidence (Ask user)**: Tangentially related, could be useful but uncertain

**Phase 4: Handle Special Cases**

- **No clear stack detected**: Ask user what technologies they plan to use
- **Greenfield project**: Include foundational skills for stated intended stack
- **Brownfield project**: Focus on skills matching existing patterns
- **Monorepo**: Consider skills for ALL detected technology stacks

**Phase 5: Write Selection and Copy**

1. Write selected skill names to `.claude/selected-skills.txt` (one skill per line):

```
developing-with-python
pytest
using-prisma
managing-railway
```

2. Call the scaffold script to copy the selected skills:

- Copy skills: !`PLUGIN_PATH="${ENSEMBLE_PLUGIN_DIR:-${CLAUDE_PLUGIN_ROOT:-$(cat /tmp/.ensemble-test/plugin-path 2>/dev/null || jq -r '.plugins | to_entries[] | select(.key | contains("ensemble")) | .value[0].installPath' ~/.claude/plugins/installed_plugins.json 2>/dev/null)}}"; "${PLUGIN_PATH}/scripts/scaffold-project.sh" --plugin-dir "$PLUGIN_PATH" --copy-skills .`

**Phase 6: Report to User**

Output your reasoning:

```markdown
## Skills Selected

### High Confidence (Direct Match)
- `developing-with-python` - Python 3.11 detected in pyproject.toml
- `using-prisma` - prisma/schema.prisma found

### Medium Confidence (Ecosystem Fit)
- `pytest` - Python project, standard testing approach

### Considered but Not Included
- `using-celery` - No background job patterns detected
- `managing-railway` - No deployment config found; can add later by copying its folder from the plugin's `skills-lib/` into `.claude/skills/`; the next `/rebase-project` keeps it current
```

</skill-selection>

### Step 7: Verify Commands (Copied in Step 3)

<command-deployment>

**Commands were copied by scaffold script in Step 3. Verify they exist:**

Check that these commands exist in `.claude/commands/`:
- `create-prd.md`
- `audit-prd.md`
- `refine-prd.md`
- `create-trd.md`
- `audit-trd.md`
- `refine-trd.md`
- `augment-trd-figma.md`
- `implement-trd.md`
- `audit-build.md`
- `close-feature.md`
- `verify-build.md`
- `plan.md`
- `amend.md`
- `sweep.md`
- `task.md`
- `fold-prompt.md`
- `update-project.md`
- `cleanup-project.md`

If any are missing, re-run the scaffold (use `--force` to overwrite existing files):
```bash
PLUGIN_PATH="${ENSEMBLE_PLUGIN_DIR:-${CLAUDE_PLUGIN_ROOT:-...}}"; "${PLUGIN_PATH}/scripts/scaffold-project.sh" --plugin-dir "$PLUGIN_PATH" --force .
```

</command-deployment>

### Step 8: Verify Hooks (Copied in Step 3)

<hook-deployment>

**Hooks were copied by scaffold script in Step 3. Verify they exist:**

<!-- ENSEMBLE:HOOKS-TABLE:BEGIN — generated by packages/core/scripts/generate-hooks-artifacts.sh; edits are overwritten -->

Check these hooks in `.claude/hooks/` (12 files, 14 event registrations):
1. **Router Hook** (`UserPromptSubmit`) — `.claude/hooks/router.py` (framework-orientation reminder plus the ENSEMBLE_COMMAND run-state marker the Stop judge reads; opens the run-state record on slash commands, and relays the command-lifecycle start reply (a notice or a block) from command-log.js)
2. **Formatter Hook** (`PostToolUse`) — `.claude/hooks/formatter.sh` (auto-formats files touched by Edit/Write/MultiEdit using project-detected formatters)
3. **Usage-Telemetry Hook** (`PostToolUse`) — `.claude/hooks/usage-telemetry.js` (appends one {ts, session_id, kind, name} line per skill or agent use to `.ensemble/telemetry/usage.jsonl` (Sunstone form); only when `ensemble.sunstoneMetrics` is true, `ENSEMBLE_TELEMETRY=1` or `.ensemble/telemetry/enabled` exists)
4. **Dispatch-Ledger Hook** (`SubagentStart`) — `.claude/hooks/dispatch-ledger.js` (records subagent dispatch to an append-only ledger at `.trd-state/<feature>/dispatch.jsonl` so an orchestrator can enumerate in-flight agents after compaction; also runnable as `--open` to report the still-running set)
5. **Status Hook** (`SubagentStop`) — `.claude/hooks/status.js` (best-effort safety net: advances cycle_position in `implement.json` as subagents complete, so the durable marker keeps moving even if the session dies mid-loop)
6. **Dispatch-Ledger Hook** (`SubagentStop`) — `.claude/hooks/dispatch-ledger.js` (records subagent completion to the dispatch ledger)
7. **Beads-Lifecycle Hook** (`SubagentStop`) — `.claude/hooks/beads-lifecycle.js` (closes a task's bead (`br close`, then `br sync --flush-only`) when its agent returns; does nothing unless `ensemble.beads` is true in `.claude/settings.json`, and needs `br` installed with `cargo install beads_rust --version 0.6.0 --locked`)
8. **Discipline-Stop Hook** (`Stop`) — `.claude/hooks/prompts/discipline-stop.prompt.md` (model-judged, two independent judgments in one Stop-hook prompt (FIX-002, docs/TRD/judge-prompt-generative-rule.md): (a) blocks fire-and-forget async claims made without real async machinery in flight (pairs with `.claude/rules/async-discipline.md`); (b) blocks hedged mid-loop pause offers that violate autonomous-execution discipline (pairs with `.claude/rules/autonomy.md`))
9. **Notify Hook** (`Stop`) — `.claude/hooks/notify.sh` (optional outbound notification (`NOTIFY_ON_STOP`) fired every time a session stops)
10. **Session-Context Hook** (`SessionStart`) — `.claude/hooks/session-context.js` (auto-loads in-flight TRD/PRD state from `.trd-state/current.json` into session context)
11. **Command-Log Hook** (`SessionEnd`) — `.claude/hooks/command-log.js` (closes the open command run in the persistent command log (`.trd-state/_command-log.jsonl`) as cancelled when the session ends, and delivers the Sunstone-form command-lifecycle end handlers when `ensemble.sunstoneMetrics` is true; commits nothing)
12. **Command-Log Hook** (`Stop`) — `.claude/hooks/command-log.js` (delivers a recorded command end (COMPLETE or STUCK) to the Sunstone-form lifecycle end handlers and prints their reply, only when `ensemble.sunstoneMetrics` is true; otherwise it exits at once)
13. **Runtime-Refresh Hook** (`SessionStart`) — `.claude/hooks/runtime-refresh.sh` (refreshes vendored `.claude/` components already present from a newer installed plugin (present-only, monotonic version gate); see `docs/TRD/runtime-refresh.md`)
14. **PreCompact Hook** (`PreCompact`) — `.claude/hooks/precompact.js` (archives a decision-trail checkpoint to `.trd-state/<feature>/session-log.md` before context compaction)

Plus `.claude/hooks/notify-complete.sh` (not event-registered — invoked directly by commands (not by an event) on their COMMAND COMPLETE turn to fire `NOTIFY_ON_COMPLETE` exactly once; see `.claude/contracts/command-completion.md` Path B) and `.claude/hooks/lib/` (shared helpers).

<!-- ENSEMBLE:HOOKS-TABLE:END -->

If any are missing, re-run the scaffold (use `--force` to overwrite existing files):
```bash
PLUGIN_PATH="${ENSEMBLE_PLUGIN_DIR:-${CLAUDE_PLUGIN_ROOT:-...}}"; "${PLUGIN_PATH}/scripts/scaffold-project.sh" --plugin-dir "$PLUGIN_PATH" --force .
```

</hook-deployment>

---

**CHECKPOINT: Steps 1-8 complete. DO NOT STOP HERE. Continue with Steps 9-15.**

---

### Step 9: Deploy Configuration Files

<configuration-deployment>

**Deploy settings.json:**

Step 3's scaffold already created `.claude/settings.json` from this template AND stamped
`ensemble.version` into it (not `refreshed_at`; only `/rebase-project` writes that). **Do NOT copy the template over it
again** — the raw template has no version stamp, so re-copying silently wipes the field that
the rebase engine's version detection and the runtime-refresh gate both read, leaving the
project permanently at "unknown → full sync".

Only act if the file is missing (it should not be):

```bash
[ -f .claude/settings.json ] || cp "${PLUGIN_DIR}/templates/claude-directory/settings.json" .claude/settings.json
```

Verify the stamp survived before continuing:

`python3`, not `jq`: jq is optional, and a check that fails for want of jq would end the run
STUCK on a project that is stamped.

```bash
has_version() { python3 -c 'import json,sys; sys.exit(0 if (json.load(open(".claude/settings.json")).get("ensemble") or {}).get("version") else 1)' 2>/dev/null; }
if ! has_version; then
  "${PLUGIN_DIR}/scripts/scaffold-project.sh" --plugin-dir "$PLUGIN_DIR" --stamp-version .
fi
has_version \
  && echo "settings.json OK — ensemble.version present" \
  || echo "ensemble.version STILL missing"
```

If `ensemble.version` is still missing after the re-run, stop with:

```
═══ COMMAND STUCK: /init-project ═══
Reason: ensemble.version could not be stamped into .claude/settings.json
Next:   check that "${PLUGIN_DIR}/.claude-plugin/plugin.json" is readable and has a version, then re-run /init-project
```

**Initialize current.json:**

Copy `@packages/core/templates/trd-state/current.json.template` to `.trd-state/current.json`

</configuration-deployment>

### Step 10: Install and Configure Formatters

<formatter-installation>

**Install the formatters you configure.** Writing `.prettierrc` and then telling the user to
install prettier themselves leaves the project with config and no tool — and the `formatter.sh`
hook then falls through to `npx`, fetching the package on every edit forever. The user authorized
this by running `/init-project`; do not ask again mid-run (see `.claude/rules/autonomy.md`).

**The line: this command owns the PROJECT, not the machine.**

- **Project-local dev dependencies — INSTALL them automatically.** They live in the project's own
  manifest and lockfile, are scoped to this directory, and are trivially reversible.
- **Global or system-level installs — DO NOT run them.** `brew`, `go install`, `cargo install`,
  `gem install`, and `dotnet tool install -g` mutate the developer's machine outside this project.
  Report the command and continue.

| Detected language | Formatter | Scope | Action |
|---|---|---|---|
| JavaScript/TypeScript | Prettier | project | **Install**: `npm install -D prettier` (or the project's package manager — see below) |
| Python | Ruff | project | **Install**: `uv add --dev ruff` when `uv.lock`/`pyproject.toml` present, else `pip install ruff` |
| PHP | PHP-CS-Fixer | project | **Install**: `composer require --dev friendsofphp/php-cs-fixer` |
| C# | CSharpier | project | **Install**: `dotnet tool install csharpier` (local manifest, not `-g`) |
| Rust | rustfmt | bundled | Ships with Rust — verify only |
| Go | goimports | system | Report `go install golang.org/x/tools/cmd/goimports@latest`; `gofmt` already ships with Go |
| Shell | shfmt | system | Report `brew install shfmt` |
| Ruby | RuboCop | system | Report `gem install rubocop` |
| Swift | swift-format | system | Report `brew install swift-format` |
| Lua | StyLua | system | Report `cargo install stylua` |
| Java | google-java-format | manual | Report — manual download |

**For each detected language:**

1. **Check first.** If the formatter already resolves (`command -v <formatter>`, or
   `node_modules/.bin/<formatter>` for JS/TS), skip the install and say so.
2. **Match the package manager.** For JS/TS use whatever the project already uses — `pnpm add -D`
   if `pnpm-lock.yaml` exists, `yarn add -D` for `yarn.lock`, `npm install -D` for
   `package-lock.json` or no lockfile. Installing with the wrong one creates a second lockfile and
   a mess.
3. **Install project-scoped formatters; report system-scoped ones.** Per the table above.
4. **Never fail initialization over a formatter.** If an install fails — no network, no registry
   access, a permissions problem — report it, note that `formatter.sh` will fall back to `npx`
   where it can, and CONTINUE. A missing formatter is a papercut; a failed init is not.
5. **Write the config file regardless**: `.prettierrc`, `ruff.toml`, and so on. Config is useful
   even when the tool arrives later.
6. **Report what happened** in the Step 14 completion summary: installed, already present, or
   reported-only with the command to run.

</formatter-installation>

### Step 11: Update .gitignore

<gitignore-update>

The scaffold script (Step 3) already wrote the framework's own ignore lines (the files it
writes that differ on every branch: `.trd-state/current.json`, the dispatch logs,
`.trd-state/_command-runs/`) and merge-union lines into `.gitignore` and `.gitattributes`.
This step appends the general additions below.

If the scaffold printed `Untracked <path> (index only)`, the project had been committing that
framework file: the removal is staged, not committed. Report it in STATE and tell the owner to
commit it on the base branch, as `/rebase-project` does after its engine call.

**Append to `.gitignore` if not already present:**

Read content from `@packages/core/templates/gitignore-additions.txt` and append to project's `.gitignore`.

Ensure these patterns are added:
```gitignore
# Ensemble Runtime - Local Settings
.claude/settings.local.json
*.local.*
*.local.json

# Environment files with secrets
.env
.env.local
.env.*.local
```

**Important:** Do NOT add `.claude/` to gitignore - it should be tracked. Do not add `.trd-state/` by hand either: the scaffold writes the framework's own `.trd-state/*` ignore lines (run records live on the records ref, `refs/ensemble/records/<slug>`, not on the branch), and ignoring does not untrack anything already committed.

</gitignore-update>

---

**CHECKPOINT: Steps 9-11 complete. DO NOT STOP HERE. Continue with Steps 12-14.**

---

### Step 12: Update CLAUDE.md

<claude-md-update>

**Agentic CLAUDE.md Customization**

The scaffolding script created CLAUDE.md from a template. You must now UPDATE it with project-specific information by reasoning about what context would be most valuable for future development sessions.

**Phase 1: Gather Context**

Synthesize what you learned during initialization:
- Project name and purpose from README, package.json description, or user input
- The full technology stack you detected in Step 1
- Key architectural patterns you observed
- Notable project conventions or unique aspects

**Phase 2: Replace Placeholders with Reasoned Content**

Read the existing `CLAUDE.md` and replace placeholders:

| Placeholder | How to Fill |
|-------------|-------------|
| `{{PROJECT_NAME}}` | Use actual project name - infer from directory, package.json name, or README title |
| `{{PROJECT_DESCRIPTION}}` | Synthesize a clear 1-2 sentence description that captures what the project does |
| `{{STACK_SUMMARY}}` | Craft a useful summary that highlights the key technologies, not just a list |

**Phase 3: Add Project-Specific Context**

Go beyond simple placeholder replacement. If the template has sections for:
- **Key Documents**: Reference any important docs you discovered (README, architecture docs, etc.)
- **Conventions**: Note any project-specific patterns you observed
- **Entry Points**: Identify main entry points, configuration files, or key directories

**Phase 4: Verify Completeness**

After updating:
1. Read CLAUDE.md and verify no `{{...}}` placeholders remain
2. Ensure the content accurately represents the project
3. Check that the information would be genuinely helpful for future sessions
4. If anything seems incomplete or unclear, enhance it

**Quality Check:**

A good CLAUDE.md should let a future session:
- Understand what the project does
- Know what technologies are used
- Find key files and entry points
- Follow project conventions

</claude-md-update>

### Step 13: Validation

<validation>

**CRITICAL: Verify ALL required files exist before proceeding to Step 14.**

**Required Files Checklist - ALL must exist:**

| File/Directory | Created In Step | Required |
|----------------|-----------------|----------|
| `.claude/agents/` (13 files) | Step 5 | YES |
| `.claude/rules/constitution.md` | Step 4 | YES |
| `.claude/rules/stack.md` | Step 4 | YES |
| `.claude/rules/process.md` | Step 4 | YES |
| `.claude/rules/async-discipline.md` | Step 3 (scaffold, framework rule) | YES |
| `.claude/skills/` (1+ skill folders) | Step 6 | YES |
| `.claude/commands/` (17 files) | Step 7 | YES |
| `.claude/hooks/router.py` | Step 8 | YES |
| `.claude/hooks/formatter.sh` | Step 8 | YES |
| `.claude/hooks/status.js` | Step 8 | YES |
| `.claude/settings.json` | Step 3 (scaffold) | YES |
| `.trd-state/current.json` | Step 3 (scaffold) | YES |
| `CLAUDE.md` | Step 3 (scaffold), Step 12 (update) | YES |

**Validation Procedure:**

1. Check each file in the checklist above
2. For any MISSING file:
   - Report which file is missing
   - Identify which step should have created it
   - **LOOP BACK and execute that step to create the missing file**
   - Repeat validation until ALL files exist
3. Verify JSON files are valid (`.claude/settings.json`, `.trd-state/current.json`)
4. Verify hooks have execute permissions
5. Verify `.gitignore` includes local settings patterns
6. **IMPORTANT: Verify CLAUDE.md has been updated:**
   - Read CLAUDE.md
   - Check that NO `{{...}}` placeholders remain
   - If placeholders exist, go back to Step 12 and update them

**If validation fails:**
- Report specific issues
- Execute missing steps to create missing files
- If CLAUDE.md has placeholders, update them
- Re-run validation
- Do NOT proceed to Step 14 until ALL required files exist

**Only when ALL files exist:** Proceed to Step 14 (Completion Report)

</validation>

---

**FINAL REQUIRED STEP: You MUST complete Step 14 to finish initialization.**

---

### Step 13.5: Optional — tmux mitigations notice

If the user is initializing this project on a machine where they run Claude Code in
tmux (especially with multiple parallel sessions / Agent Teams), surface this one-time
notice at the end of the completion report:

```
Optional — tmux mitigations available

If you run multiple Claude Code sessions inside tmux and have ever seen them hang
mid-work and "wake up" when you focus the pane, the framework ships a one-shot
script that applies tested mitigations live (no session restart):

  bash packages/core/scripts/ensemble-tmux-apply.sh

It backs up your ~/.tmux.conf, appends an idempotent ENSEMBLE config block
(focus-events, large history-limit, mouse, etc.), reloads tmux server config in
place, installs ~/.local/bin/ensemble-claude-tmux-heartbeat.sh, and starts a
heartbeat in a dedicated 'ensemble-heartbeat' tmux window. Reversible anytime.

Full context: docs/operations/tmux-mitigations.md
Known Claude Code bugs being worked around:
  github.com/anthropics/claude-code/issues/57103
  github.com/anthropics/claude-code/issues/34668
```

This is **optional and opt-in** — do not run the script automatically as part of init.
The user explicitly chooses based on whether they use tmux this way.

### Step 14: Completion Report

<completion-report>

**Output comprehensive summary:**

```
Project initialized for AI-augmented development

Vendored Runtime Created:
  .claude/
    agents/       - 13 project-tailored subagents
    rules/        - constitution.md, stack.md, process.md
    skills/       - [N] stack-relevant skills
    commands/     - 17 workflow commands
    hooks/        - 11 hook scripts (12 event registrations)
    settings.json - Permissions and hook configuration

Documentation:
  docs/PRD/     - Product Requirements Documents
  docs/TRD/     - Technical Requirements Documents

State Management:
  .trd-state/   - Implementation tracking
    current.json - Current feature pointer

Tech Stack Detected:
  [summary of detected stack]

Skills Selected:
  [list of skills with confidence levels]

Next Steps:
  1. Review .claude/rules/constitution.md and customize if needed
  2. Review .claude/rules/stack.md for accuracy
  3. Fill .claude/rules/verification.md: run /verification-setup
  4. Create a PRD with /create-prd for new features
  5. Generate TRD with /create-trd from approved PRD
  6. Implement with /implement-trd

Commands Available:
  FULL PIPELINE
  /create-prd      - Generate PRD from story/idea
  /audit-prd       - Verify the PRD against its source
  /refine-prd      - Iterate on an existing PRD
  /create-trd      - Generate TRD from PRD
  /audit-trd       - Verify the TRD against the PRD
  /refine-trd      - Iterate on an existing TRD
  /implement-trd   - Execute staged implementation (review runs inside it)
  /audit-build     - Verify delivered code against TRD and PRD
  /close-feature   - Close a feature on your say-so (a passing /audit-build closes it too)

  SHORTER PATHS
  /plan            - Defect / small change / refactor: sizes the work, writes a TRD to match
  /amend           - ONE change to the feature already in flight, without a new TRD
  /sweep           - A list of small unrelated fixes, in parallel, without a TRD
  /task            - A job whose output is findings or a report, not code; no TRD
  /ship-build      - Ship what a closed feature left on the branch (steps from ship.md)
  /verify-build    - Re-run functional verification alone
  /fold-prompt     - Optimize context for continued work

  MAINTENANCE
  /update-project  - Capture learnings, update governance
  /cleanup-project - Prune CLAUDE.md and artifacts
  /rebase-project  - Refresh the vendored runtime from the plugin
  /augment-trd-figma - Add Figma design context to a TRD
```

</completion-report>

---

## Migration Prompt Flow

<migration-flow>

### When .claude/ directory exists:

**Present user with options:**

```yaml
Prompt: "Existing ensemble installation detected. What would you like to do?"
Options:
  1. "Replace All" - Replace entire vendored runtime with current plugin version
  2. "Preserve Rules" - Replace agents, skills, commands, hooks; keep rules/ untouched
  3. "Preserve Agents" - Replace skills, commands, hooks, rules; keep customized agents
  4. "Cancel" - Abort initialization
```

**On "Replace All":**
1. Create backup at `.claude.backup.<timestamp>/`
2. Remove existing `.claude/` directory (or use `--force` flag with scaffold)
3. Continue with normal initialization

**Important:** If you cannot delete the directory first, use `--force`:
```bash
"${PLUGIN_DIR}/scripts/scaffold-project.sh" --plugin-dir "$PLUGIN_DIR" --force .
```

**On "Preserve Rules":**
1. Backup existing `.claude/rules/` to `.claude.rules.backup.<timestamp>/`
2. Remove all directories except `.claude/rules/`
3. Continue initialization, skip governance file generation (Step 4)
4. Restore rules from backup if initialization fails

**On "Preserve Agents":**
1. Backup existing `.claude/agents/` to `.claude.agents.backup.<timestamp>/`
2. Remove all directories except `.claude/agents/`
3. Continue initialization, skip agent deployment (Step 5)
4. Restore agents from backup if initialization fails

**On "Cancel":**
1. Report: "Initialization cancelled. Existing installation preserved."
2. Exit without changes

</migration-flow>

---

## Error Handling

<error-handling>

| Condition | Action |
|-----------|--------|
| Not a git repository | Warn but continue - state tracking still works |
| No package files found | Prompt for manual tech stack entry |
| Write permission denied | Report and suggest running with appropriate permissions |
| Existing .claude/ directory | Show migration prompt (see Migration Prompt Flow) |
| Formatter not installed | Show install command, continue without formatter |
| Validation fails | Report issues, suggest fixes, do not mark complete |
| Network error during skill copy | Retry 3 times, then continue without that skill |
| Invalid JSON in templates | Report error, abort initialization |

</error-handling>

---

## Notes

- This command is idempotent in "force" mode
- Constitution and stack.md are living documents - encourage regular updates
- Tech stack detection is best-effort; user should verify accuracy
- Quality gates can be adjusted as project matures
- Subagent customization is project-specific - review generated agents

---

*This command implements TRD tasks: TRD-C001 through TRD-C009*


---

## Readout

**Format: the four-section readout in `.claude/rules/command-status.md`** — STATE, DECISIONS,
ISSUES, NEXT, in that order, one screen, written for someone who was not in the session. Any
section may be "none". No section for what was dispatched or which stages ran: that is in the
transcript and does not change what the owner does next.


## Output discipline (see `.claude/rules/command-status.md`)

**End your final turn with the banner — last line of output, nothing after it:**

```
═══ COMMAND COMPLETE: /init-project ═══
<one-line summary of what was produced>
```

On unrecoverable failure, use `═══ COMMAND STUCK: /init-project ═══` followed by `Reason:` and `Next:` lines.

**Programmatic completion notify** — on the same final turn, invoke the user's `NOTIFY_ON_COMPLETE` shell command (if set) for webhook/queue/shell-pipeline integration:

```bash
.claude/hooks/notify-complete.sh "init-project" "complete" "<one-line summary>"
```

For `COMMAND STUCK`, set `NOTIFY_STATUS="stuck"`. The bracket-guard makes this a no-op when not configured.


---

## Autonomous-execution discipline (see `.claude/rules/autonomy.md`)

This command runs **autonomously** from this invocation to the COMMAND COMPLETE banner.
**Do NOT pause mid-flow to ask the user to confirm decisions, review artifacts, verify
checkpoints, or defer to stakeholders.** The user already authorized the run by invoking
the command; do not ask them to authorize it again, in pieces.

`AskUserQuestion` is permitted ONLY in these four cases:

1. **Genuine requirement ambiguity** — the PRD/TRD/stack.md is silent on a decision
   that MUST be made, AND no reasonable default exists from documented constraints.
   *Try a default first; ask only if none fits.*
2. **Missing information that cannot be derived** — a value not in the codebase, env,
   config, or anywhere derivable (a user-specific URL, API key not in env, etc.).
3. **Truly irreversible destructive operations** — `--reset-state` with progress,
   `git push --force`, deleting user-authored files. Routine state mutations do NOT
   qualify.
4. **STUCK conditions** — retry exhaustion after the documented mitigations have run.

Outside these four cases: **decide based on documented constraints, document the
rationale in the artifact, and proceed.** The user iterates via `/refine-prd`,
`/refine-trd`, or `/implement-trd --resume` — not via mid-loop confirmation prompts.

Forbidden patterns:
- "Should I proceed to phase N+1?" → no — emit PHASE banner, proceed.
- "Please review this artifact before I continue." → no — finish the artifact, emit
  COMMAND COMPLETE.
- "Multiple approaches possible; which do you prefer?" → pick the best fit, document
  why, mention alternatives in the artifact if useful.
- "Should I check with product/legal/stakeholders?" → no — decide based on documented
  goals; the user can correct via /refine-*.
- "Checkpoint reached. Continue?" → continue. Always.
- "I'll continue unless you want me to pause." / "Want me to keep going, or pause for a look?" → **HEDGED OFFERS ARE STILL OFFERS.** Just proceed without announcing. If you draft a sentence offering to pause, delete it and continue.
- "Given the previous step went cleanly, do you want me to pause and review?" → self-defeating: you just acknowledged there's nothing to address. PROCEED.

### Autonomy is the default, not a mode

The COMMAND COMPLETE banner is the first and only return of control. A STUCK condition after
retry exhaustion is the one thing that stops a run early. Everything in the table above is
forbidden unconditionally — there is no flag that turns this on, and none that turns it off.