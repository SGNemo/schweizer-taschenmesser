// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MODULE_HUES } from '@/core/modules/types';
import type { Stored } from '@/core/db/types';
import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import { tFeeds } from '@/strings.feeds';
import type { Feed } from '../schema';
import { FeedTile, feedKind, groupHue } from '../routes/FeedTile';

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

describe('groupHue', () => {
  it('maps the empty or blank group to slate', () => {
    expect(groupHue('')).toBe('slate');
    expect(groupHue('  ')).toBe('slate');
  });

  it('gives the same name the same hue, also with surrounding spaces', () => {
    expect(groupHue('Podcasts')).toBe(groupHue('Podcasts'));
    expect(groupHue('  Podcasts ')).toBe(groupHue('Podcasts'));
  });

  it('never gives a named group slate and always a known hue', () => {
    for (let i = 0; i < 20; i++) {
      const hue = groupHue(`Gruppe ${i}`);
      expect(hue).not.toBe('slate');
      expect(MODULE_HUES).toContain(hue);
    }
  });
});

describe('FeedTile', () => {
  afterEach(() => {
    cleanup();
    useUiStore.setState({ pictures: 'normal' } as never);
  });

  const view = (feed = feedOf({}), onEdit = vi.fn(), onRemove = vi.fn(), onOpen = vi.fn()) => {
    render(
      <ul>
        <FeedTile feed={feed} hue="teal" onOpen={onOpen} onEdit={onEdit} onRemove={onRemove} />
      </ul>,
    );
    return { feed, onEdit, onRemove, onOpen };
  };

  const openSite = () => {
    const openUrl = vi.spyOn(getPlatform().app, 'openUrl').mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole('button', { name: tFeeds.rowMenu('Hörbar Podcast') }));
    fireEvent.click(screen.getByRole('menuitem', { name: tFeeds.headlines.website }));
    return openUrl;
  };

  it('opens the feed on a click and shows the kind word and hue', () => {
    const { feed, onOpen } = view(
      feedOf({ title: 'Hörbar Podcast', siteUrl: 'https://hoerbar.example.org/' } as Partial<Feed>),
    );
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: tFeeds.headlines.open('Hörbar Podcast') }));
    expect(onOpen).toHaveBeenCalledWith(feed);
    expect(within(screen.getByTestId('feeds-tile')).getByText(tFeeds.kinds.podcast)).toBeTruthy();
    expect(screen.getByTestId('feeds-tile')).toHaveAttribute('data-hue', 'teal');
  });

  it('opens the site from the row menu', () => {
    view(
      feedOf({ title: 'Hörbar Podcast', siteUrl: 'https://hoerbar.example.org/' } as Partial<Feed>),
    );
    expect(openSite()).toHaveBeenCalledWith('https://hoerbar.example.org/');
  });

  it('sets no data-hue without a hue', () => {
    render(
      <ul>
        <FeedTile feed={feedOf({})} onOpen={vi.fn()} onEdit={vi.fn()} onRemove={vi.fn()} />
      </ul>,
    );
    expect(screen.getByTestId('feeds-tile')).not.toHaveAttribute('data-hue');
  });

  it('falls back to the feed address host without a site address', () => {
    view(feedOf({ title: 'Hörbar Podcast' }));
    expect(openSite()).toHaveBeenCalledWith('https://werkstatt.example.org/');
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
        <FeedTile
          feed={feedOf({})}
          hue="teal"
          onOpen={vi.fn()}
          onEdit={vi.fn()}
          onRemove={vi.fn()}
        />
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
