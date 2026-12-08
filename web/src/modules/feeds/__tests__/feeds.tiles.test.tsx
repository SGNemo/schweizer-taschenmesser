// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODULE_HUES } from '@/core/modules/types';
import type { Stored } from '@/core/db/types';
import { useUiStore } from '@/stores/ui';
import { tFeeds } from '@/strings.feeds';
import type { Feed } from '../schema';
import { FeedTile, feedKind, groupHues } from '../routes/FeedTile';

const compare = new Intl.Collator('de').compare;

const feedOf = (over: Partial<Feed>): Stored<Feed> =>
  ({
    id: 'f1',
    title: 'Werkstatt Notizen',
    url: 'https://werkstatt.example.org/feed.xml',
    category: '',
    ...over,
  }) as unknown as Stored<Feed>;

describe('feedKind', () => {
  const kind = (url: string, title = 'Neutral', category = '') =>
    feedKind({ url, title, category });

  it('reads video feeds from the platform or the group', () => {
    expect(kind('https://www.youtube.com/feeds/videos.xml?channel_id=x')).toBe('video');
    expect(kind('https://blog.example.org/feed', 'Neutral', 'Videos')).toBe('video');
  });

  it('reads podcast feeds from the host or the word', () => {
    expect(kind('https://anchor.fm/s/x/podcast/rss')).toBe('podcast');
    expect(kind('https://foo.libsyn.com/rss')).toBe('podcast');
    expect(kind('https://blog.example.org/podcast.xml')).toBe('podcast');
    expect(kind('https://blog.example.org/feed', 'Mein PODCAST')).toBe('podcast');
    expect(kind('https://blog.example.org/feed', 'Neutral', 'Podcasts')).toBe('podcast');
  });

  it('does not match look-alike hosts and defaults to articles', () => {
    expect(kind('https://evil-anchor.fm/rss')).toBe('articles');
    expect(kind('https://blog.example.org/feed.xml', 'Ein Blog', 'Blogs')).toBe('articles');
  });
});

describe('groupHues', () => {
  it('maps the empty group to slate', () => {
    expect(groupHues([''], compare).get('')).toBe('slate');
  });

  it('is independent of the input order and stable across calls', () => {
    const names = ['Nachrichten', 'Blogs', 'Technik', 'Podcasts'];
    const a = groupHues(names, compare);
    const b = groupHues([...names].reverse(), compare);
    expect([...a.entries()].sort()).toEqual([...b.entries()].sort());
    expect([...groupHues(names, compare).entries()]).toEqual([...a.entries()]);
  });

  it('gives ten distinct names ten distinct hues, none grey', () => {
    const names = Array.from({ length: 10 }, (_, i) => `Gruppe ${i}`);
    const hues = groupHues(names, compare);
    const values = [...hues.values()];
    expect(new Set(values).size).toBe(10);
    expect(values).not.toContain('slate');
    for (const v of values) expect(MODULE_HUES).toContain(v);
  });
});

describe('FeedTile', () => {
  afterEach(() => {
    cleanup();
    useUiStore.setState({ pictures: 'normal' } as never);
  });

  const view = (feed = feedOf({}), onEdit = vi.fn(), onRemove = vi.fn()) => {
    render(
      <ul>
        <FeedTile feed={feed} hue="teal" onEdit={onEdit} onRemove={onRemove} />
      </ul>,
    );
    return { feed, onEdit, onRemove };
  };

  it('links to the site (or the feed address) and shows the kind word and hue', () => {
    view(
      feedOf({
        title: 'Hörbar Podcast',
        siteUrl: 'https://hoerbar.example.org/',
      } as Partial<Feed>),
    );
    const link = screen.getByRole('link', { name: 'Hörbar Podcast' });
    expect(link).toHaveAttribute('href', 'https://hoerbar.example.org/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(within(screen.getByTestId('feeds-tile')).getByText(tFeeds.kinds.podcast)).toBeTruthy();
    expect(screen.getByTestId('feeds-tile')).toHaveAttribute('data-hue', 'teal');
  });

  it('falls back to the feed address without a site address', () => {
    view();
    expect(screen.getByRole('link', { name: 'Werkstatt Notizen' })).toHaveAttribute(
      'href',
      'https://werkstatt.example.org/feed.xml',
    );
  });

  it('opens the row menu and calls edit and remove with the feed', () => {
    const { feed, onEdit, onRemove } = view();
    const open = () =>
      fireEvent.click(screen.getByRole('button', { name: tFeeds.rowMenu(feed.title) }));
    open();
    fireEvent.click(screen.getByRole('menuitem', { name: tFeeds.edit }));
    expect(onEdit).toHaveBeenCalledWith(feed);
    open();
    fireEvent.click(screen.getByRole('menuitem', { name: tFeeds.remove }));
    expect(onRemove).toHaveBeenCalledWith(feed);
  });

  it('shows the masthead normally and a letter plate under "Bilder: Aufgeräumt"', () => {
    const { container, unmount } = render(
      <ul>
        <FeedTile feed={feedOf({})} hue="teal" onEdit={vi.fn()} onRemove={vi.fn()} />
      </ul>,
    );
    expect(screen.getByTestId('feeds-tile')).not.toHaveAttribute('data-tidy');
    expect(container.querySelector('[data-face]')).toBeNull();
    unmount();

    useUiStore.setState({ pictures: 'tidy' } as never);
    view();
    const tile = screen.getByTestId('feeds-tile');
    expect(tile).toHaveAttribute('data-tidy');
    expect(tile.querySelectorAll('[data-face]')).toHaveLength(1);
    expect(tile.querySelector('[data-face]')).toHaveAttribute('data-face', 'initials');
    expect(screen.getAllByText('WN')).toHaveLength(1);
  });
});
