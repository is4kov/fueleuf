import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { ROUTES } from '../../constants/routes.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './ErrorPage.module.css';

/**
 * Shown on an admin-only page to a member who is not the admin.
 * @returns {JSX.Element} the "no access" page
 */
export default function NoAccessPage() {
  const { t } = useTranslation();
  usePageTitle(t('noAccess.title'));

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('noAccess.title')}</h1>
      <p>{t('noAccess.text')}</p>
      <Link className={styles.link} to={ROUTES.HOME}>
        {t('actions.goHome')}
      </Link>
    </main>
  );
}
