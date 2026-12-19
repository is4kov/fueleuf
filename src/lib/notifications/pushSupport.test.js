import { afterEach, describe, expect, it, vi } from 'vitest';

import { PUSH_SUPPORT } from '../../constants/notifications.js';
import { getPushSupport, keyToBytes, notificationPermission } from './pushSupport.js';

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID =
  'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Mobile Safari/537.36';

/** A browser stand-in with or without the push APIs. */
const browser = (userAgent, canPush) => ({
  win: canPush ? { PushManager: {}, Notification: {} } : {},
  nav: canPush
    ? { userAgent, maxTouchPoints: 5, serviceWorker: {} }
    : { userAgent, maxTouchPoints: 5 },
  vapidKey: 'key-a',
});

describe('getPushSupport', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is supported where the browser has push', () => {
    expect(getPushSupport(browser(ANDROID, true))).toBe(PUSH_SUPPORT.SUPPORTED);
    expect(getPushSupport(browser(IPHONE, true))).toBe(PUSH_SUPPORT.SUPPORTED);
  });

  it('asks to install on an iPhone in a browser tab', () => {
    expect(getPushSupport(browser(IPHONE, false))).toBe(PUSH_SUPPORT.NEEDS_INSTALL);
  });

  it('is unsupported elsewhere without push, or without the app’s push key', () => {
    expect(getPushSupport(browser(ANDROID, false))).toBe(PUSH_SUPPORT.UNSUPPORTED);
    expect(getPushSupport({ ...browser(ANDROID, true), vapidKey: '' })).toBe(
      PUSH_SUPPORT.UNSUPPORTED,
    );
  });
});

describe('notificationPermission', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads the browser permission, default when there is none', () => {
    vi.stubGlobal('Notification', { permission: 'granted' });
    expect(notificationPermission()).toBe('granted');
    vi.stubGlobal('Notification', undefined);
    expect(notificationPermission()).toBe('default');
  });
});

describe('keyToBytes', () => {
  it('decodes base64url without padding', () => {
    expect([...keyToBytes('AQID_-8')]).toEqual([1, 2, 3, 255, 239]);
  });
});
