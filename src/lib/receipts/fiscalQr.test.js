import { describe, expect, it } from 'vitest';

import { FISCAL_QR_HOST } from '../../constants/photos.js';
import { parseFiscalQr } from './fiscalQr.js';

const TODAY = '2026-12-13';
const link = (params, host = `cabinet.${FISCAL_QR_HOST}`) =>
  `https://${host}/cashregs/check?id=receipt-a&${params}`;

describe('parseFiscalQr', () => {
  it('reads the date and the total of a fiscal receipt link', () => {
    expect(parseFiscalQr(link('date=20261213&time=101500&sm=2205.97'), TODAY)).toEqual({
      expenseDate: '2026-12-13',
      amountMinor: 220597,
    });
  });

  it('keeps one value when the other is missing or wrong', () => {
    expect(parseFiscalQr(link('date=20261232&sm=10.50'), TODAY)).toEqual({
      expenseDate: null,
      amountMinor: 1050,
    });
    expect(parseFiscalQr(link('date=20261201&sm=abc'), TODAY)).toEqual({
      expenseDate: '2026-12-01',
      amountMinor: null,
    });
  });

  it('skips a future or too old date', () => {
    expect(parseFiscalQr(link('date=20261214'), TODAY)).toBeNull();
    expect(parseFiscalQr(link('date=19991231'), TODAY)).toBeNull();
  });

  it('returns null for codes that are not such links', () => {
    expect(parseFiscalQr('note-a', TODAY)).toBeNull();
    expect(parseFiscalQr(link('x=1'), TODAY)).toBeNull();
    expect(parseFiscalQr(link('date=20261201&sm=10.50', 'promo.example'), TODAY)).toBeNull();
    expect(parseFiscalQr(link('date=20261201', `evil${FISCAL_QR_HOST}`), TODAY)).toBeNull();
  });
});
