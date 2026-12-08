import { Fragment, useState } from 'react';
import { MODULE_HUES, type ModuleHue } from '@/core/modules/types';
import { safeHttpUrl } from '@/core/io/feed';
import { useUiStore } from '@/stores/ui';
import { Icon, LeadPlate, RowMenu, initialsOf, type IconName, type RowMenuItem } from '@/ui';
import type { Stored } from '@/core/db/types';
import { hostOf } from '../logic';
import type { Feed } from '../schema';
import styles from './FeedTile.module.css';
import { tFeeds } from '@/strings.feeds';

/** What a feed brings: written articles, episodes to listen to or videos (package F1). */
export type FeedKind = 'articles' | 'podcast' | 'video';

export const KIND_ICONS: Readonly<Record<FeedKind, IconName>> = {
  articles: 'newspaper',
  podcast: 'mic',
  video: 'play',
};

/** Hosts that only serve podcasts (the feed address names no "podcast" itself); matched with their subdomains. */
const PODCAST_HOSTS = [
  'anchor.fm',
  'podcasters.spotify.com',
  'megaphone.fm',
  'simplecast.com',
  'art19.com',
  'libsyn.com',
  'podigee.io',
  'letscast.fm',
  'audioboom.com',
  'podbean.com',
  'buzzsprout.com',
  'spreaker.com',
  'acast.com',
  'omnycontent.com',
  'transistor.fm',
  'captivate.fm',
  'podcastfeeds.nbcnews.com',
];
const VIDEO_HOSTS = ['youtube.com', 'youtu.be', 'vimeo.com'];

const onHost = (host: string, list: readonly string[]) =>
  list.some((h) => host === h || host.endsWith(`.${h}`));

/**
 * The kind of a feed, read from what is stored (address, name, group) – nothing is fetched: a video platform's
 * address or a group called "Videos" is a video feed, a podcast host or the word "Podcast" in the address, name or
 * group is a podcast, everything else brings articles.
 */
export function feedKind(feed: Pick<Feed, 'url' | 'title' | 'category'>): FeedKind {
  const host = hostOf(feed.url).toLowerCase();
  const words = `${feed.url} ${feed.title} ${feed.category}`;
  if (onHost(host, VIDEO_HOSTS) || /\bvideos?\b/i.test(feed.category)) return 'video';
  if (onHost(host, PODCAST_HOSTS) || /podcast/i.test(words)) return 'podcast';
  return 'articles';
}

/** The hues a group may take: every module hue but grey, which marks the feeds without a group. */
const GROUP_HUES = MODULE_HUES.filter((h) => h !== 'slate');

function hashOf(text: string): number {
  let h = 2166136261;
  for (const ch of text.toLowerCase()) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * The hue of a group, from its name alone: the same name has the same colour on every device and whatever other
 * groups exist; two groups may share one (the heading above the tiles names the group). Feeds without a group are
 * grey (`slate`).
 */
export function groupHue(name: string): ModuleHue {
  const key = name.trim();
  return key ? GROUP_HUES[hashOf(key) % GROUP_HUES.length]! : 'slate';
}

/**
 * A subscribed feed as a tile (CONCEPT ui-ideas-2026-12 §2 Feeds, P3/P4): a masthead in the colour of its group
 * with the feed's letters in the module's serif and the icon of its kind, below it the name (the tile is the link
 * to the site) and two facts, the kind as a word and the host. The colour repeats the group heading above the
 * tiles and the kind icon stands next to its word, so neither says something only by colour or picture. Under
 * "Bilder: Aufgeräumt" the masthead gives way to the letter plate beside the name.
 */
export function FeedTile({
  feed,
  hue,
  onEdit,
  onRemove,
}: {
  feed: Stored<Feed>;
  /** The group's hue; without it the tile takes the module's hue from the page. */
  hue?: ModuleHue;
  onEdit: (feed: Stored<Feed>) => void;
  onRemove: (feed: Stored<Feed>) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const kind = feedKind(feed);
  const host = hostOf(feed.url);
  const menu: RowMenuItem[] = [
    { id: 'edit', label: tFeeds.edit, onSelect: () => onEdit(feed) },
    { id: 'delete', label: tFeeds.remove, danger: true, onSelect: () => onRemove(feed) },
  ];
  return (
    <li
      className={styles.tile}
      data-hue={hue}
      data-kind={kind}
      data-tidy={tidy ? '' : undefined}
      data-testid="feeds-tile"
    >
      {tidy ? null : (
        <div className={styles.mast} aria-hidden="true">
          <span className={styles.letters}>{initialsOf(feed.title)}</span>
          <span className={styles.kindMark}>
            <Icon name={KIND_ICONS[kind]} size={24} />
          </span>
        </div>
      )}
      {/* "⋯" sits in the masthead's corner (in the body's under "Aufgeräumt"), so the name keeps the tile's width. */}
      <span className={styles.menu}>
        <RowMenu
          label={tFeeds.rowMenu(feed.title)}
          open={menuOpen}
          onOpenChange={setMenuOpen}
          items={menu}
        />
      </span>
      <div className={styles.body}>
        {tidy ? <LeadPlate name={feed.title} hue={hue} /> : null}
        <div className={styles.text}>
          <a
            className={styles.link}
            href={safeHttpUrl(feed.siteUrl, feed.url) ?? feed.url}
            target="_blank"
            rel="noreferrer noopener"
          >
            <span className={styles.name} title={feed.title}>
              {feed.title}
            </span>
          </a>
          <p className={styles.meta}>
            <span className={styles.kind}>
              <Icon name={KIND_ICONS[kind]} size={14} />
              {tFeeds.kinds[kind]}
            </span>
            {host !== feed.title ? (
              <span className={styles.host}>
                {/* A narrow tile breaks a long host after a dot, never inside a word. */}
                {host.split('.').map((part, i) => (
                  <Fragment key={i}>
                    {i > 0 ? (
                      <>
                        .<wbr />
                      </>
                    ) : null}
                    {part}
                  </Fragment>
                ))}
              </span>
            ) : null}
          </p>
        </div>
      </div>
    </li>
  );
}
