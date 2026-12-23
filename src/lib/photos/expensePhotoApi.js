import { supabase } from '../supabase/client.js';
import { unwrap } from '../supabase/unwrap.js';
import { photoFileUrls, removePhotoFiles, uploadPhotoFile } from './photoStorage.js';

/**
 * @typedef {object} ExpensePhoto - a stored photo of an expense
 * @property {string} id
 * @property {string} storagePath - relative path of the file
 * @property {string | null} createdBy - user id of who added it; null when a script added it
 * @property {number} width - in pixels
 * @property {number} height - in pixels
 * @property {string | null} url - link that shows it, null when the file is missing
 */

/**
 * The photos of an expense, oldest first, with links that show them.
 * @param {string} expenseId - the expense
 * @returns {Promise<ExpensePhoto[]>}
 */
export async function fetchExpensePhotos(expenseId) {
  const rows = unwrap(
    await supabase
      .from('expense_photos')
      .select('id, storage_path, created_by, width, height')
      .eq('expense_id', expenseId)
      .order('created_at')
      .order('id'),
  );
  const urls = await photoFileUrls(rows.map((row) => row.storage_path));
  return rows.map((row) => ({
    id: row.id,
    storagePath: row.storage_path,
    createdBy: row.created_by,
    width: row.width,
    height: row.height,
    url: urls.get(row.storage_path) ?? null,
  }));
}

/** Postgres code for a row that is already there. */
const UNIQUE_VIOLATION = '23505';

/**
 * Stores a shrunk photo for an expense: lists it first (the database makes the path and checks
 * the 20-photo limit), then uploads the file. The caller picks the photo's id once and passes the
 * same id on every try, so a retry finishes the earlier attempt instead of adding a second row:
 * a listing that is already there and a file that is already there both count as done. A failed
 * try leaves its listing in place for the retry; {@link discardExpensePhotos} removes it when the
 * user gives up.
 * @param {string} familyId - the family
 * @param {string} expenseId - the expense
 * @param {string} photoId - the photo's id, the same on every try
 * @param {import('./shrinkPhoto.js').ShrunkPhoto} photo - the shrunk photo
 * @returns {Promise<void>}
 */
export async function addExpensePhoto(familyId, expenseId, photoId, { blob, width, height }) {
  const { error } = await supabase.from('expense_photos').insert({
    id: photoId,
    family_id: familyId,
    expense_id: expenseId,
    size_bytes: blob.size,
    width,
    height,
  });
  if (error && error.code !== UNIQUE_VIOLATION) throw error;
  const row = unwrap(
    await supabase.from('expense_photos').select('storage_path').eq('id', photoId).single(),
  );
  await uploadPhotoFile(row.storage_path, blob);
}

/**
 * Removes photos whose upload the user gave up on: their files (if any reached the storage) and
 * their listings. Best effort: what cannot be removed now shows as "not available" on the edit
 * page, where whoever may delete it (after 24 hours only the admin) can remove it by hand.
 * @param {string[]} photoIds - the photos' ids
 * @returns {Promise<void>}
 */
export async function discardExpensePhotos(photoIds) {
  if (photoIds.length === 0) return;
  const { data } = await supabase
    .from('expense_photos')
    .select('id, storage_path')
    .in('id', photoIds);
  for (const row of data ?? []) {
    try {
      await deleteExpensePhoto({ id: row.id, storagePath: row.storage_path });
    } catch {
      // Left for the user to remove on the edit page.
    }
  }
}

/**
 * Deletes a photo for good: the file first (its access rule needs the listing), then the listing.
 * When the user may not delete it (#60), the storage quietly keeps the file and the database refuses
 * the listing (42501, hint `expense_change_closed`), so this rejects and the photo stays. If the
 * connection drops between the two steps, the listing stays as "not available" and can be removed
 * on the edit page.
 * @param {Pick<ExpensePhoto, 'id' | 'storagePath'>} photo - the photo
 * @returns {Promise<void>}
 */
export async function deleteExpensePhoto({ id, storagePath }) {
  await removePhotoFiles([storagePath]);
  unwrap(await supabase.from('expense_photos').delete().eq('id', id));
}
