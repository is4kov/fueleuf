import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import {
  deactivateMember,
  fetchFamilyMembers,
  fetchMembership,
  transferAdmin,
} from '../../lib/family/familyApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { tt } from '../../test/i18n.js';

vi.mock('../../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(async () => []),
  fetchReminderSettings: vi.fn(async () => ({ leadDays: 7, leadKm: 500 })),
}));
vi.mock('../../lib/family/inviteApi.js', () => ({
  fetchActiveInvites: vi.fn(async () => []),
  createInvite: vi.fn(),
  revokeInvite: vi.fn(),
}));
vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  fetchFamilyMembers: vi.fn(),
  transferAdmin: vi.fn(),
  deactivateMember: vi.fn(),
}));

const FAMILY = { id: 'family-1', name: 'family-a' };
const ADMIN = { id: 'member-1', userId: 'user-1', displayName: 'member-c', role: 'admin' };
const MEMBER = { id: 'member-2', userId: 'user-2', displayName: 'member-b', role: 'member' };
const NO_ACCOUNT = { id: 'member-3', userId: null, displayName: 'member-d', role: 'member' };

/**
 * Renders the real routes at /family.
 * @param {'admin' | 'member'} role - role of the signed-in user
 */
async function renderFamily(role) {
  const me = role === 'admin' ? ADMIN : MEMBER;
  fetchMembership.mockResolvedValue({ ...me, family: FAMILY });
  const result = renderWithProviders({
    routes,
    path: '/family',
    session: { user: { id: me.userId, email: 'driver@example.com' } },
  });
  await screen.findByRole('heading', { level: 1, name: tt('family:title') });
  await screen.findByRole('list', { name: tt('family:members.title') });
  return result;
}

/** The list item of a member, found by their name. */
const itemOf = (name) =>
  within(screen.getByRole('list', { name: tt('family:members.title') }))
    .getByText(name, { exact: false })
    .closest('li');

describe('FamilyPage', () => {
  beforeEach(() => {
    fetchFamilyMembers.mockResolvedValue([ADMIN, MEMBER, NO_ACCOUNT]);
    transferAdmin.mockResolvedValue(undefined);
    deactivateMember.mockResolvedValue(undefined);
  });

  it('shows a name that looks like code as plain text, also inside a question', async () => {
    const name = '<b>a</b> {{b}} $t(c)';
    fetchFamilyMembers.mockResolvedValue([ADMIN, { ...MEMBER, displayName: name }]);
    const user = userEvent.setup();
    const { container } = await renderFamily('admin');

    await user.click(
      within(itemOf(name)).getByRole('button', { name: tt('family:deactivate.action') }),
    );

    expect(screen.getByText(tt('family:deactivate.question', { name }))).toHaveTextContent(name);
    expect(container.querySelector('b')).toBeNull();
  });

  it('lists the members, marking the admin and the signed-in user', async () => {
    await renderFamily('member');

    expect(fetchFamilyMembers).toHaveBeenCalledWith('family-1');
    expect(within(screen.getByRole('main')).getByText('family-a')).toBeInTheDocument();
    expect(within(itemOf('member-c')).getByText(tt('family:members.admin'))).toBeInTheDocument();
    expect(within(itemOf('member-b')).getByText(tt('family:members.me'))).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: tt('family:handOver.action') }),
    ).not.toBeInTheDocument();
  });

  it('the admin can hand the role only to members with an account', async () => {
    await renderFamily('admin');

    expect(
      within(itemOf('member-b')).getByRole('button', { name: tt('family:handOver.action') }),
    ).toBeInTheDocument();
    expect(
      within(itemOf('member-d')).queryByRole('button', { name: tt('family:handOver.action') }),
    ).not.toBeInTheDocument();
    expect(within(itemOf('member-c')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('asks before handing over, and cancelling changes nothing', async () => {
    const user = userEvent.setup();
    await renderFamily('admin');

    await user.click(screen.getByRole('button', { name: tt('family:handOver.action') }));
    const question = screen.getByText(tt('family:handOver.question', { name: 'member-b' }));
    expect(question).toHaveFocus();
    await user.click(screen.getByRole('button', { name: tt('common:actions.cancel') }));

    expect(transferAdmin).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: tt('family:handOver.action') })).toBeInTheDocument();
  });

  it('hands the role over after confirmation and shows the new roles', async () => {
    const user = userEvent.setup();
    await renderFamily('admin');

    await user.click(screen.getByRole('button', { name: tt('family:handOver.action') }));
    fetchMembership.mockResolvedValue({ ...ADMIN, role: 'member', family: FAMILY });
    fetchFamilyMembers.mockResolvedValue([
      { ...MEMBER, role: 'admin' },
      { ...ADMIN, role: 'member' },
    ]);
    await user.click(screen.getByRole('button', { name: tt('family:handOver.confirm') }));

    expect(transferAdmin).toHaveBeenCalledWith('member-2');
    expect(
      await screen.findByText(tt('family:handOver.done', { name: 'member-b' })),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(within(itemOf('member-b')).getByText(tt('family:members.admin'))).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('button', { name: tt('family:handOver.action') }),
    ).not.toBeInTheDocument();
  });

  it('shows why the handover failed', async () => {
    transferAdmin.mockRejectedValue({ code: '42501' });
    const user = userEvent.setup();
    await renderFamily('admin');

    await user.click(screen.getByRole('button', { name: tt('family:handOver.action') }));
    await user.click(screen.getByRole('button', { name: tt('family:handOver.confirm') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('common:errors.notAllowed'));
  });

  it('a member sees no invite link and no remove actions', async () => {
    await renderFamily('member');

    expect(screen.queryByRole('link', { name: tt('family:invite.open') })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: tt('family:deactivate.action') }),
    ).not.toBeInTheDocument();
  });

  it('the admin opens the invite page from here', async () => {
    const user = userEvent.setup();
    const { router } = await renderFamily('admin');

    await user.click(screen.getByRole('link', { name: tt('family:invite.open') }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/family/invite'));
  });

  it('the admin removes a member after confirmation, never themselves', async () => {
    const user = userEvent.setup();
    await renderFamily('admin');
    expect(within(itemOf('member-c')).queryByRole('button')).not.toBeInTheDocument();

    await user.click(
      within(itemOf('member-d')).getByRole('button', { name: tt('family:deactivate.action') }),
    );
    expect(screen.getByText(tt('family:deactivate.question', { name: 'member-d' }))).toHaveFocus();
    fetchFamilyMembers.mockResolvedValue([ADMIN, MEMBER]);
    await user.click(screen.getByRole('button', { name: tt('family:deactivate.confirm') }));

    expect(deactivateMember).toHaveBeenCalledWith('member-3');
    expect(
      await screen.findByText(tt('family:deactivate.done', { name: 'member-d' })),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: tt('family:members.title') })).queryByText(
          'member-d',
        ),
      ).not.toBeInTheDocument(),
    );
  });

  it('is reached from Settings', async () => {
    const user = userEvent.setup();
    fetchMembership.mockResolvedValue({ ...MEMBER, family: FAMILY });
    renderWithProviders({
      routes,
      path: '/settings',
      session: { user: { id: 'user-2', email: 'driver@example.com' } },
    });

    await user.click(await screen.findByRole('link', { name: tt('settings:family.open') }));

    expect(
      await screen.findByRole('heading', { level: 1, name: tt('family:title') }),
    ).toBeInTheDocument();
  });

  it('has no accessibility violations, also while confirming', async () => {
    const user = userEvent.setup();
    const { container } = await renderFamily('admin');
    expect(await getA11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: tt('family:handOver.action') }));
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
