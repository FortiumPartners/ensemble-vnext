const d=require(process.cwd()+"/.claude/lib/discovered");const dir=".trd-state/plan-runs-refine-trd";
for(const r of require("fs").readFileSync(dir+"/discovered.jsonl","utf8").trim().split("\n").map(JSON.parse)){
 if(r.kind==="gap"&&r.foundBy==="audit-build"&&/^\[test-gap\]/.test(r.summary||"")) d.resolve(dir,{ts:r.ts,summary:r.summary},"run by AMEND-006; the STUCK-readout id wording stayed unexercised and is reported");
 if((r.summary||"").startsWith("smoke_plant_route_fixture")) d.resolve(dir,{ts:r.ts,summary:r.summary},"guard added");}
d.record(dir,{kind:"gap",summary:"[review-pending] /code-review on c645d0a731ff733cf244c8838bd480f810a12171 base 2613adf06687299255e0bf8e2c34d88db2414a18",foundBy:"code-review"});
const s=require(process.cwd()+"/.claude/lib/implement-state");const p=dir+"/implement.json";const st=s.load(p);
s.checkpoint(st,3,{commit:"c645d0a731ff733cf244c8838bd480f810a12171",coverage:{unit:null,integration:null,reason:"docs and one shell guard"}});s.save(p,st);