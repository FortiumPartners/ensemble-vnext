const {load,save,markDispatched}=require(require('path').resolve('.claude/lib/implement-state'));
const p='.trd-state/fix-review-judges-tests/implement.json'; const s=load(p); const mode=process.argv[2];
s.strategy='bug-fix';
if(mode==='pre'){ s.run_started_at=new Date().toISOString();
 s.functional_verification={...s.functional_verification, source_kind:'reproduction', prd_resolved:true, prd_path:'docs/TRD/fix-review-judges-tests.md § Reproduction', derive_dispatched:true,
  target:{environment:null,source:'none'},
  environments:{local:{status:'usable',reason:'working tree; jest installed'},fixtures:{status:'usable',reason:'claude CLI headless and scaffold script present'},'claude-artifacts':{status:'usable',reason:'artifact tools present'},'github-live-test':{status:'usable',reason:'gh login present'},production:{status:'unusable',reason:'declared must not be touched'}}};
 markDispatched(s,['FIX-001','FIX-002']); }
save(p,s);
