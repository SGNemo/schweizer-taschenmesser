import { useEffect, useRef, useState } from 'react';
import type { ModuleHue } from '@/core/modules/types';
import { useModuleStates } from '@/core/modules/activation';
import { whenServicesSettled } from '@/core/modules/servicesReady';
import { bus } from '@/core/events/bus';
import { dateTimeFormat, relativeDays } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import { now } from '@/core/time/now';
import type { Stored } from '@/core/db/types';
import { useUiStore } from '@/stores/ui';
import { Button, HelpHint, Icon, IconButton, Skeleton, initialsOf } from '@/ui';
import { hostOf } from '../logic';
import type { Feed } from '../schema';
import { lastFetch, useHeadlines, type Fetched, type Headline } from '../headlines';
import { feedKind, KIND_ICONS, siteOf, type FeedKind } from './FeedTile';
import styles from './FeedView.module.css';
import { tFeeds } from '@/strings.feeds';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Local midnight of the day `ms` lies in (days are counted in calendar days, not 24 h steps). */
const dayStart = (ms: number) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

/**
 * How old an article is, in words: „gerade eben“, „vor 12 Min.“, „vor 3 Std.“, then „gestern“ / „vor 4 Tagen“ and
 * after a week its date.
 */
export function ageOf(at: number, nowMs: number): string {
  const s = tFeeds.headlines.age;
  const diff = Math.max(0, nowMs - at);
  if (diff < MINUTE) return s.now;
  if (diff < HOUR) return s.minutes(Math.floor(diff / MINUTE));
  const days = Math.round((dayStart(nowMs) - dayStart(at)) / (24 * HOUR));
  if (days === 0) return s.hours(Math.floor(diff / HOUR));
  if (days <= 6) return relativeDays(-days);
  return dateTimeFormat({ day: 'numeric', month: 'short' }).format(at);
}

/** The kind of the open feed: what the enclosures of the fetch say wins over the guess from address and name. */
function kindOf(feed: Stored<Feed>, fetched: Fetched | undefined): FeedKind {
  if (fetched?.media === 'audio') return 'podcast';
  if (fetched?.media === 'video') return 'video';
  return feedKind(feed);
}

/** An article's source: the host it lives on (an aggregator links to many), else the feed's name. */
const sourceOf = (item: Headline, feedName: string) => (item.url ? hostOf(item.url) : feedName);

function ArticleCard({
  item,
  lead,
  tidy,
  feedName,
  nowMs,
  saved,
  onSave,
}: {
  item: Headline;
  lead: boolean;
  tidy: boolean;
  feedName: string;
  nowMs: number;
  saved: boolean;
  /** Missing while the Merkliste is switched off: the card then offers nothing it cannot do. */
  onSave?: (item: Headline) => void;
}) {
  const h = tFeeds.headlines;
  const picture = tidy ? undefined : item.picture;
  const media = item.media;
  return (
    <article
      className={styles.card}
      data-lead={lead ? '' : undefined}
      data-picture={picture ? '' : undefined}
      data-testid="feeds-article"
    >
      {picture ? (
        <div className={styles.picture}>
          {/* The article's own picture: it shows what the story is about; the title beside it says it in words. */}
          <img src={picture} alt="" loading="lazy" decoding="async" />
          {media ? (
            <span className={styles.mediaMark} aria-hidden="true">
              <Icon name={media === 'audio' ? 'mic' : 'play'} size={20} />
            </span>
          ) : null}
        </div>
      ) : null}
      <div className={styles.cardBody}>
        <h3 className={styles.cardTitle}>
          {item.url ? (
            <a
              className={styles.cardLink}
              href={item.url}
              target="_blank"
              rel="noreferrer noopener"
            >
              {item.title}
            </a>
          ) : (
            item.title
          )}
        </h3>
        {item.teaser && (lead || (!picture && !tidy)) ? (
          <p className={styles.teaser}>{item.teaser}</p>
        ) : null}
        <p className={styles.cardMeta}>
          {media ? (
            <span className={styles.chip}>
              <Icon name={media === 'audio' ? 'mic' : 'play'} size={14} />
              {h.media[media]}
            </span>
          ) : null}
          <span className={styles.source}>{sourceOf(item, feedName)}</span>
          <time dateTime={new Date(item.publishedAt).toISOString()}>
            {ageOf(item.publishedAt, nowMs)}
          </time>
        </p>
      </div>
      {onSave && item.url ? (
        <span className={styles.save}>
          {saved ? (
            <span className={styles.savedMark} role="img" aria-label={h.savedMark(item.title)}>
              <Icon name="check" size={18} />
            </span>
          ) : (
            <IconButton label={h.save(item.title)} onClick={() => onSave(item)}>
              <Icon name="bookmark" size={18} />
            </IconButton>
          )}
        </span>
      ) : null}
    </article>
  );
}

