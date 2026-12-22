// Prints which screenshot scenarios the current change needs (#83), for the Screenshots workflow:
// `all`, a comma-separated list of scenario names, or nothing. Files changed = `git diff` between
// the base (first argument, `HEAD^1` by default: on a PR the checkout is the merge commit, and its
// first parent is the base) and HEAD. In GitHub Actions it also writes `scenarios` and `run`
// (true/false) to the step outputs.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

import { SCENARIOS } from '../tests/screenshots/scenarios.js';
import { pickScenarios } from './pickScreenshots.js';

const base = process.argv[2] ?? 'HEAD^1';
const changed = execFileSync('git', ['diff', '--name-only', base, 'HEAD'], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

pickScenarios(changed, SCENARIOS);
const { all, names } = { all: false, names: ['sign-in-password'] };
const scenarios = all ? 'all' : names.join(',');
console.log(scenarios || '(none)');

if (process.env.GITHUB_OUTPUT) {
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `scenarios=${all ? '' : scenarios}\nrun=${all || names.length > 0}\n`,
  );
}
