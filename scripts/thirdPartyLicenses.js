/**
 * Third-party licence notices of the published app (#81).
 *
 * Vite's built-in `build.license` option writes the licences of every package bundled into the
 * app's JavaScript. This plugin adds the code the app ships that Vite does not bundle itself:
 * - the text reader copied under `/ocr/` by scripts/ocrAssets.js: Tesseract.js's prebuilt worker
 *   (`worker.min.js`, a webpack bundle with its own dependencies), the WebAssembly engine
 *   (`tesseract.js-core`, compiled together with Tesseract and the image libraries it uses) and
 *   the Ukrainian language data;
 * - the Workbox modules that vite-plugin-pwa bundles into the service worker.
 * Licence texts come from node_modules; code that has no package there (the compiled-in C
 * libraries, the worker's webpack polyfills) keeps its text in scripts/licenses/.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { OCR_LANGUAGE } from '../src/constants/photos.js';

const require = createRequire(import.meta.url);

/** Served at `<base>/third-party-licenses.txt`. Plain text, so every phone browser shows it. */
export const LICENSES_FILE = 'third-party-licenses.txt';

/** Licence texts kept in the repo, for shipped code that has no package in node_modules. */
const LICENSES_DIR = join(dirname(fileURLToPath(import.meta.url)), 'licenses');

/**
 * Prebuilt files whose contents were checked by hand. The texts in scripts/licenses/ match these
 * versions: an update stops the build until the list below is checked again (see the
 * tesseract.js-core build scripts and `worker.min.js.LICENSE.txt` of the new version).
 */
const CHECKED_PREBUILT = { 'tesseract.js': '7.0.0', 'tesseract.js-core': '7.0.0' };

const CORE_NOTE = 'Compiled into the text reader engine (tesseract.js-core), served under /ocr/.';
const WORKER_NOTE =
  'Bundled into the text reader worker (tesseract.js worker.min.js), served under /ocr/.';

/**
 * Shipped code that Vite's licence list cannot see.
 * - `licenseFrom`: package whose licence file holds the text, when the package itself has none.
 * - `identifier`: licence of the shipped files, when it differs from the package's own field.
 * - `textFile`, `version`: code with no package in node_modules; its text in scripts/licenses/.
 * - `shippedIn`: the prebuilt package it comes inside (must be a key of CHECKED_PREBUILT).
 * - `note`: what is shipped, when the name does not say it.
 */
export const EXTRA_PACKAGES = [
  // Text reader engine: Tesseract and the libraries compiled into the same WebAssembly file.
  { name: 'tesseract.js-core', note: 'Text reader engine (WebAssembly), served under /ocr/.' },
  ...[
    ['tesseract', '2a9c1c4', 'Apache-2.0', null],
    ['leptonica', '4af068b', 'BSD-2-Clause', 'leptonica.txt'],
    ['libjpeg', '9a', 'IJG', 'libjpeg.txt'],
    ['libpng', 'a37d483', 'libpng-2.0', 'libpng.txt'],
    ['libtiff', 'b51bb15', 'libtiff', 'libtiff.txt'],
    ['libwebp', '20ef03e', 'BSD-3-Clause', 'libwebp.txt'],
    ['giflib', 'fa37672', 'MIT', 'giflib.txt'],
    ['zlib', '1.2.12', 'Zlib', 'zlib.txt'],
    ['openlibm', 'ae2d916', 'MIT AND BSD-2-Clause AND ISC', 'openlibm.txt'],
  ].map(([name, version, identifier, textFile]) => ({
    name,
    version,
    identifier,
    ...(textFile ? { textFile } : { licenseFrom: 'tesseract.js-core' }),
    shippedIn: 'tesseract.js-core',
    note: CORE_NOTE,
  })),
  {
    name: `@tesseract.js-data/${OCR_LANGUAGE}`,
    identifier: 'Apache-2.0',
    licenseFrom: 'tesseract.js-core',
    note: `Language data "${OCR_LANGUAGE}" from the Tesseract OCR project (tessdata_best, Apache-2.0), served under /ocr/.`,
  },
  // Text reader worker: tesseract.js itself is in Vite's list; its own dependencies and webpack's
  // browser polyfills are listed here (regenerator-runtime is in Vite's list as well).
  ...['bmp-js', 'idb-keyval', 'is-url', 'wasm-feature-detect', 'zlibjs'].map((name) => ({
    name,
    shippedIn: 'tesseract.js',
    note: WORKER_NOTE,
  })),
  ...[
    ['buffer', '6.0.3', 'MIT'],
    ['ieee754', '1.2.1', 'BSD-3-Clause'],
    ['base64-js', '1.5.1', 'MIT'],
  ].map(([name, version, identifier]) => ({
    name,
    version,
    identifier,
    textFile: `${name}.txt`,
    shippedIn: 'tesseract.js',
    note: WORKER_NOTE,
  })),
  // Workbox modules bundled into the generated service worker; CI checks this list against the
  // modules found in the build (`workbox:<module>:` markers).
  ...['core', 'precaching', 'routing', 'strategies', 'expiration'].map((module) => ({
    name: `workbox-${module}`,
  })),
];

