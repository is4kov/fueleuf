import { useEffect, useRef, useState } from 'react';

import { readPhoto } from '../../lib/receipts/readPhoto.js';
import { isTextReaderDownloaded, releaseTextReader } from '../../lib/receipts/textReader.js';
import { foundFields, mergeReadValues } from './photoReading.js';

/** Where reading a photo stands; locale keys use the same names (`photos.reading.<status>`). */
export const READING_STATUS = Object.freeze({
  /** The text reader is being downloaded (first read on this phone). */
  PREPARING: 'preparing',
  READING: 'reading',
  FOUND: 'found',
  NOTHING: 'nothing',
  FAILED: 'failed',
});

/**
 * @typedef {object} ReadingNote - how reading one photo went
 * @property {string} status - from {@link READING_STATUS}
 * @property {string[]} fields - form fields the photo found values for (status `found`)
 */

/**
 * Reads every picked photo on the phone, one after another, as soon as it is ready (shrunk).
 * Photos removed before their turn are skipped. Values of a photo already read stay in the form
 * after it is removed (they are marked "from photo" for checking). When the page closes, reads
 * still queued are dropped and the text reader is stopped, to free its memory.
 * @param {import('./usePendingPhotos.js').PendingPhoto[]} photos - the picked photos
 * @returns {{
 *   notes: Record<string, ReadingNote>,
 *   values: import('../../lib/receipts/parseReceiptText.js').ReceiptValues | null,
 * }} a note per photo key, and the values of all photos joined (the first photo wins)
 */
export function usePhotoReading(photos) {
  const [notes, setNotes] = useState({});
  const [values, setValues] = useState(null);
  const started = useRef(new Set());
  const queue = useRef(Promise.resolve());
  const present = useRef(new Set());
  const isActive = useRef(true);

  useEffect(() => {
    present.current = new Set(photos.map((item) => item.key));
  }, [photos]);

  useEffect(() => {
    isActive.current = true;
    return () => {
      isActive.current = false;
      releaseTextReader();
    };
  }, []);

  useEffect(() => {
    const note = (key, status, fields = []) =>
      setNotes((current) => ({ ...current, [key]: { status, fields } }));

    const read = async ({ key, photo }) => {
      if (!isActive.current || !present.current.has(key)) return;
      note(key, isTextReaderDownloaded() ? READING_STATUS.READING : READING_STATUS.PREPARING);
      try {
        const result = await readPhoto(photo.blob);
        if (!present.current.has(key)) return;
        const fields = foundFields(result);
        note(key, fields.length > 0 ? READING_STATUS.FOUND : READING_STATUS.NOTHING, fields);
        if (fields.length > 0) setValues((current) => mergeReadValues(current, result));
      } catch {
        note(key, READING_STATUS.FAILED);
      }
    };

    for (const item of photos) {
      if (!item.isReady || started.current.has(item.key)) continue;
      started.current.add(item.key);
      queue.current = queue.current.then(() => read(item));
    }
  }, [photos]);

  return { notes, values };
}
