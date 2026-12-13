import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE_PX } from '../../constants/limits.js';
import { PHOTO_JPEG_QUALITIES, PHOTO_MIME_TYPE } from '../../constants/photos.js';

/** Why a picked file cannot be kept: locale keys use the same names (`photos.errors.<reason>`). */
export const PHOTO_ERRORS = Object.freeze({
  /** The file is not a picture the phone can open. */
  NOT_IMAGE: 'notImage',
  /** Even the smallest JPEG step is above the size limit. */
  TOO_LARGE: 'tooLarge',
});

/**
 * @typedef {object} ShrunkPhoto - a photo ready to upload
 * @property {Blob} blob - JPEG file
 * @property {number} width - in pixels
 * @property {number} height - in pixels
 */

/**
 * The size of a picture scaled down to fit a square of `maxSide`, keeping its shape. A smaller
 * picture keeps its size: photos are never scaled up.
 * @param {number} width - in pixels
 * @param {number} height - in pixels
 * @param {number} [maxSide] - longest side allowed, in pixels
 * @returns {{ width: number, height: number }} whole pixels, at least 1
 */
export function fitWithin(width, height, maxSide = PHOTO_MAX_SIDE_PX) {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/** Encodes a canvas as JPEG; resolves null when the browser cannot. */
function toJpeg(canvas, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, PHOTO_MIME_TYPE, quality));
}

/**
 * Shrinks a picked photo on the phone: at most {@link PHOTO_MAX_SIDE_PX} on the long side, saved
 * as JPEG with the first quality step that fits {@link PHOTO_MAX_BYTES}. The photo is turned the
 * way the camera held it (EXIF orientation) and loses its other EXIF data (place, time, device).
 * @param {File} file - the picked file
 * @returns {Promise<ShrunkPhoto>}
 * @throws {Error & { reason: string }} with `reason` from {@link PHOTO_ERRORS}
 */
export async function shrinkPhoto(file) {
  if (!file.type.startsWith('image/')) throw photoError(PHOTO_ERRORS.NOT_IMAGE);
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (cause) {
    throw photoError(PHOTO_ERRORS.NOT_IMAGE, cause);
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  // JPEG has no transparency: a white page behind keeps transparent parts readable.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();

  for (const quality of PHOTO_JPEG_QUALITIES) {
    const blob = await toJpeg(canvas, quality);
    if (blob && blob.size <= PHOTO_MAX_BYTES) return { blob, width, height };
  }
  throw photoError(PHOTO_ERRORS.TOO_LARGE);
}

/** An error with a {@link PHOTO_ERRORS} reason. */
function photoError(reason, cause) {
  return Object.assign(new Error(`Photo not kept: ${reason}`, { cause }), { reason });
}
