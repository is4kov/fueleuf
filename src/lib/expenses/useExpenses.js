import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '../../constants/queryKeys.js';
import {
  fetchExpense,
  fetchExpenseCategories,
  fetchLatestExpenses,
  fetchOdometerNeighbors,
} from './expenseApi.js';

/**
 * Every expense category key (cached for the session: the list changes only with a migration).
 * @returns {import('@tanstack/react-query').UseQueryResult<string[]>}
 */
export function useExpenseCategories() {
  return useQuery({
    queryKey: QUERY_KEYS.expenseCategories(),
    queryFn: fetchExpenseCategories,
    staleTime: Infinity,
  });
}

/**
 * One expense (cached).
 * @param {string | undefined} familyId - the family; the query waits until it is known
 * @param {string} expenseId - the expense
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./expenseApi.js').Expense | null>}
 *   `data` is null when there is no such expense or it was deleted
 */
export function useExpense(familyId, expenseId) {
  return useQuery({
    queryKey: QUERY_KEYS.expense(familyId, expenseId),
    queryFn: () => fetchExpense(expenseId),
    enabled: Boolean(familyId),
  });
}

/**
 * Query options for the odometer readings around a date, shared by {@link useOdometerNeighbors}
 * and the form's submit check (`queryClient.fetchQuery`), so both use one cache entry.
 * @param {string | undefined} familyId - the family
 * @param {string} vehicleId - the car
 * @param {string} date - ISO date
 * @param {string} [excludeId] - the expense being edited
 */
export function odometerNeighborsQuery(familyId, vehicleId, date, excludeId) {
  return {
    queryKey: QUERY_KEYS.odometerNeighbors(familyId, vehicleId, date, excludeId),
    queryFn: () => fetchOdometerNeighbors(vehicleId, date, excludeId),
  };
}

/**
 * The odometer readings of a car just before and after a date (cached).
 * @param {string | undefined} familyId - the family
 * @param {string} vehicleId - the car; the query waits until a car and a date are picked
 * @param {string} date - ISO date
 * @param {string} [excludeId] - the expense being edited
 * @returns {import('@tanstack/react-query').UseQueryResult<{
 *   previous: import('./expenseApi.js').OdometerEntry | null,
 *   next: import('./expenseApi.js').OdometerEntry | null,
 * }>}
 */
export function useOdometerNeighbors(familyId, vehicleId, date, excludeId) {
  return useQuery({
    ...odometerNeighborsQuery(familyId, vehicleId, date, excludeId),
    enabled: Boolean(familyId && vehicleId && date),
  });
}

/**
 * The newest expense of each category of a car (cached).
 * @param {string | undefined} familyId - the family
 * @param {string} vehicleId - the car
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./expenseApi.js').LatestExpense[]>}
 */
export function useLatestExpenses(familyId, vehicleId) {
  return useQuery({
    queryKey: QUERY_KEYS.latestExpenses(familyId, vehicleId),
    queryFn: () => fetchLatestExpenses(vehicleId),
    enabled: Boolean(familyId),
  });
}
