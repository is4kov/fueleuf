// Writes the PR comment(s) that show the screenshots (#83) into screenshots/comments/1.md, 2.md...
// for the Screenshots workflow, which posts them. Run after `npm run screenshots`.
// The accessibility part (#88) comes from screenshots/a11y/ and screenshots/aria/, compared with
// screenshots/aria-main/ (the views kept from `main`, when the workflow found any).
// Environment: BASE_URL (where the pictures will be served), VERSION, HEAD_SHA, PICKED, FAILED,
// RUN_URL.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

import { SUPPORTED_LANGUAGES } from '../src/constants/i18n.js';
import { SCENARIOS } from '../tests/screenshots/scenarios.js';
import { A11Y_DIR, ARIA_DIR, SCREENSHOTS_DIR } from '../tests/screenshots/support/constants.js';
import { buildA11ySection } from './a11yComment.js';
import { lineDiff } from './ariaDiff.js';
import { buildComments, PHONES } from './screenshotComment.js';

const OUT_DIR = 'screenshots/comments';
/** The screen reader views kept from `main`, fetched by the workflow (#88). */
const MAIN_ARIA_DIR = 'screenshots/aria-main';
// No folder means no picture was taken (e.g. the build failed): the comment then shows the warning.
const files = new Set(existsSync(SCREENSHOTS_DIR) ? readdirSync(SCREENSHOTS_DIR) : []);
const listFiles = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : []);
const read = (path) => readFileSync(path, 'utf8');
const scenarios = SCENARIOS.map(({ name }) => name);

const results = listFiles(A11Y_DIR).map((file) => JSON.parse(read(`${A11Y_DIR}/${file}`)));
const hasMainViews = existsSync(MAIN_ARIA_DIR);
/** `<phone>-<language>-<scenario>.yml` back into its parts. */
const parseName = (file) => {
  const phone = PHONES.find(({ id }) => file.startsWith(`${id}-`));
  const rest = file.slice(phone.id.length + 1, -'.yml'.length);
  const language = SUPPORTED_LANGUAGES.find((item) => rest.startsWith(`${item}-`));
  return { language, scenario: rest.slice(language.length + 1) };
};
const viewChanges = listFiles(ARIA_DIR)
  .map((file) => {
    const kept = `${MAIN_ARIA_DIR}/${file}`;
    const isNew = !existsSync(kept);
    return {
      ...parseName(file),
      isNew,
      diff: isNew ? '' : lineDiff(read(kept), read(`${ARIA_DIR}/${file}`)),
    };
  })
  .filter(({ isNew, diff }) => isNew || diff)
  .sort((a, b) => scenarios.indexOf(a.scenario) - scenarios.indexOf(b.scenario));

const comments = buildComments({
  scenarios,
  languages: [...SUPPORTED_LANGUAGES],
  files,
  baseUrl: process.env.BASE_URL,
  version: process.env.VERSION,
  headSha: process.env.HEAD_SHA,
  picked: process.env.PICKED === 'true',
  failed: process.env.FAILED === 'true',
  runUrl: process.env.RUN_URL,
  a11y: buildA11ySection({
    scenarios,
    results,
    viewChanges,
    hasMainViews,
    runUrl: process.env.RUN_URL,
  }),
});
mkdirSync(OUT_DIR, { recursive: true });
comments.forEach((body, index) => writeFileSync(`${OUT_DIR}/${index + 1}.md`, body));
console.log(`${comments.length} comment(s) for ${files.size} pictures in ${OUT_DIR}/`);
