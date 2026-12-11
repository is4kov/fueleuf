import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './CarsPage.module.css';

/**
 * Shown on a car's pages when the family has no car with that id (a stale or foreign link).
 * @returns {JSX.Element} the page
 */
export default function CarNotFound() {
  const { t } = useTranslation(NAMESPACES.CARS);
  usePageTitle(t('title'));

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('title')}</h1>
      <p>{t('details.notFound')}</p>
      <Link className={styles.link} to={ROUTES.CARS}>
        {t('details.back')}
      </Link>
    </main>
  );
}
