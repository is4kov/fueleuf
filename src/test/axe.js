import axe from 'axe-core';

/**
 * Runs axe-core accessibility checks (WCAG 2.1 A and AA) on a rendered container.
 * jsdom cannot compute colours, so colour contrast is left to manual and Lighthouse checks.
 * @param {Element} container - DOM node to check, usually `render(...).container`
 * @returns {Promise<import('axe-core').Result[]>} the violations found, empty when the markup passes
 */
export async function getA11yViolations(container) {
  const { violations } = await axe.run(container, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations;
}
