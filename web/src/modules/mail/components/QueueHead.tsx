import { Link } from 'react-router';
import { settingsPath } from '@/core/settings/registry/paths';
import { tMail } from '@/strings.mail';
import { Button } from '@/ui';
import type { WaitingRule } from '../queue';
import styles from './mail.module.css';

/** „Wartet auf mich“ above the list: the rule in words, its setting and the walk through the queue. */
export function QueueHead({
  waitingRule,
  onWalk,
}: {
  waitingRule: WaitingRule;
  /** Only while mails wait: start the walk at the first one. */
  onWalk?: () => void;
}) {
  return (
    <div className={styles.queueHead}>
      <p className={styles.hint}>
        {waitingRule === 'starred' ? tMail.queue.ruleStarred : tMail.queue.ruleReply}{' '}
        <Link to={settingsPath('module', 'module-mail', 'waitingRule')}>{tMail.queue.change}</Link>
      </p>
      {onWalk ? (
        <Button variant="ghost" onClick={onWalk} data-testid="mail-queue-walk">
          {tMail.queue.walk}
        </Button>
      ) : null}
    </div>
  );
}
