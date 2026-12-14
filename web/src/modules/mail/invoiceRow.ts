/**
 * Invoices and payment reminders from the mail list („Kopf leer“ 3b, decisions/features.md 2026-11-08):
 * a row the heuristics read as an invoice with one amount and a date shows those values and one verb;
 * one tap writes the invoice through the quick-capture `invoice` target – the named exception to the
 * preview rule: the values are visible in the row before the tap and the toast carries the undo. A
 * payment reminder first looks for the open invoice (`findOpenInvoice` of package 2) and, when one fits,
 * notes the reminder on it (`amendCapture`: level, day, one note line – never amount or due date, never
 * a delete). Anything unsure opens today's preview sheet instead. Everything is read from the local
 * cache (sender, subject, preview line); nothing leaves the device for it.
 *
 * The invoice id comes from the provider's **message** id alone (a reminder usually answers in the same
 * thread), never an address or the device-local account key: tapping twice, or the same mail on another
 * device once the first has synced, finds the first invoice instead of doubling it. An invoice filed
 * through the sheet (random id) is known only on the device that filed it (its link row is device-local).
 */
import { createCollectionRepo } from '@/core/db/repo';
import { formatMoney, mainCurrency } from '@/core/money';
import { readInvoiceMail, type InvoiceRead } from '@/core/mail/heuristics';
import { mailWebUrl } from '@/core/mail/service';
import type { MailAccountRef, MailAddress } from '@/core/mail/types';
import { loadModuleStates } from '@/core/modules/activation';
import { getManifest, visibleManifests } from '@/core/modules/registry';
import { dayName } from '@/core/plan/explain';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { today } from '@/core/time/now';
import {
  amendCapture,
  captureId,
  plannedOn,
  CaptureError,
  reinstateCapture,
  saveCapture,
  type OpenInvoice,
  type SavedCapture,
} from '@/quickCapture/targets';
import { findOpenInvoice } from '@/quickCapture/targets/lookup';
import { useUiStore } from '@/stores/ui';
import { DEMO_ACCOUNT } from './cache';
import { linkInvoiceToThread, saveLink } from './links';
import { linkRepo } from './repo';
import { tMail } from '@/strings.mail';

/** What a list row knows: enough to read an invoice and to key it on the message. */
export interface InvoiceThread {
  id: string;
  from: MailAddress;
  subject: string;
  snippet: string;
  date: number;
  personal?: boolean;
  labelIds: string[];
  lastMessageId?: string;
}

/** The invoice's id: from the provider's message id alone (inputs exactly `[messageId, 'invoice']`). */
export const invoiceMailId = async (messageId: string): Promise<string> =>
  `mail-${await captureId([messageId, 'invoice'])}`;

/** The row's reading of a mail, or nothing (not an invoice, or no message id to key it on yet). */
export function readRow(th: InvoiceThread): InvoiceRead | undefined {
  if (!th.lastMessageId) return undefined;
  // A thread the person wrote in (a reply „überwiesen“, a forward): the newest sender may be them, so the
  // payee would be wrong. No line – the mail can still be filed through „Aus dieser Mail anlegen“.
  if (th.labelIds.includes('SENT') || th.labelIds.includes('DRAFT')) return undefined;
  const name = th.from.name?.trim();
  return readInvoiceMail({
    id: th.lastMessageId,
    from: name ? `${name} <${th.from.email}>` : th.from.email,
    subject: th.subject,
    snippet: th.snippet,
    dateMs: th.date,
    // „Not personal“ includes Gmail's update category, where invoices live: never read as a newsletter here.
    // The guard is `sure` (one amount, a date, a name) – anything less only opens the sheet.
    bulk: false,
  });
}

/** What the row offers. */
export type InvoiceOffer =
  /** „wird abgebucht“: the values as text, no verb. */
  | { kind: 'debit'; read: InvoiceRead }
  /** One tap writes a new invoice (also a reminder whose invoice was never filed: at its level). */
  | {
      kind: 'create';
      read: InvoiceRead;
      id: string;
      state?: 'live' | 'deleted';
      /** The day the planner placed the written invoice on (its row says „Im Plan · Mi“). */
      planned?: string;
    }
  /** A reminder on an open invoice: one tap notes it there. */
  | { kind: 'note'; read: InvoiceRead; match: OpenInvoice; noted: boolean }
  /** Something is missing or unsure: the tap opens the preview sheet. */
  | { kind: 'check'; read: InvoiceRead };

