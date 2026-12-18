import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME } from '../constants/app.js';
import { fetchMembership } from '../lib/family/familyApi.js';
import { getA11yViolations } from '../test/axe.js';
import { renderWithProviders } from '../test/renderWithProviders.jsx';
import { routes } from './routes.jsx';
import { tt } from '../test/i18n.js';

vi.mock('../lib/reminders/reminderApi.js', () => ({
  dismissReminder: vi.fn(),
  fetchOpenReminders: vi.fn(async () => []),
  fetchReminderSettings: vi.fn(async () => ({ leadDays: 7, leadKm: 500 })),
}));
vi.mock('../lib/family/familyApi.js', () => ({ fetchMembership: vi.fn() }));

const SESSION = { user: { id: 'user-1', email: 'driver@example.com' } };
const MEMBERSHIP = {
  id: 'member-1',
  displayName: 'member-a',
  role: 'admin',
  family: { id: 'family-1', name: 'family-a' },
};

/**
 * Renders the real route table at a given path.
 * @param {string} path - initial URL path
 * @param {{ session?: object | null, isLoading?: boolean }} [auth] - auth state (signed in by default)
 */
const renderAt = (path, { session = SESSION, isLoading = false } = {}) =>
  renderWithProviders({ routes, path, session, isLoading });

describe('routes', () => {
  beforeEach(() => {
    fetchMembership.mockResolvedValue(MEMBERSHIP);
  });

  it('shows the home page at / inside the app layout', async () => {
    renderAt('/');
    // The first test pays for loading the lazy page module, which can take over a second on CI.
    expect(
      await screen.findByRole('heading', { level: 1, name: APP_NAME }, { timeout: 5000 }),
    ).toBeInTheDocument();
    expect(screen.getByText('family-a')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: tt('common:nav.label') })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: tt('common:nav.home') })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await waitFor(() => expect(document.title).toBe(APP_NAME));
    expect(fetchMembership).toHaveBeenCalledWith('user-1');
  });

  it('app layout has no accessibility violations', async () => {
    const { container } = renderAt('/');
    await screen.findByRole('heading', { level: 1 });
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('shows a loading state while the saved session is read', async () => {
    renderAt('/', { session: null, isLoading: true });
    expect(await screen.findByText(tt('common:loading'))).toBeInTheDocument();
  });

  it('sends a signed-out user to sign-in and remembers where they were going', async () => {
    const { router } = renderAt('/?car=1', { session: null });

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: tt('auth:heading', { appName: APP_NAME }),
      }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/sign-in');
    expect(router.state.location.state).toEqual({ from: '/?car=1' });
    expect(fetchMembership).not.toHaveBeenCalled();
  });

  it('sends a signed-in user away from sign-in, to the page they came for', async () => {
    const { router } = renderWithProviders({
      routes,
      path: { pathname: '/sign-in', state: { from: '/install' } },
      session: SESSION,
    });

    expect(
      await screen.findByRole('heading', { level: 1, name: tt('install:title') }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/install');
  });

  it('sends a user with no family to onboarding', async () => {
    fetchMembership.mockResolvedValue(null);
    const { router } = renderAt('/');

    await waitFor(() => expect(router.state.location.pathname).toBe('/onboarding'));
  });

  it('shows the error page when the family cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fetchMembership.mockRejectedValue(new Error('offline'));
    renderAt('/');

    expect(
      await screen.findByRole('heading', { level: 1, name: tt('common:errors.unexpected.title') }),
    ).toBeInTheDocument();
  });

  it('shows the install guide at /install, signed in or not', async () => {
    renderAt('/install', { session: null });
    expect(
      await screen.findByRole('heading', { level: 1, name: tt('install:title') }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe(`${tt('install:title')} · ${APP_NAME}`));
  });

  it('shows the 404 page for an unknown path, with a working link home', async () => {
    const user = userEvent.setup();
    renderAt('/no-such-page');

    expect(
      await screen.findByRole('heading', { level: 1, name: tt('common:notFound.title') }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(document.title).toBe(`${tt('common:notFound.title')} · ${APP_NAME}`),
    );

    await user.click(screen.getByRole('link', { name: tt('common:actions.goHome') }));

    const heading = await screen.findByRole('heading', { level: 1, name: APP_NAME });
    await waitFor(() => expect(heading).toHaveFocus());
  });

  it('404 page has no accessibility violations', async () => {
    const { container } = renderAt('/no-such-page');
    await screen.findByRole('heading', { level: 1 });
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('shows the friendly error page when a page fails to load', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failing = [
      {
        ...routes[0],
        children: [
          {
            index: true,
            lazy: async () => {
              throw new Error('chunk failed');
            },
          },
        ],
      },
    ];
    render(<RouterProvider router={createMemoryRouter(failing)} />);

    const heading = await screen.findByRole('heading', {
      level: 1,
      name: tt('common:errors.unexpected.title'),
    });
    await waitFor(() => expect(heading).toHaveFocus());
    // A plain link to the app root, without the hash, so the browser loads the app afresh.
    expect(screen.getByRole('link', { name: tt('common:actions.goHome') })).toHaveAttribute(
      'href',
      import.meta.env.BASE_URL,
    );
  });
});
