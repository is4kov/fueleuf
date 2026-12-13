import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { EXPENSE_PHOTOS_MAX } from '../../constants/limits.js';
import styles from './ExpensePages.module.css';
import PhotoField from './PhotoField.jsx';

/**
 * Shown in place of the form when the expense was saved but some photos did not upload: the
 * photos that failed, "Try again" and "Continue without them". The expense is not saved again.
 * Photos the database refused for the 20-photo limit are gone already; a note says so.
 * @param {object} props
 * @param {import('./usePendingPhotos.js').PendingPhoto[]} props.pending - the photos that failed
 * @param {boolean} props.limitReached - some photos were dropped for the limit
 * @param {(key: string) => void} props.onRemove - drops one of them
 * @param {boolean} props.isPending - the upload is running again
 * @param {() => void} props.onRetry - uploads them again
 * @param {() => void} props.onSkip - leaves without them
 * @returns {JSX.Element} the section
 */
export default function PhotoUploadRetry({
  pending,
  limitReached,
  onRemove,
  isPending,
  onRetry,
  onSkip,
}) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const messageRef = useRef(null);

  // The form is gone: move the focus to the news, so a screen reader reads it.
  useEffect(() => {
    messageRef.current?.focus();
  }, []);

  return (
    <section className={styles.section}>
      <p ref={messageRef} tabIndex={-1} role="alert">
        {pending.length > 0
          ? t('photos.uploadFailed', { count: pending.length })
          : t('photos.errors.limit', { max: EXPENSE_PHOTOS_MAX })}
      </p>
      {pending.length > 0 && limitReached && (
        <FormAlert>{t('photos.errors.limit', { max: EXPENSE_PHOTOS_MAX })}</FormAlert>
      )}
      <PhotoField pending={pending} onRemovePending={onRemove} isBusy={isPending} />
      <div className={styles.actions}>
        {pending.length > 0 && (
          <Button disabled={isPending} onClick={onRetry}>
            {t('photos.retry')}
          </Button>
        )}
        <Button variant="secondary" disabled={isPending} onClick={onSkip}>
          {t('photos.skip')}
        </Button>
      </div>
    </section>
  );
}
