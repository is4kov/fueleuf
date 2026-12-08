import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { STORAGE_KEYS } from '../../constants/storage.js';
import { getA11yViolations } from '../../test/axe.js';
import LanguageSelect from './LanguageSelect.jsx';

describe('LanguageSelect', () => {
  it('switches the language, saves the choice and updates <html lang>', async () => {
    const user = userEvent.setup();
    render(<LanguageSelect />);

    await user.selectOptions(screen.getByLabelText('Мова'), 'en-US');

    expect(await screen.findByLabelText('Language')).toHaveValue('en-US');
    expect(localStorage.getItem(STORAGE_KEYS.LANGUAGE)).toBe('en-US');
    expect(document.documentElement.lang).toBe('en-US');
  });

  it('labels Ukrainian as UA, never UK', () => {
    render(<LanguageSelect />);
    expect(screen.getByRole('option', { name: 'UA · українська' })).toHaveValue('uk-UA');
    expect(screen.getByRole('option', { name: 'US · English' })).toHaveValue('en-US');
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<LanguageSelect />);
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