const invoicesRepo = () => {
  const m = getManifest('invoices');
  return m ? createCollectionRepo(m, 'invoice') : undefined;
};

/** The invoice ids of the rows that read as an invoice (hashing is not a Dexie call: done before a live query). */
export async function invoiceIds(threads: readonly InvoiceThread[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const th of threads) if (readRow(th)) out.set(th.id, await invoiceMailId(th.lastMessageId!));
  return out;
}

/**
 * The offers for the listed rows: Dexie reads only (safe in a live query) – the invoices by the ids from
 * `invoiceIds`, and for reminders the open invoice they belong to. Rows that are no invoice are absent.
 */
export async function invoiceOffers(
  threads: readonly InvoiceThread[],
  ids: ReadonlyMap<string, string>,
): Promise<Map<string, InvoiceOffer>> {
  const out = new Map<string, InvoiceOffer>();
  const repo = invoicesRepo();
  if (!repo) return out;
  const reads = threads
    .map((th) => ({ th, read: readRow(th), id: ids.get(th.id) }))
    .filter((x): x is { th: InvoiceThread; read: InvoiceRead; id: string } => !!x.read && !!x.id);
  // The row's own invoice first (also a reminder's: it must not read as „vermerkt“ on itself), then an
  // invoice filed from this message through the sheet (its link row): both mean done, never a second one.
  const own = await repo.table.bulkGet(reads.map((x) => x.id));
  const filed = await filedMessages(reads);
  for (const [i, { th, read, id }] of reads.entries()) {
    if (read.debit) {
      out.set(th.id, { kind: 'debit', read });
      continue;
    }
    const mine = own[i];
    // „Anlegen“, undone, then filed through the sheet (under its own id, since a deleted invoice sits under the
    // row's): the sheet's invoice counts; the deleted one stays deleted.
    if (mine && mine.deletedAt !== null && filed.has(th.lastMessageId!)) {
      out.set(th.id, { kind: 'create', read, id, state: 'live' });
      continue;
    }
    if (mine) {
      out.set(th.id, {
        kind: 'create',
        read,
        id,
        state: mine.deletedAt === null ? 'live' : 'deleted',
      });
      continue;
    }
    if (read.dunning && read.sure) {
      const found = await findOpenInvoice(reminderFields(read), { today: today() });
      if (found && 'match' in found) {
        const row = (await repo.get(found.match.id)) as { dunnedAt?: string } | undefined;
        const noted = !!row?.dunnedAt && row.dunnedAt >= read.mailDate;
        out.set(th.id, { kind: 'note', read, match: found.match, noted });
        continue;
      }
      // Several fit, or the payee is known and the amount does not: the sheet asks, never a guess.
      if (found) {
        out.set(
          th.id,
          filed.has(th.lastMessageId!)
            ? { kind: 'create', read, id, state: 'live' }
            : { kind: 'check', read },
        );
        continue;
      }
    }
    if (filed.has(th.lastMessageId!)) out.set(th.id, { kind: 'create', read, id, state: 'live' });
    else out.set(th.id, read.sure ? { kind: 'create', read, id } : { kind: 'check', read });
  }
  // Written under the row's own id, live, and placed: the row says where it is, so nobody opens the planner.
  const liveOwn = new Set(own.filter((r) => r && r.deletedAt === null).map((r) => r!.id));
  const states = liveOwn.size ? await loadModuleStates(visibleManifests) : undefined;
  for (const o of out.values())
    if (o.kind === 'create' && o.state === 'live' && liveOwn.has(o.id)) {
      const day = await plannedOn('invoices', o.id, { states });
      if (day) o.planned = day;
    }
  return out;
}

