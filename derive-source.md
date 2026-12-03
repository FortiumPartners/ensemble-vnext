## Reproduction

### Steps
`node -e 'const c=require("./test/fixtures/sunstone/reference/evals/lib/coverage.js");console.log(c.computeCoverage({repoRoot:process.cwd(),skillsDir:process.cwd()+"/evals/skills",exemptionsFile:process.cwd()+"/evals/exemptions.json"}).counts)'`
(the vendored file is byte-identical to Sunstone's at c9a147fe) [ran: diff]

### Actual
`{ evaluated: 0, exempt: 0, missing: 0, total: 0 }` [ran]

### Expected
The counts of `node test/evals/framework/sunstone-evals.js coverage --json`: 0 evaluated, 0 exempt, 16 missing, 16 total today. [ran]

Root cause [ran]: `listShippedSkills` looks for `packages/<package>/skills/<skill>/SKILL.md`; ours are one level higher. `evaluated` also needs a valid `evals/skills/<skill>/eval.json` beside a real `fixture/` directory, and we write none.
