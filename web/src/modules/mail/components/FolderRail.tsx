import type { MailLabel } from '@/core/mail/types';
import { t } from '@/strings';
import { tMail } from '@/strings.mail';
import { Icon, IconButton, type IconName } from '@/ui';
import { labelName } from '../useMailAccounts';
import styles from './mail.module.css';

/** The folder rail's icons (E1): the system folders by their meaning, every own label a folder. */
const LABEL_ICONS: Record<string, IconName> = {
  INBOX: 'mail',
  STARRED: 'star',
  IMPORTANT: 'bookmark',
  SENT: 'arrowRight',
  DRAFT: 'edit',
  TRASH: 'trash',
  SPAM: 'alert',
};
const labelIcon = (l: MailLabel): IconName => LABEL_ICONS[l.id] ?? 'folder';

/** The wide page's folder rail: the queue, every folder and the saved searches. */
export function FolderRail({
  showQueue,
  inQueue,
  waitingCount,
  labels,
  labelId,
  query,
  unreadOf,
  saved,
  savedQuery,
  onQueue,
  onLabel,
  onSaved,
  onForget,
}: {
  showQueue: boolean;
  inQueue: boolean;
  waitingCount: number;
  labels: MailLabel[];
  labelId: string;
  query: string;
  unreadOf: (l: MailLabel) => number | undefined;
  saved: string[];
  savedQuery: string | undefined;
  onQueue: () => void;
  onLabel: (id: string) => void;
  onSaved: (q: string) => void;
  onForget: (q: string) => void;
}) {
  return (
    <nav className={styles.labelCol} aria-label={t.mail.page.labelsNav}>
      {showQueue ? (
        <button
          type="button"
          className={styles.labelBtn}
          aria-current={inQueue ? 'true' : undefined}
          onClick={onQueue}
          data-testid="mail-queue"
        >
          <Icon name="hourglass" size={18} />
          <span className={styles.labelName}>{tMail.queue.title}</span>
          {/* A calm count, like a folder's: no colour, no badge that grows louder. */}
          {waitingCount ? <span className={styles.labelCount}>{waitingCount}</span> : null}
        </button>
      ) : null}
      {labels.map((l) => (
        <button
          key={l.id}
          type="button"
          className={styles.labelBtn}
          aria-current={l.id === labelId && !query && !inQueue ? 'true' : undefined}
          onClick={() => onLabel(l.id)}
        >
          <Icon name={labelIcon(l)} size={18} />
          <span className={styles.labelName}>{labelName(l)}</span>
          {unreadOf(l) ? <span className={styles.labelCount}>{unreadOf(l)}</span> : null}
        </button>
      ))}
      {saved.length > 0 ? (
        <>
          <p className={styles.savedHead}>{tMail.find.saved}</p>
          {saved.map((q) => (
            <div key={q} className={styles.savedRow}>
              <button
                type="button"
                className={styles.labelBtn}
                aria-current={q === savedQuery ? 'true' : undefined}
                onClick={() => onSaved(q)}
              >
                <Icon name="search" size={18} />
                <span className={styles.savedText}>{q}</span>
              </button>
              <IconButton label={tMail.find.forget(q)} onClick={() => onForget(q)}>
                <Icon name="close" size={16} />
              </IconButton>
            </div>
          ))}
        </>
      ) : null}
    </nav>
  );
}