const LICENSE_FILE_NAME = /^(licen[cs]e|copying)/i;

/** Folder and package.json of an installed package. */
function packageInfo(name) {
  const manifest = require.resolve(`${name}/package.json`);
  return { dir: dirname(manifest), data: JSON.parse(readFileSync(manifest, 'utf8')) };
}

/** Text of a package's licence file, or undefined when it has none. */
function packageLicenseText(name) {
  const { dir } = packageInfo(name);
  const file = readdirSync(dir).find((entry) => LICENSE_FILE_NAME.test(entry));
  return file ? readFileSync(join(dir, file), 'utf8').trim() : undefined;
}

/**
 * One section in the same format as Vite's list: `## <name> - <version> (<licence>)` and the text.
 * @param {{ name: string, version?: string, identifier?: string, licenseFrom?: string,
 *   textFile?: string, shippedIn?: string, note?: string }} entry
 * @returns {string}
 */
export function extraLicenseSection(entry) {
  const { name, identifier, licenseFrom, textFile, shippedIn, note } = entry;
  if (shippedIn) {
    const installed = packageInfo(shippedIn).data.version;
    if (installed !== CHECKED_PREBUILT[shippedIn]) {
      throw new Error(
        `${shippedIn} ${installed} is not the checked version ${CHECKED_PREBUILT[shippedIn]}: ` +
          'check what it ships and update EXTRA_PACKAGES and CHECKED_PREBUILT in scripts/thirdPartyLicenses.js.',
      );
    }
  }
  const pkg = entry.version ? undefined : packageInfo(name).data;
  const version = entry.version ?? pkg.version;
  const text = textFile
    ? readFileSync(join(LICENSES_DIR, textFile), 'utf8').trim()
    : packageLicenseText(licenseFrom ?? name);
  if (!text) {
    throw new Error(
      `No licence file for ${name}: set licenseFrom or textFile in EXTRA_PACKAGES (scripts/thirdPartyLicenses.js).`,
    );
  }
  return [`## ${name} - ${version} (${identifier ?? pkg.license})`, note, text]
    .filter(Boolean)
    .join('\n\n');
}

/** `## <name> - <version> (<licence>)` heading of a section. */
const SECTION_HEADING = /^## (.+?) - \S+(?: \(.*\))?$/;

/**
 * Names in `names` that have no section in the licences text, or a section without licence text.
 * @param {string} text contents of the licences file
 * @param {string[]} names package names
 * @returns {string[]}
 */
export function findMissingLicenses(text, names) {
  const withText = new Set();
  let current;
  for (const line of text.split('\n')) {
    const heading = line.match(SECTION_HEADING);
    if (heading) current = heading[1];
    else if (line.startsWith('#')) current = undefined;
    else if (current && line.trim()) withText.add(current);
  }
  return names.filter((name) => !withText.has(name));
}

/**
 * Workbox packages bundled into a service worker file, from its `workbox:<module>:` markers.
 * @param {string} code contents of the generated `workbox-*.js`
 * @returns {string[]}
 */
export function workboxModules(code) {
  return [...new Set([...code.matchAll(/workbox:([a-z-]+):/g)].map((m) => `workbox-${m[1]}`))];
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
