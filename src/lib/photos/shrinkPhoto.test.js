import { afterEach, describe, expect, it, vi } from 'vitest';

import { PHOTO_MAX_BYTES, PHOTO_MAX_SIDE_PX } from '../../constants/limits.js';
import { PHOTO_JPEG_QUALITIES, PHOTO_MIME_TYPE } from '../../constants/photos.js';
import { fitWithin, PHOTO_ERRORS, shrinkPhoto } from './shrinkPhoto.js';

describe('fitWithin', () => {
  it('scales the long side down to the limit and keeps the shape', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: PHOTO_MAX_SIDE_PX, height: 1500 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1500, height: PHOTO_MAX_SIDE_PX });
  });

  it('never scales a small photo up', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('keeps at least one pixel on a very thin picture', () => {
    expect(fitWithin(10_000, 1)).toEqual({ width: PHOTO_MAX_SIDE_PX, height: 1 });
  });
});

describe('shrinkPhoto', () => {
  const file = (type = PHOTO_MIME_TYPE) => new File([new Uint8Array([1, 2, 3])], 'photo', { type });
  const context = { fillRect: vi.fn(), drawImage: vi.fn(), fillStyle: '' };

  /** Stubs the picture decoder and the canvas; `sizes` are the JPEG sizes per quality step. */
  function stubCanvas(sizes) {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 4000, height: 3000, close: vi.fn() })),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation(function (callback, type, quality) {
        const size = sizes[PHOTO_JPEG_QUALITIES.indexOf(quality)];
        callback(new Blob([new Uint8Array(size)], { type }));
      });
    return toBlob;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('turns the photo into a JPEG that fits the size and side limits', async () => {
    const toBlob = stubCanvas([200_000]);

    const photo = await shrinkPhoto(file());

    expect(photo).toMatchObject({ width: PHOTO_MAX_SIDE_PX, height: 1500 });
    expect(photo.blob.type).toBe(PHOTO_MIME_TYPE);
    expect(toBlob).toHaveBeenCalledTimes(1);
    expect(createImageBitmap).toHaveBeenCalledWith(expect.any(File), {
      imageOrientation: 'from-image',
    });
  });

  it('lowers the quality until the photo fits', async () => {
    const toBlob = stubCanvas([PHOTO_MAX_BYTES + 1, PHOTO_MAX_BYTES]);

    const photo = await shrinkPhoto(file());

    expect(photo.blob.size).toBe(PHOTO_MAX_BYTES);
    expect(toBlob).toHaveBeenCalledTimes(2);
  });

  it('gives up when even the lowest quality is too big', async () => {
    stubCanvas(PHOTO_JPEG_QUALITIES.map(() => PHOTO_MAX_BYTES + 1));

    await expect(shrinkPhoto(file())).rejects.toMatchObject({ reason: PHOTO_ERRORS.TOO_LARGE });
  });

  it('refuses a file that is not a picture', async () => {
    await expect(shrinkPhoto(file('application/pdf'))).rejects.toMatchObject({
      reason: PHOTO_ERRORS.NOT_IMAGE,
    });
  });

  it('refuses a picture the phone cannot open', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('decode');
      }),
    );

    await expect(shrinkPhoto(file())).rejects.toMatchObject({ reason: PHOTO_ERRORS.NOT_IMAGE });
  });
});
