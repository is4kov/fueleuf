import { useTranslation } from 'react-i18next';

import styles from './LoadingScreen.module.css';

/**
 * Full-page placeholder while the session or family is being loaded. Announced politely.
 * @returns {JSX.Element} the loading state
 */
export default function LoadingScreen() {
  const { t } = useTranslation();
  return (
    <div className={styles.screen} role="status">
      <span className={styles.spinner} aria-hidden="true" />
      <span className={styles.text}>{t('loading')}</span>
    </div>
  );
}
