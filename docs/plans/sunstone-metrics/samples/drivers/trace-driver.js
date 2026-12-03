// Drives Sunstone's run-trace.js the same way toolchain-cli's `trace` verbs do (one tracer per call,
// string attrs from --attr k=v), because toolchain-cli itself needs js-yaml + ajv (npm install).
const rt = require(process.argv[2]);
const root = process.argv[3];
const R = 'run-sample-1';
const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const start = (name, o = {}) => rt.createTracer({ runId: R, projectRoot: root, onUnavailable: (r) => console.error('trace: unavailable (' + r + ')') }).startSpan(name, o);
const end = (id, o = {}) => rt.createTracer({ runId: R, projectRoot: root, onUnavailable: (r) => console.error('trace: unavailable (' + r + ')') }).endSpan(id, o);
const p = start('preflight'); sleep(200); end(p);
const rd = start('round', { attrs: { round: '1' } });
const rm = start('remediation', { parentId: rd });
const sa = start('subagent', { kind: 'agent', parentId: rm, attrs: { finding_id: 'F1', agent: 'backend-developer' } });
const hw = start('human-wait.merge-confirm', { kind: 'human-wait' });
sleep(300);
end(sa, { status: 'ok', attrs: { outcome: 'fixed' } }); end(hw); end(rm); end(rd, { attrs: { findings_open: '0' } });
sleep(100);
start('merge', { kind: 'io' }); // left unfinished
end('deadbeef0000'); // unknown span -> unavailable notice, no write
const file = rt.tracePath(root, R);
const read = rt.readTrace(file);
const summary = rt.summarize(read, { path: file });
summary.warnings = read.warnings;
console.log('---BRIEF'); console.log(JSON.stringify(rt.briefSummary(summary, { path: file })));
console.log('---JSON'); console.log(JSON.stringify(summary));
console.log('---TEXT'); console.log(rt.formatSummary(summary));
