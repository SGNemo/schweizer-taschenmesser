// @vitest-environment jsdom
/**
 * Bedenkzeit (finance & saving package 2, handoff 02 "Tests"): the group, the line "Zuletzt nicht gekauft" (one item,
 * never a count or a total), hidden values, and the soft reminder (once per item, several as one). Invented data.
 */
import { render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import type { Stored } from '@/core/db/types';
import { setHideValues } from '@/core/focus/hideValues';
import { setSettings } from '@/core/settings/settings';
import { toEpoch } from '@/core/time/dates';
import { setNow } from '@/core/time/now';
import { LetGoLine, ThinkRow } from '../components/ThinkRow';
import { lastLetGo, thinkGroup } from '../logic';
import source from '../notifications';
import { itemRepo } from '../repo';
import type { BookmarkItem } from '../schema';
import { settings } from '../settings';

const item = (o: Partial<Stored<BookmarkItem>> & { id: string }): Stored<BookmarkItem> => ({
  title: o.id,
  kind: 'buy',
  tags: [],
  done: false,
  started: false,
  createdAt: 1,
  updatedAt: 1,
  deviceId: 'd',
  deletedAt: null,
  _f: {},
  ...o,
});

const TODAY = '2026-11-12';

beforeEach(async () => {
  setNow(() => new Date(`${TODAY}T10:00:00`).getTime());
  for (const name of ['bookmarks_item', '_meta', '_settings']) await db.table(name).clear();
});
afterEach(() => setNow());

describe('thinkGroup', () => {
  it('open things to buy with a Bedenkzeit, the earliest end first; done items and other kinds are not in it', () => {
    const list = thinkGroup([
      item({ id: 'b', thinkUntil: '2026-12-12' }),
      item({ id: 'a', thinkUntil: '2026-11-19' }),
      item({ id: 'done', thinkUntil: '2026-11-13', done: true }),
      item({ id: 'read', kind: 'read', thinkUntil: '2026-11-13' }),
      item({ id: 'none' }),
    ]);
    expect(list.map((i) => i.id)).toEqual(['a', 'b']);
  });
});

describe('lastLetGo', () => {
  it('the newest "Doch nicht" of the last 30 days, at most one', () => {
    const items = [
      item({ id: 'old', done: true, letGoAt: '2026-10-12' }),
      item({ id: 'a', done: true, letGoAt: '2026-11-01' }),
      item({ id: 'b', done: true, letGoAt: '2026-11-10' }),
      item({ id: 'open', letGoAt: '2026-11-11' }),
    ];
    expect(lastLetGo(items, TODAY)?.id).toBe('b');
    expect(lastLetGo([items[0]!], TODAY)).toBeUndefined();
    // Exactly 30 days back still counts.
    expect(lastLetGo([item({ id: 'x', done: true, letGoAt: '2026-10-13' })], TODAY)?.id).toBe('x');
  });
});

describe('line "Zuletzt nicht gekauft"', () => {
  const regen = item({
    id: 'r',
    title: 'Regenjacke',
    priceCents: 8900,
    done: true,
    letGoAt: '2026-11-10',
  });

  it('names one item and its amount; no other digit – no count, no total', async () => {
    await setHideValues(false);
    render(
      <MemoryRouter>
        <LetGoLine item={regen} />
      </MemoryRouter>,
    );
    const line = await screen.findByTestId('think-kept');
    // The values switch reads "hidden" until it has loaded: wait for the amount, then look at the whole line.
    await waitFor(() => expect(line.textContent).toMatch(/89,00/));
    const text = (line.textContent ?? '').replace(/\s/g, ' ');
    expect(text).toContain('Zuletzt nicht gekauft: Regenjacke');
    expect(text.match(/\d+,\d{2}\s€/g)).toEqual(['89,00 €']);
    expect(text.replace('89,00 €', '')).not.toMatch(/\d/);
  });

  it('with hidden values the amount is masked', async () => {
    await setHideValues(true);
    render(
      <MemoryRouter>
        <LetGoLine item={regen} />
      </MemoryRouter>,
    );
    const line = await screen.findByTestId('think-kept');
    expect(line.textContent).toContain('Betrag ausgeblendet');
    expect(line.textContent).not.toMatch(/\d/);
  });
});

describe('Bedenkzeit row', () => {
  it('hidden values mask the price; the meta names the day', async () => {
    await setHideValues(true);
    const { container } = render(
      <MemoryRouter>
        <ThinkRow
          item={item({ id: 'k', title: 'Kopfhörer', priceCents: 6000, thinkUntil: '2026-11-19' })}
          menu={[]}
          onEdit={() => {}}
        />
      </MemoryRouter>,
    );
    await waitFor(() => expect(container.textContent).toContain('Betrag ausgeblendet'));
    expect(container.textContent).not.toMatch(/\d\s?€/);
    expect(container.textContent).toContain('Bedenkzeit bis Do., 19. Nov.');
  });

  it('time over: the row asks "Noch wichtig?" with its answers named by the item', async () => {
    await setHideValues(false);
    render(
      <MemoryRouter>
        <ThinkRow
          item={item({
            id: 'w',
            title: 'Winterstiefel',
            priceCents: 12000,
            thinkUntil: '2026-11-11',
          })}
          menu={[{ id: 'edit', label: 'Bearbeiten', onSelect: () => {} }]}
          onEdit={() => {}}
        />
      </MemoryRouter>,
    );
    const ask = await screen.findByRole('group', { name: 'Noch wichtig?' });
    expect(ask.textContent).toContain('Doch nicht');
    expect(ask.textContent).toContain('Länger überlegen');
    expect(screen.getByText('Bedenkzeit vorbei')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Winterstiefel: weitere Aktionen' })).toBeTruthy();
  });
});

describe('reminder "Bedenkzeit vorbei"', () => {
  const day = (d: string) => toEpoch(d, '00:00');

  it('off by default: nothing', async () => {
    await itemRepo.create(item({ id: 'k', thinkUntil: '2026-11-19' }), { id: 'k' });
    expect(await source({ from: day('2026-11-12'), to: day('2026-12-31') })).toEqual([]);
  });

  it('once per item: a second run after it fired brings nothing', async () => {
    await setSettings('module.bookmarks', { thinkReminder: true }, settings.defaults);
    await itemRepo.create(item({ id: 'k', title: 'Kopfhörer', thinkUntil: '2026-11-19' }), {
      id: 'k',
    });
    const first = await source({ from: day('2026-11-12'), to: day('2026-11-21') });
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({
      title: 'Bedenkzeit vorbei: Kopfhörer',
      soft: true,
      url: '/bookmarks',
    });
    expect(first[0]!.at).toBe(toEpoch('2026-11-20', '09:00'));
    expect(await source({ from: day('2026-11-21'), to: day('2026-12-31') })).toEqual([]);
  });

  it('two ending together come as one summary', async () => {
    await setSettings('module.bookmarks', { thinkReminder: true }, settings.defaults);
    await itemRepo.create(item({ id: 'a', thinkUntil: '2026-11-19' }), { id: 'a' });
    await itemRepo.create(item({ id: 'b', thinkUntil: '2026-11-19' }), { id: 'b' });
    const due = await source({ from: day('2026-11-12'), to: day('2026-11-21') });
    expect(due).toHaveLength(1);
    expect(due[0]!.title).toBe('Bedenkzeit vorbei: 2 Dinge');
  });

  it('with hidden values the lock screen names no item', async () => {
    await setHideValues(true);
    await setSettings('module.bookmarks', { thinkReminder: true }, settings.defaults);
    await itemRepo.create(item({ id: 'k', title: 'Kopfhörer', thinkUntil: '2026-11-19' }), {
      id: 'k',
    });
    const due = await source({ from: day('2026-11-12'), to: day('2026-11-21') });
    expect(due[0]!.title).toBe('Bedenkzeit vorbei: eine Sache auf der Liste');
  });
});
