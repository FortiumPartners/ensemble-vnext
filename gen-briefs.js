
const { parseTrd } = require("./.claude/lib/trd-parser");
const { resolveAgentType } = require("./.claude/lib/agent-routing");
const S = require("./.claude/lib/implement-state");
const fs = require("fs");
const D=".trd-state/fix-publish-opt-in", T="docs/TRD/fix-publish-opt-in.md";
const p = parseTrd(fs.readFileSync(T,"utf8"), {path:T});
fs.mkdirSync(D+"/briefs",{recursive:true});
const out={};
const nonGoals = fs.readFileSync(T,"utf8").split("## Non-Goals")[1].split("\n## ")[0].trim();
const done=[];
for (const t of p.tasks) {
  const g = p.grounding[t.id]; const agent = resolveAgentType(t);
  const j = (x)=>[].concat(x||[]).join("\n");
  const b = `<task>
  <id>${t.id}</id>
  <description>${t.description}</description>
</task>

<context>
  <trd_file>${T}</trd_file>
  <strategy>tdd</strategy>
  <quality_gates><unit_coverage>60%</unit_coverage><integration_coverage>50%</integration_coverage></quality_gates>
  <completed_tasks>${done.join(", ")||"none"}</completed_tasks>
</context>

<grounding>
  <touches>${j(g.touches)}</touches>
  <reuse>${j(g.reuse)}</reuse>
  <replaces>${j(g.replaces)}</replaces>
  <follow>${j(g.follow)}</follow>
  <decision>${p.decision}</decision>
  <careful>${j(g.careful)}</careful>
</grounding>

<scope_boundaries><non_goals>
${nonGoals}
</non_goals></scope_boundaries>

<objective>
${j(t.acceptanceCriteria)}
Vendored .claude/ copies of any packages/core file you edit must be byte-identical (copy them).
</objective>

<skills><matched>${agent==="agent-implementer"?"none":"jest"}</matched></skills>

<strategy_instructions>
Strategy is: tdd - write the failing test and the minimal fix within this task (you write the failing test yourself, before the fix); do not add beyond what the test requires, and do not refactor.
</strategy_instructions>

<deliverables>
1. Implementation complete per objective
2. Every file changed, with paths
3. Tests written
4. Brief outcome summary
5. Anything deleted under <replaces>, named explicitly, or that it was empty
6. Any [inferred] grounding you checked
7. Scope compliance confirmation
8. Skills used and rules applied
</deliverables>

<check_battery>
  <unit>npx jest {paths this task touches that Jest can run}</unit>
  <shell>bats {the .test.sh files you touched}; shellcheck {changed .sh files, if any}</shell>
  <instruction>Run the commands above against files you changed. On failure, debug it yourself (5 Whys, fix, re-run) before returning; report "failed" only if still red after a genuine attempt. This is the entire DEBUG step. NEVER run a live, model-spending check (anything that starts claude sessions, e.g. test/smoke/run-smoke.sh or claude -p): report it "not run".</instruction>
</check_battery>

<discovered>
  <instruction>Work this task does not cover (a bug outside scope, stale grounding, a gap): RECORD it and carry on; do not fix it or spawn an agent:
node -e 'require("./.claude/lib/discovered").record(".trd-state/fix-publish-opt-in",{kind:"bug",foundBy:"${t.id}",phase:1,summary:"one line",file:"path",evidence:"how you know"})'</instruction>
</discovered>
`;
  fs.writeFileSync(D+"/briefs/"+t.id+".md", b);
  out[t.id]={agentType:agent, brief:D+"/briefs/"+t.id+".md", desc:t.description, files:g.touches};
  done.push(t.id);
}
// source for the deriver: the Intended Change section only
const sec = fs.readFileSync(T,"utf8").split("## Intended Change")[1].split("\n## ")[0];
fs.writeFileSync(D+"/derive-source.md", "## Intended Change"+sec);
const st = S.load(D+"/implement.json");
const now = new Date().toISOString();
st.run_started_at = now; st.strategy="tdd";
st.functional_verification = { ...st.functional_verification, prd_resolved:true, source_kind:"intended-change", prd_path:T+" §Intended Change", derive_dispatched:true,
  target:{environment:"local",source:"trd"},
  environments:{ local:{status:"usable",reason:"working tree; jest, bats, pytest installed"}, fixtures:{status:"usable",reason:"claude CLI logged in"}, "claude-artifacts":{status:"usable",reason:"Artifact tool available"}, "github-live-test":{status:"usable",reason:"gh login present"}, production:{status:"unusable",reason:"must not be touched"} } };
S.markDispatched(st, ["FIX-001","FIX-002","FIX-003"]);
S.save(D+"/implement.json", st);
console.log(JSON.stringify(out));
