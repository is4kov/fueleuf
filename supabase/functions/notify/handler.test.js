import { describe, expect, it, vi } from 'vitest';

import { handleNotify, PUSH_TTL_SECONDS } from './handler.js';

const EXPENSE_ID = '00000000-0000-4000-8000-000000000001';
const CALLER_ID = 'user-a';

/** A row of a claim function for one phone. */
const phone = (n) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${n}`,
  p256dh: `k-${n}`,
  auth_secret: `a-${n}`,
});

/** A push failure the way the push library reports it. */
const pushError = (status) => Object.assign(new Error('push failed'), { response: { status } });

/**
 * Stand-ins for the handler's clients. `outcomes` maps an endpoint to a push error status; any
 * other endpoint is delivered.
 */
function setup({
  callerId = CALLER_ID,
  appServer = true,
  rows = [],
  claimError = null,
  outcomes = {},
} = {}) {
  const pushed = [];
  const server = {
    subscribe: vi.fn((subscription) => ({
      pushTextMessage: vi.fn(async (text, options) => {
        if (outcomes[subscription.endpoint]) throw pushError(outcomes[subscription.endpoint]);
        pushed.push({ endpoint: subscription.endpoint, message: JSON.parse(text), options });
      }),
    })),
  };
  const deleteQuery = { in: vi.fn(async () => ({ error: null })) };
  const admin = { from: vi.fn(() => ({ delete: () => deleteQuery })) };
  const kind = {
    claim: vi.fn(async () => ({ data: rows, error: claimError })),
    message: vi.fn((row, id) => ({ title: `title-${row.endpoint}`, tag: id })),
  };
  const deps = {
    getCallerId: vi.fn(async () => callerId),
    getAppServer: vi.fn(async () => (appServer ? server : null)),
    createAdmin: vi.fn(() => admin),
    kinds: { new_expense: kind },
    logError: vi.fn(),
  };
  return { deps, kind, admin, deleteQuery, pushed };
}

const post = (body) =>
  new Request('https://functions.example.com/notify', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
const valid = () => post({ kind: 'new_expense', id: EXPENSE_ID });

describe('handleNotify', () => {
  it('refuses a request without a sign-in before anything else', async () => {
    const { deps, kind } = setup({ callerId: null });
    const response = await handleNotify(valid(), deps);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: 'not_signed_in' });
    expect(kind.claim).not.toHaveBeenCalled();
  });

  it('answers the browser’s CORS check and refuses other methods', async () => {
    const { deps } = setup();
    const options = await handleNotify(
      new Request('https://x.example.com', { method: 'OPTIONS' }),
      deps,
    );
    expect(options.status).toBe(200);
    expect(options.headers.get('Access-Control-Allow-Origin')).toBe('*');
    const get = await handleNotify(new Request('https://x.example.com'), deps);
    expect(get.status).toBe(405);
  });

  it.each([
    ['an unknown kind', { kind: 'other', id: EXPENSE_ID }],
    ['a kind inherited from objects', { kind: 'toString', id: EXPENSE_ID }],
    ['an id that is not a uuid', { kind: 'new_expense', id: 'expense-a' }],
    ['a body that is not JSON', 'not json'],
  ])('refuses %s', async (_case, body) => {
    const { deps, kind } = setup();
    const response = await handleNotify(post(body), deps);
    expect(response.status).toBe(400);
    expect(kind.claim).not.toHaveBeenCalled();
  });

  it('claims nothing while the push keys are not set up', async () => {
    const { deps, kind } = setup({ appServer: false });
    const response = await handleNotify(valid(), deps);
    expect(response.status).toBe(503);
    expect(kind.claim).not.toHaveBeenCalled();
  });

  it('reports a failed claim', async () => {
    const { deps } = setup({ claimError: { code: '42501' } });
    expect((await handleNotify(valid(), deps)).status).toBe(500);
  });

  it('sends each phone its message with the caller’s claim', async () => {
    const { deps, kind, pushed } = setup({ rows: [phone(1), phone(2)] });
    const response = await handleNotify(valid(), deps);

    expect(kind.claim).toHaveBeenCalledWith(expect.anything(), EXPENSE_ID, CALLER_ID);
    expect(await response.json()).toEqual({ sent: 2, gone: 0 });
    expect(pushed).toEqual([
      {
        endpoint: phone(1).endpoint,
        message: { title: `title-${phone(1).endpoint}`, tag: EXPENSE_ID },
        options: { ttl: PUSH_TTL_SECONDS },
      },
      {
        endpoint: phone(2).endpoint,
        message: { title: `title-${phone(2).endpoint}`, tag: EXPENSE_ID },
        options: { ttl: PUSH_TTL_SECONDS },
      },
    ]);
  });

  it('removes phones the push service no longer knows and keeps the others', async () => {
    const { deps, admin, deleteQuery } = setup({
      rows: [phone(1), phone(2), phone(3), phone(4)],
      outcomes: { [phone(2).endpoint]: 410, [phone(3).endpoint]: 404, [phone(4).endpoint]: 500 },
    });
    const response = await handleNotify(valid(), deps);

    expect(await response.json()).toEqual({ sent: 1, gone: 2 });
    expect(admin.from).toHaveBeenCalledWith('push_subscriptions');
    expect(deleteQuery.in).toHaveBeenCalledWith('endpoint', [phone(2).endpoint, phone(3).endpoint]);
    expect(deps.logError).toHaveBeenCalledWith('push failed', 500);
  });

  it('still sends to the other phones when one message cannot be built', async () => {
    const { deps, kind, pushed } = setup({ rows: [phone(1), phone(2)] });
    kind.message.mockImplementationOnce(() => {
      throw new Error('bad row');
    });
    const response = await handleNotify(valid(), deps);

    expect(await response.json()).toEqual({ sent: 1, gone: 0 });
    expect(pushed.map((item) => item.endpoint)).toEqual([phone(2).endpoint]);
  });
});
