import { Link } from 'react-router';
import { tChat } from '@/strings.chat';
import { Icon } from '@/ui';
import styles from '../chat.module.css';
import type { LookupItem } from '../lookupView';

/** The pieces of looked-up data: a small heading per lookup and its text, a failure only as its translated line. */
export function LookupItems({ items }: { items: readonly LookupItem[] }) {
  return (
    <ul className={styles.lookupList}>
      {items.map((item, i) => (
        <li key={i} className={styles.lookupItem} data-hidden={item.hidden ? 'true' : undefined}>
          <p className={styles.lookupHeading}>{item.heading}</p>
          {item.failedLine ? (
            <p className={styles.usage}>{item.failedLine}</p>
          ) : item.link ? (
            <Link to={item.link} className={styles.lookupLink}>
              {tChat.access.open(item.link)}
            </Link>
          ) : (
            <pre className={styles.contextBox}>{item.text}</pre>
          )}
          {item.more ? <p className={styles.usage}>{tChat.access.moreRows(item.more)}</p> : null}
          {item.hidden ? <p className={styles.usage}>{tChat.access.hidden}</p> : null}
        </li>
      ))}
    </ul>
  );
}

/**
 * „Nachgeschlagen: …“: what was looked up for an answer (or a local question took along), folded by default. The
 * status lines say where it went; a module hidden since then reads greyed with a line.
 */
export function LookupCard({
  summary,
  items,
  status,
}: {
  summary: string;
  items: readonly LookupItem[];
  status: readonly string[];
}) {
  return (
    <div className={styles.lookupCard} data-testid="chat-lookup-card">
      <details className={styles.lookupFold}>
        <summary>
          <Icon name="search" size={14} />
          <span>{summary}</span>
          <span className={styles.chevron} aria-hidden="true">
            <Icon name="chevronDown" size={14} />
          </span>
        </summary>
        <LookupItems items={items} />
      </details>
      {status.map((line) => (
        <p key={line} className={styles.usage}>
          {line}
        </p>
      ))}
    </div>
  );
}
