import { useQuery } from '@tanstack/react-query';

import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { fetchVehicles } from './vehicleApi.js';

/**
 * Every car of a family, archived ones included (cached).
 * @param {string | undefined} familyId - the family; the query waits until it is known
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./vehicleApi.js').Vehicle[]>}
 */
export function useVehicles(familyId) {
  return useQuery({
    queryKey: QUERY_KEYS.vehicles(familyId),
    queryFn: () => fetchVehicles(familyId),
    enabled: Boolean(familyId),
  });
}

/**
 * One car of a family, read from the same cache as {@link useVehicles}.
 * @param {string | undefined} familyId - the family
 * @param {string} vehicleId - the car
 * @returns {import('@tanstack/react-query').UseQueryResult<import('./vehicleApi.js').Vehicle | null>}
 *   `data` is null when the family has no such car
 */
export function useVehicle(familyId, vehicleId) {
  return useQuery({
    queryKey: QUERY_KEYS.vehicles(familyId),
    queryFn: () => fetchVehicles(familyId),
    enabled: Boolean(familyId),
    select: (vehicles) => vehicles.find((vehicle) => vehicle.id === vehicleId) ?? null,
  });
}
