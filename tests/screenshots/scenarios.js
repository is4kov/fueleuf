/**
 * The screens the screenshot run takes (#83): one scenario per page and state. A scenario says
 * which code it shows (`covers`, path prefixes), so a PR only gets pictures of what it changed
 * (scripts/pick-screenshots.js); shared code (layout, styles, translations...) takes them all.
 *
 * Fields: `name` (file name part), `covers`, `route`, optional `prepare(fake)` to change the fake
 * data or answers before the page opens, optional `act({ page, tt })` to reach the state (taps,
 * typing) after it opens. Buttons and fields are found by role and translation key, never by text.
 * A new page, state, error or pop-up adds its scenario here in the same PR.
 */
import { ROUTES } from '../../src/constants/routes.js';

/** @type {Array<{ name: string, covers: string[], route: string, prepare?: Function, act?: Function }>} */
export const SCENARIOS = [
  {
    name: 'home',
    covers: ['src/features/home/', 'src/components/reminders/'],
    route: ROUTES.HOME,
  },
  {
    name: 'expenses-list',
    covers: ['src/features/expenses/'],
    route: ROUTES.EXPENSES,
  },
];
