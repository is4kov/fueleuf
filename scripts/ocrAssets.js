/**
 * Vite plugin that self-hosts the on-phone text reader (Tesseract.js) under `<base>/ocr/`.
 * Nothing is fetched from a CDN: the worker, the WebAssembly core and the language data
 * come from npm packages and are served by our own site, only when a photo is read.
 */
import { createReadStream, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);

/** Folder (under the app base) the reader files are served from. Keep in sync with src/lib/receipts/textReader.js. */
export const OCR_DIR = 'ocr';

const tesseractDist = join(dirname(require.resolve('tesseract.js/package.json')), 'dist');
const coreDir = dirname(require.resolve('tesseract.js-core/package.json'));
const ukrDir = join(
  dirname(require.resolve('@tesseract.js-data/ukr/package.json')),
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
  'lang/ukr.traineddata.gz': join(ukrDir, 'ukr.traineddata.gz'),
};

const CONTENT_TYPES = { '.js': 'text/javascript', '.gz': 'application/octet-stream' };

/** @returns {import('vite').Plugin} */
export function ocrAssets() {
  let base = '/';
  return {
    name: 'fueleuf-ocr-assets',
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      const prefix = `${base}${OCR_DIR}/`;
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
          fileName: `${OCR_DIR}/${name}`,
          source: readFileSync(file),
        });
      }
    },
  };
}
