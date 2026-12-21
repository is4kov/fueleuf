/**
 * Which screenshot scenarios a change needs (#83), from the files it changes.
 * - A changed file of a feature (`src/features/...`) takes the scenarios that cover it.
 * - Any other app file (shared components and logic, layout, styles, translations), a feature file
 *   no scenario covers, and a change to the screenshot setup itself take every scenario: shared
 *   code shows on many screens.
 * - Tests, docs, database migrations and the rest take none.
 */

/** Files that change how every screen looks or how every picture is taken. */
const TAKES_ALL = [
  /^src\/locales\//,
  /^public\//,
  /^index\.html$/,
  /^vite\.config\.js$/,
  /^playwright\.config\.js$/,
  /^package(-lock)?\.json$/,
  /^tests\/screenshots\//,
  /^scripts\/pick/,
  // The comment the run writes (pictures, accessibility): only a run shows it works.
  /^scripts\/(screenshot|a11y|aria)/,
];

/** Where page code lives; scenarios map only these files to screens. */
const FEATURES = 'src/features/';

/** App files that never change a screen: unit tests and test helpers. */
const NOT_A_SCREEN = [/\.test\.jsx?$/, /^src\/test\//];

/**
 * @param {string[]} changedFiles - paths from the repository root, `/`-separated
 * @param {Array<{ name: string, covers: string[] }>} scenarios - all scenarios
 * @returns {{ all: boolean, names: string[] }} every scenario, or the names of those needed
 *   (none when nothing on screen can have changed)
 */
export function pickScenarios(changedFiles, scenarios) {
  const names = new Set();
  for (const file of changedFiles) {
    if (TAKES_ALL.some((pattern) => pattern.test(file))) return { all: true, names: [] };
    if (!file.startsWith('src/') || NOT_A_SCREEN.some((pattern) => pattern.test(file))) continue;
    if (!file.startsWith(FEATURES)) return { all: true, names: [] };
    const covering = scenarios.filter(({ covers }) =>
      covers.some((prefix) => file.startsWith(prefix)),
    );
    if (covering.length === 0) return { all: true, names: [] };
    covering.forEach(({ name }) => names.add(name));
  }
  return { all: false, names: [...names] };
}
