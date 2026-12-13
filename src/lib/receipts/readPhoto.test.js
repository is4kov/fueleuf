import { beforeEach, describe, expect, it, vi } from 'vitest';

import words from '../../locales/receipts/UA.json';

import { readFiscalQr } from './fiscalQr.js';
import { readPhoto } from './readPhoto.js';
import { readText } from './textReader.js';

vi.mock('./textReader.js', () => ({ readText: vi.fn() }));
vi.mock('./fiscalQr.js', () => ({ readFiscalQr: vi.fn() }));

const photo = new Blob(['photo-a'], { type: 'image/jpeg' });
const TEXT = ['01.12.2026', '10,00 x 50,00', '500,00'].join('\n');

describe('readPhoto', () => {
  beforeEach(() => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 2, height: 1 }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: () => {},
      getImageData: (x, y, width, height) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
    });
    readText.mockResolvedValue(TEXT);
  });

  it('reads the values from the text when there is no QR code', async () => {
    readFiscalQr.mockResolvedValue(null);
    await expect(readPhoto(photo)).resolves.toMatchObject({
      expenseDate: '2026-12-01',
      amountMinor: 50000,
      quantity: 10,
      pricePerUnitMinor: 5000,
    });
  });

  it('takes the date and total from the QR code over the text', async () => {
    readFiscalQr.mockResolvedValue({ expenseDate: '2026-12-02', amountMinor: 49999 });
    await expect(readPhoto(photo)).resolves.toMatchObject({
      expenseDate: '2026-12-02',
      amountMinor: 49999,
      quantity: 10,
    });
  });

  it('keeps the text "to pay" total on a receipt that mentions bonuses', async () => {
    readText.mockResolvedValue(
      `${TEXT}\n${words.bonusStems[0]} -100,00\n${words.totalPhrases[0]} 400,00`,
    );
    readFiscalQr.mockResolvedValue({ expenseDate: '2026-12-02', amountMinor: 50000 });
    await expect(readPhoto(photo)).resolves.toMatchObject({
      expenseDate: '2026-12-02',
      amountMinor: 40000,
    });
  });

  it('still reads the text when the QR reader fails', async () => {
    readFiscalQr.mockRejectedValue(new Error('qr-failed'));
    await expect(readPhoto(photo)).resolves.toMatchObject({ amountMinor: 50000 });
  });

  it('fails when the text reader fails', async () => {
    readText.mockRejectedValue(new Error('reader-failed'));
    await expect(readPhoto(photo)).rejects.toThrow('reader-failed');
  });
});
