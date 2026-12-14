const S=require(require('path').resolve('.claude/lib/implement-state'));
const p='.trd-state/fix-review-judges-tests/implement.json'; const s=S.load(p); const res=JSON.parse(require('fs').readFileSync(0,'utf8'));
for (const t of res) { S.recordResult(s,t.id,{status:t.status,filesChanged:t.filesChanged},{projectRoot:process.cwd()}); if (s.tasks[t.id].status==='success') s.tasks[t.id].cycle_position='complete'; }
S.save(p,s); console.log(JSON.stringify(Object.fromEntries(Object.entries(s.tasks).map(([k,v])=>[k,[v.status,v.current_problem]]))));
