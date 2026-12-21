import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import type { MailAccountRef } from '@/core/mail/types';
import { now } from '@/core/time/now';
import { t } from '@/strings';
import { tMail } from '@/strings.mail';
import { useUiStore } from '@/stores/ui';
import { loadThreads, type CachedThreadView } from './cache';
import { markDone, markLater, readMarks, unmark, waitingThreads, type WaitingRule } from './queue';

/** „Wartet auf mich“: the waiting mails of the account and the device-local done/later marks. */
export function useWaitingQueue(account: MailAccountRef | undefined, waitingRule: WaitingRule) {
  // The queue reads the cached headers (all folders of this device, newest 200) and the device-local marks.
  const cachedHeaders = useLiveQuery(
    () => (account ? loadThreads(account.key, { limit: 200 }) : Promise.resolve([])),
    [account?.key],
  );
  const [marks, setMarks] = useState(readMarks);
  const waiting = useMemo(
    () =>
      account && cachedHeaders
        ? waitingThreads(cachedHeaders, {
            rule: waitingRule,
            marks,
            accountKey: account.key,
            me: account.email,
            at: now(),
          })
        : [],
    [account, cachedHeaders, waitingRule, marks],
  );
  const doneWith = (acc: MailAccountRef, th: CachedThreadView, how: 'done' | 'later') => {
    setMarks(how === 'done' ? markDone(acc.key, th.id) : markLater(acc.key, th.id));
    useUiStore.getState().toast(how === 'done' ? tMail.queue.doneToast : tMail.queue.laterToast, {
      label: t.ui.undo,
      run: () => setMarks(unmark(acc.key, th.id)),
    });
  };
  return { waiting, doneWith };
}
