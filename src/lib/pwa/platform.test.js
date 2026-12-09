import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildOpenInBrowserUrl,
  detectPlatform,
  isInAppBrowser,
  isStandalone,
  PLATFORMS,
} from './platform.js';

/** Made-up but realistic user agents. */
const UA = {
  iosSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iosChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1',
  iosWebView:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  iosInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0.0.0',
  iPadOS:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  androidWebView:
    'Mozilla/5.0 (Linux; Android 15; K; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36',
  androidTelegram:
    'Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 Telegram-Android/12.0',
  desktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

describe('detectPlatform', () => {
  it.each([
    [UA.iosSafari, 0, PLATFORMS.IOS],
    [UA.iPadOS, 5, PLATFORMS.IOS],
    [UA.iPadOS, 0, PLATFORMS.OTHER],
    [UA.androidChrome, 5, PLATFORMS.ANDROID],
    [UA.desktop, 0, PLATFORMS.OTHER],
  ])('%#: detects the platform', (userAgent, touchPoints, expected) => {
    expect(detectPlatform(userAgent, touchPoints)).toBe(expected);
  });
});

describe('isInAppBrowser', () => {
  it.each([UA.iosWebView, UA.iosInstagram, UA.androidWebView, UA.androidTelegram])(
    'detects an in-app browser: %s',
    (userAgent) => {
      expect(isInAppBrowser(userAgent)).toBe(true);
    },
  );

  it.each([UA.iosSafari, UA.iosChrome, UA.androidChrome, UA.desktop])(
    'leaves a real browser alone: %s',
    (userAgent) => {
      expect(isInAppBrowser(userAgent)).toBe(false);
    },
  );
});

describe('isStandalone', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is true when the display mode is standalone', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(isStandalone()).toBe(true);
  });

  it('is false in a browser tab', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    expect(isStandalone()).toBe(false);
  });
});

describe('buildOpenInBrowserUrl', () => {
  const url = new URL('https://example.github.io/fueleuf/#/install');

  it('opens Safari on iOS, keeping the route', () => {
    expect(buildOpenInBrowserUrl(url, PLATFORMS.IOS)).toBe(
      'x-safari-https://example.github.io/fueleuf/#/install',
    );
  });

  it('opens Chrome on Android', () => {
    expect(buildOpenInBrowserUrl(url, PLATFORMS.ANDROID)).toBe(
      'intent://example.github.io/fueleuf/#Intent;scheme=https;package=com.android.chrome;end',
    );
  });

  it('has no link elsewhere or without https', () => {
    expect(buildOpenInBrowserUrl(url, PLATFORMS.OTHER)).toBeNull();
    expect(buildOpenInBrowserUrl(new URL('http://localhost/'), PLATFORMS.IOS)).toBeNull();
  });
});
