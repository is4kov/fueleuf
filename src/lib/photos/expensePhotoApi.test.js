import { afterEach, describe, expect, it, vi } from 'vitest';

import { EXPENSE_PHOTOS_BUCKET, PHOTO_MIME_TYPE } from '../../constants/photos.js';
import { supabase } from '../supabase/client.js';
import { addExpensePhoto, deleteExpensePhoto, fetchExpensePhotos } from './expensePhotoApi.js';

/** A chainable stand-in for a supabase-js table query; awaiting it gives `result`. */
function tableQuery(result) {
  const query = {};
  for (const method of ['select', 'insert', 'delete', 'eq', 'order', 'single']) {
    query[method] = vi.fn(() => query);
  }
  query.then = (resolve) => resolve(result);
  return query;
}

/** Stubs `supabase.from` with one query per result, in order. */
function mockTables(...results) {
  const queries = results.map(tableQuery);
  const from = vi.spyOn(supabase, 'from');
  for (const query of queries) from.mockReturnValueOnce(query);
  return queries;
}

/** Stubs the photo bucket of `supabase.storage`. */
function mockBucket(overrides) {
  const bucket = {
    upload: vi.fn(async () => ({ data: {}, error: null })),
    remove: vi.fn(async () => ({ data: [], error: null })),
    createSignedUrls: vi.fn(async () => ({ data: [], error: null })),
    ...overrides,
  };
  vi.spyOn(supabase.storage, 'from').mockReturnValue(bucket);
  return bucket;
}

const path = 'family-1/expense-1/photo-1.jpg';
const photo = {
  blob: new Blob([new Uint8Array(10)], { type: PHOTO_MIME_TYPE }),
  width: 20,
  height: 10,
};

afterEach(() => vi.restoreAllMocks());

describe('fetchExpensePhotos', () => {
  it('lists the photos oldest first with links; a missing file has no link', async () => {
    const [query] = mockTables({
      data: [
        { id: 'photo-1', storage_path: path, width: 20, height: 10 },
        { id: 'photo-2', storage_path: 'gone.jpg', width: 5, height: 5 },
      ],
      error: null,
    });
    const bucket = mockBucket({
      createSignedUrls: vi.fn(async () => ({
        data: [
          { path, signedUrl: 'url-1', error: null },
          { path: 'gone.jpg', signedUrl: null, error: 'not found' },
        ],
        error: null,
      })),
    });

    await expect(fetchExpensePhotos('expense-1')).resolves.toEqual([
      { id: 'photo-1', storagePath: path, width: 20, height: 10, url: 'url-1' },
      { id: 'photo-2', storagePath: 'gone.jpg', width: 5, height: 5, url: null },
    ]);
    expect(query.eq).toHaveBeenCalledWith('expense_id', 'expense-1');
    expect(supabase.storage.from).toHaveBeenCalledWith(EXPENSE_PHOTOS_BUCKET);
    expect(bucket.createSignedUrls).toHaveBeenCalledWith([path, 'gone.jpg'], expect.any(Number));
  });

  it('asks for no links when there are no photos', async () => {
    mockTables({ data: [], error: null });
    const bucket = mockBucket();

    await expect(fetchExpensePhotos('expense-1')).resolves.toEqual([]);
    expect(bucket.createSignedUrls).not.toHaveBeenCalled();
  });
});

describe('addExpensePhoto', () => {
  it('lists the photo, then uploads the file to the path the database made', async () => {
    const [insert] = mockTables({ data: { id: 'photo-1', storage_path: path }, error: null });
    const bucket = mockBucket();

    await addExpensePhoto('family-1', 'expense-1', photo);

    expect(insert.insert).toHaveBeenCalledWith({
      id: expect.any(String),
      family_id: 'family-1',
      expense_id: 'expense-1',
      size_bytes: 10,
      width: 20,
      height: 10,
    });
    expect(bucket.upload).toHaveBeenCalledWith(path, photo.blob, {
      contentType: PHOTO_MIME_TYPE,
      upsert: false,
    });
  });

  it('takes the listing back when the upload fails', async () => {
    const [, cleanup] = mockTables(
      { data: { id: 'photo-1', storage_path: path }, error: null },
      { data: null, error: null },
    );
    const failure = new Error('upload');
    mockBucket({ upload: vi.fn(async () => ({ data: null, error: failure })) });

    await expect(addExpensePhoto('family-1', 'expense-1', photo)).rejects.toBe(failure);
    expect(cleanup.delete).toHaveBeenCalled();
    expect(cleanup.eq).toHaveBeenCalledWith('id', 'photo-1');
  });

  it('uploads nothing when the database refuses the photo', async () => {
    const refused = { code: '22023', hint: 'expense_photo_limit' };
    mockTables({ data: null, error: refused });
    const bucket = mockBucket();

    await expect(addExpensePhoto('family-1', 'expense-1', photo)).rejects.toBe(refused);
    expect(bucket.upload).not.toHaveBeenCalled();
  });
});

describe('deleteExpensePhoto', () => {
  it('deletes the file first, then the listing', async () => {
    const [query] = mockTables({ data: null, error: null });
    const bucket = mockBucket();

    await deleteExpensePhoto({ id: 'photo-1', storagePath: path });

    expect(bucket.remove).toHaveBeenCalledWith([path]);
    expect(query.delete).toHaveBeenCalled();
    expect(query.eq).toHaveBeenCalledWith('id', 'photo-1');
  });

  it('keeps the listing when the file could not be deleted', async () => {
    const failure = new Error('remove');
    mockBucket({ remove: vi.fn(async () => ({ data: null, error: failure })) });
    const from = vi.spyOn(supabase, 'from');

    await expect(deleteExpensePhoto({ id: 'photo-1', storagePath: path })).rejects.toBe(failure);
    expect(from).not.toHaveBeenCalled();
  });
});
