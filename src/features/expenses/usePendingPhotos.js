import { useCallback, useEffect, useRef, useState } from 'react';

import { addExpensePhoto } from '../../lib/photos/expensePhotoApi.js';
import { EXPENSE_PHOTO_LIMIT_HINT } from '../../constants/photos.js';
import { PHOTO_ERRORS, shrinkPhoto } from '../../lib/photos/shrinkPhoto.js';

/** Why picked files were not kept, beyond {@link PHOTO_ERRORS}: more files than room. */
export const PENDING_PHOTO_ERRORS = Object.freeze({ ...PHOTO_ERRORS, LIMIT: 'limit' });

/**
 * @typedef {object} PendingPhoto - a picked photo that is not stored yet
 * @property {string} key - the photo's id, made on the phone; the same on every upload try
 * @property {boolean} isReady - shrunk and ready to upload; false while it is being prepared
 * @property {string | null} previewUrl - local link to the shrunk photo, once ready
 * @property {import('../../lib/photos/shrinkPhoto.js').ShrunkPhoto | null} photo - the shrunk photo
 */

/**
 * Photos picked on the expense pages before they are uploaded. Each picked file is shrunk on the
 * phone, one at a time (large photos take a lot of memory). Files beyond the room left, files that
 * are not pictures and pictures that stay too large are dropped, and their reasons are kept in
 * `errors` until the next pick.
 * @returns {{
 *   photos: PendingPhoto[],
 *   errors: string[],
 *   isPreparing: boolean,
 *   add: (files: File[], room: number) => Promise<void>,
 *   remove: (key: string) => void,
 *   keepOnly: (keys: string[]) => void,
 * }} `errors` are reasons from {@link PENDING_PHOTO_ERRORS}, each once
 */
export function usePendingPhotos() {
  const [photos, setPhotos] = useState([]);
  const [errors, setErrors] = useState([]);
  const previewUrls = useRef(new Map());
  // The latest list, for callbacks that run after an upload (their render may be stale).
  const photosRef = useRef(photos);
  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Local links hold the photo in memory: let them go when the page closes.
  useEffect(() => {
    const urls = previewUrls.current;
    return () => {
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const dropPreviews = useCallback((keys) => {
    for (const key of keys) {
      const url = previewUrls.current.get(key);
      if (url) URL.revokeObjectURL(url);
      previewUrls.current.delete(key);
    }
  }, []);

  const add = useCallback(async (files, room) => {
    const reasons = new Set();
    if (files.length > room) reasons.add(PENDING_PHOTO_ERRORS.LIMIT);
    const kept = files
      .slice(0, Math.max(0, room))
      .map((file) => ({ file, key: crypto.randomUUID() }));
    setErrors([...reasons]);
    setPhotos((current) => [
      ...current,
      ...kept.map(({ key }) => ({ key, isReady: false, previewUrl: null, photo: null })),
    ]);

    for (const { file, key } of kept) {
      try {
        const photo = await shrinkPhoto(file);
        const previewUrl = URL.createObjectURL(photo.blob);
        previewUrls.current.set(key, previewUrl);
        setPhotos((current) =>
          current.map((item) =>
            item.key === key ? { key, isReady: true, previewUrl, photo } : item,
          ),
        );
      } catch (error) {
        reasons.add(error.reason ?? PENDING_PHOTO_ERRORS.NOT_IMAGE);
        setErrors([...reasons]);
        setPhotos((current) => current.filter((item) => item.key !== key));
      }
    }
  }, []);

  const remove = useCallback(
    (key) => {
      dropPreviews([key]);
      setPhotos((current) => current.filter((item) => item.key !== key));
    },
    [dropPreviews],
  );

  const keepOnly = useCallback(
    (keys) => {
      const keep = new Set(keys);
      dropPreviews(photosRef.current.filter((item) => !keep.has(item.key)).map((item) => item.key));
      setPhotos((current) => current.filter((item) => keep.has(item.key)));
    },
    [dropPreviews],
  );

  return {
    photos,
    errors,
    isPreparing: photos.some((item) => !item.isReady),
    add,
    remove,
    keepOnly,
  };
}

/**
 * Uploads the ready pending photos of an expense, one after another, and goes on after a failure.
 * A photo the database refuses because the expense already has 20 is dropped, not retried.
 * @param {string} familyId - the family
 * @param {string} expenseId - the saved expense
 * @param {PendingPhoto[]} photos - pending photos; ones still being prepared are skipped
 * @returns {Promise<{ failed: string[], limitReached: boolean }>} keys of the photos to try
 *   again, and whether some were dropped for the limit
 */
export async function uploadPendingPhotos(familyId, expenseId, photos) {
  const failed = [];
  let limitReached = false;
  for (const item of photos.filter((pending) => pending.isReady)) {
    try {
      await addExpensePhoto(familyId, expenseId, item.key, item.photo);
    } catch (error) {
      if (error?.hint === EXPENSE_PHOTO_LIMIT_HINT) limitReached = true;
      else failed.push(item.key);
    }
  }
  return { failed, limitReached };
}