/** Messages an invoice was filed from (a live invoice behind its link row, e.g. saved through the sheet). */
async function filedMessages(
  rows: readonly { th: InvoiceThread; read: InvoiceRead }[],
): Promise<Set<string>> {
  // The newest message; for an invoice (not a reminder) also another message of its thread – the sheet links
  // the message that was open – but only when that invoice has the row's amount and due day: a thread of
  // monthly bills („Ihre Rechnung ist da“) must still offer next month's. Known limit: values corrected in
  // the sheet do not match, so that row offers „Anlegen“ again.
  const byMessage = new Set(rows.map((x) => x.th.lastMessageId!));
  const byThread = new Set(rows.filter((x) => !x.read.dunning).map((x) => x.th.id));
  const links = await linkRepo
    .active()
    .filter((r) => r.type === 'invoice' && (byMessage.has(r.messageId) || byThread.has(r.threadId)))
    .toArray();
  const repo = invoicesRepo();
  if (!repo || links.length === 0) return new Set();
  const found = await repo.table.bulkGet(links.map((l) => l.entryId));
  const live = links.flatMap((l, i) => {
    const r = found[i] as
      { deletedAt: number | null; amountMinor?: number; dueDate?: string } | undefined;
    return r && r.deletedAt === null ? [{ link: l, row: r }] : [];
  });
  const byMsg = new Set(live.map((x) => x.link.messageId));
  return new Set(
    rows
      .filter(
        (x) =>
          byMsg.has(x.th.lastMessageId!) ||
          (!x.read.dunning &&
            x.read.sure &&
            live.some(
              ({ link, row }) =>
                link.threadId === x.th.id &&
                row.amountMinor === x.read.amountMinor &&
                row.dueDate === x.read.date,
            )),
      )
      .map((x) => x.th.lastMessageId!),
  );
}

/** The reminder level as the invoices store it (1–3; none = 0). */
const levelOf = (read: InvoiceRead): number =>
  read.dunning ? Math.min(3, Math.max(1, read.dunning)) : 0;

/** Envelope fields every record carries; everything else is what an invoice holds. */
const ENVELOPE = new Set(['id', 'createdAt', 'updatedAt', 'deviceId', 'deletedAt', '_f']);

/**
 * A deleted invoice under one of the row's ids still is exactly what the row would write – and nothing else:
 * payee, amount, due day, open, the reminder level and day – and, on an invoice filed before planner hub S1, the
 * note with the mail's web link (`legacyNote`; today the way back is a link row, not a note). Any other field
 * (a part payment, a currency, an account, a repeat rule, a reference, a paid date) only an edit can set, so
 * such an invoice never comes back unseen.
 */
async function holdsRead(
  id: string,
  read: InvoiceRead,
  legacyNote: string | undefined,
): Promise<boolean> {
  const row = (await invoicesRepo()?.table.get(id)) as Record<string, unknown> | undefined;
  if (!row) return false;
  const level = levelOf(read);
  const expected: Record<string, unknown> = {
    payee: read.payee,
    amountMinor: read.amountMinor,
    dueDate: read.date,
    status: 'open',
    ...(level ? { dunningLevel: level, dunnedAt: read.mailDate } : {}),
    ...(legacyNote && row.note === legacyNote ? { note: legacyNote } : {}),
    // „Anlegen“ stores the main currency (none for the euro); another one was set in the editor.
    ...(typeof row.currency === 'string' && row.currency === mainCurrency()
      ? { currency: row.currency }
      : {}),
  };
  const keys = Object.keys(row).filter((k) => !ENVELOPE.has(k) && row[k] !== undefined);
  return keys.length === Object.keys(expected).length && keys.every((k) => row[k] === expected[k]);
}

/**
 * The id the capture sheet saves an invoice from this message under: the row's id, unless a deleted invoice
 * sits there (bringing it back would write its old values, not the sheet's). Never throws: without an id the
 * sheet saves under its own (the row counts it through the link).
 */
export async function sheetInvoiceId(messageId: string): Promise<string | undefined> {
  try {
    const id = await invoiceMailId(messageId);
    const row = await invoicesRepo()?.table.get(id);
    return row?.deletedAt != null ? undefined : id;
  } catch {
    return undefined;
  }
}

