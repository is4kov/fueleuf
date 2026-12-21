import { INTERACTIVE, installPageHelpers } from './a11y.js';

/**
 * Keyboard and focus checks of a screenshot scenario (#88), for people who use a keyboard, a
 * switch control or a screen reader's next/previous gestures, which follow the same order.
 * Run on Chromium only: WebKit, like Safari on a Mac, skips links on Tab unless a setting is on,
 * so it would report links as unreachable when they are not.
 *
 * - Tab reaches every button, link and field, in page (DOM) order, and each shows a visible focus
 *   change when reached.
 * - With a modal dialog open: focus starts inside it and Tab never leaves it; Escape closes it and
 *   focus goes back to the button that opened it.
 *
 * Every problem blocks the PR, except focus landing on something the check does not list (a
 * warning to look at).
 */

/** Tab presses beyond the number of stops, before the check gives up waiting for focus to wrap. */
const EXTRA_PRESSES = 10;

/**
 * Remembers the last button or link clicked outside a dialog, so the dialog check knows where focus
 * must return. Call before the scenario's taps.
 * @param {import('@playwright/test').Page} page - the page
 */
export async function trackOpener(page) {
  await page.evaluate((selector) => {
    document.addEventListener(
      'click',
      (event) => {
        if (!(event.target instanceof Element) || event.target.closest('dialog')) return;
        window.a11yOpener = event.target.closest(selector);
      },
      true,
    );
  }, INTERACTIVE);
}

/**
 * Runs the keyboard checks. Leaves the page changed (focus moved, a dialog closed): run it last.
 * @param {import('@playwright/test').Page} page - the page, in the scenario's state
 * @returns {Promise<import('./a11y.js').A11yFinding[]>} what is wrong
 */
export async function keyboardFindings(page) {
  await installPageHelpers(page);
  const setup = await page.evaluate(prepareStops, INTERACTIVE);
  const findings = [];
  const add = (id, help, target = setup.scopeTarget, detail = '', blocking = true) =>
    findings.push({ kind: 'keyboard', id, blocking, help, target, detail });

  if (setup.dialog && !setup.focusInDialog) {
    add('dialog-focus-not-inside', 'When a dialog opens, focus moves into it');
  }

  const reached = new Set();
  let last = -1;
  let previous = null;
  for (let press = 0; press < setup.stops.length + EXTRA_PRESSES; press += 1) {
    await page.keyboard.press('Tab');
    const step = await page.evaluate(() => window.a11yKeyboard.step());
    if (step.wrapped) break;
    if (step.outside) {
      add('focus-left-dialog', 'Tab stays inside an open dialog', step.target);
      break;
    }
    if (step.index === null) {
      add(
        'focus-on-unlisted',
        'Focus lands only on visible buttons, links and fields',
        step.target,
        'not a visible control: check it should take focus',
        false,
      );
      continue;
    }
    // A date field takes several Tab presses (day, month, year) on the same element.
    if (step.index === previous) continue;
    previous = step.index;
    if (reached.has(step.index)) break;
    reached.add(step.index);
    if (step.index < last) {
      add('focus-order', 'Tab moves through the page in reading order', step.target);
    }
    last = Math.max(last, step.index);
    if (!step.focusVisible) {
      add('focus-not-visible', 'A focused control shows a visible focus ring', step.target);
    }
  }
  // A positive tabindex puts its element before the rest of the page, out of reading order.
  setup.positive.forEach((index) => {
    add(
      'focus-order',
      'Tab moves through the page in reading order',
      setup.stops[index],
      'positive tabindex',
    );
    reached.add(index);
  });
  setup.stops.forEach((target, index) => {
    if (!reached.has(index))
      add('focus-not-reached', 'Every control can be reached with Tab', target);
  });
  await page.evaluate(() => window.a11yKeyboard.cleanUp());

  if (setup.dialog) {
    await page.keyboard.press('Escape');
    // The dialog closes and hands focus back in the next moment, not on the key press itself.
    await page
      .waitForFunction(
        () => ![...document.querySelectorAll('dialog')].some((dialog) => dialog.matches(':modal')),
        null,
        { timeout: 1000 },
      )
      .catch(() => {});
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    const closed = await page.evaluate(() => {
      const open = [...document.querySelectorAll('dialog')].some((dialog) =>
        dialog.matches(':modal'),
      );
      const opener = window.a11yOpener;
      return {
        open,
        // No opener: the dialog opened by itself (nothing to return to).
        returned: !opener?.isConnected || document.activeElement === opener,
        opener: opener ? window.a11yHelpers.describe(opener) : '',
      };
    });
    if (closed.open) add('dialog-escape', 'Escape closes a dialog');
    else if (!closed.returned) {
      add(
        'dialog-focus-not-returned',
        'When a dialog closes, focus goes back to what opened it',
        closed.opener,
      );
    }
  }
  return findings;
}

