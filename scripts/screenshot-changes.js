// Compares this run's screenshots with the current set on `main` (#92), for the Screenshots
// workflow. Run after `npm run screenshots`, and again after the second take of what differed.
// Environment: CURRENT_DIR (the archive's `current/` folder; missing or empty: every picture is new).
// Writes into screenshots/changes/:
// - changes.json: file names, { added, changed, same, removed }
// - new/: this run's new and changed pictures; old/: the pictures on `main` of the changed ones
// In GitHub Actions it also writes the step output `again`: the scenarios with changed pictures.
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';

import { SUPPORTED_LANGUAGES } from '../src/constants/i18n.js';
import { SCENARIOS } from '../tests/screenshots/scenarios.js';
import {
  CHANGES_DIR,
  RETAKE_DIR,
  SCREENSHOTS_DIR,
} from '../tests/screenshots/support/constants.js';
import { findChanges } from './screenshotChanges.js';
import { PHONES, pictureName } from './screenshotComment.js';

const { CURRENT_DIR } = process.env;
const pictures = (dir) =>
  existsSync(dir) ? readdirSync(dir).filter((file) => file.endsWith('.jpg')) : [];

/** Each file name the scenarios can give, with its scenario. */
const scenarioOf = new Map(
  SCENARIOS.flatMap(({ name }) =>
    PHONES.flatMap(({ id }) =>
      SUPPORTED_LANGUAGES.map((language) => [pictureName(id, language, name), name]),
    ),
  ),
);

const changes = await findChanges({
  taken: pictures(SCREENSHOTS_DIR),
  current: pictures(CURRENT_DIR),
  known: [...scenarioOf.keys()],
  readTaken: (file) => readFileSync(`${SCREENSHOTS_DIR}/${file}`),
  readCurrent: (file) => readFileSync(`${CURRENT_DIR}/${file}`),
  readRetake: (file) =>
    existsSync(`${RETAKE_DIR}/${file}`) ? readFileSync(`${RETAKE_DIR}/${file}`) : null,
});

rmSync(CHANGES_DIR, { recursive: true, force: true });
mkdirSync(`${CHANGES_DIR}/new`, { recursive: true });
mkdirSync(`${CHANGES_DIR}/old`, { recursive: true });
for (const file of [...changes.added, ...changes.changed]) {
  copyFileSync(`${SCREENSHOTS_DIR}/${file}`, `${CHANGES_DIR}/new/${file}`);
}
for (const file of changes.changed) {
  copyFileSync(`${CURRENT_DIR}/${file}`, `${CHANGES_DIR}/old/${file}`);
}
writeFileSync(`${CHANGES_DIR}/changes.json`, `${JSON.stringify(changes, null, 2)}\n`);

for (const [kind, files] of Object.entries(changes)) console.log(`${kind}: ${files.length}`);
if (process.env.GITHUB_OUTPUT) {
  const again = [...new Set(changes.changed.map((file) => scenarioOf.get(file)))];
  appendFileSync(process.env.GITHUB_OUTPUT, `again=${again.join(',')}\n`);
}
