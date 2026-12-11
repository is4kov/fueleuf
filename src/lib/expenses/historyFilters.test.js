import { describe, expect, it } from 'vitest';

import {
  historyDateRange,
  isRangeReversed,
  readHistoryFilters,
  writeHistoryFilters,
} from './historyFilters.js';

const read = (query) => readHistoryFilters(new URLSearchParams(query));

describe('readHistoryFilters', () => {
  it('opens on all cars and the last 30 days', () => {
    expect(read('')).toEqual({ carId: null, period: 'last30', from: null, to: null });
  });

  it('reads the car, the period and custom dates', () => {
    expect(read('car=car-1&period=custom&from=2026-01-01&to=2026-02-28')).toEqual({
      carId: 'car-1',
      period: 'custom',
      from: '2026-01-01',
      to: '2026-02-28',
    });
  });

  it('falls back on unknown periods and ignores broken or unused dates', () => {
    expect(read('period=week').period).toBe('last30');
    expect(read('period=custom&from=2026-02-30&to=yesterday')).toMatchObject({
      from: null,
      to: null,
    });
    expect(read('period=year&from=2026-01-01')).toMatchObject({ period: 'year', from: null });
  });
});

describe('writeHistoryFilters', () => {
  it('leaves the defaults out', () => {
    const params = writeHistoryFilters({ carId: null, period: 'last30', from: null, to: null });

    expect(params.toString()).toBe('');
  });

  it('writes what was chosen and reads back the same', () => {
    const filters = { carId: 'car-1', period: 'custom', from: '2026-01-01', to: null };

    expect(read(writeHistoryFilters(filters).toString())).toEqual(filters);
  });

  it('drops dates of a period that is not custom', () => {
    const params = writeHistoryFilters({
      carId: null,
      period: 'month',
      from: '2026-01-01',
      to: '2026-01-31',
    });

    expect(params.toString()).toBe('period=month');
  });
});

describe('historyDateRange', () => {
  const today = '2026-03-05';
  const range = (period, from = null, to = null) =>
    historyDateRange({ carId: null, period, from, to }, today);

  it('covers the last 30 days with today, across months', () => {
    expect(range('last30')).toEqual({ from: '2026-02-04', to: today });
  });

  it('starts this month and this year on their first day', () => {
    expect(range('month')).toEqual({ from: '2026-03-01', to: today });
    expect(range('year')).toEqual({ from: '2026-01-01', to: today });
  });

  it('has no limits for all time, and the chosen days for custom', () => {
    expect(range('all')).toEqual({ from: null, to: null });
    expect(range('custom', '2025-06-01', null)).toEqual({ from: '2025-06-01', to: null });
  });
});

describe('isRangeReversed', () => {
  it('is true only when both days are set and the start is later', () => {
    expect(isRangeReversed({ from: '2026-02-01', to: '2026-01-31' })).toBe(true);
    expect(isRangeReversed({ from: '2026-01-31', to: '2026-01-31' })).toBe(false);
    expect(isRangeReversed({ from: '2026-02-01', to: null })).toBe(false);
  });
});