/**
 * In the page: lists the Tab stops (inside the open modal dialog, or the whole page), remembers how
 * each looks without focus, and puts a start marker first, so Tab starts from the top and the check
 * knows when focus has gone round. Installs `window.a11yKeyboard` for the steps.
 * @param {string} selector - what can take focus ({@link INTERACTIVE})
 * @returns {{ dialog: boolean, focusInDialog: boolean, scopeTarget: string, stops: string[], positive: number[] }}
 *   the stops, as selectors, and which of them have a positive tabindex
 */
function prepareStops(selector) {
  const { describe, isShown } = window.a11yHelpers;
  const dialog =
    [...document.querySelectorAll('dialog')].find((item) => item.matches(':modal')) ?? null;
  const scope = dialog ?? document.body;
  const focusInDialog = Boolean(dialog?.contains(document.activeElement));

  // A radio group is one Tab stop: every radio of the group shares its number.
  const groups = new Map();
  const stops = [];
  const positive = [];
  const indexOf = new Map();
  for (const element of scope.querySelectorAll(selector)) {
    if (element.disabled || element.tabIndex < 0 || !isShown(element)) continue;
    const group = element.type === 'radio' && element.name ? `radio:${element.name}` : null;
    if (group && groups.has(group)) {
      indexOf.set(element, groups.get(group));
      continue;
    }
    indexOf.set(element, stops.length);
    if (group) groups.set(group, stops.length);
    if (element.tabIndex > 0) positive.push(stops.length);
    stops.push(describe(element));
  }

  /** What shows focus: outline, shadow, border, background, colour and underline, of the control,
   * its ::before/::after and two levels of parents (focus can be drawn on a wrapper). */
  const PROPERTIES = [
    'outlineStyle',
    'outlineWidth',
    'outlineColor',
    'boxShadow',
    'borderColor',
    'backgroundColor',
    'color',
    'textDecorationLine',
  ];
  const look = (element) =>
    [
      getComputedStyle(element),
      getComputedStyle(element, '::before'),
      getComputedStyle(element, '::after'),
      element.parentElement && getComputedStyle(element.parentElement),
      element.parentElement?.parentElement && getComputedStyle(element.parentElement.parentElement),
    ]
      .map((style) => (style ? PROPERTIES.map((name) => style[name]).join('|') : ''))
      .join('/');

  document.activeElement?.blur();
  const looks = new Map([...indexOf.keys()].map((element) => [element, look(element)]));

  const start = document.createElement('span');
  start.tabIndex = 0;
  start.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;';
  scope.prepend(start);
  start.focus();

  window.a11yKeyboard = {
    step() {
      const element = document.activeElement;
      if (!element || element === start || element === document.body) return { wrapped: true };
      const index = indexOf.get(element);
      return {
        wrapped: false,
        outside: !scope.contains(element),
        index: index ?? null,
        target: describe(element),
        focusVisible: index === undefined || look(element) !== looks.get(element),
      };
    },
    cleanUp() {
      start.remove();
    },
  };
  return {
    dialog: Boolean(dialog),
    focusInDialog,
    scopeTarget: dialog ? describe(dialog) : 'body',
    stops,
    positive,
  };
}
