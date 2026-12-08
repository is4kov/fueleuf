import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '../lib/i18n/useLanguage.js';
import styles from './LanguageSelect.module.css';

/**
 * Name of a language in that language itself ("українська", "English"),
 * so people can find theirs whatever language is active.
 * @param {string} code - language code
 * @returns {string} the native name
 */
const nativeName = (code) => new Intl.DisplayNames([code], { type: 'language' }).of(code);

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
            {nativeName(code)}
          </option>
        ))}
      </select>
    </div>
  );
}
