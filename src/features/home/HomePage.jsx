import { useTranslation } from 'react-i18next';

import LanguageSelect from '../../components/LanguageSelect.jsx';
import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';

/**
 * Home screen. A placeholder until the dashboard lands (#11, #14).
 * The language picker moves to Settings later.
 * @returns {JSX.Element} the home page
 */
export default function HomePage() {
  const { t } = useTranslation(NAMESPACES.HOME);

  return (
    <main>
      <h1>{APP_NAME}</h1>
      <p>{t('placeholder')}</p>
      <LanguageSelect />
    </main>
  );
}
