import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient } from './supabaseClient.js';

/** A made-up push subscription; `n` keeps endpoints unique. */
const subscription = (n, language = 'en-US') => ({
  p_endpoint: `https://fcm.googleapis.com/fcm/send/${n}-${crypto.randomUUID()}`,
  p_p256dh: `p256dh-${n}`,
  p_auth_secret: `auth-${n}`,
  p_language: language,
});

describe('push notifications', () => {
  const service = createAdminClient();
  let a;
  let b;

  beforeAll(async () => {
    a = await createFamily('push-a');
    b = await createFamily('push-b');
  });

  afterAll(async () => {
    for (const fixture of [a, b].filter(Boolean)) {
      must(
        await service
          .from('push_subscriptions')
          .delete()
          .in('user_id', Object.values(fixture.userIds)),
      );
    }
    await removeFamilies([a, b]);
  });

  /** Push subscription rows of a user, read with the service role. */
  const rowsOf = async (userId) =>
    must(await service.from('push_subscriptions').select().eq('user_id', userId));

  describe('push_subscriptions', () => {
    it('saves the caller’s phone and updates it on a second save', async () => {
      const sub = subscription(1);
      must(await a.as.admin.rpc('save_push_subscription', sub));
      must(
        await a.as.admin.rpc('save_push_subscription', {
          ...sub,
          p_p256dh: 'p256dh-new',
          p_language: 'uk-UA',
        }),
      );
      const rows = (await rowsOf(a.userIds.admin)).filter((r) => r.endpoint === sub.p_endpoint);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ p256dh: 'p256dh-new', language: 'uk-UA' });
    });

    it('moves a phone to whoever signs in on it next', async () => {
      const sub = subscription(2);
      must(await a.as.member.rpc('save_push_subscription', sub));
      must(await b.as.member.rpc('save_push_subscription', sub));
      const row = must(
        await service.from('push_subscriptions').select().eq('endpoint', sub.p_endpoint).single(),
      );
      expect(row.user_id).toBe(b.userIds.member);
    });

    it.each([
      ['not https', 'http://fcm.googleapis.com/fcm/send/plain'],
      ['not a known push service', 'https://push.example.com/send/a'],
      ['a look-alike host', 'https://fcm.googleapis.com.example.com/send/a'],
    ])('refuses an address that is %s', async (_case, endpoint) => {
      const { error } = await a.as.admin.rpc('save_push_subscription', {
        ...subscription(3),
        p_endpoint: endpoint,
      });
      expect(error?.code).toBe(PG.CHECK_VIOLATION);
    });

    it('accepts the push services of Apple, Mozilla and Microsoft', async () => {
      for (const endpoint of [
        'https://web.push.apple.com/a',
        'https://updates.push.services.mozilla.com/wpush/v2/a',
        'https://wns2-par02p.notify.windows.com/w/?token=a',
      ]) {
        must(
          await b.as.inactive.rpc('save_push_subscription', {
            ...subscription(8),
            p_endpoint: `${endpoint}-${crypto.randomUUID()}`,
          }),
        );
      }
      expect(await rowsOf(b.userIds.inactive)).toHaveLength(3);
    });

    it('keeps the 10 most recently saved phones of a person', async () => {
      const subs = Array.from({ length: 11 }, (_, i) => subscription(`cap-${i}`));
      for (const sub of subs) must(await b.as.admin.rpc('save_push_subscription', sub));
      const endpoints = (await rowsOf(b.userIds.admin)).map((row) => row.endpoint);
      expect(endpoints).toHaveLength(10);
      expect(endpoints).not.toContain(subs[0].p_endpoint);
      expect(endpoints).toContain(subs[10].p_endpoint);
    });

    it('shows each person only their own phones', async () => {
      must(await a.as.admin.rpc('save_push_subscription', subscription(4)));
      const own = must(await a.as.admin.from('push_subscriptions').select('user_id'));
      expect(own.length).toBeGreaterThan(0);
      expect(own.every((row) => row.user_id === a.userIds.admin)).toBe(true);
      const others = must(
        await b.as.admin.from('push_subscriptions').select().eq('user_id', a.userIds.admin),
      );
      expect(others).toEqual([]);
    });

    it('gives the API no direct insert or update', async () => {
      const insert = await a.as.admin.from('push_subscriptions').insert({
        user_id: a.userIds.admin,
        endpoint: 'https://fcm.googleapis.com/fcm/send/direct',
        p256dh: 'k',
        auth_secret: 'k',
        language: 'en-US',
      });
      expect(insert.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
      const update = await a.as.admin
        .from('push_subscriptions')
        .update({ language: 'uk-UA' })
        .eq('user_id', a.userIds.admin);
      expect(update.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    });

    it('deletes only the caller’s own phone', async () => {
      const mine = subscription(5);
      const theirs = subscription(6);
      must(await a.as.admin.rpc('save_push_subscription', mine));
      must(await b.as.admin.rpc('save_push_subscription', theirs));
      must(await a.as.admin.rpc('delete_push_subscription', { p_endpoint: mine.p_endpoint }));
      must(await a.as.admin.rpc('delete_push_subscription', { p_endpoint: theirs.p_endpoint }));
      const left = must(
        await service
          .from('push_subscriptions')
          .select('endpoint')
          .in('endpoint', [mine.p_endpoint, theirs.p_endpoint]),
      );
      expect(left.map((row) => row.endpoint)).toEqual([theirs.p_endpoint]);
    });

    it('refuses saving without a sign-in', async () => {
      const { createPublicClient } = await import('./supabaseClient.js');
      const { error } = await createPublicClient().rpc('save_push_subscription', subscription(7));
      expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    });
  });

  describe('claim_new_expense_notification', () => {
    let adminPhone;

    beforeAll(async () => {
      adminPhone = subscription(10, 'uk-UA');
      must(await a.as.admin.rpc('save_push_subscription', adminPhone));
      // The author's own phone and a removed member's phone never get it.
      must(await a.as.member.rpc('save_push_subscription', subscription(11)));
      must(await a.as.inactive.rpc('save_push_subscription', subscription(12)));
    });

    /** A fresh fuel expense of family a, added by its member just now. */
    const newExpense = async (overrides = {}) =>
      must(
        await service
          .from('expenses')
          .insert({
            family_id: a.family.id,
            vehicle_id: a.vehicle.id,
            category_key: 'maintenance',
            amount_minor: 50_000,
            driver_member_id: a.members.member,
            created_by: a.userIds.member,
            ...overrides,
          })
          .select()
          .single(),
      );

    const claim = (expenseId, callerId) =>
      service.rpc('claim_new_expense_notification', {
        p_expense_id: expenseId,
        p_caller_id: callerId,
      });

    it('returns the other drivers’ phones once, with the text values', async () => {
      const expense = await newExpense();
      const rows = must(await claim(expense.id, a.userIds.member));
      // Only the admin's phones (they have several from the tests above), never the author's or
      // the removed member's.
      const adminEndpoints = (await rowsOf(a.userIds.admin)).map((row) => row.endpoint).sort();
      expect(rows.map((row) => row.endpoint).sort()).toEqual(adminEndpoints);
      expect(rows.filter((row) => row.endpoint === adminPhone.p_endpoint)).toEqual([
        {
          endpoint: adminPhone.p_endpoint,
          p256dh: adminPhone.p_p256dh,
          auth_secret: adminPhone.p_auth_secret,
          language: 'uk-UA',
          vehicle_id: a.vehicle.id,
          vehicle_name: a.vehicle.name,
          author_name: 'member-push-a',
          category_key: 'maintenance',
          amount_minor: 50_000,
          bonus_minor: null,
          is_free: false,
          currency: expense.currency,
        },
      ]);
      expect(must(await claim(expense.id, a.userIds.member))).toEqual([]);
    });

    it('skips a member who no longer drives the car', async () => {
      must(
        await service
          .from('vehicle_drivers')
          .delete()
          .eq('vehicle_id', a.vehicle.id)
          .eq('member_id', a.members.admin),
      );
      try {
        const expense = await newExpense();
        expect(must(await claim(expense.id, a.userIds.member))).toEqual([]);
      } finally {
        must(
          await service.from('vehicle_drivers').insert({
            vehicle_id: a.vehicle.id,
            family_id: a.family.id,
            member_id: a.members.admin,
          }),
        );
      }
    });

    it('sends nothing and marks nothing for someone who did not add the expense', async () => {
      const expense = await newExpense();
      expect(must(await claim(expense.id, a.userIds.admin))).toEqual([]);
      expect(must(await claim(expense.id, b.userIds.member))).toEqual([]);
      expect((await claim(expense.id, a.userIds.member)).data.length).toBeGreaterThan(0);
    });

    it('sends nothing for a deleted or an old expense', async () => {
      const deleted = await newExpense({ deleted_at: new Date().toISOString() });
      const old = await newExpense({
        created_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      });
      expect(must(await claim(deleted.id, a.userIds.member))).toEqual([]);
      expect(must(await claim(old.id, a.userIds.member))).toEqual([]);
    });

    it('is closed to signed-in people', async () => {
      const expense = await newExpense();
      const { error } = await a.as.member.rpc('claim_new_expense_notification', {
        p_expense_id: expense.id,
        p_caller_id: a.userIds.member,
      });
      expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
      const log = await a.as.member.from('sent_notifications').select();
      expect(log.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    });
  });
});
