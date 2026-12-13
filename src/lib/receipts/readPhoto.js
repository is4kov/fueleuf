/**
 * Reads expense values from one photo on the phone: the receipt QR code first, then the text.
 */
import { readFiscalQr } from './fiscalQr.js';
import { parseReceiptText } from './parseReceiptText.js';
import { readText } from './textReader.js';

/**
 * Draws a photo into pixels for the QR reader.
 * @param {Blob} photo - JPEG photo
 * @returns {Promise<ImageData>}
 */
async function toImageData(photo) {
  const bitmap = await createImageBitmap(photo);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

/**
 * Reads the values of one photo. The fiscal QR code, when there is one, beats the text for the
 * date and the total: it is exact, while text reading can mistake a digit.
 * @param {Blob} photo - the shrunk photo
 * @returns {Promise<import('./parseReceiptText.js').ReceiptValues>}
 * @throws when the text reader cannot be loaded or fails
 */
export async function readPhoto(photo) {
  const qr = await toImageData(photo)
    .then(readFiscalQr)
    .catch(() => null);
  const values = parseReceiptText(await readText(photo));
  return {
    ...values,
    expenseDate: qr?.expenseDate ?? values.expenseDate,
    amountMinor: qr?.amountMinor ?? values.amountMinor,
  };
}
