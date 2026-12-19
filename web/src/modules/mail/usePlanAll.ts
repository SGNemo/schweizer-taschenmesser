import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import type { MailAccountRef } from '@/core/mail/types';
import { deletedThreads, plannedThreads } from './planMail';

/** Threads with a ToDo made from them, and the „all into the plan“ preview with the mails whose ToDo was deleted. */
export function usePlanAll(account: MailAccountRef | undefined) {
  const planned =
    useLiveQuery(
      () => (account ? plannedThreads(account.key) : Promise.resolve(new Set<string>())),
      [account?.key],
    ) ?? new Set<string>();
  const [planAll, setPlanAll] = useState(false);
  // Read when the preview opens: which listed mails had a ToDo that was deleted since.
  const [deleted, setDeleted] = useState<Set<string>>(new Set());
  const openPlanAll = (ids: string[]) =>
    void deletedThreads(ids).then((d) => {
      setDeleted(d);
      setPlanAll(true);
    });
  return { planned, planAll, setPlanAll, deleted, openPlanAll };
}
