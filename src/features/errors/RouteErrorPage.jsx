import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouteError } from 'react-router';

import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './ErrorPage.module.css';

/** App root without the hash: following it loads the app afresh. */
const APP_ROOT_URL = import.meta.env.BASE_URL;

/**
 * Error boundary for the route tree: a friendly message instead of a blank screen
 * when a page throws or fails to load. Details go to the console in development only.
 * It replaces RootLayout, so it moves focus to its own heading, and its home link
 * loads the app afresh (a plain link to the base URL), which also recovers from a failed chunk.
 * @returns {JSX.Element} the error page
 */
export default function RouteErrorPage() {
  const error = useRouteError();
  const { t } = useTranslation();
  const headingRef = useRef(null);
  usePageTitle(t('errors.unexpected.title'));

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  if (import.meta.env.DEV) console.error(error);

  return (
    <main className={styles.page}>
      <h1 className={styles.title} ref={headingRef} tabIndex={-1}>
        {t('errors.unexpected.title')}
      </h1>
      <p>{t('errors.unexpected.text')}</p>
      <a className={styles.link} href={APP_ROOT_URL}>
        {t('actions.goHome')}
      </a>
    </main>
  );
}
