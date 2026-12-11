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

const FAMILY = { id: 'family-1', name: 'Test family' };
const ADMIN = { id: 'member-1', userId: 'user-1', displayName: 'Alex', role: 'admin' };
const MEMBER = { id: 'member-2', userId: 'user-2', displayName: 'Sam', role: 'member' };
const NO_ACCOUNT = { id: 'member-3', userId: null, displayName: 'Kim', role: 'member' };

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
  await screen.findByRole('heading', { level: 1, name: "Сім'я" });
  await screen.findByRole('list', { name: 'Учасники' });
  return result;
}

/** The list item of a member, found by their name. */
const itemOf = (name) =>
  within(screen.getByRole('list', { name: 'Учасники' }))
    .getByText(name, { exact: false })
    .closest('li');

describe('FamilyPage', () => {
  beforeEach(() => {
    fetchFamilyMembers.mockResolvedValue([ADMIN, MEMBER, NO_ACCOUNT]);
    transferAdmin.mockResolvedValue(undefined);
    deactivateMember.mockResolvedValue(undefined);
  });

  it('lists the members, marking the admin and the signed-in user', async () => {
    await renderFamily('member');

    expect(fetchFamilyMembers).toHaveBeenCalledWith('family-1');
    expect(within(screen.getByRole('main')).getByText('Test family')).toBeInTheDocument();
    expect(within(itemOf('Alex')).getByText('Адміністратор')).toBeInTheDocument();
    expect(within(itemOf('Sam')).getByText('(ви)')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Зробити адміністратором' }),
    ).not.toBeInTheDocument();
  });

  it('the admin can hand the role only to members with an account', async () => {
    await renderFamily('admin');

    expect(
      within(itemOf('Sam')).getByRole('button', { name: 'Зробити адміністратором' }),
    ).toBeInTheDocument();
    expect(
      within(itemOf('Kim')).queryByRole('button', { name: 'Зробити адміністратором' }),
    ).not.toBeInTheDocument();
    expect(within(itemOf('Alex')).queryByRole('button')).not.toBeInTheDocument();
  });

  it('asks before handing over, and cancelling changes nothing', async () => {
    const user = userEvent.setup();
    await renderFamily('admin');

    await user.click(screen.getByRole('button', { name: 'Зробити адміністратором' }));
    const question = screen.getByText(/Передати роль адміністратора: Sam\?/);
    expect(question).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Скасувати' }));

    expect(transferAdmin).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Зробити адміністратором' })).toBeInTheDocument();
  });

  it('hands the role over after confirmation and shows the new roles', async () => {
    const user = userEvent.setup();
    await renderFamily('admin');

    await user.click(screen.getByRole('button', { name: 'Зробити адміністратором' }));
    fetchMembership.mockResolvedValue({ ...ADMIN, role: 'member', family: FAMILY });
    fetchFamilyMembers.mockResolvedValue([
      { ...MEMBER, role: 'admin' },
      { ...ADMIN, role: 'member' },
    ]);
    await user.click(screen.getByRole('button', { name: 'Так, передати' }));

    expect(transferAdmin).toHaveBeenCalledWith('member-2');
    expect(await screen.findByText("Тепер Sam адміністратор сім'ї.")).toBeInTheDocument();
    await waitFor(() =>
      expect(within(itemOf('Sam')).getByText('Адміністратор')).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('button', { name: 'Зробити адміністратором' }),
    ).not.toBeInTheDocument();
  });

  it('shows why the handover failed', async () => {
    transferAdmin.mockRejectedValue({ code: '42501' });
    const user = userEvent.setup();
    await renderFamily('admin');

    await user.click(screen.getByRole('button', { name: 'Зробити адміністратором' }));
    await user.click(screen.getByRole('button', { name: 'Так, передати' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('У вас немає на це прав.');
  });

  it('a member sees no invite link and no remove actions', async () => {
    await renderFamily('member');

    expect(screen.queryByRole('link', { name: "Запросити в сім'ю" })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: "Вилучити з сім'ї" })).not.toBeInTheDocument();
  });

  it('the admin opens the invite page from here', async () => {
    const user = userEvent.setup();
    const { router } = await renderFamily('admin');

    await user.click(screen.getByRole('link', { name: "Запросити в сім'ю" }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/family/invite'));
  });

  it('the admin removes a member after confirmation, never themselves', async () => {
    const user = userEvent.setup();
    await renderFamily('admin');
    expect(within(itemOf('Alex')).queryByRole('button')).not.toBeInTheDocument();

    await user.click(within(itemOf('Kim')).getByRole('button', { name: "Вилучити з сім'ї" }));
    expect(screen.getByText(/Вилучити Kim з сім'ї\?/)).toHaveFocus();
    fetchFamilyMembers.mockResolvedValue([ADMIN, MEMBER]);
    await user.click(screen.getByRole('button', { name: 'Так, вилучити' }));

    expect(deactivateMember).toHaveBeenCalledWith('member-3');
    expect(await screen.findByText("Kim більше не в сім'ї. Записи збережено.")).toBeInTheDocument();
    await waitFor(() =>
      expect(
        within(screen.getByRole('list', { name: 'Учасники' })).queryByText('Kim'),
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

    await user.click(await screen.findByRole('link', { name: "Учасники сім'ї" }));

    expect(await screen.findByRole('heading', { level: 1, name: "Сім'я" })).toBeInTheDocument();
  });

  it('has no accessibility violations, also while confirming', async () => {
    const user = userEvent.setup();
    const { container } = await renderFamily('admin');
    expect(await getA11yViolations(container)).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Зробити адміністратором' }));
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
