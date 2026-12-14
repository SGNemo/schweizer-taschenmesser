// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Stored } from '@/core/db/types';
import { bus } from '@/core/events';
import { dateTimeFormat, relativeDays } from '@/core/i18n/format';
import { useUiStore } from '@/stores/ui';
import { tFeeds } from '@/strings.feeds';
import { useHeadlines, type Fetched } from '../headlines';
import type { Feed } from '../schema';
import { FeedView, ageOf } from '../routes/FeedView';

const moduleStates = vi.hoisted(() => vi.fn());
vi.mock('@/core/modules/activation', () => ({ useModuleStates: moduleStates }));

const h = tFeeds.headlines;

describe('ageOf', () => {
  const NOW = new Date(2026, 11, 8, 15, 0).getTime();
  const at = (y: number, m: number, d: number, hh: number, mm = 0) =>
    new Date(y, m, d, hh, mm).getTime();

  it('says just now, minutes and hours of the same day', () => {
    expect(ageOf(NOW - 20_000, NOW)).toBe(h.age.now);
    expect(ageOf(NOW - 12 * 60_000, NOW)).toBe(h.age.minutes(12));
    expect(ageOf(at(2026, 11, 8, 12, 0), NOW)).toBe(h.age.hours(3));
  });

  it('says yesterday and days up to a week in calendar days', () => {
    expect(ageOf(at(2026, 11, 7, 23, 0), NOW)).toBe(relativeDays(-1));
    expect(ageOf(at(2026, 11, 4, 9, 0), NOW)).toBe(relativeDays(-4));
  });

  it('gives the date after a week', () => {
    const old = at(2026, 10, 20, 9, 0);
    expect(ageOf(old, NOW)).toBe(dateTimeFormat({ day: 'numeric', month: 'short' }).format(old));
  });
});

describe('FeedView', () => {
  const feed = {
    id: 'f1',
    title: 'Werkstatt Notizen',
    url: 'https://werkstatt.example.org/feed.xml',
    category: '',
  } as unknown as Stored<Feed>;
  const fetched = (): Fetched => ({
    status: 'ok',
    fetchedAt: Date.now(),
    title: 'Werkstatt Notizen',
    picture: 'blob:test/feed',
    items: [
      {
        guid: 'g1',
        title: 'Neues Regal',
        teaser: 'Ein Regal.',
        url: 'https://blog.example.org/regal',
        publishedAt: Date.now() - 3_600_000,
        picture: 'blob:test/1',
      },
    ],
  });
  const view = () =>
    render(<FeedView feed={feed} onBack={vi.fn()} onRefresh={vi.fn()} onEdit={vi.fn()} />);

  beforeEach(() => {
    moduleStates.mockReturnValue({ bookmarks: true });
    useHeadlines.setState({ byFeed: { f1: fetched() } });
    useUiStore.setState({ pictures: 'normal' } as never);
  });
  afterEach(() => {
    cleanup();
    useHeadlines.setState({ byFeed: {} });
    useUiStore.setState({ pictures: 'normal' } as never);
    vi.restoreAllMocks();
  });

  it('saves an article to the list on the bus and then shows the saved mark', async () => {
    const seen: unknown[] = [];
    const off = bus.on('bookmark.requested', (p) => void seen.push(p));
    view();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: h.save('Neues Regal') }));
    });
    off();
    expect(seen).toEqual([
      { title: 'Neues Regal', url: 'https://blog.example.org/regal', kind: 'read' },
    ]);
    expect(screen.getByRole('img', { name: h.savedMark('Neues Regal') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: h.save('Neues Regal') })).toBeNull();
  });

  it('offers no save button while the bookmarks module is off', () => {
    moduleStates.mockReturnValue({ bookmarks: false });
    view();
    expect(screen.getByText('Neues Regal')).toBeTruthy();
    expect(screen.queryByRole('button', { name: h.save('Neues Regal') })).toBeNull();
  });

  it('renders pictures normally and none under "Bilder: Aufgeräumt"', () => {
    const { container, unmount } = view();
    expect(container.querySelectorAll('img').length).toBeGreaterThan(0);
    unmount();
    useUiStore.setState({ pictures: 'tidy' } as never);
    const tidy = view();
    expect(tidy.container.querySelectorAll('img')).toHaveLength(0);
  });
});
