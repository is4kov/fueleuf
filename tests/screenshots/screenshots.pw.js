// Takes every scenario of tests/screenshots/scenarios.js on each phone and language project.
// `SCREENSHOT_SCENARIOS` (comma-separated names) limits the run to some of them; CI sets it from
// the PR's changed files (scripts/pick-screenshots.js).
import { SCENARIOS } from './scenarios.js';
import {
  axeFindings,
  blockingLines,
  saveAriaSnapshot,
  saveFindings,
  smallTargetFindings,
} from './support/a11y.js';
import { IS_RETAKE } from './support/constants.js';
import { keyboardFindings, trackOpener } from './support/keyboard.js';
import { atFullHeight, capture, expect, openApp, test } from './support/test.js';

const picked = process.env.SCREENSHOT_SCENARIOS?.split(',').filter(Boolean);
// Empty or unset: every scenario.
const scenarios = picked?.length
  ? SCENARIOS.filter(({ name }) => picked.includes(name))
  : SCENARIOS;

for (const scenario of scenarios) {
  test(scenario.name, async ({ page, fake, tt, phone, language, browserName }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await scenario.prepare?.(fake);
    await openApp({ page, fake, language }, scenario.route);
    await trackOpener(page);
    await scenario.act?.({ page, tt, language });
    const names = { phone, language, name: scenario.name };
    await capture(page, names);
    // A second take only compares pictures: the first one has checked the rest.
    if (IS_RETAKE) return;

    // Accessibility (#88): checked after the picture, so focus rings and pressed keys never show
    // in it. Results are saved before anything can fail, for the PR comment.
    const findings = await atFullHeight(page, async () => [
      ...(await axeFindings(page)),
      ...(await smallTargetFindings(page)),
    ]);
    if (browserName === 'chromium') {
      // One screen reader view per language is enough: both phones show the same page.
      await saveAriaSnapshot(page, names);
      // Last: it moves focus and closes dialogs. WebKit skips links on Tab (see keyboard.js).
      findings.push(...(await keyboardFindings(page)));
    }
    await saveFindings(names, findings);

    expect(fake.unknown, 'requests the fake backend does not answer').toEqual([]);
    expect(fake.outside, 'requests to other sites').toEqual([]);
    if (!scenario.allowPageErrors) {
      expect(pageErrors, 'errors thrown by the page').toEqual([]);
    }
    expect(blockingLines(findings), 'accessibility problems that block the PR').toEqual([]);
  });
}
