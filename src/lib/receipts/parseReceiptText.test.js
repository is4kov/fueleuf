import { describe, expect, it } from 'vitest';

import words from '../../locales/receipts/UA.json';

import { parseReceiptText } from './parseReceiptText.js';

// Receipt words come from the data file (no UI language in tests); numbers are made up.
const TODAY = '2026-12-13';
const fuelWord = (key) => words.fuels.find((fuel) => fuel.key === key).stems[0];
const [PAY, , , SUM] = words.totalPhrases;
const [TAX] = words.ignoredLineStems;
const [BONUS] = words.bonusStems;
const [ODO_LOCAL, ODO_LATIN, KM, KM_LATIN] = words.odometerStems;
const [, LOCAL_X, STAR] = words.multiplySigns;
const [LITER] = words.quantityUnits;

/** Writes receipt words with Latin look-alike letters, as a photo reader sometimes does. */
const toLatin = (text) =>
  Object.entries(words.lookalikes).reduce(
    (result, [latin, local]) => result.replaceAll(local, latin),
    text,
  );

const parse = (lines) => parseReceiptText(lines.join('\n'), { today: TODAY });

describe('parseReceiptText', () => {
  it('reads quantity, price, fuel, total and date when quantity × price matches an amount', () => {
    expect(
      parse([
        'station-a',
        '14-11-18 10:15',
        '29.34 x 34.09',
        `${fuelWord('petrol')} A-95 1000.20`,
        `${SUM} 1000.20`,
        `${TAX} 20% 166.70`,
      ]),
    ).toEqual({
      expenseDate: '2018-11-14',
      amountMinor: 100020,
      quantity: 29.34,
      pricePerUnitMinor: 3409,
      fuelType: 'petrol',
      odometerCandidates: [],
      hasBonusLine: false,
    });
  });

  it('accepts commas, a star or the local multiply sign, and a unit after the quantity', () => {
    expect(parse([`31,95${STAR} 48,29`, `${fuelWord('petrol')} 1542,87`])).toMatchObject({
      quantity: 31.95,
      pricePerUnitMinor: 4829,
      amountMinor: 154287,
    });
    expect(parse([`26,61 ${LITER} ${LOCAL_X} 82,90`, 'item-a 2205,97'])).toMatchObject({
      quantity: 26.61,
      pricePerUnitMinor: 8290,
    });
    expect(parse([`22,18 ${LOCAL_X.toUpperCase()} 26,45`, '586,66A'])).toMatchObject({
      quantity: 22.18,
    });
  });

  it('rounds a quantity with three decimals to the form precision', () => {
    expect(parse(['26,610 x 82,90', '2205,97'])).toMatchObject({ quantity: 26.61 });
  });

  it('does not trust quantity and price when their product is printed nowhere', () => {
    expect(parse(['29.34 x 34.09', '999.99'])).toMatchObject({
      quantity: null,
      pricePerUnitMinor: null,
      fuelType: null,
      amountMinor: null,
    });
  });

  it('finds the fuel name in Latin look-alike letters and picks the nearest fuel', () => {
    const lpg = toLatin(fuelWord('lpg'));
    expect(parse(['22,18 x 26,45', `${lpg} 586,66`])).toMatchObject({ fuelType: 'lpg' });
    expect(parse([fuelWord('diesel'), '10,00 x 50,00', '500,00'])).toMatchObject({
      fuelType: 'diesel',
    });
  });

  it('prefers the "to pay" total over the fuel line and skips tax and bonus lines', () => {
    expect(
      parse([
        '40,00 x 50,00',
        `${fuelWord('petrol')} 2000,00`,
        `${BONUS} -100,00`,
        `${SUM} 2000,00`,
        `${PAY} 1900,00`,
      ]),
    ).toMatchObject({ amountMinor: 190000, quantity: 40 });
  });

  it('reads a total printed on the line after its word, unless that line is a tax line', () => {
    expect(parse([PAY, '1 250,50'])).toMatchObject({ amountMinor: 125050 });
    expect(parse([PAY, `${TAX} 20% 166,70`])).toMatchObject({ amountMinor: null });
  });

  it('never reads part of a date as an amount', () => {
    // 13.12 × 1,00 would match "13.12" inside the date.
    expect(parse(['13.12.2026', '13,12 x 1,00'])).toMatchObject({ quantity: null });
  });

  it('notes a receipt that mentions bonuses', () => {
    expect(parse([`${BONUS} 15,43`])).toMatchObject({ hasBonusLine: true });
  });

  it('reads day-first and year-first dates and skips impossible or future ones', () => {
    expect(parse(['31.02.2026', '10/05/18'])).toMatchObject({ expenseDate: '2018-05-10' });
    expect(parse(['2026-12-01'])).toMatchObject({ expenseDate: '2026-12-01' });
    expect(parse(['14.12.2026', '01.01.1999'])).toMatchObject({ expenseDate: null });
  });

  it('lists odometer candidates only next to an odometer mark', () => {
    expect(
      parse([`${ODO_LATIN.toUpperCase()} 136953${KM}`, '12345', `450 ${KM_LATIN}`]),
    ).toMatchObject({
      odometerCandidates: [136953, 12345],
    });
    expect(parse([ODO_LOCAL, '125132'])).toMatchObject({ odometerCandidates: [125132] });
    expect(parse(['receipt-no 1234567'])).toMatchObject({ odometerCandidates: [] });
  });

  it('returns nothing for text without receipt data', () => {
    expect(parse(['note-a'])).toEqual({
      expenseDate: null,
      amountMinor: null,
      quantity: null,
      pricePerUnitMinor: null,
      fuelType: null,
      odometerCandidates: [],
      hasBonusLine: false,
    });
  });
});
