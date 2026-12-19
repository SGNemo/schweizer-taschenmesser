import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { analyzeMessage } from '@/core/mail/heuristics';
import type { MailFinding } from '@/core/connectors/types';
import type { MailAccountRef } from '@/core/mail/types';
import { today } from '@/core/time/now';
import { answeredRows } from './answered';
import type { CachedThreadView } from './cache';
import { personName } from './format';
import type { InvoiceOffer } from './invoiceRow';
import { kindOf, type KindFilter } from './kinds';
import { openPlans } from './planMail';
import type { HitLine } from './searchIndex';
import { useInvoiceOffers } from './useInvoiceOffers';
import { useLocalSearch } from './useLocalSearch';
import type { MailboxState } from './useMailbox';
import type { MailPrefs } from './useMailPrefs';

/** Hits of the device part shown at once, and added per „weitere zeigen“. */
export const DEVICE_PAGE = 50;

const NO_OFFERS: ReadonlyMap<string, InvoiceOffer> = new Map();
const NO_PLANS: ReadonlyMap<string, string> = new Map();
export const NO_EVENTS: ReadonlyMap<string, MailFinding> = new Map();

/**
 * The appointment a row's own lines name (local rules, nothing leaves the device): only where no invoice was read,
 * never for a newsletter or a thread the person wrote in last, and only while its day is today or ahead.
 */
function eventOf(th: CachedThreadView): MailFinding | undefined {
  if (th.lastFromMe || th.personal === false) return undefined;
  const found = analyzeMessage({
    id: th.lastMessageId ?? th.id,
    from: th.from.name ? `${th.from.name} <${th.from.email}>` : th.from.email,
    subject: th.subject,
    snippet: th.snippet,
    dateMs: th.date,
    bulk: false,
  });
  // A day that is over is no find any more: the card would only add load to the list.
  return found?.kind === 'event' && found.date && found.date >= today() ? found : undefined;
}

export interface MailListInput {
  account: MailAccountRef | undefined;
  query: string;
  searching: boolean;
  inQueue: boolean;
  personalOnly: boolean;
  kind: KindFilter | undefined;
  box: MailboxState;
  waiting: CachedThreadView[];
  canPlan: boolean;
  prefs: MailPrefs;
}

/** What the list shows: the folder, the queue or a search (device hits first), and the cards read from the rows. */
export function useMailList({
  account,
  query,
  searching,
  inQueue,
  personalOnly,
  kind,
  box,
  waiting,
  canPlan,
  prefs,
}: MailListInput) {
  const { offerPersonal, offerInvoices, showAnswered } = prefs;
  const local = useLocalSearch(account?.key, query, box.tick);
  const localIds = useMemo(() => new Set(local?.hits.map((h) => h.thread.id)), [local]);
  const listed = useMemo(() => {
    if (inQueue) return waiting;
    if (!searching) return box.threads;
    // A thread both parts know shows the mailbox's fresh copy (labels, unread) in the device part.
    const fresh = new Map(box.threads.map((th) => [th.id, th]));
    return [
      ...(local?.hits.map((h) => {
        const f = fresh.get(h.thread.id);
        // The index knows attachments from opened mails that Gmail's list does not report.
        return f ? { ...f, hasAttachment: f.hasAttachment || h.thread.hasAttachment } : h.thread;
      }) ?? []),
      ...box.threads.filter((th) => !localIds.has(th.id)),
    ];
  }, [inQueue, waiting, searching, local, localIds, box.threads]);
  // The device part shows 50 hits at first (a broad word can match hundreds); „N weitere zeigen“ adds more.
  const limitKey = `${account?.key}|${query}`;
  const [deviceLimit, setDeviceLimit] = useState({ q: limitKey, n: DEVICE_PAGE });
  if (deviceLimit.q !== limitKey) setDeviceLimit({ q: limitKey, n: DEVICE_PAGE });
  const showMoreOnDevice = () => setDeviceLimit({ q: limitKey, n: deviceLimit.n + DEVICE_PAGE });
  const hitLines = useMemo(() => {
    const m = new Map<string, HitLine>();
    for (const h of local?.hits ?? []) if (h.line) m.set(h.thread.id, h.line);
    return m;
  }, [local]);
  const senders = useMemo(() => [...new Set(listed.map((th) => personName(th.from)))], [listed]);
  const shown = useMemo(() => {
    // „Persönlich“ shapes the inbox, not a search: a search looks at every mail (an invoice is not from a person).
    // Headers cached before the flag existed (`personal` unknown) stay in until the next fetch.
    if (searching) {
      const here = listed.filter((th) => localIds.has(th.id)).slice(0, deviceLimit.n);
      return [...here, ...listed.filter((th) => !localIds.has(th.id))];
    }
    if (inQueue || !offerPersonal) return listed;
    if (kind) return listed.filter((th) => kindOf(th) === kind);
    return personalOnly ? listed.filter((th) => th.personal !== false) : listed;
  }, [inQueue, searching, listed, localIds, deviceLimit.n, personalOnly, kind, offerPersonal]);
  const invoices = useInvoiceOffers(shown, offerInvoices) ?? NO_OFFERS;
  // Appointments are read like invoices, from the row's own lines and on this device only; a row that holds an
  // invoice keeps that card.
  const events = useMemo(() => {
    if (!offerInvoices) return NO_EVENTS;
    const out = new Map<string, MailFinding>();
    for (const th of shown) {
      const found = eventOf(th);
      if (found) out.set(th.id, found);
    }
    return out;
  }, [shown, offerInvoices]);
  const openTodos =
    useLiveQuery(
      () =>
        // Only while ToDos are on: nobody else can tick the ToDo off.
        account && showAnswered && canPlan ? openPlans(account.key) : Promise.resolve(NO_PLANS),
      [account?.key, showAnswered, canPlan],
    ) ?? NO_PLANS;
  const answered = useMemo(
    () => answeredRows(shown, openTodos, showAnswered),
    [shown, openTodos, showAnswered],
  );
  return {
    local,
    localIds,
    listed,
    shown,
    senders,
    hitLines,
    invoices,
    events,
    answered,
    showMoreOnDevice,
  };
}
