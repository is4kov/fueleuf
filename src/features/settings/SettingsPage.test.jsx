import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { signOut } from '../../lib/auth/authApi.js';
import { fetchMembership } from '../../lib/family/familyApi.js';
import i18n from '../../lib/i18n/i18n.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { tt } from '../../test/i18n.js';

vi.mock('../../lib/family/familyApi.js', () => ({ fetchMembership: vi.fn() }));
vi.mock('../../lib/auth/authApi.js', () => ({ signOut: vi.fn() }));

const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };

/** Renders the real routes at /settings for a family member. */
async function renderSettings() {
  const result = renderWithProviders({ routes, path: '/settings', session: SESSION });
  await screen.findByRole('heading', { level: 1, name: tt('settings:title') });
  return result;
}

describe('SettingsPage', () => {
  beforeEach(() => {
    fetchMembership.mockResolvedValue({
      id: 'member-1',
      displayName: 'member-a',
      role: 'member',
      family: { id: 'family-1', name: 'family-a' },
    });
    signOut.mockResolvedValue(undefined);
  });

  it('shows the name and email, and is the current tab', async () => {
    await renderSettings();

    expect(screen.getByText('member-a')).toBeInTheDocument();
    expect(screen.getByText('driver@example.com')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('common:nav.settings') })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('switches the language', async () => {
    const user = userEvent.setup();
    await renderSettings();

    await user.selectOptions(
      screen.getByRole('combobox', { name: tt('common:language.label') }),
      'en-US',
    );

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: tt('settings:title', { lng: 'en-US' }),
      }),
    ).toBeInTheDocument();
    expect(i18n.resolvedLanguage).toBe('en-US');
  });

  it('signs out', async () => {
    const user = userEvent.setup();
    await renderSettings();

    await user.click(screen.getByRole('button', { name: tt('common:actions.signOut') }));

    await waitFor(() => expect(signOut).toHaveBeenCalled());
  });

  it('says so when signing out failed', async () => {
    signOut.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    await renderSettings();

    await user.click(screen.getByRole('button', { name: tt('common:actions.signOut') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('settings:signOut.failed'));
  });

  it('has no accessibility violations', async () => {
    const { container } = await renderSettings();
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
