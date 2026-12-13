import {
  EXPENSE_PHOTOS_BUCKET,
  PHOTO_MIME_TYPE,
  PHOTO_URL_LIFETIME_SECONDS,
} from '../../constants/photos.js';
import { supabase } from '../supabase/client.js';
import { unwrap } from '../supabase/unwrap.js';

/*
 * The only place that talks to the photo file storage (Supabase Storage today). Everything else
 * knows a photo by its relative path (`expense_photos.storage_path`). Moving the files to another
 * storage means copying them under the same paths and rewriting these three functions.
 */

/** Storage's answer when the file is already there (sent as `statusCode`, sometimes as `status`). */
const ALREADY_EXISTS = '409';

/**
 * Uploads a photo file. An existing file is never replaced: finding one counts as done, so an
 * upload whose reply was lost can simply be tried again.
 * @param {string} path - relative path, e.g. `<family>/<expense>/<photo>.jpg`
 * @param {Blob} blob - the JPEG
 * @returns {Promise<void>}
 */
export async function uploadPhotoFile(path, blob) {
  const { error } = await supabase.storage
    .from(EXPENSE_PHOTOS_BUCKET)
    .upload(path, blob, { contentType: PHOTO_MIME_TYPE, upsert: false });
  if (error && String(error.statusCode ?? error.status) !== ALREADY_EXISTS) throw error;
}

/**
 * Links that show the photo files, valid for {@link PHOTO_URL_LIFETIME_SECONDS}.
 * @param {string[]} paths - relative paths
 * @returns {Promise<Map<string, string>>} link by path; a missing file has no entry
 */
export async function photoFileUrls(paths) {
  if (paths.length === 0) return new Map();
  const rows = unwrap(
    await supabase.storage
      .from(EXPENSE_PHOTOS_BUCKET)
      .createSignedUrls(paths, PHOTO_URL_LIFETIME_SECONDS),
  );
  return new Map(
    rows.filter((row) => row.signedUrl && !row.error).map((row) => [row.path, row.signedUrl]),
  );
}

/**
 * Deletes photo files for good. A file that is already gone is not an error.
 * @param {string[]} paths - relative paths
 * @returns {Promise<void>}
 */
export async function removePhotoFiles(paths) {
  if (paths.length === 0) return;
  unwrap(await supabase.storage.from(EXPENSE_PHOTOS_BUCKET).remove(paths));
}
