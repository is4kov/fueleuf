import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './ExpensePages.module.css';

/**
 * Shown when the family has no expense with that id: a stale or foreign link, or it was deleted.
 * @returns {JSX.Element} the page
 */
export default function ExpenseNotFound() {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  usePageTitle(t('edit.title'));

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('edit.title')}</h1>
      <p>{t('notFound')}</p>
      <Link className={styles.link} to={ROUTES.HOME}>
        {t('common:actions.goHome')}
      </Link>
    </main>
  );
}
