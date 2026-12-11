import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { fetchMembership } from '../../lib/family/familyApi.js';
import { createInvite, fetchActiveInvites, revokeInvite } from '../../lib/family/inviteApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';

vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  fetchFamilyMembers: vi.fn(async () => []),
}));
vi.mock('../../lib/family/inviteApi.js', () => ({
  createInvite: vi.fn(),
  fetchActiveInvites: vi.fn(),
  revokeInvite: vi.fn(),
}));

const FAMILY = { id: 'family-1', name: 'Test family' };
const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };
const NEW_INVITE = { id: 'invite-1', token: 'tok_123', expiresAt: '2026-12-12T10:00:00Z' };
const ACTIVE = {
  id: 'invite-1',
  createdAt: '2026-12-11T10:00:00Z',
  expiresAt: NEW_INVITE.expiresAt,
};
const INVITE_URL = `${window.location.origin}${window.location.pathname}#/invite/tok_123`;

/**
 * Renders the real routes at /family/invite.
 * @param {{ role?: 'admin' | 'member', state?: object }} [options]
 */
async function renderInvite({ role = 'admin', state } = {}) {
  fetchMembership.mockResolvedValue({ id: 'member-1', displayName: 'Alex', role, family: FAMILY });
  const result = renderWithProviders({
    routes,
    path: { pathname: '/family/invite', state },
    session: SESSION,
  });
  await screen.findByRole('heading', { level: 1 });
  return result;
}

/** Stubs the share sheet and clipboard. */
function mockNavigator({ share }) {
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { ...navigator, share, clipboard: { writeText } });
  return { writeText };
}

describe('InvitePage', () => {
  beforeEach(() => {
    fetchActiveInvites.mockResolvedValue([]);
    createInvite.mockResolvedValue(NEW_INVITE);
    revokeInvite.mockResolvedValue(undefined);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('creates a link and sends it through the share sheet', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    mockNavigator({ share });
    const user = userEvent.setup();
    await renderInvite();
    expect(await screen.findByText('Немає активних посилань.')).toBeInTheDocument();

    fetchActiveInvites.mockResolvedValue([ACTIVE]);
    await user.click(screen.getByRole('button', { name: 'Створити посилання' }));

    expect(createInvite).toHaveBeenCalledWith('family-1');
    expect(await screen.findByLabelText('Посилання-запрошення')).toHaveValue(INVITE_URL);
    await user.click(screen.getByRole('button', { name: 'Надіслати' }));

    expect(share).toHaveBeenCalledWith({
      title: 'FueLeuf',
      text: "Приєднуйся до сім'ї «Test family» у FueLeuf:",
      url: INVITE_URL,
    });
    expect(await screen.findByText('Посилання надіслано.')).toBeInTheDocument();
  });

  it('copies the link', async () => {
    // userEvent brings its own clipboard: set it up first, then replace the clipboard.
    const user = userEvent.setup();
    const { writeText } = mockNavigator({ share: undefined });
    fetchActiveInvites.mockResolvedValue([ACTIVE]);
    await renderInvite();

    await user.click(await screen.findByRole('button', { name: 'Створити посилання' }));
    await user.click(await screen.findByRole('button', { name: 'Скопіювати' }));

    expect(writeText).toHaveBeenCalledWith(INVITE_URL);
    expect(
      await screen.findByText('Посилання скопійовано. Вставте його в месенджер.'),
    ).toBeInTheDocument();
  });

  it('lists active links and revokes one; a revoked new link is hidden', async () => {
    mockNavigator({ share: undefined });
    fetchActiveInvites.mockResolvedValue([ACTIVE]);
    const user = userEvent.setup();
    await renderInvite();
    await user.click(await screen.findByRole('button', { name: 'Створити посилання' }));
    await screen.findByLabelText('Посилання-запрошення');

    const list = screen.getByRole('list', { name: 'Активні посилання' });
    fetchActiveInvites.mockResolvedValue([]);
    await user.click(within(list).getByRole('button', { name: /Скасувати посилання/ }));

    expect(revokeInvite.mock.calls[0][0]).toBe('invite-1');
    await waitFor(() =>
      expect(screen.queryByLabelText('Посилання-запрошення')).not.toBeInTheDocument(),
    );
    expect(screen.getByText('Немає активних посилань.')).toBeInTheDocument();
  });

  it('shows why creating failed', async () => {
    createInvite.mockRejectedValue({ code: '42501' });
    const user = userEvent.setup();
    await renderInvite();

    await user.click(await screen.findByRole('button', { name: 'Створити посилання' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('У вас немає на це прав.');
  });

  it('after onboarding, offers the way on to the app', async () => {
    await renderInvite({ state: { fromOnboarding: true } });

    expect(screen.getByRole('link', { name: 'Далі, до застосунку' })).toHaveAttribute('href', '/');
    expect(screen.queryByRole('link', { name: "Назад до сім'ї" })).not.toBeInTheDocument();
  });

  it('a member who is not the admin sees "no access"', async () => {
    await renderInvite({ role: 'member' });

    expect(screen.getByRole('heading', { level: 1, name: 'Немає доступу' })).toBeInTheDocument();
    expect(fetchActiveInvites).not.toHaveBeenCalled();
  });

  it('has no accessibility violations, also with a new link', async () => {
    mockNavigator({ share: undefined });
    fetchActiveInvites.mockResolvedValue([ACTIVE]);
    const user = userEvent.setup();
    const { container } = await renderInvite();
    await screen.findByRole('list', { name: 'Активні посилання' });
    expect(await getA11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Створити посилання' }));
    await screen.findByLabelText('Посилання-запрошення');
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
