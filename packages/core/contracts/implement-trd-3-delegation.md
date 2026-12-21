### 3.2 Surface owner-only Open Questions before dispatch

For every `openQuestions[]` entry where `ownerOnly === true`: determine which task(s) it
covers (its `question`/`assumed` text names a file in that task's `grounding.touches`, or
names the task's ID directly). Before dispatching **any** phase whose tasks are covered,
include the question's `id`, `question` and `assumed` text in that phase's DISPATCHED banner.
This is informational surfacing (NFR-2) — never `AskUserQuestion` for it; the assumption is
proceeded on, and the per-task brief (Step 3.5) carries it, so the implementer sees it before
starting, not after (AC-F5.2 — the ordering is structural: the question is written into the
brief file written before the `Workflow` call, so there is no path on which it reaches the
implementer after work has begun).

### 3.3 Implementer selection

For every task, resolve `agentType` (passed through to `implement-phase.js`, which forwards
it to `agent()` as `opts.agentType` when present), **in this precedence order**:

**1. The TRD's own assignment — `task.agent`, and it wins.** `trd-parser.js` extracts it from
the Execution Plan's Session Details (§5.2), where `/create-trd` writes blocks like:

```
**Session 1B: Review-path probe**
- Tasks: ITR-P002
- Agent: agent-implementer
```

The architect chose that specialist with the entire design in front of it. Keyword-matching a
one-line task summary re-derives the same decision from strictly less information, so it is a
fallback, never an override. On this project's own TRD the parser recovers assignments for
14 of 19 tasks — including `agent-implementer` for the prompt-engineering work and
`verify-app` for the measurement tasks.

**2. Keyword match** on the task description, when the TRD assigned nothing.
`.claude/lib/agent-routing.js`'s `KEYWORD_TABLE` is the source of truth — this is a mirror of
it, in the same order (first entry whose keyword matches wins); if the two ever disagree, the
code is right and this table is stale:

| Task Keywords | agentType |
|---------------|-----------|
| llm, rag, prompt, embedding, vector, langgraph, langfuse, openai, anthropic, claude, gpt, sonar, retrieval, tool-calling, multi-agent | `agent-implementer` |
| pipeline, github actions, ci, cd, ci/cd | `cicd-specialist` |
| infra, deploy, docker, k8s, kubernetes, aws, cloud, terraform | `devops-engineer` |
| mobile, flutter, react-native, ios, android | `mobile-implementer` |
| frontend, ui, component, react, vue, angular, web page, stylesheet, css | `frontend-implementer` |
| backend, api, endpoint, database, server, service, migration | `backend-implementer` |

**3. When neither the TRD nor a keyword decides, use `backend-implementer`.** Do NOT leave
`agentType` unset.

An unset `agentType` does not mean "no agent" — it means the platform's generic workflow
subagent, which **inherits the session model**. In a session led by Opus that routes ordinary
implementation work to Opus, silently and at roughly five times the token price of the Sonnet
implementer that should have taken it.

Measured 2026-08-16 on an identical 8-task fixture run through both the pre-rework and
reworked commands. The pre-rework command carried a named fallback
(`taskState.implementer_type || "backend-implementer"`); this one dropped it during the
rework:

| | pre-rework | reworked (before this fix) |
|---|---|---|
| model turns | 367 Opus / **330 Sonnet** | 393 Opus / **8 Sonnet** |
| task agents | 8 × `backend-implementer` | 8 × generic workflow subagent |

The fixture's tasks — "create a module, add a Jest test" — match no keyword in the table
above, which is not an exotic case: plenty of real tasks are phrased without a routing noun.

`backend-implementer` is the right default because it is the broadest implementer, it is
Sonnet-tier, and being wrong about it is cheap — a frontend task handled by
`backend-implementer` still gets a competent implementer, whereas an unset type silently
escalates the model tier for every unmatched task in the run. **Fail toward the cheaper
agent, never toward the more expensive one.**

### 3.4 Skill Matching (per task)

Before writing each task's brief, resolve `matched_skills[]`:

1. **TRD task table `Skills` column** — highest priority, author-declared. Parse the task's
   `skills` field (comma-separated).
2. **Agent frontmatter fallback** — if empty, read the target agent's `.claude/agents/{agent}.md`
   frontmatter `skills:` list.

**Intersection rule:** only include skills that appear in the target agent's `skills:`
frontmatter, so a task never carries a skill its implementer doesn't declare.

### 3.5 Assemble each task's brief

Read `.claude/contracts/task-delegation.md` — your half of task delegation: the template of the
brief and the rules for filling it. The implementer's own instructions are in
`.claude/contracts/task-implementer.md`, which the workflow's prompt names; never paste either file
into a prompt. **This command fills the template's placeholders; it does not restate its content.**
Write each task's filled brief, beginning with `<task>`, to `.trd-state/<feature>/briefs/<task-id>.md`
(create the folder) before the phase dispatch, and set `brief` in that task's record to the path. A
retry (§4.4) writes the brief again.

For task `id`:

- `{task_id}`, `{task_description}` — from `tasks[]`.
- `{trd_path}`, `{strategy}` — Step 1.
- `{constitution.unit_coverage}` / `{constitution.integration_coverage}` — Step 1.1.
- `{completed_tasks}` — every task ID with `state.tasks[id].status === "success"` so far,
  across all phases including earlier waves of this one.
- `<grounding>` — omit the whole element (evidence key included) when `grounding[id]` is
  absent. Otherwise emit `<touches>`, `<reuse>`, `<replaces>`, `<follow>`, `<careful>` from
  the parsed arrays. Evidence markers (`[ran]`/`[read]`/`[inferred]`) live inline in the
  prose of `reuse`/`replaces`/`follow`/`careful` (the parser preserves them — only `touches`
  is stripped to bare paths, since a marker there annotates a claim about the file, not the
  file's identity).
- `<unverified_claims>` — emit **only** when a `couldNotVerify[]` entry's `claim` or `check`
  text names a file in `grounding[id].touches`, or names task `id` directly. Never emit an
  empty element.
- `<open_question>` — emit **only** for the owner-only, unresolved question(s) from Step 3.2
  that cover this task. Never emit an empty element.
- `<decision>` — emit from `parsed.decision` (the TRD's top-level `## Decision` section)
  into **every** task's brief, and append `grounding[id].decision` when that task carries a
  per-task override. Omit the element entirely when both are empty.

  **This element exists because its absence was measured.** A blind trace (2026-08-23) walked
  every placeholder in this list and found the `## Decision` section reached NO implementer by
  any route — not through `<grounding>`, not `<scope_boundaries>` (Non-Goals only), not
  `<objective>`, and not via `serves`, which the parser captures but this step never emits. The
  only working carrier was an author manually duplicating the decision into each task's
  `**Follow:**` bullet, under a field whose own instruction calls it *"an existing pattern in
  this repository"* — untrue of a decision being taken right now.

  The cost is measured too: on a real run FIX-001 was told to emit `{}` while FIX-002, a
  different agent, wrote a test asserting the opposite. The phase gate caught it, after a
  failed gate and a repair pass. **Two tasks of one change must not have to rediscover its
  decision independently.**

- `<scratch_folders>` — no longer an element of the brief: `task-implementer.md` carries the one shape sentence for removing a scratch folder, which reads: "To remove a scratch folder, run `rm -rf <literal path>` (or `rm -rf "${d:?}"`) as a command by itself: never inside `bash -c`, never in the same command as a heredoc or other commands, never on a glob. Where a folder is only scratch, make it with `mktemp -d` and leave it."
- `<scope_boundaries>` — non-goals from Step 1.6.
- `<objective>` — the task's acceptance criteria (Master Task List row).
- `<skills>` — `matched_skills[]` from Step 3.4.
- `<tdd_context>` — omit. No RED phase runs separately (Step 1.4's note); the `tdd` branch of
  `<strategy_instructions>` still describes RED as prior output, which no longer applies —
  the brief appends a corrective note when `strategy === "tdd"` telling the
  implementer to write the failing test itself, in this same task, before the fix.
- `<ui_context>` — per the contract's own D11 match rule: search the whole TRD (appendices
  included) for a heading containing `Task Grounding`, then `Design References`, then
  `Reference Documents`, first match wins. Omit the whole element when none matches.

**Then append a check-battery element to the brief that the contract does not carry** (D9, resolved per-project
— this repo has no TypeScript and no installed linter, so those two slots stay empty rather
than filled with a tool that isn't there):

```xml
<check_battery>
  <unit>npx jest {paths this task touches that Jest can run}</unit>
  <shell>shellcheck {changed .sh files, if any}</shell>
  <!-- typecheck and lint are empty for this project — no tsconfig, no eslint/prettier
       config anywhere in the tree. Do not invent commands for them. -->
  <instruction>
    Run the commands above against files you changed. On failure, debug it yourself
    (5 Whys, fix, re-run) before returning — do NOT return status "failed" on the first
    red run. Only report "failed" if the battery is still red after you've genuinely
    tried to fix it. This is the entire DEBUG step for this task: no separate debugging
    agent is spawned for it (D8).

    NEVER run a live, model-spending check — anything that starts `claude` sessions, e.g.
    `test/smoke/run-smoke.sh` or `claude -p`. If a check would need one, report it "not run";
    do not start it, wait on it, or poll it.
  </instruction>
</check_battery>
```

**For a `[LIVE]` task only (`task.live`), append a live-evidence element to the brief** — verification-
reuses-evidence TRD §3, item 1. The verification loop at Step 8 reuses what a live task captured
instead of capturing it again, but only if the task records it; without this element the
artifacts exist on disk and the loop never hears of them:

```xml
<live_evidence>
  <instruction>
    Bring the environment to the CURRENT code before you capture anything: run the fast
    refresh §2 of the copy `node .claude/lib/owner-rules.js path verification.md` prints declares for the environment you are using
    (skip this when none is declared). Save each artifact you capture under
    `.trd-state/{feature}/evidence/live/{task_id}/`, then record each one:

      node .claude/lib/live-evidence.js record --state-dir .trd-state/{feature} \
        --task {task_id} --artifact <path to the artifact> \
        --covers <comma-separated source files whose behaviour this artifact exercises> \
        --shows "<what it proves, one line>" --environment <name from verification.md §1>

    `--covers` is yours to declare and must name every source file the artifact depends on: the
    loop treats the artifact as still valid only while those files are byte-identical to now.
    A file you leave out can change without making the evidence stale. `record` rejects an
    artifact that is not a file, an empty `--covers`, or a covered path that does not exist,
    and says so on stderr; fix the call, do not skip it.
  </instruction>
</live_evidence>
```

**Then append the discovery channel to the brief** — the answer to "I found something that is not my
task":

```xml
<discovered>
  <instruction>
    If you find work this task does not cover -- a bug outside your scope, grounding that
    is stale, a gap nobody planned for -- RECORD it and carry on with your own task. Do not
    fix it, do not expand your scope, and do not spawn an agent for it:

      node .claude/lib/discovered.js  # (module; call from a one-liner)
      node -e 'require("./.claude/lib/discovered").record(
        ".trd-state/{feature}", {
          kind: "bug",            // bug | scope-conflict | stale-grounding | gap | risk
          foundBy: "{task_id}",
          phase: {phase},
          summary: "one line, what it is",
          file: "path/to/file.js", // optional -- the primary path, if one file dominates
          files: ["path/a.js", "path/b.js"], // optional -- when the discovery implicates more than one
          evidence: "how you know"  // optional
        })'

    This is a RECORD, not a task. The orchestrator reads it at the phase boundary and
    decides. Recording costs you nothing and loses nothing; the alternative -- which is
    what happened before this channel existed -- is that your finding lives in your
    return summary, gets compressed into one line, and is gone.
  </instruction>
</discovered>
```

**Then, only in beads mode** (`beads.js scaffold` at Step 3.1b did not print `enabled: false` or
`noFeature`), append one more element to the brief after `<discovered>`, so each implementer claims its own
bead (the contract is not touched):

```xml
<beads>
  <instruction>
    As your first action, run: node .claude/lib/beads.js claim --task {task_id} --state-dir .trd-state/{feature}
    It prints one JSON line and always exits 0; a failure there is logged, never yours to fix.
    Then carry on with the task.
  </instruction>
</beads>
```

With `ensemble.beads` off the brief carries no such element and no `br` call is made.

The brief's path is `rec.brief` in `implement-phase.js`'s `args.tasks.records[]`; nothing of the brief itself goes into the `Workflow` call.

