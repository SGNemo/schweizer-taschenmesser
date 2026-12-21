import { useEffect, useId, useRef } from 'react';
import { tChat } from '@/strings.chat';
import { Button } from '@/ui';
import styles from '../chat.module.css';
import { lookupItem } from '../lookupView';
import type { PendingRound } from '../schema';
import { LookupItems } from './LookupCard';

/**
 * A round of lookups before it goes to the provider: an inline card under the question (not a modal), every result in
 * full, „Senden“ / „Nicht senden“. Nothing is sent before „Senden“. It survives a reload (the round is stored on the
 * question); then a new message counts as „Nicht senden“ (`stale`).
 */
export function LookupPreview({
  pending,
  providerName,
  nameOf,
  stale,
  onDecide,
}: {
  pending: PendingRound;
  providerName?: string;
  nameOf: (id: string) => string;
  /** No answer is running (after a reload): a new message discards the round. */
  stale: boolean;
  onDecide: (send: boolean) => void;
}) {
  const titleId = useId();
  const title = useRef<HTMLHeadingElement>(null);
  // When it appears the focus moves to its title, so the choice is read next.
  useEffect(() => {
    title.current?.focus();
  }, []);
  return (
    <section
      role="group"
      aria-labelledby={titleId}
      className={styles.lookupPreview}
      data-testid="chat-lookup-preview"
    >
      <h3 id={titleId} ref={title} tabIndex={-1} className={styles.previewTitle}>
        {tChat.access.previewTitle}
      </h3>
      <p className="sr-only" role="status">
        {tChat.access.previewAnnounce}
      </p>
      <p>{tChat.access.previewBody(providerName || tChat.access.providerFallback)}</p>
      {pending.round >= 2 ? <p>{tChat.access.previewLast}</p> : null}
      <div
        className={styles.previewBlock}
        // Scrolls inside itself: reachable by keyboard.
        tabIndex={0}
        role="region"
        aria-label={tChat.access.previewRegion}
      >
        <LookupItems items={pending.lookups.map((l) => lookupItem(l, nameOf))} />
      </div>
      <div className={styles.previewActions}>
        <Button onClick={() => onDecide(false)}>{tChat.access.dontSend}</Button>
        <Button variant="primary" onClick={() => onDecide(true)}>
          {tChat.access.send}
        </Button>
      </div>
      <p className={styles.usage}>{tChat.access.withoutData}</p>
      {stale ? <p className={styles.usage}>{tChat.access.newDiscards}</p> : null}
    </section>
  );
}
