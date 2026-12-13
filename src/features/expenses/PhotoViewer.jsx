import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import styles from './PhotoViewer.module.css';

/**
 * A stored photo full size, in a modal dialog over the page, with previous and next buttons when
 * there are several. Escape or "Close" closes it; the focus then goes back where it was.
 * @param {object} props
 * @param {import('../../lib/photos/expensePhotoApi.js').ExpensePhoto[]} props.photos - photos to page through
 * @param {number} props.startIndex - the photo shown first
 * @param {() => void} props.onClose - called when the dialog closes
 * @returns {JSX.Element} the dialog
 */
export default function PhotoViewer({ photos, startIndex, onClose }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const titleId = useId();
  const dialogRef = useRef(null);
  const [index, setIndex] = useState(startIndex);
  const photo = photos[Math.min(index, photos.length - 1)];
  const number = index + 1;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal?.();
    return () => dialog?.close?.();
  }, []);

  if (!photo) return null;
  return (
    <dialog ref={dialogRef} className={styles.viewer} aria-labelledby={titleId} onClose={onClose}>
      <div className={styles.header}>
        <h2 className={styles.title} id={titleId}>
          {t('photos.viewer.title', { number, total: photos.length })}
        </h2>
        <Button variant="secondary" onClick={onClose}>
          {t('photos.viewer.close')}
        </Button>
      </div>
      {photo.url ? (
        <img
          className={styles.image}
          src={photo.url}
          alt={t('photos.photo', { number })}
          width={photo.width}
          height={photo.height}
        />
      ) : (
        <p className={styles.missing}>{t('photos.missing')}</p>
      )}
      {photos.length > 1 && (
        <div className={styles.nav}>
          <Button variant="secondary" disabled={index === 0} onClick={() => setIndex(index - 1)}>
            {t('photos.viewer.previous')}
          </Button>
          <Button
            variant="secondary"
            disabled={index === photos.length - 1}
            onClick={() => setIndex(index + 1)}
          >
            {t('photos.viewer.next')}
          </Button>
        </div>
      )}
    </dialog>
  );
}
