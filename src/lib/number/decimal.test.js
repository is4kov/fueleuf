import { describe, expect, it } from 'vitest';

import { decimalToInput, minorUnitsToInput, parseDecimal, parseMinorUnits } from './decimal.js';

describe('parseDecimal', () => {
  it.each([
    ['45,67', 45.67],
    ['45.67', 45.67],
    ['1 250,5', 1250.5],
    ['1\u00a0250', 1250],
    ['1\u202f250,00', 1250],
    ['0', 0],
    [',5', 0.5],
    ['12,', 12],
    ['  7 ', 7],
  ])('reads %j as %d', (text, expected) => {
    expect(parseDecimal(text)).toBe(expected);
  });

  it('gives null for blank text', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('   ')).toBeNull();
  });

  it.each(['abc', '-5', '1,2,3', '1.2.3', '1e3', '12,345', '.', '1,5 л'])('rejects %j', (text) => {
    expect(parseDecimal(text)).toBeNaN();
  });

  it('takes the number of decimals allowed', () => {
    expect(parseDecimal('1,234', 3)).toBe(1.234);
    expect(parseDecimal('1,5', 0)).toBeNaN();
    expect(parseDecimal('15', 0)).toBe(15);
  });
});

describe('parseMinorUnits', () => {
  it.each([
    ['1250,50', 125_050],
    ['1 250,5', 125_050],
    ['0,07', 7],
    ['19.99', 1_999],
    ['2000', 200_000],
    // 0.1 + 0.2 style float errors must not show up.
    ['1,15', 115],
    ['4,35', 435],
  ])('reads %j as %d kopiyky', (text, expected) => {
    expect(parseMinorUnits(text)).toBe(expected);
  });

  it('gives null for blank and NaN for anything else', () => {
    expect(parseMinorUnits('')).toBeNull();
    expect(parseMinorUnits('12,345')).toBeNaN();
    expect(parseMinorUnits('ten')).toBeNaN();
  });
});

describe('minorUnitsToInput', () => {
  it('writes kopiyky in the language, without group spaces', () => {
    expect(minorUnitsToInput(125_050, 'uk-UA')).toBe('1250,50');
    expect(minorUnitsToInput(125_050, 'en-US')).toBe('1250.50');
    expect(minorUnitsToInput(120_000, 'uk-UA')).toBe('1200');
  });

  it('round-trips through parseMinorUnits', () => {
    for (const kop of [1, 99, 100, 125_050, 99_999_999]) {
      expect(parseMinorUnits(minorUnitsToInput(kop, 'uk-UA'))).toBe(kop);
    }
  });
});

describe('decimalToInput', () => {
  it('writes a decimal in the language', () => {
    expect(decimalToInput(45.5, 'uk-UA')).toBe('45,5');
    expect(decimalToInput(1045.25, 'en-US')).toBe('1045.25');
  });
});
