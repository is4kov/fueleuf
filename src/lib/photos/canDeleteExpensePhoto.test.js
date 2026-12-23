import { describe, expect, it } from 'vitest';

import { MEMBER_ROLES } from '../../constants/family.js';
import { EXPENSE_CHANGE_HOURS } from '../../constants/limits.js';
import { canDeleteExpensePhoto } from './canDeleteExpensePhoto.js';

const ADDED_AT = new Date('2026-12-10T08:00:00Z');
const HOUR_MS = 60 * 60 * 1000;
/** The moment `hours` after the expense was added. */
const after = (hours) => new Date(ADDED_AT.getTime() + hours * HOUR_MS);
const expense = (createdBy) => ({ createdBy, createdAt: ADDED_AT.toISOString() });
const MEMBER = { userId: 'user-1', role: MEMBER_ROLES.MEMBER };
const ADMIN = { userId: 'user-9', role: MEMBER_ROLES.ADMIN };

describe('canDeleteExpensePhoto', () => {
  it('lets a member delete their own photo of their own entry until the time runs out', () => {
    const photo = { createdBy: 'user-1' };
    expect(canDeleteExpensePhoto(photo, expense('user-1'), MEMBER, after(1))).toBe(true);
    expect(
      canDeleteExpensePhoto(photo, expense('user-1'), MEMBER, after(EXPENSE_CHANGE_HOURS)),
    ).toBe(false);
  });

  it("refuses a member someone else's photo, one with no author, and one on another's entry", () => {
    const own = expense('user-1');
    expect(canDeleteExpensePhoto({ createdBy: 'user-2' }, own, MEMBER, after(1))).toBe(false);
    expect(canDeleteExpensePhoto({ createdBy: null }, own, MEMBER, after(1))).toBe(false);
    expect(
      canDeleteExpensePhoto({ createdBy: 'user-1' }, expense('user-2'), MEMBER, after(1)),
    ).toBe(false);
    expect(
      canDeleteExpensePhoto({ createdBy: null }, own, { userId: undefined, role: undefined }),
    ).toBe(false);
  });

  it('lets the admin delete any photo at any time', () => {
    expect(
      canDeleteExpensePhoto({ createdBy: null }, expense('user-1'), ADMIN, after(24 * 400)),
    ).toBe(true);
  });
});
