import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { APP_NAME } from '../../constants/app.js';
import { getA11yViolations } from '../../test/axe.js';
import HomePage from './HomePage.jsx';
import { tt } from '../../test/i18n.js';

describe('HomePage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the app name and a translated placeholder', () => {
    render(<HomePage />, { wrapper: MemoryRouter });
    expect(screen.getByRole('heading', { level: 1, name: APP_NAME })).toBeInTheDocument();
    expect(screen.getByText(tt('home:placeholder'))).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<HomePage />, { wrapper: MemoryRouter });
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('links to the install guide in a browser tab', () => {
    render(<HomePage />, { wrapper: MemoryRouter });
    expect(screen.getByRole('link', { name: tt('install:homeLink') })).toHaveAttribute(
      'href',
      '/install',
    );
  });

  it('hides the install link when the app runs installed', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    render(<HomePage />, { wrapper: MemoryRouter });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
