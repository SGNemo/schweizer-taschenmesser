import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { saveDocument, documentRepo } from '@/modules/vault/repo';
import { documentSchema } from '@/modules/vault/schema';
import { blobKeys, getBlob, putBlob, withBlob } from './blobs';

const file = (text: string) => new File([text], 'a.txt', { type: 'text/plain' });

beforeEach(async () => {
  await db.table('_blobs').clear();
  await db.table('vault_document').clear();
});
afterEach(() => vi.restoreAllMocks());

describe('withBlob: record and file together', () => {
  it('writes both and hands the record back', async () => {
    expect(await withBlob('k', file('neu'), () => Promise.resolve('row'))).toBe('row');
    expect(await (await getBlob('k'))!.text()).toBe('neu');
  });

  it('a record that cannot be written leaves no file, and a replaced file is back', async () => {
    const fail = () => Promise.reject(new Error('no'));
    await expect(withBlob('k', file('neu'), fail)).rejects.toThrow('no');
    expect(await blobKeys()).toEqual([]);
    await putBlob('k', file('alt'));
    await expect(withBlob('k', file('neu'), fail)).rejects.toThrow('no');
    expect(await (await getBlob('k'))!.text()).toBe('alt');
  });

  it('a clean-up between file and record does not cost the file', async () => {
    await withBlob('k', file('neu'), () => db.table('_blobs').clear());
    expect(await (await getBlob('k'))!.text()).toBe('neu');
  });

  it('a full storage saves no document at all, so another try makes no second one', async () => {
    const data = documentSchema.parse({ title: 'Pass' });
    const refuse = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
    db.table('_blobs').hook('creating', refuse);
    await expect(saveDocument(null, data, file('scan'))).rejects.toThrow();
    db.table('_blobs').hook('creating').unsubscribe(refuse);
    expect(await documentRepo.active().count()).toBe(0);
    const id = await saveDocument(null, data, file('scan'));
    expect((await documentRepo.get(id))?.fileName).toBe('a.txt');
    expect(await (await getBlob(id))!.text()).toBe('scan');
  });
});
