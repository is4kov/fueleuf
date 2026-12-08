import { useTranslation } from 'react-i18next';
import { useRegisterSW } from 'virtual:pwa-register/react';

import { UPDATE_CHECK_INTERVAL_MS } from '../constants/pwa.js';
import styles from './UpdatePrompt.module.css';

/**
 * Starts a periodic update check, so an installed app that stays open for days still finds new versions.
 * @param {string} _url - service worker URL (unused)
 * @param {ServiceWorkerRegistration | undefined} registration - the registration, if the browser has one
 */
const scheduleUpdateChecks = (_url, registration) => {
  if (!registration) return;
  setInterval(() => {
    if (!navigator.onLine) return;
    // A failed check (network drop, server error) is harmless: the next interval retries.
    registration.update().catch(() => {});
  }, UPDATE_CHECK_INTERVAL_MS);
};

/**
 * "New version available" prompt. Registers the service worker and, when a new version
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
