
const { load, recordResult, checkpoint, save } = require(process.cwd()+"/.claude/lib/implement-state");
const p=".trd-state/fix-always-loaded-context/implement.json";
const root=process.cwd();
const rows=require("fs").readFileSync(process.argv[2],"utf8").split("\n").filter(Boolean).map(JSON.parse).filter(x=>x.type==="result").map(x=>x.result).filter(r=>r.filesChanged);
const s=load(p);
const ids=["ALC-P004","ALC-T001"];
rows.forEach((r,i)=>{ const id = r.filesChanged.some(f=>f.includes("runtime-integrity")) ? "ALC-T001":"ALC-P004";
  recordResult(s,id,{status:r.status,filesChanged:r.filesChanged.map(f=>f.replace(root+"/","").replace("/private"+root+"/",""))},{projectRoot:root});
  if(s.tasks[id].status==="success") s.tasks[id].cycle_position="complete";
  console.log(id,s.tasks[id].status,s.tasks[id].current_problem);
});
save(p,s);
