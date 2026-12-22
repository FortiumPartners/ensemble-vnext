## After the workflow returns: rounds, the fix run, the close

`audit-rounds.js` (`.claude/lib/audit-rounds.js`) owns whether this run chains a fix, re-audits,
or closes. The decision is its `decide`, never your reading of the findings. Skip every step in
this section except the report and the readout when the run is `--report-only`: nothing is
recorded, handed off or closed.

**0. A stale wake-up does nothing.** The workflow and its background agents re-invoke the
session on completion, so this command schedules no fallback for them; any `ScheduleWakeup` it
does schedule (an external wait only) carries the workflow run id in its prompt. This check is the
backstop for such a wake-up scheduled anyway whose round was already recorded. On ANY re-entry (a wake, a resume), first run
`node .claude/lib/audit-rounds.js stale-wake '{"stateDir":".trd-state/<feature>","runId":"<run id>"}'`.
It matches on the run id alone, never the commit: a new audit at an unchanged commit is not stale.
When it prints `{"stale":true}`, print one line (this audit run already recorded its round) and stop:
no workflow, no report, no banner.
A completion notification from this run's own chained work — the fix run's workflows and agents,
or its end-of-run review — is not a wake-up: it continues this run where it was waiting, and this
check does not apply to it.

**1. Count.** Tally the whole `handoff` in one call:
`node .claude/lib/audit-rounds.js tally '{"handoff":<the workflow's handoff array>,"deferred":[<the deferred ids>],"index":<the workflow's returned index>,"coverage":<the coverage figure, below>}'` returns
`{ defects, testGaps, uncovered, notes, deferred }`. **Coverage figure.** An item with `kind: "coverage-objective"` (a target such as "unit coverage >= 80%", which no task covers) is met when the phase gate's measured coverage reaches its `target`, otherwise it counts as a test gap. Pass `"coverage"` as the latest unit and integration coverage percent the phase gate reported in this feature's run (the "unit/integration coverage %" in its output, read from the run's gate result or `implement.json`): `{"unit":<n>,"integration":<n>}`, or `{"measured":<n>}` for one figure; an item with `scope` "unit" or "integration" is judged against that kind, any other against `measured`. **No recorded figure means omit `coverage`**: each coverage objective then counts as a test gap, never as met and never as uncovered. `decide` takes the counts `tally` returned, so it needs no `coverage`.

An item with `covered: false` counts only as
uncovered, never as a defect or test gap. A citation fix is a `note`; a gap only a deferred task
covers is `deferred`. Neither counts toward a defect or test gap. (`classify '{"action":"<action>","check":"<check>","id":"<id>","deferred":[<the deferred ids>],"index":<the workflow's returned index>}'` gives one
item's class — `defect`, `test-gap`, `note`, `deferred` or `other` — for step 3.)

**2. Record and decide.** Record the round (skipped on `--report-only`):
`node .claude/lib/audit-rounds.js record '{"stateDir":".trd-state/<feature>","round":{"round":<n>,"runId":"<run id>","auditedCommit":"<the report header's commit>","trdHash":"<the trdHash above>","verdict":"<verdict>","defects":<n>,"testGaps":<n>,"uncovered":<n>,"notes":<n>,"deferred":<n>,"ts":"<ISO time>"}}'`,
then write the workflow's returned `index` to `.trd-state/<feature>/audit-index.json`
(overwritten each round). Then run `node .claude/lib/audit-rounds.js decide '{"stateDir":".trd-state/<feature>","verdict":"<verdict>","defects":<n>,"testGaps":<n>,"uncovered":<n>,"reportOnly":false,"deferred":[<the deferred ids>],"index":<the workflow's returned index>}'`;
it returns `{ chain, reaudit, close, capReached, caveats }`. `round` is the number of rounds `readRounds` returns
since the last close, counting this one (it folds the lines of one run id into one round, so a deferred-close line adds none). The cap is two re-audits after defects, so at most three
audits (a first audit and two re-audits).

**3. Chain the fix.** When `chain` is true, record each COVERED handoff item whose class is
`defect` or `test-gap` as a discovery, classifying each item with `classify` (passing the deferred
ids and the `index`) so a deferred task never reaches the fix run. A `note` (a fixed citation), a
`deferred` item or an `other` item (a question for the owner) is reported, never turned into a
build task:
`require("./.claude/lib/discovered").record(".trd-state/<feature>", { kind: "gap", foundBy: "audit-build", blocksFeature: true, phase: 1, summary: "[<class>] <item summary>", evidence: "<item evidence>" })`,
then run `Skill({ skill: "implement-trd", args: "<trd-path> --reconcile --chained [--publish]" })` (add `--publish` only when this run carried it). The fix
run ends with a `[STATUS: /implement-trd] RETURN →` line; anything it reports as not built is a
caveat. **Uncovered items (`covered: false`) are never recorded for the fix run or chained.**
They are reported for design, and the feature stays open.

