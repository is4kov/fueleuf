/**
 * Third-party licence notices of the published app (#81).
 *
 * Vite's built-in `build.license` option writes the licences of every package bundled into the
 * app's JavaScript. This plugin adds the code the app ships that Vite does not bundle itself:
 * the text reader copied under `/ocr/` (scripts/ocrAssets.js) and the Workbox code that
 * vite-plugin-pwa puts into the service worker. Their licence texts are read from node_modules.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { OCR_LANGUAGE } from '../src/constants/photos.js';

const require = createRequire(import.meta.url);

/** Served at `<base>/third-party-licenses.txt`. Plain text, so every phone browser shows it. */
export const LICENSES_FILE = 'third-party-licenses.txt';

/**
 * Shipped code that Vite's licence list cannot see.
 * - `licenseFrom`: package whose licence file holds the text, when the package itself has none.
 * - `identifier`: licence of the shipped files, when it differs from the package's own field.
 * - `note`: what is shipped, when the package name does not say it.
 */
export const EXTRA_PACKAGES = [
  { name: 'tesseract.js-core', note: 'Text reader engine, served under /ocr/.' },
  {
    name: `@tesseract.js-data/${OCR_LANGUAGE}`,
    identifier: 'Apache-2.0',
    licenseFrom: 'tesseract.js-core',
    note: `Language data "${OCR_LANGUAGE}" from the Tesseract OCR project (tessdata_best, Apache-2.0), served under /ocr/.`,
  },
  // Workbox modules bundled into the generated service worker (precaching, routing, cache expiry).
  { name: 'workbox-core' },
  { name: 'workbox-precaching' },
  { name: 'workbox-routing' },
  { name: 'workbox-strategies' },
  { name: 'workbox-expiration' },
];

const LICENSE_FILE_NAME = /^(licen[cs]e|copying)/i;

/** Folder and package.json of an installed package. */
function packageInfo(name) {
  const manifest = require.resolve(`${name}/package.json`);
  return { dir: dirname(manifest), data: JSON.parse(readFileSync(manifest, 'utf8')) };
}

/** Text of a package's licence file, or undefined when it has none. */
function licenseText(name) {
  const { dir } = packageInfo(name);
  const file = readdirSync(dir).find((entry) => LICENSE_FILE_NAME.test(entry));
  return file ? readFileSync(join(dir, file), 'utf8').trim() : undefined;
}

/**
 * One section in the same format as Vite's list: `## <name> - <version> (<licence>)` and the text.
 * @param {{ name: string, identifier?: string, licenseFrom?: string, note?: string }} entry
 * @returns {string}
 */
export function extraLicenseSection({ name, identifier, licenseFrom, note }) {
  const { version, license } = packageInfo(name).data;
  const text = licenseText(licenseFrom ?? name);
  if (!text) throw new Error(`No licence file for ${name}: add licenseFrom in ${LICENSES_FILE}.`);
  return [`## ${name} - ${version} (${identifier ?? license})`, note, text]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Names in `names` that have no section in the licences text.
 * @param {string} text contents of the licences file
 * @param {string[]} names package names
 * @returns {string[]}
 */
export function findMissingLicenses(text, names) {
  const listed = new Set(
    [...text.matchAll(/^## (.+?) - \S+(?: \(.*\))?$/gm)].map((match) => match[1]),
  );
  return names.filter((name) => !listed.has(name));
}

/**
 * Appends the extra packages to the licences file that `build.license` writes.
 * @returns {import('vite').Plugin}
 */
export function thirdPartyLicenses() {
  return {
    name: 'fueleuf-third-party-licenses',
    apply: 'build',
    config() {
      return { build: { license: { fileName: LICENSES_FILE } } };
    },
    generateBundle: {
      // After Vite's own licence plugin has emitted the file.
      order: 'post',
      handler(_, bundle) {
        const asset = bundle[LICENSES_FILE];
        if (asset?.type !== 'asset') this.error(`${LICENSES_FILE} was not generated.`);
        const extra = EXTRA_PACKAGES.map(extraLicenseSection).join('\n\n');
        asset.source = `${String(asset.source).trimEnd()}\n\n${extra}\n`;
      },
    },
  };
}
