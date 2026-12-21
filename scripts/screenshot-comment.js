// Writes the PR comment(s) that show the screenshots (#83) into screenshots/comments/1.md, 2.md...
// for the Screenshots workflow, which posts them. Run after `npm run screenshots`.
// Environment: BASE_URL (where the pictures will be served), VERSION, HEAD_SHA, PICKED, FAILED,
// RUN_URL.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';

import { SUPPORTED_LANGUAGES } from '../src/constants/i18n.js';
import { SCENARIOS } from '../tests/screenshots/scenarios.js';
import { SCREENSHOTS_DIR } from '../tests/screenshots/support/constants.js';
import { buildComments } from './screenshotComment.js';

const OUT_DIR = 'screenshots/comments';
// No folder means no picture was taken (e.g. the build failed): the comment then shows the warning.
const files = new Set(existsSync(SCREENSHOTS_DIR) ? readdirSync(SCREENSHOTS_DIR) : []);
const comments = buildComments({
  scenarios: SCENARIOS.map(({ name }) => name),
  languages: [...SUPPORTED_LANGUAGES],
  files,
  baseUrl: process.env.BASE_URL,
  version: process.env.VERSION,
  headSha: process.env.HEAD_SHA,
  picked: process.env.PICKED === 'true',
  failed: process.env.FAILED === 'true',
  runUrl: process.env.RUN_URL,
});
mkdirSync(OUT_DIR, { recursive: true });
comments.forEach((body, index) => writeFileSync(`${OUT_DIR}/${index + 1}.md`, body));
console.log(`${comments.length} comment(s) for ${files.size} pictures in ${OUT_DIR}/`);
