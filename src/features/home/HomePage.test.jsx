import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getA11yViolations } from '../../test/axe.js';
import HomePage from './HomePage.jsx';

describe('HomePage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the app name and a translated placeholder', () => {
    render(<HomePage />, { wrapper: MemoryRouter });
    expect(screen.getByRole('heading', { level: 1, name: 'FueLeuf' })).toBeInTheDocument();
    expect(screen.getByText('Тут буде журнал витрат на ваші авто.')).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<HomePage />, { wrapper: MemoryRouter });
    expect(await getA11yViolations(container)).toEqual([]);
  });

  it('links to the install guide in a browser tab', () => {
    render(<HomePage />, { wrapper: MemoryRouter });
    expect(screen.getByRole('link', { name: 'Як встановити FueLeuf на телефон' })).toHaveAttribute(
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
