import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { fetchMembership } from '../../lib/family/familyApi.js';
import { acceptInvite, fetchInvite } from '../../lib/family/inviteApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';

vi.mock('../../lib/family/familyApi.js', () => ({ fetchMembership: vi.fn() }));
vi.mock('../../lib/family/inviteApi.js', () => ({ fetchInvite: vi.fn(), acceptInvite: vi.fn() }));
vi.mock('../../lib/auth/authApi.js', () => ({ signOut: vi.fn() }));

const SESSION = { user: { id: 'user-2', email: 'relative@example.com' } };
const MEMBERSHIP = {
  id: 'member-2',
  displayName: 'Sam',
  role: 'member',
  family: { id: 'family-1', name: 'Test family' },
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
    fetchInvite.mockResolvedValue({ familyName: 'Test family', status: 'valid' });
    acceptInvite.mockResolvedValue('family-1');
  });

  it('a signed-out person signs in first, with a hint, and comes back to the link', async () => {
    const { router } = renderJoin({ session: null });

    expect(
      await screen.findByText("Щоб приєднатися до сім'ї за запрошенням, спершу увійдіть."),
    ).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ from: '/invite/tok_123' });
  });

  it('shows the family and joins with a trimmed name, then opens the app', async () => {
    const user = userEvent.setup();
    const { router } = renderJoin();

    expect(
      await screen.findByText(
        "Вас запрошують у сім'ю «Test family». Введіть своє ім'я, щоб приєднатися.",
      ),
    ).toBeInTheDocument();
    expect(fetchInvite).toHaveBeenCalledWith('tok_123');
    await user.type(screen.getByLabelText("Ваше ім'я"), '  Sam ');
    fetchMembership.mockResolvedValue(MEMBERSHIP);
    await user.click(screen.getByRole('button', { name: 'Приєднатися' }));

    expect(acceptInvite).toHaveBeenCalledWith({ token: 'tok_123', displayName: 'Sam' });
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    expect(await screen.findByText('Test family')).toBeInTheDocument();
  });

  it('asks for a name before joining', async () => {
    const user = userEvent.setup();
    renderJoin();

    await user.click(await screen.findByRole('button', { name: 'Приєднатися' }));

    expect(screen.getByLabelText("Ваше ім'я")).toHaveAccessibleDescription(
      "Так вас бачитимуть інші в сім'ї. Введіть ім'я.",
    );
    expect(acceptInvite).not.toHaveBeenCalled();
  });

  it.each([
    ['used', 'Цим посиланням уже скористалися.'],
    ['revoked', 'Адміністратор скасував це посилання.'],
    ['expired', 'Термін дії посилання минув.'],
  ])('explains a %s link', async (status, text) => {
    fetchInvite.mockResolvedValue({ familyName: 'Test family', status });
    renderJoin();

    expect(await screen.findByText(new RegExp(text))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Приєднатися' })).not.toBeInTheDocument();
  });

  it('explains an unknown link', async () => {
    fetchInvite.mockResolvedValue(null);
    renderJoin();

    expect(await screen.findByText(/Такого запрошення немає/)).toBeInTheDocument();
  });

  it('tells someone already in a family, without reading the link', async () => {
    fetchMembership.mockResolvedValue(MEMBERSHIP);
    renderJoin();

    expect(
      await screen.findByText(
        /Ви вже в сім'ї «Test family». Поки що можна бути лише в одній сім'ї./,
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'До застосунку' })).toHaveAttribute('href', '/');
    expect(fetchInvite).not.toHaveBeenCalled();
  });

  it('shows why joining failed', async () => {
    acceptInvite.mockRejectedValue({ code: '22023' });
    const user = userEvent.setup();
    renderJoin();

    await user.type(await screen.findByLabelText("Ваше ім'я"), 'Sam');
    await user.click(screen.getByRole('button', { name: 'Приєднатися' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Це посилання-запрошення вже не діє.',
    );
  });

  it('shows the account, in case the link was opened with another email', async () => {
    renderJoin();

    expect(await screen.findByText(/Ви увійшли як relative@example.com/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Вийти' })).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = renderJoin();
    await screen.findByRole('button', { name: 'Приєднатися' });
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
