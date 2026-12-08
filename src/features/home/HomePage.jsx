import { useTranslation } from 'react-i18next';

import LanguageSelect from '../../components/language/LanguageSelect.jsx';
import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './HomePage.module.css';

/**
 * Home screen. A placeholder until the dashboard lands (#11, #14).
 * The language picker moves to Settings later.
 * @returns {JSX.Element} the home page
 */
export default function HomePage() {
  const { t } = useTranslation(NAMESPACES.HOME);
  usePageTitle();

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{APP_NAME}</h1>
      <p className={styles.lead}>{t('placeholder')}</p>
      <LanguageSelect />
    </main>
  );
}
