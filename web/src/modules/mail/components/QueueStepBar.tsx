import type { MailAccountRef } from '@/core/mail/types';
import { tMail } from '@/strings.mail';
import { Button } from '@/ui';
import type { CachedThreadView } from '../cache';
import { planTitle } from '../planMail';
import styles from './mail.module.css';

/** The step bar above the open mail while walking through the queue one mail at a time. */
export function QueueStepBar({
  account,
  waiting,
  index,
  onMark,
  walkOn,
  onLeave,
}: {
  account: MailAccountRef;
  waiting: CachedThreadView[];
  /** Position of the open mail in the queue (0-based). */
  index: number;
  onMark: (th: CachedThreadView, how: 'done' | 'later') => void;
  /** On to the next mail after `from`; `marked` when a mark's undo notice stands. */
  walkOn: (from: number, marked: boolean) => void;
  onLeave: () => void;
}) {
  const title = planTitle(account, waiting[index]!);
  return (
    <div className={styles.stepBar} role="group" aria-label={tMail.queue.stepBar}>
      <span className={styles.stepText}>{tMail.queue.step(index + 1, waiting.length)}</span>
      <Button
        size="sm"
        aria-label={tMail.queue.doneFor(title)}
        onClick={() => {
          const th = waiting[index]!;
          onMark(th, 'done');
          walkOn(index, true);
        }}
      >
        {tMail.queue.done}
      </Button>
      <Button
        size="sm"
        variant="ghost"
        aria-label={tMail.queue.laterFor(title)}
        onClick={() => {
          const th = waiting[index]!;
          onMark(th, 'later');
          walkOn(index, true);
        }}
      >
        {tMail.queue.later}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => walkOn(index, false)}>
        {tMail.queue.next}
      </Button>
      <Button size="sm" variant="ghost" onClick={onLeave}>
        {tMail.queue.leave}
      </Button>
    </div>
  );
}
