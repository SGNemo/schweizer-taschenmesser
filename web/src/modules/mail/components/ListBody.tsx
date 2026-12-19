import type { ReactNode } from 'react';
import { t } from '@/strings';
import { Button, Skeleton } from '@/ui';
import type { MailboxState } from '../useMailbox';
import { MailError } from './MailError';
import { ThreadList, type ListSection, type ThreadListProps } from './ThreadList';
import type { HitLine } from '../searchIndex';
import styles from './mail.module.css';

/** The list itself: the mailbox's error or cache line, then the search parts, the day groups or the empty state. */
export function ListBody({
  box,
  searching,
  rows,
  sections,
  terms,
  hitLines,
  empty,
}: {
  box: MailboxState;
  searching: boolean;
  rows: ThreadListProps;
  /** A running search: its parts (see `searchSections`). */
  sections?: ListSection[];
  terms?: readonly string[];
  hitLines: ReadonlyMap<string, HitLine>;
  /** Shown when the list has no rows and nothing is loading or failed. */
  empty: ReactNode;
}) {
  const shown = rows.threads;
  return (
    <>
      {/* While searching, an unreachable mailbox is a quiet line in its part: the hits on this device still stand. */}
      {box.error && !(searching && box.error === 'network') ? <MailError code={box.error} /> : null}
      {box.fromCache ? <p className={styles.hint}>{t.mail.page.cached}</p> : null}

      {searching ? (
        <ThreadList {...rows} sections={sections} terms={terms} hitLines={hitLines} />
      ) : shown.length === 0 && box.loading ? (
        <Skeleton height="10rem" />
      ) : shown.length === 0 && !box.error ? (
        empty
      ) : (
        <ThreadList {...rows} />
      )}
      {box.hasMore ? (
        <div className={styles.row}>
          <Button onClick={box.loadMore} disabled={box.loading}>
            {t.mail.page.more}
          </Button>
        </div>
      ) : null}
    </>
  );
}
