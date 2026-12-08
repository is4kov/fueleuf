import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '../../constants/routes.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './ErrorPage.module.css';

/**
 * Shown for any path that matches no route.
 * @returns {JSX.Element} the 404 page
 */
export default function NotFoundPage() {
  const { t } = useTranslation();
  usePageTitle(t('notFound.title'));

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('notFound.title')}</h1>
      <p>{t('notFound.text')}</p>
      <Link className={styles.link} to={ROUTES.HOME}>
        {t('actions.goHome')}
      </Link>
    </main>
  );
}
