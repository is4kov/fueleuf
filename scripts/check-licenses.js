// Fails when the published app has no third-party licence notices file, or when a shipped library
// is missing from it or listed without its licence text (#81): every package in `dependencies`,
// every extra shipped package, and every Workbox module found in the service worker.
// Run after `npm run build`: `npm run licenses:check`.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  EXTRA_PACKAGES,
  LICENSES_FILE,
  findMissingLicenses,
  workboxModules,
} from './thirdPartyLicenses.js';

const DIST = 'dist';
const file = join(DIST, LICENSES_FILE);
if (!existsSync(file)) {
  console.error(`No ${file}. Run \`npm run build\` first; build.license must stay on.`);
  process.exit(1);
}

const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
const serviceWorkerCode = readdirSync(DIST)
  .filter((name) => /^(workbox-.*|sw)\.js$/.test(name))
  .map((name) => readFileSync(join(DIST, name), 'utf8'))
  .join('\n');
const required = [
  ...new Set([
    ...Object.keys(dependencies),
    ...EXTRA_PACKAGES.map(({ name }) => name),
    ...workboxModules(serviceWorkerCode),
  ]),
];
const missing = findMissingLicenses(readFileSync(file, 'utf8'), required);

if (missing.length > 0) {
  console.error(
    `${file} has no notice (or no licence text) for: ${missing.join(', ')}. A dependency the app ` +
      'does not ship belongs in devDependencies; shipped code Vite does not bundle goes in ' +
      'EXTRA_PACKAGES (scripts/thirdPartyLicenses.js).',
  );
  process.exit(1);
}
console.log(`${file}: ${required.length} required packages listed with their licence texts`);
