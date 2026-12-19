/**
 * Who can be an expense's driver (#57): one of the car's drivers. The person adding it is the
 * driver unless they tick "someone else's expense"; if they do not drive the car, they must pick
 * one of its drivers. An edited entry keeps its driver while its car stays, even one who no longer
 * drives it or has left the family (the database checks the driver only when it or the car changes).
 * @param {object} options
 * @param {Array<{ value: string, label: string }>} options.members - names of the members who may
 *   be the driver
 * @param {string} options.memberId - the signed-in member
 * @param {string[] | null} options.carDriverIds - members who drive the chosen car; null while no
 *   car is chosen (the person adding it is the driver until then)
 * @param {string | null} [options.keptDriverId] - an edited entry's driver, while its car stays
 * @returns {{ canBeSelf: boolean, others: Array<{ value: string, label: string }> }} whether the
 *   signed-in member may be the driver, and the other members to offer, in the members' order
 */
export function driverChoices({ members, memberId, carDriverIds, keptDriverId = null }) {
  if (carDriverIds === null) return { canBeSelf: true, others: [] };
  const allowed = new Set(carDriverIds);
  if (keptDriverId) allowed.add(keptDriverId);
  return {
    canBeSelf: allowed.has(memberId),
    others: members.filter((member) => member.value !== memberId && allowed.has(member.value)),
  };
}