/**
 * An open feed (CONCEPT ui-ideas-2026-12 §2 Feeds, decision 2026-12-07): a stage in the group's colour with the
 * feed's picture or letters, its name in the serif, kind, host and the age of the last fetch, „Aktualisieren“ and
 * the website; below it the articles of the last fetch as cards – the newest as the lead with its teaser, the rest
 * in a grid (rows with a thumbnail on the phone), each with picture, source and age and „In die Merkliste“. The
 * fetch itself is started by the click that opened the feed or by „Aktualisieren“ (`onRefresh`), never here.
 */
export function FeedView({
  feed,
  hue,
  onBack,
  onRefresh,
  onEdit,
}: {
  feed: Stored<Feed>;
  hue?: ModuleHue;
  onBack: () => void;
  onRefresh: () => void;
  onEdit: () => void;
}) {
  const h = tFeeds.headlines;
  const state = useHeadlines((s) => s.byFeed[feed.id]);
  const fetched = lastFetch(state);
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const toast = useUiStore((s) => s.toast);
  const bookmarks = useModuleStates()?.bookmarks === true;
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set());
  const loading = state?.status === 'loading';
  const kind = kindOf(feed, fetched);
  const host = hostOf(feed.url);
  const picture = tidy ? undefined : fetched?.picture;
  const nowMs = now();

  // The heading takes the focus when the feed opens, so keyboard and screen reader users land in it.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [feed.id]);

  async function save(item: Headline) {
    if (!item.url) return;
    // The Merkliste listens once its service runs; the bus keeps no event for later (as in finance's CheckSheet).
    await whenServicesSettled();
    await bus.emit('bookmark.requested', { title: item.title, url: item.url, kind: 'read' });
    setSaved((s) => new Set(s).add(item.guid));
    toast(h.saved);
  }

  const notice =
    state?.status === 'error'
      ? state.reason === 'no-proxy'
        ? h.noProxy
        : state.reason === 'not-feed'
          ? h.notFeed
          : state.reason === 'offline'
            ? h.offline
            : h.network
      : !state
        ? h.notFetched
        : undefined;

  return (
    <section className={styles.view} aria-labelledby="feeds-open-title" data-testid="feeds-open">
      <div className={styles.stage} data-hue={hue} data-kind={kind}>
        <Button variant="ghost" size="sm" className={styles.back} onClick={onBack}>
          <Icon name="chevronLeft" size={16} />
          {h.back}
        </Button>
        <div className={styles.stageMain}>
          <div className={styles.plate} data-picture={picture ? '' : undefined} aria-hidden="true">
            {picture ? (
              <img src={picture} alt="" loading="lazy" decoding="async" />
            ) : (
              initialsOf(feed.title)
            )}
          </div>
          <div className={styles.stageText}>
            <h2 id="feeds-open-title" className={styles.title} tabIndex={-1} ref={heading}>
              {feed.title}
            </h2>
            <p className={styles.stageMeta}>
              <span className={styles.chip} data-testid="feeds-open-kind">
                <Icon name={KIND_ICONS[kind]} size={14} />
                {tFeeds.kinds[kind]}
              </span>
              {host !== feed.title ? <span>{host}</span> : null}
              {/* The age of the fetch and the one privacy sentence (P8) stay together on one line. */}
              <span className={styles.chip}>
                {fetched ? h.fetched(ageOf(fetched.fetchedAt, nowMs)) : null}
                <HelpHint text={h.privacy} />
              </span>
            </p>
          </div>
        </div>
        <div className={styles.stageActions}>
          <Button
            onClick={onRefresh}
            disabled={loading}
            aria-busy={loading || undefined}
            data-testid="feeds-refresh"
          >
            <Icon name="sync" size={16} />
            {loading ? h.refreshing : h.refresh}
          </Button>
          <Button variant="ghost" onClick={() => void getPlatform().app.openUrl(siteOf(feed))}>
            <Icon name="external" size={16} />
            {h.website}
          </Button>
        </div>
      </div>

      {loading ? (
        <p role="status" className="sr-only">
          {tFeeds.preview.checking(host)}
        </p>
      ) : null}
      {notice ? (
        <div className={styles.notice} role="status" data-testid="feeds-open-notice">
          <p>{notice}</p>
          {state?.status === 'error' && state.reason === 'not-feed' ? (
            <Button size="sm" onClick={onEdit}>
              {tFeeds.edit}
            </Button>
          ) : null}
        </div>
      ) : null}

      {fetched ? (
        fetched.items.length === 0 ? (
          <p className={styles.notice}>{h.noItems}</p>
        ) : (
          <ol className={styles.cards} aria-label={h.label} data-tidy={tidy ? '' : undefined}>
            {fetched.items.map((item, i) => (
              <li key={item.guid} className={i === 0 ? styles.leadItem : styles.item}>
                <ArticleCard
                  item={item}
                  lead={i === 0}
                  tidy={tidy}
                  feedName={feed.title}
                  nowMs={nowMs}
                  saved={saved.has(item.guid)}
                  onSave={bookmarks ? (i) => void save(i) : undefined}
                />
              </li>
            ))}
          </ol>
        )
      ) : loading ? (
        <div className={styles.cards} aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={i === 0 ? styles.leadItem : undefined}>
              <Skeleton height={i === 0 ? '14rem' : '9rem'} radius="var(--radius-md)" />
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
