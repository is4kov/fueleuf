import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { detectPlatform, isStandalone, PLATFORMS } from '../../lib/pwa/platform.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './InstallPage.module.css';

/** Which guides to show per platform: the phone's own, or both on a computer. */
const GUIDES_BY_PLATFORM = Object.freeze({
  [PLATFORMS.IOS]: [PLATFORMS.IOS],
  [PLATFORMS.ANDROID]: [PLATFORMS.ANDROID],
  [PLATFORMS.OTHER]: [PLATFORMS.IOS, PLATFORMS.ANDROID],
});

/**
 * "Add to Home Screen" guide. Shows the steps for the phone it is opened on (both on a computer),
 * or a short note when the app already runs installed.
 * @returns {JSX.Element} the install page
 */
export default function InstallPage() {
  const { t } = useTranslation(NAMESPACES.INSTALL);
  usePageTitle(t('title'));

  const platform = detectPlatform(navigator.userAgent, navigator.maxTouchPoints);
  const installed = isStandalone();

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('title')}</h1>
      {installed ? (
        <p>{t('installed')}</p>
      ) : (
        <>
          <p className={styles.lead}>{t('lead')}</p>
          {GUIDES_BY_PLATFORM[platform].map((guide) => (
            <section key={guide} className={styles.guide} aria-labelledby={`install-${guide}`}>
              <h2 id={`install-${guide}`} className={styles.guideTitle}>
                {t(`${guide}.title`)}
              </h2>
              <ol className={styles.steps}>
                {t(`${guide}.steps`, { returnObjects: true }).map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
          ))}
        </>
      )}
      <Link className={styles.link} to={ROUTES.HOME}>
        {t('common:actions.goHome')}
      </Link>
    </main>
  );
}
