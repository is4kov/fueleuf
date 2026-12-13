import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NAMESPACES } from '../../constants/i18n.js';
import { useExpensePhotos } from '../../lib/photos/useExpensePhotos.js';
import styles from './PhotoField.module.css';
import PhotoViewer from './PhotoViewer.jsx';

/**
 * The photos of a saved expense as small previews; tapping one opens it full size. Loads them only
 * while shown (the history list renders it once an entry is opened).
 * @param {object} props
 * @param {string} props.familyId - the family
 * @param {string} props.expenseId - the expense
 * @returns {JSX.Element} the previews
 */
export default function ExpensePhotoGallery({ familyId, expenseId }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const photos = useExpensePhotos(familyId, expenseId);
  const [openIndex, setOpenIndex] = useState(null);

  if (photos.isPending) return <p className={styles.hint}>{t('common:loading')}</p>;
  if (photos.error) return <p className={styles.hint}>{t('photos.errors.loadFailed')}</p>;
  return (
    <>
      <ul className={styles.grid}>
        {photos.data.map((photo, index) => (
          <li key={photo.id} className={styles.item}>
            {photo.url ? (
              <button
                type="button"
                className={styles.open}
                aria-label={t('photos.open', { number: index + 1 })}
                onClick={() => setOpenIndex(index)}
              >
                <img
                  className={styles.image}
                  src={photo.url}
                  alt={t('photos.photo', { number: index + 1 })}
                  width={photo.width}
                  height={photo.height}
                />
              </button>
            ) : (
              <span className={styles.placeholder}>{t('photos.missing')}</span>
            )}
          </li>
        ))}
      </ul>
      {openIndex !== null && (
        <PhotoViewer
          photos={photos.data}
          startIndex={openIndex}
          onClose={() => setOpenIndex(null)}
        />
      )}
    </>
  );
}
