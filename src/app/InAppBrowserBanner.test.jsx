import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { getA11yViolations } from '../test/axe.js';
import InAppBrowserBanner from './InAppBrowserBanner.jsx';
import { tt } from '../test/i18n.js';

const IOS_TELEGRAM_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const ANDROID_TELEGRAM_UA =
  'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 Telegram-Android/12.0';
const IOS_SAFARI_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

/**
 * Renders the banner as if opened in a given browser, on the live https URL.
 * @param {string} userAgent - user agent to pretend
 * @returns {ReturnType<typeof render>} render result
 */
const renderIn = (userAgent) => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  vi.spyOn(window, 'location', 'get').mockReturnValue(
    new URL('https://example.github.io/fueleuf/#/install'),
  );
  return render(<InAppBrowserBanner />);
};

describe('InAppBrowserBanner', () => {
  it('renders nothing in a regular browser', () => {
    const { container } = renderIn(IOS_SAFARI_UA);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing in the installed app', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const { container } = renderIn(IOS_TELEGRAM_UA);
    expect(container).toBeEmptyDOMElement();
    vi.unstubAllGlobals();
  });

  it('offers Safari inside an iPhone in-app browser', () => {
    renderIn(IOS_TELEGRAM_UA);
    expect(screen.getByRole('region', { name: tt('common:inAppBrowser.label') })).toBeVisible();
    expect(screen.getByRole('link', { name: tt('common:inAppBrowser.open.ios') })).toHaveAttribute(
      'href',
      'x-safari-https://example.github.io/fueleuf/#/install',
    );
  });

  it('offers Chrome inside an Android in-app browser, keeping the route', () => {
    renderIn(ANDROID_TELEGRAM_UA);
    expect(
      screen.getByRole('link', { name: tt('common:inAppBrowser.open.android') }),
    ).toHaveAttribute(
      'href',
      expect.stringMatching(/^intent:\/\/example\.github\.io\/fueleuf\/\?route=%2Finstall#Intent;/),
    );
  });

  it('copies the link and says so', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    renderIn(IOS_TELEGRAM_UA);

    await user.click(screen.getByRole('button', { name: tt('common:inAppBrowser.copy') }));
    expect(writeText).toHaveBeenCalledWith('https://example.github.io/fueleuf/#/install');
    expect(screen.getByRole('status')).toHaveTextContent(tt('common:inAppBrowser.copied'));
  });

  it('says when copying fails', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    renderIn(IOS_TELEGRAM_UA);

    await user.click(screen.getByRole('button', { name: tt('common:inAppBrowser.copy') }));
    expect(screen.getByRole('status')).toHaveTextContent(tt('common:inAppBrowser.copyFailed'));
  });

  it('has no accessibility violations', async () => {
    const { container } = renderIn(IOS_TELEGRAM_UA);
    expect(await getA11yViolations(container)).toEqual([]);
  });
});
