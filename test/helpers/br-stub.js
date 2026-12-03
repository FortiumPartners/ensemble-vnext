/**
 * A stub executable named `br`, shared by the beads tests. It records each argv as a line of
 * `argv.jsonl` in $BR_STUB_DIR and answers from a small store kept in `store.json` (each call is
 * a new process). It models what the TRD says `br` 0.6.0 does (D8): `list --all --limit 0 --json`
 * prints an array of `{id, title, status, labels}`, `create ... --json` prints `{id, ...}`,
 * `dep add <blocked> <blocker>` refuses a repeat, and `close` refuses a bead whose blocker is
 * still open. Whether the real list output carries `labels` and `status` is an assumption nobody
 * has run against a real `br`.
 */
'use strict';

const STUB = `#!/usr/bin/env node
const fs = require('fs');
const path = require('path');
const dir = process.env.BR_STUB_DIR;
const argv = process.argv.slice(2);
fs.appendFileSync(path.join(dir, 'argv.jsonl'), JSON.stringify(argv) + '\\n');
const storeFile = path.join(dir, 'store.json');
const store = fs.existsSync(storeFile) ? JSON.parse(fs.readFileSync(storeFile, 'utf8')) : { next: 1, beads: [], edges: [], comments: [] };
const save = () => fs.writeFileSync(storeFile, JSON.stringify(store));
const out = (v) => { process.stdout.write(JSON.stringify(v) + '\\n'); process.exit(0); };
const fail = (m) => { process.stderr.write(m + '\\n'); process.exit(1); };
const flag = (n) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const find = (id) => store.beads.find((b) => b.id === id);
const [cmd, sub] = argv;
if (cmd === '--version') { process.stdout.write('br ' + (process.env.BR_STUB_VERSION || '0.6.0') + '\\n'); process.exit(0); }
if (cmd === 'init') { fs.mkdirSync(path.join(process.cwd(), '.beads'), { recursive: true }); out({ ok: true }); }
if (cmd === 'list') out(store.beads);
if (cmd === 'create') {
  const title = flag('--title');
  if (process.env.BR_STUB_FAIL_CREATE && title.includes(process.env.BR_STUB_FAIL_CREATE)) fail('simulated create failure');
  const bead = { id: 'bd-' + store.next++, title, type: flag('--type'), status: 'open', labels: [] };
  store.beads.push(bead); save(); out(bead);
}
if (cmd === 'dep' && sub === 'add') {
  const [blocked, blocker] = [argv[2], argv[3]];
  if (store.edges.some((e) => e[0] === blocked && e[1] === blocker)) fail('dependency already exists');
  store.edges.push([blocked, blocker]); save(); out({ ok: true });
}
if (cmd === 'label' && sub === 'add') { find(argv[2]).labels.push(flag('-l')); save(); out({ ok: true }); }
if (cmd === 'comments' && sub === 'add') { store.comments.push([argv[2], argv[3]]); save(); out({ ok: true }); }
if (cmd === 'close') {
  const open = store.edges.filter((e) => e[0] === argv[1]).map((e) => find(e[1])).filter((b) => b && b.status !== 'closed');
  if (open.length) fail('cannot close ' + argv[1] + ': blocked by ' + open.map((b) => b.id).join(','));
  find(argv[1]).status = 'closed'; save(); out({ ok: true });
}
if (cmd === 'update') { find(argv[1]).status = flag('--status'); save(); out({ ok: true }); }
if (cmd === 'sync') out({ ok: true });
fail('stub: unhandled ' + argv.join(' '));
`;

module.exports = { STUB };
