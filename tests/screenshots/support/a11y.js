import { mkdir, writeFile } from 'node:fs/promises';

import AxeBuilder from '@axe-core/playwright';

import { A11Y_DIR } from './constants.js';

/**
 * Accessibility checks of each screenshot scenario (#88), run on the real phone browsers after the
 * picture is taken. A problem either blocks the PR (`blocking: true`, the scenario fails) or is
 * only listed as a warning. Every check writes its results to `screenshots/a11y/` for the PR
 * comment (scripts/screenshotComment.js), whether the scenario passes or not.
 */

/**
 * axe rule sets: WCAG 2.0 and 2.1, levels A and AA (colour contrast included: a real browser can
 * measure it), and `wcag22aa`, which holds the target size rule (targets of at least 24 x 24 px).
 */
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** axe impacts that block the PR; `moderate` and `minor` are only listed. */
export const BLOCKING_IMPACTS = new Set(['serious', 'critical']);

/** Most elements listed for one axe rule on one screen; the rest are counted. */
const MAX_NODES = 10;

/**
 * A problem found on a screen.
 * @typedef {object} A11yFinding
 * @property {'axe' | 'target' | 'keyboard'} kind - which check found it
 * @property {string} id - the rule, e.g. `color-contrast` or `focus-not-visible`
 * @property {string} [impact] - axe impact
 * @property {boolean} blocking - true when it fails the scenario
 * @property {string} help - what the rule asks for (English, from the tool, not UI text)
 * @property {string} [helpUrl] - where the rule is explained
 * @property {string} target - the element, as a CSS selector
 * @property {string} [detail] - what exactly is wrong
 */

/**
 * Runs axe on the whole page.
 * @param {import('@playwright/test').Page} page - the page, in the scenario's state
 * @returns {Promise<A11yFinding[]>} one finding per element that breaks a rule
 */
export async function axeFindings(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  return violations.flatMap(({ id, impact, help, helpUrl, nodes }) => {
    const blocking = BLOCKING_IMPACTS.has(impact);
    const listed = nodes.slice(0, MAX_NODES).map((node) => ({
      kind: 'axe',
      id,
      impact,
      blocking,
      help,
      helpUrl,
      target: node.target.join(' '),
      detail: firstLine(node.failureSummary),
    }));
    const more = nodes.length - listed.length;
    return more > 0
      ? [
          ...listed,
          { kind: 'axe', id, impact, blocking, help, helpUrl, target: `+${more} more`, detail: '' },
        ]
      : listed;
  });
}

/** The first line of axe's "Fix any of the following" text, which names what is wrong. */
const firstLine = (summary = '') =>
  summary
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !/^Fix (any|all) of the following/.test(line))[0] ?? '';

/**
 * Writes one scenario's results, for the PR comment.
 * @param {{ phone: string, language: string, name: string }} names - parts of the file name
 * @param {A11yFinding[]} findings - everything the checks found
 */
export async function saveFindings({ phone, language, name }, findings) {
  await mkdir(A11Y_DIR, { recursive: true });
  await writeFile(
    `${A11Y_DIR}/${phone}-${language}-${name}.json`,
    JSON.stringify({ scenario: name, phone, language, findings }, null, 2),
  );
}

/**
 * The blocking findings, as short lines for the test failure message.
 * @param {A11yFinding[]} findings - everything the checks found
 * @returns {string[]} one line per blocking finding
 */
export const blockingLines = (findings) =>
  findings
    .filter(({ blocking }) => blocking)
    .map(({ id, target, detail }) => `${id}: ${target}${detail ? ` (${detail})` : ''}`);
