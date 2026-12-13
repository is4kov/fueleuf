import { supabase } from '../supabase/client.js';
import { unwrap } from '../supabase/unwrap.js';
import { photoFileUrls, removePhotoFiles, uploadPhotoFile } from './photoStorage.js';

/**
 * @typedef {object} ExpensePhoto - a stored photo of an expense
 * @property {string} id
 * @property {string} storagePath - relative path of the file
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
      .select('id, storage_path, width, height')
      .eq('expense_id', expenseId)
      .order('created_at')
      .order('id'),
  );
  const urls = await photoFileUrls(rows.map((row) => row.storage_path));
  return rows.map((row) => ({
    id: row.id,
    storagePath: row.storage_path,
    width: row.width,
    height: row.height,
    url: urls.get(row.storage_path) ?? null,
  }));
}

/**
 * Stores a shrunk photo for an expense: lists it first (the database makes the path and checks
 * the 20-photo limit), then uploads the file. If the upload fails, the listing is taken back.
 * @param {string} familyId - the family
 * @param {string} expenseId - the expense
 * @param {import('./shrinkPhoto.js').ShrunkPhoto} photo - the shrunk photo
 * @returns {Promise<void>}
 */
export async function addExpensePhoto(familyId, expenseId, { blob, width, height }) {
  const row = unwrap(
    await supabase
      .from('expense_photos')
      .insert({
        id: crypto.randomUUID(),
        family_id: familyId,
        expense_id: expenseId,
        size_bytes: blob.size,
        width,
        height,
      })
      .select('id, storage_path')
      .single(),
  );
  try {
    await uploadPhotoFile(row.storage_path, blob);
  } catch (error) {
    await supabase.from('expense_photos').delete().eq('id', row.id);
    throw error;
  }
}

/**
 * Deletes a photo for good: the file first (its access rule needs the listing), then the listing.
 * @param {Pick<ExpensePhoto, 'id' | 'storagePath'>} photo - the photo
 * @returns {Promise<void>}
 */
export async function deleteExpensePhoto({ id, storagePath }) {
  await removePhotoFiles([storagePath]);
  unwrap(await supabase.from('expense_photos').delete().eq('id', id));
}
