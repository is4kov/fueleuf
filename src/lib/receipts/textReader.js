/**
 * The on-phone text reader (Tesseract.js). It is loaded on the first photo read, from our own
 * site (`<base>/ocr/`, see scripts/ocrAssets.js), never from a CDN, and kept for later photos
 * until {@link releaseTextReader} is called. No photo ever leaves the phone.
 */
import { OCR_DIR, OCR_LANGUAGE } from '../../constants/photos.js';
import { STORAGE_KEYS } from '../../constants/storage.js';

/** @type {Promise<import('tesseract.js').Worker> | null} */
let workerPromise = null;

/** Whether the reader was downloaded on this phone before (the browser keeps it). */
export function isTextReaderDownloaded() {
  try {
    return localStorage.getItem(STORAGE_KEYS.OCR_DOWNLOADED) === 'true';
  } catch {
    return false;
  }
}

/** Starts the reader, or returns the one already started. */
function getWorker() {
  if (!workerPromise) {
    // Each reader version has its own folder (scripts/ocrAssets.js), so a cached old one is never mixed in.
    const base = `${import.meta.env.BASE_URL}${OCR_DIR}/${import.meta.env.VITE_OCR_VERSION}/`;
    workerPromise = import('tesseract.js')
      .then(({ createWorker, OEM }) =>
        createWorker(OCR_LANGUAGE, OEM.LSTM_ONLY, {
          workerPath: `${base}worker.min.js`,
          corePath: `${base}core`,
          langPath: `${base}lang`,
          // The service worker already keeps the files (`ocr` cache): no second copy in IndexedDB.
          cacheMethod: 'none',
        }),
      )
      .then((worker) => {
        try {
          localStorage.setItem(STORAGE_KEYS.OCR_DOWNLOADED, 'true');
        } catch {
          // Private mode: the note is only shown again next time.
        }
        return worker;
      })
      .catch((error) => {
        workerPromise = null;
        throw error;
      });
  }
  return workerPromise;
}

/**
 * Reads the text of a photo on the phone.
 * @param {Blob} photo - the photo
 * @returns {Promise<string>} the text, line by line
 */
export async function readText(photo) {
  const worker = await getWorker();
  const { data } = await worker.recognize(photo);
  return data.text;
}

/** Stops the reader and frees its memory (it takes tens of MB); the next read starts it again. */
export async function releaseTextReader() {
  const pending = workerPromise;
  workerPromise = null;
  if (!pending) return;
  try {
    await (await pending).terminate();
  } catch {
    // It never started: nothing to free.
  }
}
