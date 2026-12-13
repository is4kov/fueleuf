import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { getA11yViolations } from '../../test/axe.js';
import InstallPage from './InstallPage.jsx';
import { tt } from '../../test/i18n.js';

const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

/**
 * Renders the install page as if opened on a given browser.
 * @param {object} [options] - what to pretend
 * @param {string} [options.userAgent] - user agent; jsdom's own (a computer) when omitted
 * @param {boolean} [options.standalone=false] - whether the app runs installed
 * @returns {ReturnType<typeof render>} render result
 */
const renderOn = ({ userAgent, standalone = false } = {}) => {
  if (userAgent) vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  vi.stubGlobal('matchMedia', () => ({ matches: standalone }));
  return render(<InstallPage />, { wrapper: MemoryRouter });
};

describe('InstallPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows only the iPhone steps on an iPhone', () => {
    renderOn({ userAgent: IPHONE_UA });
    expect(screen.getByRole('heading', { level: 1, name: tt('install:title') })).toBeVisible();
    expect(screen.getByRole('heading', { level: 2, name: tt('install:ios.title') })).toBeVisible();
    expect(
      screen.queryByRole('heading', { level: 2, name: tt('install:android.title') }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(tt('install:ios.steps.2'))).toBeVisible();
  });

  it('shows only the Android steps on an Android phone', () => {
    renderOn({ userAgent: ANDROID_UA });
    expect(
      screen.getByRole('heading', { level: 2, name: tt('install:android.title') }),
    ).toBeVisible();
    expect(
      screen.queryByRole('heading', { level: 2, name: tt('install:ios.title') }),
    ).not.toBeInTheDocument();
  });

  it('shows both guides on a computer', () => {
    renderOn();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);
  });

  it('says the app is installed when it runs from the home screen', () => {
    renderOn({ userAgent: IPHONE_UA, standalone: true });
    expect(screen.getByText(tt('install:installed'))).toBeVisible();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('links back home', () => {
    renderOn();
    expect(screen.getByRole('link', { name: tt('common:actions.goHome') })).toHaveAttribute(
      'href',
      '/',
    );
  });

  it('has no accessibility violations', async () => {
    const { container } = renderOn();
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
