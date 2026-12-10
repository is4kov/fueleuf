// Fails when the app's main JS chunk is over the performance budget (docs/DECISIONS.md).
// Run after `npm run build`: `npm run size`. Lazy-loaded page chunks are not counted.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

/** Budget for the main chunk, gzipped. */
const BUDGET_KB = 200;
const ASSETS_DIR = 'dist/assets';

const mainChunks = readdirSync(ASSETS_DIR).filter((file) => /^index-.*\.js$/.test(file));
if (mainChunks.length === 0) {
  console.error(`No main chunk in ${ASSETS_DIR}. Run \`npm run build\` first.`);
  process.exit(1);
}

const sizeKb =
  mainChunks.reduce(
    (total, file) => total + gzipSync(readFileSync(join(ASSETS_DIR, file))).length,
    0,
  ) / 1000; // kB as Vite reports it
const summary = `Main JS: ${sizeKb.toFixed(1)} KB gzipped (budget ${BUDGET_KB} KB)`;

if (sizeKb > BUDGET_KB) {
  console.error(`${summary}. Lazy-load the new code or drop a dependency.`);
  process.exit(1);
}
console.log(summary);
