// Writes the PR comment(s) that show the changed screenshots (#83, #92) into screenshots/comments/1.md, 2.md...
// for the Screenshots workflow, which posts them. Run after `npm run screenshots`
// and scripts/screenshot-changes.js, whose screenshots/changes/ it reads.
// The accessibility part (#88) comes from screenshots/a11y/ and screenshots/aria/, compared with
// screenshots/aria-main/ (the views kept from `main`, when the workflow found any).
// Environment: BASE_URL (where the pictures will be served), VERSION, HEAD_SHA, FAILED, RUN_URL,
// CURRENT_DIR (the archive's `current/` folder, for who last changed each picture).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';

import { SUPPORTED_LANGUAGES } from '../src/constants/i18n.js';
import { SCENARIOS } from '../tests/screenshots/scenarios.js';
import { A11Y_DIR, ARIA_DIR, CHANGES_DIR } from '../tests/screenshots/support/constants.js';
import { buildA11ySection } from './a11yComment.js';
import { lineDiff } from './ariaDiff.js';
import { buildComments, parseName } from './screenshotComment.js';

const OUT_DIR = 'screenshots/comments';
/** The screen reader views kept from `main`, fetched by the workflow (#88). */
const MAIN_ARIA_DIR = 'screenshots/aria-main';
const listFiles = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : []);
const read = (path) => readFileSync(path, 'utf8');
const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(read(path)) : fallback);
// No file means no picture was taken (e.g. the build failed): the comment then shows the warning.
const changes = readJson(`${CHANGES_DIR}/changes.json`, null);
const credits = readJson(`${process.env.CURRENT_DIR}/index.json`, {});
const scenarios = SCENARIOS.map(({ name }) => name);

const results = listFiles(A11Y_DIR).map((file) => JSON.parse(read(`${A11Y_DIR}/${file}`)));
const hasMainViews = existsSync(MAIN_ARIA_DIR);
const viewChanges = listFiles(ARIA_DIR)
  .map((file) => {
    const kept = `${MAIN_ARIA_DIR}/${file}`;
    const isNew = !existsSync(kept);
    return {
      ...parseName(file, SUPPORTED_LANGUAGES),
      isNew,
      diff: isNew ? '' : lineDiff(read(kept), read(`${ARIA_DIR}/${file}`)),
    };
  })
  .filter(({ isNew, diff }) => isNew || diff)
  .sort((a, b) => scenarios.indexOf(a.scenario) - scenarios.indexOf(b.scenario));

const comments = buildComments({
  scenarios,
  languages: [...SUPPORTED_LANGUAGES],
  changes,
  credits,
  baseUrl: process.env.BASE_URL,
  version: process.env.VERSION,
  headSha: process.env.HEAD_SHA,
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
console.log(
  `${comments.length} comment(s) for ${(changes?.added.length ?? 0) + (changes?.changed.length ?? 0)} pictures in ${OUT_DIR}/`,
);
