/** Photo storage. The database keeps only paths relative to this bucket (`expense_photos.storage_path`). */

/** Supabase Storage bucket of expense photos (private; migration `expense_photos_storage`). */
export const EXPENSE_PHOTOS_BUCKET = 'expense-photos';

/** The only file type stored: photos are re-encoded as JPEG on the phone. */
export const PHOTO_MIME_TYPE = 'image/jpeg';

/** JPEG quality steps tried in turn until a photo fits `PHOTO_MAX_BYTES` (limits.js). */
export const PHOTO_JPEG_QUALITIES = Object.freeze([0.7, 0.55, 0.4]);

/** Hint of the database error for a photo beyond the limit (trigger `expense_photos_limit`). */
export const EXPENSE_PHOTO_LIMIT_HINT = 'expense_photo_limit';

/** Seconds a photo link stays valid. Links are cached a bit shorter (see `usePhotoUrls`). */
export const PHOTO_URL_LIFETIME_SECONDS = 3600;

/** Folder of the self-hosted text reader under the app base (built by scripts/ocrAssets.js). */
export const OCR_DIR = 'ocr';

/** Language data the text reader loads (Tesseract `ukr`: Ukrainian letters, Latin digits and signs). */
export const OCR_LANGUAGE = 'ukr';

/** Host of the tax service's receipt check (and its subdomains): only its links are read as fiscal receipts. */
export const FISCAL_QR_HOST = 'tax.gov.ua';

/** Query parameters of a fiscal receipt QR link: the date (`yyyyMMdd`) and the total paid. */
export const FISCAL_QR_PARAMS = Object.freeze({ DATE: 'date', TOTAL: 'sm' });
