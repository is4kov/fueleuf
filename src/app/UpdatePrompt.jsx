import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';

import { scheduleUpdateChecks } from '../lib/pwa/scheduleUpdateChecks.js';
import styles from './UpdatePrompt.module.css';

/**
 * New version prompt (`common:update`). Registers the service worker and, when a new version
 * is waiting, asks before reloading so nobody loses a half-filled form.
 * The message sits in a polite live region, so screen readers announce it.
 * @returns {JSX.Element} the live region, with the prompt when an update is waiting
 */
export default function UpdatePrompt() {
  const { t } = useTranslation();
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: scheduleUpdateChecks });

  return (
    <div className={styles.region} role="status">
      {needRefresh && (
        <div className={styles.toast}>
          <p>{t('update.available')}</p>
          <div className={styles.actions}>
            <button className={styles.primary} type="button" onClick={() => updateServiceWorker()}>
              {t('update.reload')}
            </button>
            <button
              className={styles.secondary}
              type="button"
              onClick={() => setNeedRefresh(false)}
            >
              {t('update.later')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
