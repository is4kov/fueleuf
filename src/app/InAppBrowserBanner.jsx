import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  buildOpenInBrowserUrl,
  detectPlatform,
  isInAppBrowser,
  isStandalone,
  PLATFORMS,
} from '../lib/pwa/platform.js';
import styles from './InAppBrowserBanner.module.css';

/** States of the "Copy link" action, used as keys of the status message. */
const COPY_STATUS = Object.freeze({ IDLE: 'idle', COPIED: 'copied', FAILED: 'copyFailed' });

/**
 * Banner for links opened inside a messenger's built-in browser (Telegram, Viber, Instagram...),
 * where the app cannot be installed. It asks to open the page in Safari or Chrome, with a direct
 * open-in-browser link where the phone supports one, and a copy-link fallback.
 * Renders nothing in a regular browser or in the installed app.
 * @returns {JSX.Element | null} the banner, or null
 */
export default function InAppBrowserBanner() {
  const { t } = useTranslation();
  const [copyStatus, setCopyStatus] = useState(COPY_STATUS.IDLE);

  const { userAgent, maxTouchPoints } = navigator;
  // The installed iOS app has no `Safari/` token either, so rule it out first.
  if (isStandalone() || !isInAppBrowser(userAgent, maxTouchPoints)) return null;

  const platform = detectPlatform(userAgent, maxTouchPoints);
  const openUrl = buildOpenInBrowserUrl(new URL(window.location.href), platform);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopyStatus(COPY_STATUS.COPIED);
    } catch {
      setCopyStatus(COPY_STATUS.FAILED);
    }
  };

  return (
    <section className={styles.banner} aria-label={t('inAppBrowser.label')}>
      <p>{t(`inAppBrowser.text.${platform}`)}</p>
      <div className={styles.actions}>
        {openUrl && platform !== PLATFORMS.OTHER && (
          <a className={styles.primary} href={openUrl}>
            {t(`inAppBrowser.open.${platform}`)}
          </a>
        )}
        <button className={styles.secondary} type="button" onClick={copyLink}>
          {t('inAppBrowser.copy')}
        </button>
      </div>
      <p className={styles.status} role="status">
        {copyStatus !== COPY_STATUS.IDLE && t(`inAppBrowser.${copyStatus}`)}
      </p>
    </section>
  );
}
