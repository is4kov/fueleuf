import { describe, expect, it } from 'vitest';

import { EXPENSE_CHANGE_HOURS } from '../../constants/limits.js';
import { MEMBER_ROLES } from '../../constants/family.js';
import { canChangeExpense } from './canChangeExpense.js';

const ADDED_AT = new Date('2026-12-10T08:00:00Z');
const HOUR_MS = 60 * 60 * 1000;
/** The moment `hours` after the entry was added. */
const after = (hours) => new Date(ADDED_AT.getTime() + hours * HOUR_MS);
const entry = (createdBy = 'user-1') => ({ createdBy, createdAt: ADDED_AT.toISOString() });
const member = { userId: 'user-1', role: MEMBER_ROLES.MEMBER };
const admin = { userId: 'user-2', role: MEMBER_ROLES.ADMIN };

describe('canChangeExpense', () => {
  it('lets the author change their entry until the limit ends', () => {
    expect(canChangeExpense(entry(), member, after(0))).toBe(true);
    expect(canChangeExpense(entry(), member, after(EXPENSE_CHANGE_HOURS - 0.01))).toBe(true);
    expect(canChangeExpense(entry(), member, after(EXPENSE_CHANGE_HOURS))).toBe(false);
    expect(canChangeExpense(entry(), member, after(EXPENSE_CHANGE_HOURS * 30))).toBe(false);
  });

  it('never lets a member change an entry someone else added', () => {
    expect(canChangeExpense(entry('user-3'), member, after(0))).toBe(false);
    expect(canChangeExpense(entry(null), member, after(0))).toBe(false);
  });

  it('lets the admin change any entry at any time', () => {
    expect(canChangeExpense(entry('user-3'), admin, after(EXPENSE_CHANGE_HOURS * 400))).toBe(true);
    expect(canChangeExpense(entry(null), admin, after(EXPENSE_CHANGE_HOURS * 400))).toBe(true);
  });

  it('refuses while the user or their role is not known', () => {
    expect(canChangeExpense(entry(), { userId: undefined, role: undefined }, after(0))).toBe(false);
  });
});
