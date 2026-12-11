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
