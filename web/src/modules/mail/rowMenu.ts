import type { MailAccountRef } from '@/core/mail/types';
import { t } from '@/strings';
import { tMail } from '@/strings.mail';
import type { RowMenuItem } from '@/ui';
import type { CachedThreadView } from './cache';
import { rowAction } from './rowActions';

/** Read/unread, star and archive of one row (manage permission). */
function modifyItems(
  account: MailAccountRef,
  th: CachedThreadView,
  reload: () => void,
): RowMenuItem[] {
  const starItem: RowMenuItem = th.labelIds.includes('STARRED')
    ? {
        id: 'unstar',
        label: t.mail.page.rowUnstar,
        onSelect: () => void rowAction(account, th, 'unstar', reload),
      }
    : {
        id: 'star',
        label: t.mail.page.rowStar,
        onSelect: () => void rowAction(account, th, 'star', reload),
      };
  return [
    th.unread
      ? {
          id: 'read',
          label: t.mail.page.rowRead,
          onSelect: () => void rowAction(account, th, 'read', reload),
        }
      : {
          id: 'unread',
          label: t.mail.page.rowUnread,
          onSelect: () => void rowAction(account, th, 'unread', reload),
        },
    starItem,
    ...(th.labelIds.includes('INBOX')
      ? [
          {
            id: 'archive',
            label: t.mail.page.rowArchive,
            onSelect: () => void rowAction(account, th, 'archive', reload),
          },
        ]
      : []),
  ];
}

/** The quick actions of one row (queue marks, in den Plan, read/unread, star, archive); undefined when none apply. */
export function rowMenu({
  account,
  reload,
  inQueue,
  canModify,
  planned,
  planLabel,
  onPlan,
  doneWith,
}: {
  account: MailAccountRef;
  reload: () => void;
  inQueue: boolean;
  canModify: boolean;
  planned: ReadonlySet<string>;
  planLabel: string;
  onPlan?: (th: CachedThreadView) => void;
  doneWith: (th: CachedThreadView, how: 'done' | 'later') => void;
}): ((th: CachedThreadView) => RowMenuItem[]) | undefined {
  if (!(onPlan || canModify || inQueue)) return undefined;
  return (th) => [
    ...(inQueue
      ? [
          { id: 'done', label: tMail.queue.done, onSelect: () => doneWith(th, 'done') },
          { id: 'later', label: tMail.queue.later, onSelect: () => doneWith(th, 'later') },
        ]
      : []),
    ...(onPlan && !planned.has(th.id)
      ? [{ id: 'plan', label: planLabel, onSelect: () => onPlan(th) }]
      : []),
    ...(canModify ? modifyItems(account, th, reload) : []),
  ];
}
