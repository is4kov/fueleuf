import { describe, expect, it } from 'vitest';

import { todayIsoDate } from './isoDate.js';

describe('todayIsoDate', () => {
  it('uses the local calendar day', () => {
    expect(todayIsoDate(new Date(2026, 0, 5, 0, 10))).toBe('2026-01-05');
    expect(todayIsoDate(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
});
