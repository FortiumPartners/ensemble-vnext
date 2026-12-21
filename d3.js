
const is=require(process.cwd()+"/.claude/lib/implement-state");
const p=".trd-state/fix-always-loaded-context/implement.json"; const s=is.load(p);
is.markDispatched(s,["ALC-T002","ALC-T003"]); is.save(p,s);