import { ImagePlus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import gridStyles from '../../components/expenses/PhotoGrid.module.css';
import FormAlert from '../../components/form/FormAlert.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { EXPENSE_PHOTOS_MAX } from '../../constants/limits.js';
import styles from './PhotoField.module.css';

/**
 * The photos of an expense in a form: stored ones, picked ones waiting for upload, and the
 * "Add photos" button. The button opens the phone's own menu (take a photo, photo library or a
 * file); several photos can be picked at once. A picked photo is removed at once; a stored one is
 * deleted for good after a question. Without `onAdd` the button and the counter are left out
 * (e.g. when retrying failed uploads).
 * @param {object} props
 * @param {import('../../lib/photos/expensePhotoApi.js').ExpensePhoto[]} [props.stored] - photos already saved
 * @param {import('./usePendingPhotos.js').PendingPhoto[]} props.pending - picked, not uploaded yet
 * @param {string[]} [props.errors] - why picked files were dropped (`PENDING_PHOTO_ERRORS`)
 * @param {(files: File[], room: number) => void} [props.onAdd] - called with the picked files and the room left
 * @param {(key: string) => void} props.onRemovePending - removes a picked photo
 * @param {(photo: import('../../lib/photos/expensePhotoApi.js').ExpensePhoto) => void} [props.onDeleteStored]
 *   - deletes a stored photo for good, once the user confirms
 * @param {(photo: import('../../lib/photos/expensePhotoApi.js').ExpensePhoto) => boolean} [props.canDeleteStored]
 *   - whether the user may delete this stored photo; the others get no remove button
 * @param {(index: number) => void} [props.onOpenStored] - opens a stored photo full size
 * @param {boolean} [props.isBusy] - something is being saved: buttons wait
 * @param {boolean} [props.isAddBlocked] - adding waits (e.g. until the stored photos are counted)
 * @param {string} [props.error] - why loading or deleting stored photos failed (translated)
 * @param {Record<string, import('./usePhotoReading.js').ReadingNote>} [props.readingNotes] - how
 *   reading each picked photo went, by key; given only where photos fill the form (new expense)
 * @returns {JSX.Element} the field
 */
export default function PhotoField({
  stored = [],
  pending,
  errors = [],
  onAdd,
  onRemovePending,
  onDeleteStored,
  canDeleteStored = () => true,
  onOpenStored,
  isBusy = false,
  isAddBlocked = false,
  error,
  readingNotes,
}) {
  const { t, i18n } = useTranslation(NAMESPACES.EXPENSES);
  const id = useId();
  const [askingId, setAskingId] = useState(null);
  const questionRef = useRef(null);
  const count = stored.length + pending.length;
  const room = EXPENSE_PHOTOS_MAX - count;
  const asking = stored.find((photo) => photo.id === askingId);
  const cannotAdd = room <= 0 || isBusy || isAddBlocked;

  useEffect(() => {
    if (askingId) questionRef.current?.focus();
  }, [askingId]);

  const pick = (event) => {
    const files = [...event.target.files];
    // Clearing the input lets the same file be picked again after removing it.
    event.target.value = '';
    if (files.length > 0) onAdd(files, room);
  };

  return (
    <fieldset className={styles.field}>
      <legend className={styles.legend}>{t('photos.title')}</legend>
      <p className={styles.hint} id={`${id}-hint`}>
        {t('photos.hint')}
      </p>
      {readingNotes && (
        <p className={styles.hint} id={`${id}-reading`}>
          {t('photos.reading.hint')}
        </p>
      )}

      {count > 0 && (
        <ul className={gridStyles.grid}>
          {stored.map((photo, index) => {
            const number = index + 1;
            const image = photo.url ? (
              <img
                className={gridStyles.image}
                src={photo.url}
                alt={t('photos.photo', { number })}
                width={photo.width}
                height={photo.height}
              />
            ) : (
              <span className={gridStyles.placeholder}>{t('photos.missing')}</span>
            );
            return (
              <li key={photo.id} className={gridStyles.item}>
                {onOpenStored && photo.url ? (
                  <button
                    type="button"
                    className={gridStyles.open}
                    aria-label={t('photos.open', { number })}
                    onClick={() => onOpenStored(index)}
                  >
                    {image}
                  </button>
                ) : (
                  image
                )}
                {onDeleteStored && canDeleteStored(photo) && (
                  <button
                    type="button"
                    className={styles.remove}
                    aria-label={t('photos.remove', { number })}
                    disabled={isBusy}
                    onClick={() => setAskingId(photo.id)}
                  >
                    <X aria-hidden="true" size={20} />
                  </button>
                )}
              </li>
            );
          })}
          {pending.map((item, index) => {
            const number = stored.length + index + 1;
            return (
              <li key={item.key} className={gridStyles.item}>
                {item.isReady ? (
                  <img
                    className={gridStyles.image}
                    src={item.previewUrl}
                    alt={t('photos.photo', { number })}
                    width={item.photo.width}
                    height={item.photo.height}
                  />
                ) : (
                  <span className={gridStyles.placeholder} role="status">
                    {t('photos.preparing')}
                  </span>
                )}
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={t('photos.remove', { number })}
                  disabled={isBusy}
                  onClick={() => onRemovePending(item.key)}
                >
                  <X aria-hidden="true" size={20} />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {readingNotes && (
        <ReadingNotes
          notes={pending.map((item, index) => ({
            number: stored.length + index + 1,
            note: readingNotes[item.key],
          }))}
          language={i18n.resolvedLanguage}
        />
      )}

      {asking && (
        <div className={styles.confirm}>
          <p ref={questionRef} tabIndex={-1}>
            {t('photos.deleteQuestion')}
          </p>
          <div className={styles.actions}>
            <Button
              disabled={isBusy}
              onClick={() => {
                onDeleteStored(asking);
                setAskingId(null);
              }}
            >
              {t('photos.deleteConfirm')}
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={() => setAskingId(null)}>
              {t('common:actions.cancel')}
            </Button>
          </div>
        </div>
      )}
      <FormAlert>{error}</FormAlert>

      {onAdd && (
        <div className={styles.addRow}>
          <label
            className={[styles.add, cannotAdd && styles.addDisabled].filter(Boolean).join(' ')}
          >
            <ImagePlus aria-hidden="true" size={20} />
            {t('photos.add')}
            <input
              className={styles.fileInput}
              type="file"
              accept="image/*"
              multiple
              disabled={cannotAdd}
              aria-describedby={[`${id}-hint`, readingNotes && `${id}-reading`, `${id}-count`]
                .filter(Boolean)
                .join(' ')}
              onChange={pick}
            />
          </label>
          <span className={styles.count} id={`${id}-count`}>
            {t('photos.count', { count, max: EXPENSE_PHOTOS_MAX })}
          </span>
        </div>
      )}
      <FormAlert>
        {errors.length > 0 &&
          errors
            .map((reason) => t(`photos.errors.${reason}`, { max: EXPENSE_PHOTOS_MAX }))
            .join(' ')}
      </FormAlert>
    </fieldset>
  );
}

/**
 * How reading each picked photo went, announced to screen readers as it changes.
 * @param {object} props
 * @param {Array<{ number: number, note?: import('./usePhotoReading.js').ReadingNote }>} props.notes
 *   - photo numbers with their notes (photos not read yet have none)
 * @param {string} props.language - locale, for joining the found field names
 * @returns {JSX.Element} the list (empty while nothing was read)
 */
function ReadingNotes({ notes, language }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const list = new Intl.ListFormat(language, { type: 'conjunction' });
  const text = ({ status, fields }) =>
    t(`photos.reading.${status}`, {
      fields: list.format(fields.map((name) => t(`photos.reading.fields.${name}`))),
    });
  return (
    <div role="status">
      <ul className={styles.notes}>
        {notes
          .filter(({ note }) => note)
          .map(({ number, note }) => (
            <li key={number}>{t('photos.reading.photoNote', { number, note: text(note) })}</li>
          ))}
      </ul>
    </div>
  );
}
