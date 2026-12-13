/** Photo storage. The database keeps only paths relative to this bucket (`expense_photos.storage_path`). */

/** Supabase Storage bucket of expense photos (private; migration `expense_photos_storage`). */
export const EXPENSE_PHOTOS_BUCKET = 'expense-photos';

/** The only file type stored: photos are re-encoded as JPEG on the phone. */
export const PHOTO_MIME_TYPE = 'image/jpeg';

/** JPEG quality steps tried in turn until a photo fits `PHOTO_MAX_BYTES` (limits.js). */
export const PHOTO_JPEG_QUALITIES = Object.freeze([0.7, 0.55, 0.4]);

/** Seconds a photo link stays valid. Links are cached a bit shorter (see `usePhotoUrls`). */
export const PHOTO_URL_LIFETIME_SECONDS = 3600;
