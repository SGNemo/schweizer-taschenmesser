import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { listMailAccounts } from '@/core/mail/accounts';
import { mailLabels } from '@/core/mail/service';
import type { MailAccountRef, MailLabel } from '@/core/mail/types';
import { t } from '@/strings';
import { DEMO_ACCOUNT, DEMO_EMAIL } from './cache';
import { threadRepo } from './repo';

const DEFAULT_LABELS: MailLabel[] = ['INBOX', 'STARRED', 'IMPORTANT', 'SENT'].map((id) => ({
  id,
  name: id,
  kind: 'system',
}));

export const labelName = (l: MailLabel) => t.mail.page.labels[l.id] ?? l.name;

/** The connected accounts, or the demo mailbox while it has rows; `live` stays undefined while loading. */
export function useMailAccounts() {
  const live = useLiveQuery(() => listMailAccounts(), []);
  const demoCount = useLiveQuery(
    () =>
      threadRepo.table
        .where('accountKey')
        .equals(DEMO_ACCOUNT)
        .filter((r) => r.deletedAt === null)
        .count(),
    [],
  );
  const accounts: MailAccountRef[] = useMemo(() => {
    if (!live) return [];
    if (live.length > 0) return live;
    return demoCount ? [{ key: DEMO_ACCOUNT, connectorId: 'demo', email: DEMO_EMAIL }] : [];
  }, [live, demoCount]);
  return { live, accounts };
}

/** The account's folders; the standard folders while they load, for the demo and after a failed fetch. */
export function useMailLabels(account: MailAccountRef | undefined): MailLabel[] {
  const [fetched, setFetched] = useState<{ key: string; labels: MailLabel[] } | undefined>();
  useEffect(() => {
    if (!account || account.key === DEMO_ACCOUNT) return;
    let alive = true;
    void mailLabels(account)
      .then((l) => alive && setFetched({ key: account.key, labels: l }))
      .catch(() => undefined); // the standard folders stay
    return () => {
      alive = false;
    };
  }, [account]);
  return account && fetched?.key === account.key && account.key !== DEMO_ACCOUNT
    ? fetched.labels
    : DEFAULT_LABELS;
}
