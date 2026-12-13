/**
 * Vite plugin that self-hosts the on-phone text reader (Tesseract.js) under `<base>/ocr/<version>/`.
 * Nothing is fetched from a CDN: the worker, the WebAssembly core and the language data
 * come from npm packages and are served by our own site, only when a photo is read.
 */
import { createReadStream, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { OCR_DIR, OCR_LANGUAGE } from '../src/constants/photos.js';

export { OCR_DIR };

const require = createRequire(import.meta.url);

/** Version of a package, read from its package.json. */
const versionOf = (name) => require(`${name}/package.json`).version;

/**
 * Folder name of this build of the reader: the versions of the worker, the core and the language
 * data. The files are cached for good on the phone, so a new version must get a new address.
 */
export const OCR_VERSION = [
  versionOf('tesseract.js'),
  versionOf('tesseract.js-core'),
  versionOf(`@tesseract.js-data/${OCR_LANGUAGE}`),
].join('-');

/** Environment variable that tells the app where the reader of this build is. */
const OCR_VERSION_ENV = 'import.meta.env.VITE_OCR_VERSION';

const tesseractDist = join(dirname(require.resolve('tesseract.js/package.json')), 'dist');
const coreDir = dirname(require.resolve('tesseract.js-core/package.json'));
const langDir = join(
  dirname(require.resolve(`@tesseract.js-data/${OCR_LANGUAGE}/package.json`)),
  '4.0.0_best_int',
);

/** Served path (relative to OCR_DIR) -> file on disk. The worker picks one core build by browser support. */
const FILES = {
  'worker.min.js': join(tesseractDist, 'worker.min.js'),
  'core/tesseract-core-lstm.wasm.js': join(coreDir, 'tesseract-core-lstm.wasm.js'),
  'core/tesseract-core-simd-lstm.wasm.js': join(coreDir, 'tesseract-core-simd-lstm.wasm.js'),
  'core/tesseract-core-relaxedsimd-lstm.wasm.js': join(
    coreDir,
    'tesseract-core-relaxedsimd-lstm.wasm.js',
  ),
  [`lang/${OCR_LANGUAGE}.traineddata.gz`]: join(langDir, `${OCR_LANGUAGE}.traineddata.gz`),
};

const CONTENT_TYPES = { '.js': 'text/javascript', '.gz': 'application/octet-stream' };

/**
 * Serves the reader under `<base>/ocr/<OCR_VERSION>/` in dev and emits it there on build.
 * @returns {import('vite').Plugin}
 */
export function ocrAssets() {
  let base = '/';
  return {
    name: 'fueleuf-ocr-assets',
    config() {
      return { define: { [OCR_VERSION_ENV]: JSON.stringify(OCR_VERSION) } };
    },
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      const prefix = `${base}${OCR_DIR}/${OCR_VERSION}/`;
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? '';
        const file = path.startsWith(prefix) ? FILES[path.slice(prefix.length)] : undefined;
        if (!file) return next();
        res.setHeader('Content-Type', CONTENT_TYPES[file.slice(file.lastIndexOf('.'))]);
        createReadStream(file).pipe(res);
      });
    },
    generateBundle() {
      for (const [name, file] of Object.entries(FILES)) {
        this.emitFile({
          type: 'asset',
          fileName: `${OCR_DIR}/${OCR_VERSION}/${name}`,
          source: readFileSync(file),
        });
      }
    },
  };
}
