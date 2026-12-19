import { describe, expect, it } from 'vitest';

import { driverChoices } from './driverChoices.js';

const MEMBERS = [
  { value: 'member-1', label: 'member-a' },
  { value: 'member-2', label: 'member-b' },
  { value: 'member-3', label: 'member-c' },
];
const pick = (options) => driverChoices({ members: MEMBERS, memberId: 'member-1', ...options });

describe('driverChoices', () => {
  it("offers the car's other drivers to one of its drivers", () => {
    expect(pick({ carDriverIds: ['member-3', 'member-1'] })).toEqual({
      canBeSelf: true,
      others: [MEMBERS[2]],
    });
  });

  it('makes someone who does not drive the car pick one of its drivers', () => {
    expect(pick({ carDriverIds: ['member-2'] })).toEqual({
      canBeSelf: false,
      others: [MEMBERS[1]],
    });
  });

  it('lets the person adding it be the driver while no car is chosen', () => {
    expect(pick({ carDriverIds: null })).toEqual({ canBeSelf: true, others: [] });
  });

  it("keeps an edited entry's driver who no longer drives the car", () => {
    expect(pick({ carDriverIds: ['member-2'], keptDriverId: 'member-3' }).others).toEqual([
      MEMBERS[1],
      MEMBERS[2],
    ]);
    expect(pick({ carDriverIds: ['member-2'], keptDriverId: 'member-1' }).canBeSelf).toBe(true);
  });
});
