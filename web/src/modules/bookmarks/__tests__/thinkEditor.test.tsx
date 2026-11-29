// @vitest-environment jsdom
/**
 * The Bedenkzeit length is kept per device only when the person chose it in the form (review-loop S1): editing an old
 * "Kaufen" item without a Bedenkzeit must not turn the remembered length into "keine".
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { ItemEditor } from '../components/ItemEditor';
import { itemRepo } from '../repo';
import { THINK_LENGTH_KEY } from '../thinkLength';

beforeEach(async () => {
  for (const name of ['bookmarks_item', '_meta', '_settings']) await db.table(name).clear();
});

describe('ItemEditor and the kept Bedenkzeit length', () => {
  it('saving an old thing to buy without touching "Bedenkzeit" keeps the length unset', async () => {
    const item = await itemRepo.create({
      title: 'Lampe',
      kind: 'buy',
      tags: [],
      done: false,
      started: false,
    });
    let closed = false;
    render(<ItemEditor target={item} onClose={() => (closed = true)} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(closed).toBe(true));
    expect(await getMeta(THINK_LENGTH_KEY)).toBeUndefined();
    expect((await itemRepo.get(item.id))?.thinkUntil).toBeUndefined();
  });
});
