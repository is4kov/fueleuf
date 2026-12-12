import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeAll } from 'vitest';

import { DEFAULT_LANGUAGE, NAMESPACES, SUPPORTED_LANGUAGES } from '../constants/i18n.js';
import i18n from '../lib/i18n/i18n.js';

// Tests run in the default language with every namespace of every language loaded, so
// components never suspend and tt() can read any language.
beforeAll(async () => {
  await i18n.changeLanguage(DEFAULT_LANGUAGE);
  await i18n.reloadResources(SUPPORTED_LANGUAGES, Object.values(NAMESPACES));
});

afterEach(async () => {
  cleanup();
  localStorage.clear();
  if (i18n.language !== DEFAULT_LANGUAGE) await i18n.changeLanguage(DEFAULT_LANGUAGE);
});
