import { mkdir, writeFile } from 'node:fs/promises';

import AxeBuilder from '@axe-core/playwright';

import { A11Y_DIR, ARIA_DIR } from './constants.js';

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

/** Touch target size the app aims for (a11y.md); smaller ones down to axe's 24 px are warnings. */
export const RECOMMENDED_TARGET = 44;

/**
 * Everything a person can tap or reach with Tab. Shared by the target size and keyboard checks;
 * passed into the page, so it is a plain string.
 */
export const INTERACTIVE = [
  'a[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'summary',
  '[role="button"]',
  '[role="link"]',
  '[role="checkbox"]',
  '[role="radio"]',
  '[role="switch"]',
  '[role="tab"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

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

/**
 * Lists tap targets smaller than 44 x 44 px (warnings: axe already blocks those under 24 px).
 * A check box or radio button counts with its label, which takes the tap too; a link inside a
 * sentence is left out, as WCAG does.
 * @param {import('@playwright/test').Page} page - the page, in the scenario's state
 * @returns {Promise<A11yFinding[]>} one warning per small target
 */
export async function smallTargetFindings(page) {
  await installPageHelpers(page);
  const small = await page.evaluate(
    ([selector, minimum]) => {
      const { describe, isShown } = window.a11yHelpers;
      const box = (element) => element.getBoundingClientRect();
      return [...document.querySelectorAll(selector)]
        .filter((element) => !element.disabled && isShown(element))
        .filter((element) => {
          const { display } = getComputedStyle(element);
          // A link inside running text: WCAG's inline exception.
          return !(element.tagName === 'A' && display === 'inline');
        })
        .map((element) => {
          let { width, height } = box(element);
          for (const label of element.labels ?? []) {
            width = Math.max(width, box(label).width);
            height = Math.max(height, box(label).height);
          }
          return { element, width: Math.round(width), height: Math.round(height) };
        })
        .filter(({ width, height }) => width > 0 && height > 0)
        .filter(({ width, height }) => Math.min(width, height) < minimum)
        .map(({ element, width, height }) => ({
          target: describe(element),
          size: `${width} x ${height} px`,
        }));
    },
    [INTERACTIVE, RECOMMENDED_TARGET],
  );
  return small.map(({ target, size }) => ({
    kind: 'target',
    id: 'target-size-44',
    blocking: false,
    help: `Touch targets should be at least ${RECOMMENDED_TARGET} x ${RECOMMENDED_TARGET} px`,
    target,
    detail: size,
  }));
}

/**
 * Helpers the in-page checks share, put on `window.a11yHelpers` (the page runs in the browser, so
 * it cannot import them).
 * @param {import('@playwright/test').Page} page - the page
 */
export async function installPageHelpers(page) {
  await page.evaluate(() => {
    /**
     * A short CSS selector: tag, then id, or type, name and the first two classes, plus which one
     * it is when the page has several that match.
     */
    const describe = (element) => {
      const tag = element.tagName.toLowerCase();
      if (element.id) return `${tag}#${element.id}`;
      const type = element.getAttribute('type');
      const name = element.getAttribute('name');
      const classes = [...element.classList]
        .slice(0, 2)
        .map((item) => `.${item}`)
        .join('');
      const selector = `${tag}${type ? `[type="${type}"]` : ''}${name ? `[name="${name}"]` : ''}${classes}`;
      // Several elements alike (e.g. the bottom tabs): say which one, so each is its own finding.
      const alike = [...document.querySelectorAll(selector)];
      return alike.length > 1
        ? `${selector} (${alike.indexOf(element) + 1} of ${alike.length})`
        : selector;
    };
    /** Drawn on the page and not made inert (e.g. behind a modal dialog). */
    const isShown = (element) =>
      element.checkVisibility({ visibilityProperty: true }) && !element.closest('[inert]');
    window.a11yHelpers = { describe, isShown };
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

/**
 * Saves the screen reader view of the page (Playwright's aria snapshot: roles, names, states and
 * their nesting), compared in the PR comment with the one kept from `main`.
 * @param {import('@playwright/test').Page} page - the page, in the scenario's state
 * @param {{ phone: string, language: string, name: string }} names - parts of the file name
 */
export async function saveAriaSnapshot(page, { phone, language, name }) {
  const snapshot = await page.locator('body').ariaSnapshot();
  await mkdir(ARIA_DIR, { recursive: true });
  await writeFile(`${ARIA_DIR}/${phone}-${language}-${name}.yml`, `${snapshot}\n`);
}
