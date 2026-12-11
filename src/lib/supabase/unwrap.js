/**
 * Throws the Supabase error, if any, so TanStack Query sees a failed request.
 * @template T
 * @param {{ data: T, error: Error | null }} result - supabase-js result
 * @returns {T} the data
 */
export function unwrap({ data, error }) {
  if (error) throw error;
  return data;
}

/**
 * Like `unwrap`, for an UPDATE that ends in `.select(...)`: row-level security skips rows the user
 * may not change without an error, so no row back means the change was refused.
 * @template T
 * @param {{ data: T[] | null, error: Error | null }} result - supabase-js result
 * @returns {T[]} the changed rows
 * @throws {{ code: '42501' }} when no row was changed (the same code as a refused change)
 */
export function unwrapChanged(result) {
  const rows = unwrap(result);
  if (!rows?.length) throw Object.assign(new Error('No row was changed'), { code: '42501' });
  return rows;
}
