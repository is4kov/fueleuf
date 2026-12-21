// Takes every scenario of tests/screenshots/scenarios.js on each phone and language project.
// `SCREENSHOT_SCENARIOS` (comma-separated names) limits the run to some of them; CI sets it from
// the PR's changed files (scripts/pick-screenshots.js).
import { SCENARIOS } from './scenarios.js';
import { capture, expect, openApp, test } from './support/test.js';

const picked = process.env.SCREENSHOT_SCENARIOS?.split(',').filter(Boolean);
// Empty or unset: every scenario.
const scenarios = picked?.length
  ? SCENARIOS.filter(({ name }) => picked.includes(name))
  : SCENARIOS;

for (const scenario of scenarios) {
  test(scenario.name, async ({ page, fake, tt, phone, language }) => {
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await scenario.prepare?.(fake);
    await openApp({ page, fake, language }, scenario.route);
    await scenario.act?.({ page, tt, language });
    await capture(page, { phone, language, name: scenario.name });

    expect(fake.unknown, 'requests the fake backend does not answer').toEqual([]);
    expect(fake.outside, 'requests to other sites').toEqual([]);
    if (!scenario.allowPageErrors) {
      expect(pageErrors, 'errors thrown by the page').toEqual([]);
    }
  });
}
