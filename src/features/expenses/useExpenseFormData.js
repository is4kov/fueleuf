import { useFamilyMembers } from '../../lib/family/useFamilyMembers.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { useExpenseCategories } from '../../lib/expenses/useExpenses.js';
import { useFuelTypes } from '../../lib/vehicles/useFuelTypes.js';
import { useVehicles } from '../../lib/vehicles/useVehicles.js';

/**
 * Everything the expense form offers: the family's cars, categories, fuels and active members.
 * @returns {{
 *   isPending: boolean,
 *   error: Error | null,
 *   membership: import('../../lib/family/familyApi.js').Membership | undefined,
 *   vehicles: import('../../lib/vehicles/vehicleApi.js').Vehicle[],
 *   categories: string[],
 *   fuelTypes: import('../../lib/vehicles/vehicleApi.js').FuelType[],
 *   members: import('../../lib/family/familyApi.js').FamilyMember[],
 * }} the data; the arrays are empty while loading
 */
export function useExpenseFormData() {
  const { data: membership } = useMembership();
  const familyId = membership?.family.id;
  const queries = [
    useVehicles(familyId),
    useExpenseCategories(),
    useFuelTypes(),
    useFamilyMembers(familyId),
  ];
  const [vehicles, categories, fuelTypes, members] = queries.map((query) => query.data ?? []);
  return {
    isPending: queries.some((query) => query.isPending),
    error: queries.find((query) => query.error)?.error ?? null,
    membership,
    vehicles,
    categories,
    fuelTypes,
    members,
  };
}
