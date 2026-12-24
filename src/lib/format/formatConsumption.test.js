import { describe, expect, it } from 'vitest';

import { formatConsumption } from './formatConsumption.js';

describe('formatConsumption', () => {
  it('shows one digit after the point, with the separator of the language', () => {
    expect(formatConsumption(7.874, 'en-US')).toBe('7.9');
    expect(formatConsumption(8, 'en-US')).toBe('8.0');
    expect(formatConsumption(7.874, 'uk-UA')).toBe('7,9');
  });
});
