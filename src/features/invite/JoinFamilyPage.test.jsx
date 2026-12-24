import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { fetchMembership } from '../../lib/family/familyApi.js';
import { acceptInvite, fetchInvite } from '../../lib/family/inviteApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { tt } from '../../test/i18n.js';

vi.mock('../../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(async () => []),
  fetchReminderSettings: vi.fn(async () => ({ leadDays: 7, leadKm: 500 })),
}));
vi.mock('../../lib/family/familyApi.js', () => ({ fetchMembership: vi.fn() }));
vi.mock('../../lib/family/inviteApi.js', () => ({ fetchInvite: vi.fn(), acceptInvite: vi.fn() }));
vi.mock('../../lib/auth/authApi.js', () => ({ signOut: vi.fn() }));

const SESSION = { user: { id: 'user-2', email: 'relative@example.com' } };
const MEMBERSHIP = {
  id: 'member-2',
  displayName: 'member-b',
  role: 'member',
  family: { id: 'family-1', name: 'family-a' },
};

/**
 * Renders the real routes at an invite link.
 * @param {{ session?: object | null }} [options]
 */
const renderJoin = ({ session = SESSION } = {}) =>
  renderWithProviders({ routes, path: '/invite/tok_123', session });

describe('JoinFamilyPage', () => {
  beforeEach(() => {
    fetchMembership.mockResolvedValue(null);
    fetchInvite.mockResolvedValue({ familyName: 'family-a', status: 'valid' });
    acceptInvite.mockResolvedValue('family-1');
  });

  it('a signed-out person signs in first, with a hint, and comes back to the link', async () => {
    const { router } = renderJoin({ session: null });

    expect(await screen.findByText(tt('auth:inviteHint'))).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ from: '/invite/tok_123' });
  });

  it('shows the family and joins with a trimmed name, then opens the app', async () => {
    const user = userEvent.setup();
    const { router } = renderJoin();

    expect(
      await screen.findByText(tt('invite:lead', { familyName: 'family-a' })),
    ).toBeInTheDocument();
    expect(fetchInvite).toHaveBeenCalledWith('tok_123');
    await user.type(screen.getByLabelText(tt('invite:form.displayName')), '  member-b ');
    fetchMembership.mockResolvedValue(MEMBERSHIP);
    await user.click(screen.getByRole('button', { name: tt('invite:form.submit') }));

    expect(acceptInvite).toHaveBeenCalledWith({ token: 'tok_123', displayName: 'member-b' });
    // Home is a lazy page module: loading it can take over a second on CI.
    await waitFor(() => expect(router.state.location.pathname).toBe('/'), { timeout: 5000 });
    expect(await screen.findByText('family-a')).toBeInTheDocument();
  });

  it('asks for a name before joining', async () => {
    const user = userEvent.setup();
    renderJoin();

    await user.click(await screen.findByRole('button', { name: tt('invite:form.submit') }));

    expect(screen.getByLabelText(tt('invite:form.displayName'))).toHaveAccessibleDescription(
      `${tt('invite:form.displayNameHint')} ${tt('common:names.displayNameRequired')}`,
    );
    expect(acceptInvite).not.toHaveBeenCalled();
  });

  it('refuses a name of symbols only', async () => {
    const user = userEvent.setup();
    renderJoin();

    await user.type(await screen.findByLabelText(tt('invite:form.displayName')), '...');
    await user.click(screen.getByRole('button', { name: tt('invite:form.submit') }));

    expect(await screen.findByText(tt('common:names.onlySymbols'))).toBeInTheDocument();
    expect(acceptInvite).not.toHaveBeenCalled();
  });

  it('shows a family name that looks like code as plain text', async () => {
    const familyName = '<b>a</b> {{b}} $t(c)';
    fetchInvite.mockResolvedValue({ familyName, status: 'valid' });
    const { container } = renderJoin();

    expect(await screen.findByText(tt('invite:lead', { familyName }))).toHaveTextContent(
      familyName,
    );
    expect(container.querySelector('b')).toBeNull();
  });

  it.each(['used', 'revoked', 'expired'])('explains a %s link', async (status) => {
    fetchInvite.mockResolvedValue({ familyName: 'family-a', status });
    renderJoin();

    expect(await screen.findByText(tt(`invite:unusable.${status}`))).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: tt('invite:form.submit') }),
    ).not.toBeInTheDocument();
  });

  it('explains an unknown link', async () => {
    fetchInvite.mockResolvedValue(null);
    renderJoin();

    expect(await screen.findByText(tt('invite:unusable.notFound'))).toBeInTheDocument();
  });

  it('tells someone already in a family, without reading the link', async () => {
    fetchMembership.mockResolvedValue(MEMBERSHIP);
    renderJoin();

    expect(
      await screen.findByText(tt('invite:alreadyInFamily', { familyName: 'family-a' })),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('invite:continue') })).toHaveAttribute('href', '/');
    expect(fetchInvite).not.toHaveBeenCalled();
  });

  it('shows why joining failed', async () => {
    acceptInvite.mockRejectedValue({ code: '22023' });
    const user = userEvent.setup();
    renderJoin();

    await user.type(await screen.findByLabelText(tt('invite:form.displayName')), 'member-b');
    await user.click(screen.getByRole('button', { name: tt('invite:form.submit') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('common:errors.inviteUnusable'));
  });

  it('shows the account, in case the link was opened with another email', async () => {
    renderJoin();

    expect(
      await screen.findByText(tt('invite:account', { email: SESSION.user.email })),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tt('common:actions.signOut') })).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderJoin();
    await screen.findByRole('button', { name: tt('invite:form.submit') });
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
