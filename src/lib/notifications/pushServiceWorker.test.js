import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cwd } from 'node:process';

import { describe, expect, it, vi } from 'vitest';

/** The service worker's push script (public/push-sw.js), run against a stand-in `self`. */
const SOURCE = readFileSync(resolve(cwd(), 'public/push-sw.js'), 'utf8');
const SCOPE = 'https://app.example.com/fueleuf/';

function loadWorker({ windows = [] } = {}) {
  const listeners = {};
  const self = {
    registration: { scope: SCOPE, showNotification: vi.fn(async () => {}) },
    clients: {
      matchAll: vi.fn(async () => windows),
      openWindow: vi.fn(async () => {}),
    },
    addEventListener: (type, listener) => {
      listeners[type] = listener;
    },
  };
  new Function('self', SOURCE)(self);
  /** Fires an event and waits for what it passed to `waitUntil`. */
  const fire = async (type, event) => {
    let work;
    listeners[type]({ ...event, waitUntil: (promise) => (work = promise) });
    await work;
  };
  return { self, fire };
}

const pushEvent = (message) => ({ data: { json: () => message } });

describe('push service worker', () => {
  it('shows the message with a link inside the app', async () => {
    const { self, fire } = loadWorker();
    await fire(
      'push',
      pushEvent({ title: 'title-a', body: 'body-a', tag: 'tag-a', url: '#/expenses?car=car-a' }),
    );
    expect(self.registration.showNotification).toHaveBeenCalledWith(
      'title-a',
      expect.objectContaining({
        body: 'body-a',
        tag: 'tag-a',
        data: { url: `${SCOPE}#/expenses?car=car-a` },
      }),
    );
  });

  it('never links to another site', async () => {
    const { self, fire } = loadWorker();
    await fire('push', pushEvent({ title: 'title-a', url: 'https://other.example.com/' }));
    expect(self.registration.showNotification.mock.calls[0][1].data).toEqual({ url: SCOPE });
  });

  it('still shows something for a broken message', async () => {
    const { self, fire } = loadWorker();
    await fire('push', {
      data: {
        json: () => {
          throw new Error('not json');
        },
      },
    });
    expect(self.registration.showNotification).toHaveBeenCalledTimes(1);
  });

  const tap = (url) => ({ notification: { close: vi.fn(), data: { url } } });

  it('opens the page in the open app', async () => {
    const open = { url: SCOPE, focus: vi.fn(async () => {}), navigate: vi.fn(async () => {}) };
    const { self, fire } = loadWorker({ windows: [open] });
    await fire('notificationclick', tap(`${SCOPE}#/expenses`));
    expect(open.navigate).toHaveBeenCalledWith(`${SCOPE}#/expenses`);
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('opens a new window when the open app cannot be moved', async () => {
    const open = {
      url: SCOPE,
      focus: vi.fn(async () => {}),
      navigate: vi.fn(async () => {
        throw new TypeError('not controlled');
      }),
    };
    const { self, fire } = loadWorker({ windows: [open] });
    await fire('notificationclick', tap(`${SCOPE}#/expenses`));
    expect(self.clients.openWindow).toHaveBeenCalledWith(`${SCOPE}#/expenses`);
  });

  it('opens a new window when the app is closed', async () => {
    const { self, fire } = loadWorker();
    await fire('notificationclick', tap(`${SCOPE}#/expenses`));
    expect(self.clients.openWindow).toHaveBeenCalledWith(`${SCOPE}#/expenses`);
  });
});
