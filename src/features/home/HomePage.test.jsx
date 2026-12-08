import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { getA11yViolations } from '../../test/axe.js';
import HomePage from './HomePage.jsx';

describe('HomePage', () => {
  it('shows the app name and a translated placeholder', () => {
    render(<HomePage />);
    expect(screen.getByRole('heading', { level: 1, name: 'FueLeuf' })).toBeInTheDocument();
    expect(screen.getByText('Тут буде журнал витрат на ваші авто.')).toBeInTheDocument();
  });

  it('has no accessibility violations', async () => {
    const { container } = render(<HomePage />);
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
