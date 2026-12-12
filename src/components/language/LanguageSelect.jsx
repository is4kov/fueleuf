import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '../../lib/i18n/useLanguage.js';
import styles from './LanguageSelect.module.css';

/**
 * Option text for a locale: its region code, then the language's name in that language itself
 * (from `Intl.DisplayNames`), e.g. `UA · <name>`. The region makes Ukrainian unmistakable (never "UK"),
 * and the native name lets people find their language whatever language is active.
 * @param {string} locale - supported locale, e.g. `uk-UA`
 * @returns {string} the option text
 */
const optionLabel = (locale) => {
  const { language, region } = new Intl.Locale(locale);
  const name = new Intl.DisplayNames([locale], { type: 'language' }).of(language);
  return `${region} · ${name}`;
};

/**
 * Labelled drop-down that switches the UI language.
 * @returns {JSX.Element} the language picker
 */
export default function LanguageSelect() {
  const { t } = useTranslation();
  const { language, languages, setLanguage } = useLanguage();
  const id = useId();

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {t('language.label')}
      </label>
      <select
        className={styles.select}
        id={id}
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
      >
        {languages.map((code) => (
          <option key={code} value={code} lang={code}>
            {optionLabel(code)}
          </option>
        ))}
      </select>
    </div>
  );
}
