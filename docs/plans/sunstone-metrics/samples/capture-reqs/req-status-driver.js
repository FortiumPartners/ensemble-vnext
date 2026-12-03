// Reproduces trd-cli.js runReqStatus (lib/trd-cli.js:1400-1420) + main()'s JSON.stringify(result)+'\n' (lib/trd-cli.js:1608-1614)
// using Sunstone's pure libs only: trd-cli.js itself needs js-yaml (not installed; no npm install done).
const fs = require('fs'); const path = require('path');
const L = '/private/tmp/claude-501/-Users-james-dev-fortium-ensemble-vnext/4b3e761d-350e-4fe8-a284-b3531d78f123/scratchpad/sunstone/packages/development/lib';
const { parseTRD } = require(L + '/trd-parser');
const { extractPrdContext } = require(L + '/prd-parser');
const { requirementStatus, evidenceFromComments } = require(L + '/trd-checks');
const [trdPath, prdPath, issuesJson] = process.argv.slice(2);
const slug = path.basename(trdPath).replace(/\.md$/, '');
const parsed = parseTRD(fs.readFileSync(trdPath, 'utf8'));
const prdContext = prdPath ? extractPrdContext(fs.readFileSync(prdPath, 'utf8')) : { requirements: {}, acs: {} };
let beadStatusByTask = {};
if (issuesJson) { const d = JSON.parse(fs.readFileSync(issuesJson,'utf8')); const re = new RegExp('\\[trd:' + slug + ':task:([^\\]]+)\\]'); for (const i of d) { const m = String(i.title).match(re); if (m) beadStatusByTask[m[1]] = String(i.status||'open'); } }
const result = Object.assign({ ok: true, slug, beadsConsulted: Boolean(issuesJson) }, requirementStatus(parsed, { prdContext, beadStatusByTask, verifiedReqs: null, evidence: null }));
process.stdout.write(JSON.stringify(result) + '\n');