/** The capture fields of a reminder: payee, new amount and deadline, level and the mail's day. */
function reminderFields(read: InvoiceRead) {
  return {
    title: read.payee,
    amountMinor: read.amountMinor,
    date: read.date,
    dunning: { level: read.dunning ?? 1, date: read.mailDate },
  };
}

const day = (d: string) => formatDay(d, 'd. MMM');

/** „heute“, a weekday within this week, else the date: never two Wednesdays that read the same. */
export function planDayLabel(d: string): string {
  const now = today();
  if (d === now) return tMail.invoice.today;
  return d <= addDaysStr(now, 6) ? dayName(d) : day(d);
}

/** The muted line under the row: every value that will be written, before the tap. */
export function offerText(offer: InvoiceOffer, todayStr: string): { text: string; late?: string } {
  const { read } = offer;
  const money = read.amountMinor !== undefined ? formatMoney(read.amountMinor) : undefined;
  if (offer.kind === 'debit')
    return {
      text: [
        read.payee,
        money,
        read.date ? tMail.invoice.debit(day(read.date)) : tMail.invoice.debitNoDay,
      ]
        .filter(Boolean)
        .join(' · '),
    };
  if (offer.kind === 'note') {
    const m = offer.match;
    return {
      text: [
        tMail.invoice.reminderFor(m.payee, day(m.dueDate), formatMoney(m.restMinor)),
        money && read.date ? tMail.invoice.reminderNew(money, day(read.date)) : money,
      ]
        .filter(Boolean)
        .join(' · '),
    };
  }
  // A reminder that makes a new invoice says so: the tap also writes its level („Mahnung“).
  const head = [
    read.dunning ? tMail.invoice.reminderWord(read.dunning) : undefined,
    read.payee,
    money,
  ]
    .filter(Boolean)
    .join(' · ');
  if (offer.kind === 'check' || !read.date) return { text: head };
  // After the due day the line says so in a warning tone (never red: nothing is overdue in mail).
  if (read.date < todayStr) return { text: head, late: tMail.invoice.late(day(read.date)) };
  return { text: `${head} · ${tMail.invoice.due(day(read.date))}` };
}

const toast = (...a: Parameters<ReturnType<typeof useUiStore.getState>['toast']>) =>
  useUiStore.getState().toast(...a);

/**
 * Writes this device's link row once (the thread view lists what came out of the mail). Never fatal: the
 * entry is written by then, so a failed link must not turn the toast into „nothing saved“.
 */
async function linkOnce(
  account: MailAccountRef,
  th: InvoiceThread,
  saved: SavedCapture,
): Promise<string | undefined> {
  try {
    const has = await linkRepo
      .active()
      .filter((r) => r.accountKey === account.key && r.threadId === th.id && r.entryId === saved.id)
      .first();
    return has ? undefined : await saveLink(account.key, th.id, th.lastMessageId!, saved);
  } catch {
    return undefined;
  }
}

/**
 * „Anlegen“: the invoice with exactly the values the row shows, and for a reminder that has no open invoice
 * its level. The way back to the mail is a synced link row invoice → thread (`origin`: thread id, cleaned
 * subject, the mail's day), written in the same step and taken back by the same undo – no longer the mail's web
 * address as a note line (planner hub S1, P40/P56; invoices filed before keep theirs). Already there → „Schon
 * angelegt“, no undo; deleted before → brought back (the same entry, not a second one).
 */
