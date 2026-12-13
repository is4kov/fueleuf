import { useQuery } from '@tanstack/react-query';

import { PHOTO_URL_LIFETIME_SECONDS } from '../../constants/photos.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { fetchExpensePhotos } from './expensePhotoApi.js';

/** Photo links are refetched well before they stop working. */
const PHOTOS_STALE_MS = (PHOTO_URL_LIFETIME_SECONDS * 1000) / 2;

/**
 * The photos of an expense with links that show them (cached for half the links' lifetime).
 * @param {string | undefined} familyId - the family; the query waits until it is known
 * @param {string | undefined} expenseId - the expense; nothing is loaded without one
 * @param {{ enabled?: boolean }} [options] - `enabled: false` waits, e.g. until details are opened
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./expensePhotoApi.js').ExpensePhoto[]>}
 */
export function useExpensePhotos(familyId, expenseId, { enabled = true } = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.expensePhotos(familyId, expenseId),
    queryFn: () => fetchExpensePhotos(expenseId),
    staleTime: PHOTOS_STALE_MS,
    enabled: Boolean(enabled && familyId && expenseId),
  });
}
