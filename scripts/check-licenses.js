// Fails when the published app has no third-party licence notices file, or when a shipped library
// is missing from it (#81): every package in `dependencies` and every extra shipped package.
// Run after `npm run build`: `npm run licenses:check`.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { EXTRA_PACKAGES, LICENSES_FILE, findMissingLicenses } from './thirdPartyLicenses.js';

const file = join('dist', LICENSES_FILE);
if (!existsSync(file)) {
  console.error(`No ${file}. Run \`npm run build\` first; build.license must stay on.`);
  process.exit(1);
}

const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8'));
const required = [...Object.keys(dependencies), ...EXTRA_PACKAGES.map(({ name }) => name)];
const missing = findMissingLicenses(readFileSync(file, 'utf8'), required);

if (missing.length > 0) {
  console.error(
    `${file} has no notice for: ${missing.join(', ')}. A dependency the app does not ship belongs ` +
      'in devDependencies; shipped code Vite does not bundle goes in EXTRA_PACKAGES ' +
      '(scripts/thirdPartyLicenses.js).',
  );
  process.exit(1);
}
console.log(`${file}: ${required.length} required packages listed`);
