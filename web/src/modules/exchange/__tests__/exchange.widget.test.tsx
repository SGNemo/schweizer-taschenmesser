// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import { createFakeExchange } from '@/core/platform/fakeExchange';
import { createWebPlatform } from '@/core/platform/web';
import { itemRepo } from '../repo';
import { useExchangeView } from '../state';
import ExchangeWidget from '../widgets/ExchangeWidget';

const view = () =>
  render(
    <MemoryRouter>
      <ExchangeWidget />
    </MemoryRouter>,
  );

describe('exchange widget', () => {
  beforeEach(async () => {
    await db.table('exchange_item').clear();
  });

  it('says where it works when this device has no channel (browser)', async () => {
    view();
    expect(await screen.findByText(/Desktop-App und auf dem Handy/)).toBeInTheDocument();
  });

  it('counts nothing that only grows: unseen cards only', async () => {
    await itemRepo.create({
      peer: 'pc',
      itemId: 'e'.repeat(32),
      direction: 'in',
      kind: 'text',
      body: 'x',
      state: 'received',
      unseen: false,
    });
    const rows = await itemRepo
      .active()
      .filter((r) => r.unseen)
      .count();
    expect(rows).toBe(0);
  });

  describe('files that wait (package 4)', () => {
    afterEach(() => {
      setPlatform(createWebPlatform());
      useExchangeView.setState({ files: [] });
    });

    const asking = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        token: String(i).padStart(32, '0'),
        peer: 'ab'.repeat(32),
        id: String(i).padStart(32, '1'),
        direction: 'in' as const,
        name: 'Backup.zip',
        size: 200 * 1024 * 1024,
        mime: '',
        risk: 'other' as const,
        state: 'asking' as const,
        reason: 'large',
        done: 0,
        at: 0,
      }));

    it('are said calmly when nothing else is new – no name, no alarm', async () => {
      setPlatform({ ...createWebPlatform(), exchange: createFakeExchange('pc') });
      useExchangeView.setState({ files: asking(2) });
      view();
      expect(await screen.findByText('2 Dateien warten aufs Annehmen')).toBeInTheDocument();
      expect(screen.queryByText(/Backup/)).toBeNull();
    });

    it('new cards come first', async () => {
      setPlatform({ ...createWebPlatform(), exchange: createFakeExchange('pc') });
      useExchangeView.setState({ files: asking(1) });
      await itemRepo.create({
        peer: 'ab'.repeat(32),
        itemId: 'f'.repeat(32),
        direction: 'in',
        kind: 'text',
        body: 'x',
        state: 'received',
        unseen: true,
      });
      view();
      expect(await screen.findByText('1 Neues')).toBeInTheDocument();
    });
  });
});
