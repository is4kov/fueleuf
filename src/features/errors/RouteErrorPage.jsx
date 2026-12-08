import { useTranslation } from 'react-i18next';
import { Link, useRouteError } from 'react-router';

import { ROUTES } from '../../constants/routes.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './ErrorPage.module.css';

/**
 * Error boundary for the route tree: a friendly message instead of a blank screen
 * when a page throws or fails to load. Details go to the console in development only.
 * @returns {JSX.Element} the error page
 */
export default function RouteErrorPage() {
  const error = useRouteError();
  const { t } = useTranslation();
  usePageTitle(t('errors.unexpected.title'));

  if (import.meta.env.DEV) console.error(error);

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('errors.unexpected.title')}</h1>
      <p>{t('errors.unexpected.text')}</p>
      <Link className={styles.link} to={ROUTES.HOME} reloadDocument>
        {t('actions.goHome')}
      </Link>
    </main>
  );
}
