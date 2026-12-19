import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NOTIFICATION_KINDS, NOTIFY_FUNCTION } from '../../constants/notifications.js';
import { supabase } from '../supabase/client.js';
import {
  getPushSubscription,
  notifyNewExpense,
  refreshPushSubscription,
  turnOffPush,
  turnOnPush,
} from './pushApi.js';

vi.mock('./pushSupport.js', async (importOriginal) => ({
  ...(await importOriginal()),
  VAPID_PUBLIC_KEY: 'AQID',
}));

const ENDPOINT = 'https://push.example.com/send/a';

/** A browser push subscription stand-in. */
const fakeSubscription = () => ({
  endpoint: ENDPOINT,
  toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p256dh-a', auth: 'auth-a' } }),
  unsubscribe: vi.fn().mockResolvedValue(true),
});

/** Stubs the service worker with a push manager holding `current` (null = off). */
function stubServiceWorker(current) {
  const pushManager = {
    getSubscription: vi.fn().mockResolvedValue(current),
    subscribe: vi.fn().mockResolvedValue(fakeSubscription()),
  };
  const registration = { pushManager };
  vi.stubGlobal('navigator', {
    ...navigator,
    serviceWorker: {
      ready: Promise.resolve(registration),
      getRegistration: vi.fn().mockResolvedValue(registration),
    },
  });
  return pushManager;
}

describe('push notifications api', () => {
  beforeEach(() => {
    vi.spyOn(supabase, 'rpc').mockResolvedValue({ data: null, error: null });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reads no subscription without a service worker', async () => {
    vi.stubGlobal('navigator', { ...navigator, serviceWorker: undefined });
    expect(await getPushSubscription()).toBeNull();
  });

  it('turns on: asks permission, subscribes with the app key and saves the phone', async () => {
    vi.stubGlobal('Notification', { requestPermission: vi.fn().mockResolvedValue('granted') });
    const pushManager = stubServiceWorker(null);

    expect(await turnOnPush('en-US')).toBe(true);

    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: new Uint8Array([1, 2, 3]),
    });
    expect(supabase.rpc).toHaveBeenCalledWith('save_push_subscription', {
      p_endpoint: ENDPOINT,
      p_p256dh: 'p256dh-a',
      p_auth_secret: 'auth-a',
      p_language: 'en-US',
    });
  });

  it('saves nothing when the person says no', async () => {
    vi.stubGlobal('Notification', { requestPermission: vi.fn().mockResolvedValue('denied') });
    const pushManager = stubServiceWorker(null);

    expect(await turnOnPush('en-US')).toBe(false);
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('turns off: removes the stored phone, then unsubscribes', async () => {
    const subscription = fakeSubscription();
    stubServiceWorker(subscription);

    await turnOffPush();

    expect(supabase.rpc).toHaveBeenCalledWith('delete_push_subscription', {
      p_endpoint: ENDPOINT,
    });
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });

  it.each([
    ['refuses', () => supabase.rpc.mockResolvedValue({ data: null, error: new Error('expired') })],
    ['cannot be reached', () => supabase.rpc.mockRejectedValue(new TypeError('offline'))],
  ])('still unsubscribes the browser when the server %s', async (_case, failServer) => {
    const subscription = fakeSubscription();
    stubServiceWorker(subscription);
    failServer();

    await expect(turnOffPush()).resolves.toBeUndefined();
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });

  it('refreshes the stored phone only when notifications are on', async () => {
    vi.stubGlobal('Notification', { permission: 'granted' });
    stubServiceWorker(fakeSubscription());
    await refreshPushSubscription('uk-UA');
    expect(supabase.rpc).toHaveBeenCalledWith(
      'save_push_subscription',
      expect.objectContaining({ p_language: 'uk-UA' }),
    );

    supabase.rpc.mockClear();
    vi.stubGlobal('Notification', { permission: 'default' });
    await refreshPushSubscription('uk-UA');
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  it('asks the server to notify about a new expense and never throws', async () => {
    // `supabase.functions` makes a new client on every read, so the getter is replaced.
    const invoke = vi.fn().mockResolvedValue({ data: null, error: null });
    vi.spyOn(supabase, 'functions', 'get').mockReturnValue({ invoke });
    await notifyNewExpense('expense-a');
    expect(invoke).toHaveBeenCalledWith(NOTIFY_FUNCTION, {
      body: { kind: NOTIFICATION_KINDS.NEW_EXPENSE, id: 'expense-a' },
    });

    invoke.mockRejectedValue(new Error('offline'));
    await expect(notifyNewExpense('expense-a')).resolves.toBeUndefined();
  });
});
