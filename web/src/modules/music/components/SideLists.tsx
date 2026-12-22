import { useEffect, useState } from 'react';
import { SectionTitle } from '@/ui';
import type { PlayerQueue } from '@/core/connectors/types';
import { tMusicPage } from '@/strings.musicPage';
import { clock } from '../nowPlayingTime';
import { COVER_PX } from '../useCover';
import { Cover } from './Cover';
import type { PlayerApi } from './types';
import styles from '../routes/music.module.css';
import sx from './Spotify.module.css';

const QUEUE_SHOWN = 5;

/** The aside: the next songs of the queue (the lists themselves are the chips above the main area). */
export function SideLists({ api }: { api: PlayerApi }) {
  const tm = tMusicPage.use();
  const { source, ctx } = api.np;
  const [queue, setQueue] = useState<PlayerQueue | 'error' | undefined>();
  useEffect(() => {
    if (!source.queue) return;
    let alive = true;
    source
      .queue(ctx)
      .then((q) => alive && setQueue(q))
      .catch(() => alive && setQueue('error'));
    return () => {
      alive = false;
    };
  }, [source, ctx, api.version, api.playingId]);

  const next = queue && queue !== 'error' ? queue.next.slice(0, QUEUE_SHOWN) : [];
  return (
    <>
      {next.length > 0 ? (
        <section className={styles.asideCard} aria-labelledby="music-queue">
          {/* The queue has no tab of its own (five views under the stage): "Alle anzeigen" opens it whole. */}
          <div className={styles.sectionHead}>
            <SectionTitle id="music-queue" className={styles.sectionTitle}>
              {tm.queueTitle}
            </SectionTitle>
            <button
              type="button"
              className={`${sx.linkButton} ${styles.sectionLink}`}
              aria-label={tm.queueAll}
              onClick={() => api.open({ type: 'queue' })}
            >
              {tm.queueMore}
            </button>
          </div>
          <ol className={styles.queue} data-testid="music-queue">
            {next.map((item, i) => (
              <li key={`${item.id}-${i}`}>
                <Cover
                  ctx={ctx}
                  item={item}
                  px={COVER_PX.row}
                  alt={item.album ?? ''}
                  className={styles.rowCover}
                  icon={16}
                />
                <span className={styles.queueName}>
                  {item.name}
                  {item.subtitle ? <span className={styles.queueSub}>{item.subtitle}</span> : null}
                </span>
                {item.durationMs ? (
                  <span className={styles.time}>{clock(item.durationMs)}</span>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </>
  );
}
