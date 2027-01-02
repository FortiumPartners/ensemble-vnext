## Intended Change

Today `publishDecision` answers `publish: on` for `trd`, `report`, `design` and `design-system` when the
setting is absent, `true` or `{}` [ran 2027-01-01]. After the change it answers off for every kind in those
cases. This command exits 1 today and exits 0 after, against `./packages/core/lib/artifacts.js` and
`./.claude/lib/artifacts.js`:

```bash
node -e 'const a=require("./packages/core/lib/artifacts.js");const K=["trd","report","design","design-system","prd"];const p=(k,settings,requested)=>a.publishDecision(k,{settings,requested}).publish;const ok=K.every(k=>!p(k)&&!p(k,true)&&!p(k,{})&&p(k,true,true)&&p(k,{[k]:true})&&!p(k,false,true))&&!p("trd",{prd:true});process.exit(ok?0:1)'
```

A freshly scaffolded project, and one refreshed from a settings file holding `true`, both answer
`publish: off` for `trd` and `design`; a project holding `{"trd": true}` or `false` keeps its value.
Prose tests assert that a design command with its kind off ends COMPLETE with an empty url recorded, and
that kind on with no Artifact tool ends STUCK. Jest, pytest and the BATS suites pass.
