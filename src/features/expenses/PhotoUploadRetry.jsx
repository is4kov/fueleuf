import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import styles from './ExpensePages.module.css';
import PhotoField from './PhotoField.jsx';

/**
 * Shown in place of the form when the expense was saved but some photos did not upload: the
 * photos that failed, "Try again" and "Continue without them". The expense is not saved again.
 * @param {object} props
 * @param {import('./usePendingPhotos.js').PendingPhoto[]} props.pending - the photos that failed
 * @param {(key: string) => void} props.onRemove - drops one of them
 * @param {boolean} props.isPending - the upload is running again
 * @param {() => void} props.onRetry - uploads them again
 * @param {() => void} props.onSkip - leaves without them
 * @returns {JSX.Element} the section
 */
export default function PhotoUploadRetry({ pending, onRemove, isPending, onRetry, onSkip }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const messageRef = useRef(null);

  // The form is gone: move the focus to the news, so a screen reader reads it.
  useEffect(() => {
    messageRef.current?.focus();
  }, []);

  return (
    <section className={styles.section}>
      <p ref={messageRef} tabIndex={-1} role="alert">
        {t('photos.uploadFailed', { count: pending.length })}
      </p>
      <PhotoField pending={pending} onRemovePending={onRemove} isBusy={isPending} />
      <div className={styles.actions}>
        <Button disabled={isPending || pending.length === 0} onClick={onRetry}>
          {t('photos.retry')}
        </Button>
        <Button variant="secondary" disabled={isPending} onClick={onSkip}>
          {t('photos.skip')}
        </Button>
      </div>
    </section>
  );
}
