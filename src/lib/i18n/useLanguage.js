import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '../../constants/i18n.js';

/**
 * Current UI language and a way to switch it. The choice is saved in localStorage
 * by the language detector, so it survives app restarts.
 * @returns {{ language: string, languages: readonly string[], setLanguage: (language: string) => Promise<void> }}
 *   `language` is the active code, `languages` the supported codes, `setLanguage` switches and saves
 */
export function useLanguage() {
  const { i18n } = useTranslation();
  const setLanguage = useCallback(
    async (language) => {
      await i18n.changeLanguage(language);
    },
    [i18n],
  );

  return {
    language: i18n.resolvedLanguage ?? DEFAULT_LANGUAGE,
    languages: SUPPORTED_LANGUAGES,
    setLanguage,
  };
}
