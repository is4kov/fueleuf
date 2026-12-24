import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME } from '../../constants/app.js';
import { NAME_MIN_LENGTH } from '../../constants/limits.js';
import { routes } from '../../app/routes.jsx';
import { signOut } from '../../lib/auth/authApi.js';
import { createFamily, fetchMembership } from '../../lib/family/familyApi.js';
import { getA11yViolations } from '../../test/axe.js';
import { renderWithProviders } from '../../test/renderWithProviders.jsx';
import { tt } from '../../test/i18n.js';

vi.mock('../../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(async () => []),
  fetchReminderSettings: vi.fn(async () => ({ leadDays: 7, leadKm: 500 })),
}));
vi.mock('../../lib/family/familyApi.js', () => ({
  fetchMembership: vi.fn(),
  createFamily: vi.fn(),
  fetchFamilyMembers: vi.fn(async () => [
    { id: 'member-1', userId: 'user-1', displayName: 'member-a', role: 'admin' },
  ]),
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
  displayName: 'member-a',
  role: 'admin',
  family: { id: 'family-1', name: 'family-a' },
};

/** Renders the real routes at /onboarding, signed in without a family. */
async function renderOnboarding() {
  const result = renderWithProviders({ routes, path: '/onboarding', session: SESSION });
  await screen.findByRole('heading', {
    level: 1,
    name: tt('onboarding:heading', { appName: APP_NAME }),
  });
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

    await user.click(screen.getByRole('button', { name: tt('onboarding:form.submit') }));

    expect(screen.getByLabelText(tt('onboarding:form.displayName'))).toHaveAccessibleDescription(
      `${tt('onboarding:form.displayNameHint')} ${tt('common:names.displayNameRequired')}`,
    );
    expect(screen.getByLabelText(tt('onboarding:form.familyName'))).toHaveAccessibleDescription(
      `${tt('onboarding:form.familyNameHint')} ${tt('common:names.familyNameRequired')}`,
    );
    expect(createFamily).not.toHaveBeenCalled();
  });

  it('explains a name that breaks a rule, field by field', async () => {
    const user = userEvent.setup();
    await renderOnboarding();
    const own = screen.getByLabelText(tt('onboarding:form.displayName'));
    const family = screen.getByLabelText(tt('onboarding:form.familyName'));

    await user.type(own, 'a');
    await user.type(family, '...');
    await user.click(screen.getByRole('button', { name: tt('onboarding:form.submit') }));

    expect(own).toHaveAccessibleDescription(
      `${tt('onboarding:form.displayNameHint')} ${tt('common:names.tooShort', { count: NAME_MIN_LENGTH })}`,
    );
    expect(family).toHaveAccessibleDescription(
      `${tt('onboarding:form.familyNameHint')} ${tt('common:names.onlySymbols')}`,
    );
    expect(createFamily).not.toHaveBeenCalled();
  });

  it('creates the family with trimmed names and goes on to the first car', async () => {
    const user = userEvent.setup();
    const { router } = await renderOnboarding();

    await user.type(screen.getByLabelText(tt('onboarding:form.displayName')), '  member-a ');
    await user.type(screen.getByLabelText(tt('onboarding:form.familyName')), ' family-a ');
    fetchMembership.mockResolvedValue(MEMBERSHIP);
    await user.click(screen.getByRole('button', { name: tt('onboarding:form.submit') }));

    expect(createFamily.mock.calls[0][0]).toEqual({
      displayName: 'member-a',
      familyName: 'family-a',
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: tt('cars:onboarding.title') }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/cars/new');

    await user.click(screen.getByRole('link', { name: tt('cars:onboarding.skip') }));
    expect(
      await screen.findByRole('heading', { level: 1, name: tt('family:invite.title') }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('family:invite.continue') })).toBeInTheDocument();
  });

  it('shows why creating failed', async () => {
    createFamily.mockRejectedValue({ code: '23505' });
    const user = userEvent.setup();
    await renderOnboarding();

    await user.type(screen.getByLabelText(tt('onboarding:form.displayName')), 'member-a');
    await user.type(screen.getByLabelText(tt('onboarding:form.familyName')), 'family-a');
    await user.click(screen.getByRole('button', { name: tt('onboarding:form.submit') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(tt('common:errors.alreadyInFamily'));
  });

  it('shows the account and lets the user sign out', async () => {
    const user = userEvent.setup();
    await renderOnboarding();

    expect(
      screen.getByText(tt('onboarding:account', { email: SESSION.user.email })),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: tt('common:actions.signOut') }));

    expect(signOut).toHaveBeenCalled();
  });

  it('sends someone who already has a family home', async () => {
    fetchMembership.mockResolvedValue(MEMBERSHIP);
    const { router } = renderWithProviders({ routes, path: '/onboarding', session: SESSION });

    // Home is a lazy page module: loading it can take over a second on CI.
    await waitFor(() => expect(router.state.location.pathname).toBe('/'), { timeout: 5000 });
  });

  it('has no accessibility violations', async () => {
    const { container } = await renderOnboarding();
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
