// Capture driver: runs Sunstone's own evals/run.js main() unmodified, with a stub `claude`, all output under this directory.
const path = require('path');
const here = __dirname;
const SUN = path.join(here, '..', 'sunstone');
Object.assign(process.env, {
  CI: 'false', GITHUB_ACTIONS: 'false', PATH: `${path.join(here, 'bin')}:${process.env.PATH}`,
  EVALS_RESULTS_DIR: path.join(here, 'out', 'results'), EVALS_BASELINES_DIR: path.join(here, 'out', 'baselines'),
  EVALS_CACHE_DIR: path.join(here, 'out', 'cache'), EVALS_SCENARIOS_DIR: path.join(here, 'scenarios'), EVALS_SKILLS_DIR: path.join(here, 'skills'),
});
// The only patch: resolveWorkdir refuses any /tmp path, and the scratchpad is under /private/tmp.
const sandbox = require(path.join(SUN, 'evals/lib/sandbox.js'));
sandbox.resolveWorkdir = () => path.join(here, 'out', 'work');
const { main } = require(path.join(SUN, 'evals/run.js'));
main(process.argv.slice(2)).then((c) => { console.log('EXIT', c); process.exitCode = c; });
