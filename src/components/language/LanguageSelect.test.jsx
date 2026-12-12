import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { STORAGE_KEYS } from '../../constants/storage.js';
import { getA11yViolations } from '../../test/axe.js';
import LanguageSelect from './LanguageSelect.jsx';
import { tt } from '../../test/i18n.js';

/**
 * A language's name in that language itself, as `Intl` gives it (the picker shows these).
 * @param {string} locale - supported locale, e.g. `uk-UA`
 * @returns {string} the native language name
 */
const nativeName = (locale) =>
  new Intl.DisplayNames([locale], { type: 'language' }).of(new Intl.Locale(locale).language);

describe('LanguageSelect', () => {
  it('switches the language, saves the choice and updates <html lang>', async () => {
    const user = userEvent.setup();
    render(<LanguageSelect />);

    await user.selectOptions(screen.getByLabelText(tt('common:language.label')), 'en-US');

    expect(await screen.findByLabelText(tt('common:language.label', { lng: 'en-US' }))).toHaveValue(
      'en-US',
    );
    expect(localStorage.getItem(STORAGE_KEYS.LANGUAGE)).toBe('en-US');
    expect(document.documentElement.lang).toBe('en-US');
  });

  it('labels Ukrainian as UA, never UK', () => {
    render(<LanguageSelect />);
    expect(screen.getByRole('option', { name: `UA · ${nativeName('uk-UA')}` })).toHaveValue(
      'uk-UA',
    );
    expect(screen.getByRole('option', { name: `US · ${nativeName('en-US')}` })).toHaveValue(
      'en-US',
    );
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<LanguageSelect />);
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
