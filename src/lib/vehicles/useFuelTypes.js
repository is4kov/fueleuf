import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { fetchFuelTypes } from './vehicleApi.js';

/**
 * Every fuel the app knows (cached for the session: the list changes only with a migration).
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./vehicleApi.js').FuelType[]>}
 */
export function useFuelTypes() {
  return useQuery({
    queryKey: QUERY_KEYS.fuelTypes(),
    queryFn: fetchFuelTypes,
    staleTime: Infinity,
  });
}
