import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it, vi } from 'vitest';

import { getA11yViolations } from '../test/axe.js';
import { routes } from './routes.jsx';

/**
 * Renders the real route table at a given path.
 * @param {string} path - initial URL path
 * @returns {ReturnType<typeof render>} render result
 */
const renderAt = (path) =>
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);

describe('routes', () => {
  it('shows the home page at /', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'FueLeuf' })).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('FueLeuf'));
  });

  it('shows the install guide at /install', async () => {
    renderAt('/install');
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Як встановити FueLeuf' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Як встановити FueLeuf · FueLeuf'));
  });

  it('shows the 404 page for an unknown path, with a working link home', async () => {
    const user = userEvent.setup();
    renderAt('/no-such-page');

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Сторінку не знайдено' }),
    ).toBeInTheDocument();
    await waitFor(() => expect(document.title).toBe('Сторінку не знайдено · FueLeuf'));

    await user.click(screen.getByRole('link', { name: 'На головну' }));

    const heading = await screen.findByRole('heading', { level: 1, name: 'FueLeuf' });
    expect(heading).toHaveFocus();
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

    const heading = await screen.findByRole('heading', { level: 1, name: 'Щось пішло не так' });
    expect(heading).toHaveFocus();
    // A plain link to the app root, without the hash, so the browser loads the app afresh.
    expect(screen.getByRole('link', { name: 'На головну' })).toHaveAttribute(
      'href',
      import.meta.env.BASE_URL,
    );
  });
});
