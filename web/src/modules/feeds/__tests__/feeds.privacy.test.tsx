// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type * as PublicFetch from '@/core/net/fetchPublic';
import { tFeeds } from '@/strings.feeds';
import { forgetHeadlines, useHeadlines } from '../headlines';
import { feedRepo } from '../repo';
import MainPage from '../routes/MainPage';

const fetchPublic = vi.hoisted(() => vi.fn());
vi.mock('@/core/net/fetchPublic', async (orig) => ({
  ...(await orig<typeof PublicFetch>()),
  fetchPublic,
}));

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>Werkstatt-Blog</title>
<item><title>Neues Regal</title><link>https://blog.example.org/regal</link><pubDate>Sun, 01 Nov 2026 10:00:00 GMT</pubDate></item>
</channel></rss>`;

const view = (url = '/feeds') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <MainPage />
    </MemoryRouter>,
  );

describe('feeds: headlines only on a click', () => {
  let a: string;
  let b: string;
  beforeEach(async () => {
    await db.table('feeds_feed').clear();
    fetchPublic.mockReset();
    fetchPublic.mockImplementation(async () => new Response(RSS));
    useHeadlines.setState({ byFeed: {} });
    a = (
      await feedRepo.create({
        title: 'Werkstatt A',
        url: 'https://a.example.org/rss',
        category: '',
      })
    ).id;
    b = (
      await feedRepo.create({
        title: 'Werkstatt B',
        url: 'https://b.example.org/rss',
        category: '',
      })
    ).id;
  });
  afterEach(() => {
    cleanup();
    forgetHeadlines(a);
    forgetHeadlines(b);
  });

  it('rendering the page fetches nothing and loads no outside picture', async () => {
    const { container } = view();
    await screen.findByRole('button', { name: tFeeds.headlines.open('Werkstatt A') });
    expect(fetchPublic).not.toHaveBeenCalled();
    for (const img of Array.from(container.querySelectorAll('img')))
      expect(img.getAttribute('src') ?? '').toMatch(/^blob:/);
  });

  it('a deep link or reload with ?feed= fetches nothing either', async () => {
    view(`/feeds?feed=${a}`);
    expect(await screen.findByTestId('feeds-open')).toBeInTheDocument();
    expect(fetchPublic).not.toHaveBeenCalled();
  });

  it('a click on the tile fetches exactly that feed and opens it', async () => {
    const user = userEvent.setup();
    view();
    await user.click(
      await screen.findByRole('button', { name: tFeeds.headlines.open('Werkstatt B') }),
    );
    expect(await screen.findByTestId('feeds-open')).toBeInTheDocument();
    await waitFor(() => expect(fetchPublic).toHaveBeenCalledTimes(1));
    expect(fetchPublic).toHaveBeenCalledWith(
      'https://b.example.org/rss',
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
      undefined,
      'feed',
    );
  });
});
