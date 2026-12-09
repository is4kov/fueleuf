import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import LanguageSelect from '../../components/language/LanguageSelect.jsx';
import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { isStandalone } from '../../lib/pwa/platform.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './HomePage.module.css';

/**
 * Home screen. A placeholder until the dashboard lands (#11, #14).
 * The language picker moves to Settings later. In a browser tab it links to the install guide.
 * @returns {JSX.Element} the home page
 */
export default function HomePage() {
  const { t } = useTranslation([NAMESPACES.HOME, NAMESPACES.INSTALL]);
  usePageTitle();

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{APP_NAME}</h1>
      <p className={styles.lead}>{t('placeholder')}</p>
      {!isStandalone() && (
        <Link className={styles.link} to={ROUTES.INSTALL}>
          {t('install:homeLink')}
        </Link>
      )}
      <LanguageSelect />
    </main>
  );
}
