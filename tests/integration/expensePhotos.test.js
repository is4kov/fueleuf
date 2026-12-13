import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createFamily, must, PG, removeFamilies } from './fixtures.js';
import { createAdminClient, createPublicClient } from './supabaseClient.js';
import { EXPENSE_PHOTOS_MAX } from '../../src/constants/limits.js';
import { EXPENSE_PHOTOS_BUCKET, PHOTO_MIME_TYPE } from '../../src/constants/photos.js';

/** A tiny made-up file; Storage checks the declared type and size, not the picture itself. */
const file = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: PHOTO_MIME_TYPE });

describe('expense photos', () => {
  let a;
  let b;
  /** Files uploaded by the tests, removed at the end. */
  const uploaded = [];

  /** Adds a photo row for family A's expense as the given client; returns the row or the error. */
  const addPhoto = (client, overrides = {}) =>
    client
      .from('expense_photos')
      .insert({
        family_id: a.family.id,
        expense_id: a.expense.id,
        size_bytes: 4,
        width: 10,
        height: 10,
        ...overrides,
      })
      .select('id, storage_path, created_by')
      .single();

  /** Uploads a file to a path as the given client. */
  const upload = async (client, path) => {
    const result = await client.storage
      .from(EXPENSE_PHOTOS_BUCKET)
      .upload(path, file(), { contentType: PHOTO_MIME_TYPE });
    if (!result.error) uploaded.push(path);
    return result;
  };

  beforeAll(async () => {
    a = await createFamily('photo-a');
    b = await createFamily('photo-b');
  });

  afterAll(async () => {
    if (uploaded.length > 0) {
      await createAdminClient().storage.from(EXPENSE_PHOTOS_BUCKET).remove(uploaded);
    }
    await removeFamilies([a, b]);
  });

  it('a member adds a photo; the database fills the path and who added it', async () => {
    const id = randomUUID();
    const row = must(await addPhoto(a.as.member, { id }));

    expect(row).toEqual({
      id,
      storage_path: `${a.family.id}/${a.expense.id}/${id}.jpg`,
      created_by: a.userIds.member,
    });
  });

  it('the app cannot choose the path', async () => {
    const { error } = await addPhoto(a.as.member, { storage_path: `${b.family.id}/x.jpg` });

    expect(error?.code).toBe(PG.GENERATED_ALWAYS);
  });

  it('another family, a deactivated member and a signed-out user cannot add or see photos', async () => {
    const otherFamily = await addPhoto(b.as.admin);
    const inactive = await addPhoto(a.as.inactive);
    const anon = await createPublicClient().from('expense_photos').select('id');
    const seenByOther = must(await b.as.admin.from('expense_photos').select('id'));

    expect(otherFamily.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(inactive.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(anon.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    expect(seenByOther).toEqual([]);
  });

  it('a photo stays inside its expense family', async () => {
    const { error } = await b.as.admin.from('expense_photos').insert({
      family_id: b.family.id,
      expense_id: a.expense.id,
      size_bytes: 4,
      width: 10,
      height: 10,
    });

    // The insert rule sees only the caller's own expenses, so it refuses before the foreign key
    // (which still guards scripts) is reached.
    expect(error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
  });

  it('a photo larger than the limit is refused', async () => {
    const { error } = await addPhoto(a.as.member, { size_bytes: 2_000_000 });

    expect(error?.code).toBe(PG.CHECK_VIOLATION);
  });

  it('the file goes up only for a listed photo, and only family members can open it', async () => {
    const row = must(await addPhoto(a.as.member));
    const unlisted = `${a.family.id}/${a.expense.id}/${randomUUID()}.jpg`;

    expect((await upload(a.as.member, row.storage_path)).error).toBeNull();
    expect((await upload(a.as.member, unlisted)).error).not.toBeNull();
    expect((await upload(b.as.admin, row.storage_path)).error).not.toBeNull();

    const own = await a.as.admin.storage.from(EXPENSE_PHOTOS_BUCKET).download(row.storage_path);
    const other = await b.as.admin.storage.from(EXPENSE_PHOTOS_BUCKET).download(row.storage_path);
    const inactive = await a.as.inactive.storage
      .from(EXPENSE_PHOTOS_BUCKET)
      .download(row.storage_path);
    const anon = await createPublicClient()
      .storage.from(EXPENSE_PHOTOS_BUCKET)
      .download(row.storage_path);

    expect(own.error).toBeNull();
    expect(own.data.size).toBe(file().size);
    expect(other.data).toBeNull();
    expect(inactive.data).toBeNull();
    expect(anon.data).toBeNull();
  });

  it('a member removes a photo for good: file first, then the row; another family cannot', async () => {
    const row = must(await addPhoto(a.as.member));
    must(await upload(a.as.member, row.storage_path));

    const byOther = await b.as.admin.storage.from(EXPENSE_PHOTOS_BUCKET).remove([row.storage_path]);
    const otherRow = must(
      await b.as.admin.from('expense_photos').delete().eq('id', row.id).select('id'),
    );
    expect(byOther.data ?? []).toEqual([]);
    expect(otherRow).toEqual([]);

    const removed = must(
      await a.as.admin.storage.from(EXPENSE_PHOTOS_BUCKET).remove([row.storage_path]),
    );
    const deleted = must(
      await a.as.admin.from('expense_photos').delete().eq('id', row.id).select('id'),
    );
    const left = must(await a.as.admin.from('expense_photos').select('id').eq('id', row.id));

    expect(removed.map((object) => object.name)).toEqual([row.storage_path]);
    expect(deleted).toEqual([{ id: row.id }]);
    expect(left).toEqual([]);
  });

  it(`an expense takes at most ${EXPENSE_PHOTOS_MAX} photos`, async () => {
    const expense = must(
      await a.as.member
        .from('expenses')
        .insert({
          family_id: a.family.id,
          vehicle_id: a.vehicle.id,
          category_key: 'repair',
          amount_minor: 10_000,
          driver_member_id: a.members.member,
        })
        .select('id')
        .single(),
    );
    const rows = Array.from({ length: EXPENSE_PHOTOS_MAX }, () => ({
      family_id: a.family.id,
      expense_id: expense.id,
      size_bytes: 4,
      width: 10,
      height: 10,
    }));
    must(await a.as.member.from('expense_photos').insert(rows));

    const { error } = await addPhoto(a.as.member, { expense_id: expense.id });

    expect(error?.code).toBe(PG.INVALID_PARAMETER_VALUE);
    expect(error?.hint).toBe('expense_photo_limit');
  });

  it('a soft-deleted expense keeps its photos and takes no new ones', async () => {
    const row = must(await addPhoto(a.as.member));
    must(
      await a.as.member
        .from('expenses')
        .update({ deleted_at: new Date().toISOString() })
        .eq('id', a.expense.id)
        .select('id'),
    );
    const kept = must(await a.as.member.from('expense_photos').select('id').eq('id', row.id));
    const added = await addPhoto(a.as.member);
    expect(added.error?.code).toBe(PG.INSUFFICIENT_PRIVILEGE);
    must(
      await a.as.member
        .from('expenses')
        .update({ deleted_at: null })
        .eq('id', a.expense.id)
        .select('id'),
    );

    expect(kept).toEqual([{ id: row.id }]);
  });
});