export async function createInvoice(
  account: MailAccountRef,
  th: InvoiceThread,
  offer: Extract<InvoiceOffer, { kind: 'create' }>,
  onChanged: () => void,
): Promise<void> {
  const { read } = offer;
  // What „Anlegen“ wrote as the note before S1: only read, to recognise such an invoice when it comes back.
  const legacyNote =
    account.key === DEMO_ACCOUNT ? undefined : mailWebUrl(account, th.id, { forStorage: true });
  const fields = {
    title: read.payee,
    amountMinor: read.amountMinor,
    date: read.date,
    ...(read.dunning ? { dunning: { level: read.dunning, date: read.mailDate } } : {}),
  };
  const linkTo = (id: string) =>
    linkInvoiceToThread(id, th.id, th.subject, read.mailDate, 'origin');
  try {
    // The row's id first, then a second fixed id from the message and the shown values (so a repeat tap after
    // a deleted invoice with other values finds the new one). Under each: there → „Schon angelegt“; deleted →
    // back only while it holds exactly what the row shows, else on to the next; none left → a new invoice.
    const ids = [
      offer.id,
      `mail-${await captureId([th.lastMessageId!, 'invoice', read.payee, String(read.amountMinor), read.date ?? '', String(levelOf(read))])}`,
    ];
    let saved: SavedCapture | undefined;
    for (const id of ids) {
      const tried = await saveCapture('invoice', fields, { id });
      if (tried.existed === true) {
        await linkOnce(account, th, tried);
        // Filed on another device, or before S1: the tap leaves the way back to this mail (no undo, as the mark).
        await linkTo(tried.id);
        onChanged();
        return void toast(tMail.invoice.already);
      }
      if (!tried.existed) {
        saved = tried;
        break;
      }
      if (await holdsRead(id, read, legacyNote)) {
        saved = await reinstateCapture('invoice', id);
        break;
      }
    }
    saved ??= await saveCapture('invoice', fields);
    const link = await linkOnce(account, th, saved);
    const unlink = await linkTo(saved.id);
    onChanged();
    const done = saved;
    toast(tMail.invoice.created, {
      label: tMail.write.undo,
      run: () =>
        void (async () => {
          // Each part on its own: a failing entry undo must not leave the link rows behind.
          await Promise.allSettled([
            done.undo(),
            unlink(),
            ...(link ? [linkRepo.remove(link)] : []),
          ]);
          onChanged();
          toast(tMail.write.undone);
        })(),
    });
  } catch {
    toast(tMail.invoice.failed);
  }
}

/**
 * „Mahnung vermerken“: on the open invoice the row names – level + 1 (at most 3), the mail's day, one note
 * line, the reminder's own deadline and amount as fields; amount and due date of the invoice stay. In the same
 * step a synced link row invoice → this thread (`dunning`, the mail's day), taken back by the same undo. Noted
 * already → „Schon vermerkt“, nothing written (not the link either). Settled or gone since the list was read →
 * said, nothing written.
 */
export async function noteReminder(
  account: MailAccountRef,
  th: InvoiceThread,
  offer: Extract<InvoiceOffer, { kind: 'note' }>,
  onChanged: () => void,
): Promise<void> {
  try {
    const saved = await amendCapture('invoice', reminderFields(offer.read), offer.match);
    if (saved.existed) return void toast(tMail.invoice.alreadyNoted);
    const link = await linkOnce(account, th, saved);
    const unlink = await linkInvoiceToThread(
      saved.id,
      th.id,
      th.subject,
      offer.read.mailDate,
      'dunning',
    );
    onChanged();
    // The invoice keeps its plan row and day (one thing, CONCEPT-LINKS §2 L5): the toast says where it stands.
    const planned = await plannedOn('invoices', saved.id).catch(() => undefined);
    const text = planned
      ? `${tMail.invoice.noted} · ${tMail.invoice.inPlan(planDayLabel(planned))}`
      : tMail.invoice.noted;
    toast(text, {
      label: tMail.write.undo,
      run: () =>
        void (async () => {
          // Each part on its own: a failing entry undo must not leave the link rows behind.
          await Promise.allSettled([
            saved.undo(),
            unlink(),
            ...(link ? [linkRepo.remove(link)] : []),
          ]);
          onChanged();
          toast(tMail.write.undone);
        })(),
    });
  } catch (e) {
    onChanged();
    toast(
      e instanceof CaptureError && e.code === 'stale' ? tMail.invoice.stale : tMail.invoice.failed,
    );
  }
}

/**
 * Rows the widget counts as „zum Anlegen“: a sure invoice with no invoice behind it at all. A deleted one
 * (the person's choice) and an unsure one (the sheet decides) do not count, so the number only goes down.
 */
export const toCreate = (offers: ReadonlyMap<string, InvoiceOffer>): number =>
  [...offers.values()].filter((o) => o.kind === 'create' && o.state === undefined).length;
