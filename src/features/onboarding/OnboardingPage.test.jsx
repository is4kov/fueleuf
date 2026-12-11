import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { routes } from '../../app/routes.jsx';
import { signOut } from '../../lib/auth/authApi.js';
import { createFamily, fetchMembership } from '../../lib/family/familyApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';

vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  createFamily: vi.fn(),
}));
vi.mock('../../lib/family/inviteApi.js', () => ({
  fetchActiveInvites: vi.fn(async () => []),
  createInvite: vi.fn(),
  revokeInvite: vi.fn(),
}));
vi.mock('../../lib/vehicles/vehicleApi.js', () => ({
  fetchFuelTypes: vi.fn(async () => [{ key: 'petrol', unit: 'l' }]),
  fetchVehicles: vi.fn(async () => []),
  createVehicle: vi.fn(),
}));
vi.mock('../../lib/auth/authApi.js', () => ({ signOut: vi.fn() }));

const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };
const MEMBERSHIP = {
  id: 'member-1',
  displayName: 'Driver',
  role: 'admin',
  family: { id: 'family-1', name: 'Test family' },
};

/** Renders the real routes at /onboarding, signed in without a family. */
async function renderOnboarding() {
  const result = renderWithProviders({ routes, path: '/onboarding', session: SESSION });
  await screen.findByRole('heading', { level: 1, name: 'Ласкаво просимо до FueLeuf' });
  return result;
}

describe('OnboardingPage', () => {
  beforeEach(() => {
    fetchMembership.mockResolvedValue(null);
    createFamily.mockResolvedValue('family-1');
    signOut.mockResolvedValue(undefined);
  });

  it('asks for both names before creating anything', async () => {
    const user = userEvent.setup();
    await renderOnboarding();

    await user.click(screen.getByRole('button', { name: "Створити сім'ю" }));

    expect(screen.getByLabelText("Ваше ім'я")).toHaveAccessibleDescription(
      "Так вас бачитимуть інші в сім'ї. Введіть ваше ім'я.",
    );
    expect(screen.getByLabelText("Назва сім'ї")).toHaveAccessibleDescription(
      "Наприклад, прізвище. Введіть назву сім'ї.",
    );
    expect(createFamily).not.toHaveBeenCalled();
  });

  it('creates the family with trimmed names and goes on to the first car', async () => {
    const user = userEvent.setup();
    const { router } = await renderOnboarding();

    await user.type(screen.getByLabelText("Ваше ім'я"), '  Driver ');
    await user.type(screen.getByLabelText("Назва сім'ї"), ' Test family ');
    fetchMembership.mockResolvedValue(MEMBERSHIP);
    await user.click(screen.getByRole('button', { name: "Створити сім'ю" }));

    expect(createFamily.mock.calls[0][0]).toEqual({
      displayName: 'Driver',
      familyName: 'Test family',
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Додайте перше авто' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/cars/new');

    await user.click(screen.getByRole('link', { name: 'Пропустити' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Запрошення' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Далі, до застосунку' })).toBeInTheDocument();
  });

  it('shows why creating failed', async () => {
    createFamily.mockRejectedValue({ code: '23505' });
    const user = userEvent.setup();
    await renderOnboarding();

    await user.type(screen.getByLabelText("Ваше ім'я"), 'Driver');
    await user.type(screen.getByLabelText("Назва сім'ї"), 'Test family');
    await user.click(screen.getByRole('button', { name: "Створити сім'ю" }));

    expect(await screen.findByRole('alert')).toHaveTextContent("Ви вже в сім'ї.");
  });

  it('shows the account and lets the user sign out', async () => {
    const user = userEvent.setup();
    await renderOnboarding();

    expect(screen.getByText(/Ви увійшли як driver@example.com/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Вийти' }));

    expect(signOut).toHaveBeenCalled();
  });

  it('sends someone who already has a family home', async () => {
    fetchMembership.mockResolvedValue(MEMBERSHIP);
    const { router } = renderWithProviders({ routes, path: '/onboarding', session: SESSION });

    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('has no accessibility violations', async () => {
    const { container } = await renderOnboarding();
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
