const d=require(process.cwd()+"/.claude/lib/discovered");const fs=require("fs");const dir=".trd-state/plan-runs-refine-trd";
const rows=fs.readFileSync(dir+"/discovered.jsonl","utf8").trim().split("\n").map(JSON.parse);
for(const r of rows){ let n=null;
 if(r.kind==="gap"&&r.foundBy==="audit-build") n="fixed by AMEND-001..005 (stop rule reads the open-question count; checker and live runs updated)";
 if(r.summary&&r.summary.startsWith("A /plan run that ends STUCK after refine")) n="wording fixed in plan-refine.md; not run live";
 if(n) d.resolve(dir,{ts:r.ts,summary:r.summary},n); }
d.record(dir,{kind:"gap",summary:"[review-pending] /code-review on 0bd5517f89c1d3d2f4174cd25358ac1577357dea base 9c7edfce77c2aac2aa8038d636f08605b07fec64",foundBy:"code-review"});
