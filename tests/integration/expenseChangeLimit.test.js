import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient } from './supabaseClient.js';

const HOUR_MS = 60 * 60 * 1000;
/** `created_at` of an entry added the given number of hours ago. */
const hoursAgo = (hours) => new Date(Date.now() - hours * HOUR_MS).toISOString();
const CLOSED_HINT = 'expense_change_closed';

describe('who may change an expense (#39)', () => {
  let a;
  const admin = createAdminClient();

  /**
   * Adds a maintenance entry of family A's car with the secret key, as if `author` had added it
   * at `createdAt`; returns its id.
   */
  const addEntry = async (author, createdAt = new Date().toISOString(), overrides = {}) =>
    must(
      await admin
        .from('expenses')
        .insert({
          family_id: a.family.id,
          vehicle_id: a.vehicle.id,
          category_key: 'maintenance',
          amount_minor: 50_000,
          odometer_km: 100_500,
          driver_member_id: a.members.member,
          created_by: author,
          created_at: createdAt,
          ...overrides,
        })
        .select('id')
        .single(),
    ).id;

  let edits = 0;
  /** Changes an entry's description, each time to a new value, as the given client. */
  const edit = (client, id) => {
    edits += 1;
    return client
      .from('expenses')
      .update({ description: `note-${edits}` })
      .eq('id', id)
      .select('id');
  };
  /** Soft-deletes an entry as the given client. */
  const remove = (client, id) =>
    client
      .from('expenses')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id)
      .select('id');
  /** Restores a soft-deleted entry as the given client. */
  const restore = (client, id) =>
    client.from('expenses').update({ deleted_at: null }).eq('id', id).select('id');
  /** Adds a photo row to an entry as the given client. */
  const addPhoto = (client, id) =>
    client
      .from('expense_photos')
      .insert({ family_id: a.family.id, expense_id: id, size_bytes: 4, width: 10, height: 10 })
      .select('id');
  const expectClosed = ({ error }) => {
    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(error?.hint).toBe(CLOSED_HINT);
  };

  beforeAll(async () => {
    a = await createFamily('change-a');
  });

  afterAll(async () => {
    await removeFamilies([a]);
  });

  it('the author edits, deletes and restores their entry within 24 hours', async () => {
    const id = await addEntry(a.userIds.member, hoursAgo(23));

    expect(must(await edit(a.as.member, id))).toEqual([{ id }]);
    expect(must(await remove(a.as.member, id))).toEqual([{ id }]);
    expect(must(await restore(a.as.member, id))).toEqual([{ id }]);
  });

  it('after 24 hours the author can no longer edit or delete it', async () => {
    const id = await addEntry(a.userIds.member, hoursAgo(25));

    expectClosed(await edit(a.as.member, id));
    expectClosed(await remove(a.as.member, id));
    const row = must(
      await admin.from('expenses').select('description, deleted_at').eq('id', id).single(),
    );
    expect(row).toEqual({ description: null, deleted_at: null });
  });

  it('a member cannot change an entry someone else added, even a new one', async () => {
    const id = await addEntry(a.userIds.admin);

    expectClosed(await edit(a.as.member, id));
    expectClosed(await remove(a.as.member, id));
  });

  it('the admin changes any entry at any time, also one added by a script', async () => {
    const old = await addEntry(a.userIds.member, hoursAgo(24 * 400));
    const scripted = await addEntry(null, hoursAgo(24 * 400));

    expect(must(await edit(a.as.admin, old))).toEqual([{ id: old }]);
    expect(must(await remove(a.as.admin, old))).toEqual([{ id: old }]);
    expect(must(await restore(a.as.admin, old))).toEqual([{ id: old }]);
    expect(must(await edit(a.as.admin, scripted))).toEqual([{ id: scripted }]);
    expectClosed(await edit(a.as.member, scripted));
  });

  it('a member cannot change a new entry that has no author', async () => {
    const id = await addEntry(null);

    expectClosed(await edit(a.as.member, id));
    expectClosed(await remove(a.as.member, id));
    expect((await addPhoto(a.as.member, id)).error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('a removed member cannot change their own new entry', async () => {
    const id = await addEntry(a.userIds.inactive);

    // A removed member no longer sees the family's entries, so nothing is changed.
    expect(must(await edit(a.as.inactive, id))).toEqual([]);
  });

  it('editing does not restart the 24 hours', async () => {
    const id = await addEntry(a.userIds.member, hoursAgo(25));
    must(await edit(a.as.admin, id));

    expectClosed(await edit(a.as.member, id));
  });

  it('any member still dismisses a reminder on an entry they may not change', async () => {
    const id = await addEntry(a.userIds.admin, hoursAgo(24 * 30), { remind_after_months: 12 });

    const { error } = await a.as.member.rpc('dismiss_reminder', { p_expense_id: id });
    const row = must(
      await admin.from('expenses').select('reminder_dismissed_at').eq('id', id).single(),
    );

    expect(error).toBeNull();
    expect(row.reminder_dismissed_at).not.toBeNull();
  });

  it('an update that changes nothing is checked too', async () => {
    const id = await addEntry(a.userIds.admin);

    expectClosed(await a.as.member.from('expenses').update({ description: null }).eq('id', id));
  });

  it('a member cannot set the time an entry was added', async () => {
    const { error } = await a.as.member.from('expenses').insert({
      family_id: a.family.id,
      vehicle_id: a.vehicle.id,
      category_key: 'wash',
      amount_minor: 10_000,
      driver_member_id: a.members.member,
      created_at: hoursAgo(1),
    });

    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('adding a photo follows the same rule', async () => {
    const fresh = await addEntry(a.userIds.member);
    const old = await addEntry(a.userIds.member, hoursAgo(25));
    const others = await addEntry(a.userIds.admin);

    expect((await addPhoto(a.as.member, fresh)).error).toBeNull();
    expect((await addPhoto(a.as.member, old)).error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect((await addPhoto(a.as.member, others)).error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect((await addPhoto(a.as.admin, old)).error).toBeNull();
  });
});
