/**
 * "Noch frei" – the one place that computes free money (CONCEPT §1, docs/design/finance-saving). Pure: no Dexie, no
 * clock; the caller passes every input in (`useFree()` in `summary.ts`, `public.ts` `freeToSpend()`, `aiComputed.ts`).
 * Integer cents, the main currency only, dates 'YYYY-MM-DD'.
 *
 *   Zum Ausgeben   = balance today of every account that counts
 *   Geht sicher ab = repeating expenses (counting account) · subscription charges · open invoices, up to the horizon
 *   Zurückgelegt   = goal money that lies on an account that counts
 *   Noch frei      = Zum Ausgeben − Geht sicher ab − Zurückgelegt
 */
import type { Stored } from '@/core/db/types';
import type { Reserve } from '@/core/modules/types';
import { currencyOf } from '@/core/money';
import { addDaysStr, daysBetween, endOfMonthStr, isoWeekday } from '@/core/time/dates';
import {
  balances,
  isTransfer,
  nextRepeatDate,
  occurrenceDue,
  seriesAnchor,
  seriesAnchors,
} from './logic';
import { normalizePayee } from './rules';
import type { Account, Transaction } from './schema';
import { payeeMatches } from './subscriptionLink';

/** A subscription charge as `subscriptions/public.ts` lists it. */
export interface FreeCharge {
  subscriptionId: string;
  name: string;
  amountMinor: number;
  currency: string;
  date: string;
}

/**
 * An open invoice as `invoices/public.ts` lists it: `amountMinor` is what is still claimed (the rest after part
 * payments, or a noted reminder's amount with fees), `dueDate` the deadline that holds (a reminder's own one first).
 */
export interface FreeInvoice {
  id: string;
  payee: string;
  amountMinor: number;
  /** The rest without a reminder's fees, when a reminder claims more: a booking of it pays the invoice too. */
  plainMinor?: number;
  currency: string;
  dueDate: string;
  /** The invoice's own date (or, without one, the earliest day it can have been paid). */
  date: string;
  reference?: string;
}

/** Booking id of an invoice's rest; a part payment's booking is `inv-<invoice>-<payment>` (`services.ts`). */
export const invoiceTransactionId = (invoiceId: string, paymentId?: string): string =>
  paymentId ? `inv-${invoiceId}-${paymentId}` : `inv-${invoiceId}`;

export interface FreeInput {
  today: string;
  /** The app's week start (`core/settings/core.ts`): 1 = Monday (week ends Sunday), 7 = Sunday (ends Saturday). */
  weekStart: 1 | 7;
  accounts: readonly Stored<Account>[];
  txs: readonly Stored<Transaction>[];
  /** Charges from at least three days before today on (the older ones only for "counts once"). */
  charges: readonly FreeCharge[];
  invoices: readonly FreeInvoice[];
  reserves: readonly Reserve[];
  /** The main currency (`currenciesOf(accounts)[0]`); everything else is ignored. */
  currency: string;
}

export type FreeState = 'normal' | 'todayUsedUp' | 'zero' | 'belowZero' | 'waiting' | 'noAccount';

export interface FreeGoing {
  date: string;
  minor: number;
  label: string;
  /** `scheduled`: a one-off expense booked with a date after today. */
  source: 'repeat' | 'scheduled' | 'subscription' | 'invoice';
  ref: string;
  /** An invoice whose deadline has passed (it counts today). */
  overdue?: boolean;
  /** The invoice's own deadline when it has passed (`date` is today then). */
  due?: string;
}

export interface FreeResult {
  state: FreeState;
  /**
   * No balance entered yet (QA 8 G1): every counting account starts at 0,00 € and nothing has come in on one – the
   * balance is only what went out. The surfaces ask for the balance instead of a figure that only says "fehlen".
   */
  noBalance: boolean;
  lastDay: boolean;
  noIncome: boolean;
  freeMinor: number;
  todayMinor: number;
  weekMinor: number;
  /** What today's spending went past today's share (cents, ≥ 0); `todayMinor` is 0 then. */
  todayOverMinor: number;
  /** The same for the week (cents, ≥ 0); `weekMinor` is 0 then. */
  weekOverMinor: number;
  /** Waiting state only: what is there, never below 0. */
  stillThereMinor?: number;
  horizon: string;
  days: number;
  /** Days in "Diese Woche" (today included). */
  weekDays: number;
  dayRateMinor: number;
  spentTodayMinor: number;
  spendableMinor: number;
  goingMinor: number;
  reservedMinor: number;
  mainIncome?: { root: string; due: string; amountMinor: number; categoryId?: string };
  parts: {
    spendable: { accountId: string; minor: number }[];
    /** Accounts of the main currency that do not count. */
    leftOut: string[];
    going: FreeGoing[];
    reserved: { goalId: string; minor: number; accountId: string }[];
  };
}

type Tx = Stored<Transaction>;
type Acc = Stored<Account>;

/** Does the account count towards spending? Unset: every kind but savings (an account without a kind counts). */
export const accountCounts = (a: Pick<Account, 'counts' | 'kind'>): boolean =>
  a.counts ?? a.kind !== 'savings';

/** Monthly weight of a series, ×12 so weekly (×52) stays an integer: monthly 2.400 → 28.800, weekly 120 → 6.240. */
const yearlyWeight = (t: Pick<Transaction, 'repeat' | 'amountMinor'>): number =>
  t.repeat === 'weekly' ? t.amountMinor * 52 : t.amountMinor * 12;

export interface MainIncome {
  head: Tx;
  root: string;
  /** The next occurrence that has not arrived. */
  due: string;
}

/**
 * The main income: among the repeating incomes on an account that counts that repeat monthly or more often, the
 * largest per month; ties: the earlier next date. Yearly and quarterly incomes never set the horizon.
 */
export function mainIncomeOf(
  accounts: readonly Acc[],
  txs: readonly Tx[],
  currency?: string,
  today?: string,
): MainIncome | undefined {
  const counting = new Set(
    accounts
      .filter((a) => accountCounts(a) && (currency === undefined || currencyOf(a) === currency))
      .map((a) => a.id),
  );
  const anchors = seriesAnchors(txs);
  let best: MainIncome | undefined;
  for (const head of txs) {
    if (head.kind !== 'income' || isTransfer(head) || !counting.has(head.accountId)) continue;
    if (head.repeat !== 'monthly' && head.repeat !== 'weekly') continue;
    const root = head.repeatOf ?? head.id;
    // A booking dated after today has not arrived: it is the next occurrence itself.
    const own = occurrenceDue(head);
    const due =
      today !== undefined && head.date > today
        ? own
        : nextRepeatDate(own, head.repeat, seriesAnchor(head, anchors));
    const cand = { head, root, due };
    if (!best) {
      best = cand;
      continue;
    }
    const w = yearlyWeight(head) - yearlyWeight(best.head);
    if (w > 0 || (w === 0 && (due < best.due || (due === best.due && root < best.root))))
      best = cand;
  }
  return best;
}

/** The horizon: the day before the main income's next occurrence; no income: the month's end. */
export function horizonOf(today: string, main: MainIncome | undefined): string {
  if (!main) return endOfMonthStr(today);
  const h = addDaysStr(main.due, -1);
  return h < today ? today : h;
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

type BookingLike = Pick<
  Transaction,
  'kind' | 'amountMinor' | 'date' | 'payee' | 'note' | 'transferId' | 'sourceRef'
> & { id?: string };

/** The days a booking may come after an invoice's deadline and still stand for it. */
const LATE_DAYS = 14;

/** Is `date` in the window a payment of the invoice can have: from the invoice's date to deadline + 14 days. */
export const inInvoiceWindow = (invoice: Pick<FreeInvoice, 'date' | 'dueDate'>, date: string) =>
  date >= invoice.date && date <= addDaysStr(invoice.dueDate, LATE_DAYS);

/**
 * "Invoice paid by a booking" – the one definition (CONCEPT §1.2): amount equals the rest (or, after a reminder,
 * its claim); the invoice's reference in the purpose or the payee word in the bank's text; booking date from the
 * invoice's date to deadline + 14 days. A part payment's booking never pays the rest, and a booking linked to
 * another invoice never pays this one. With `today`, a booking dated later has not happened and pays nothing.
 */
export function paidByBooking(
  invoice: Pick<
    FreeInvoice,
    'amountMinor' | 'plainMinor' | 'payee' | 'dueDate' | 'date' | 'reference' | 'id'
  >,
  booking: BookingLike,
  today?: string,
): boolean {
  if (booking.kind !== 'expense' || booking.transferId) return false;
  if (today !== undefined && booking.date > today) return false;
  if (booking.amountMinor !== invoice.amountMinor && booking.amountMinor !== invoice.plainMinor)
    return false;
  if (booking.sourceRef?.startsWith('invoice:')) {
    if (booking.sourceRef !== `invoice:${invoice.id}`) return false;
    // A part payment's booking carries the link too, and pays only its part (even when it equals the rest).
    return booking.id === undefined || booking.id === invoiceTransactionId(invoice.id);
  }
  if (booking.id?.startsWith(`${invoiceTransactionId(invoice.id)}-`)) return false;
  if (!inInvoiceWindow(invoice, booking.date)) return false;
  const ref = fold(invoice.reference ?? '');
  const text = `${booking.payee ?? ''} ${booking.note ?? ''}`;
  if (ref.length >= 3 && fold(text).includes(ref)) return true;
  const word = normalizePayee(invoice.payee)
    .split(' ')
    .find((w) => w.length >= 3);
  return word !== undefined && ` ${normalizePayee(text)} `.includes(` ${word} `);
}

/** A booking or planned occurrence that stands for a subscription charge: own link, or same amount ±3 days and the name in the payee. */
export function chargeCovered(charge: FreeCharge, bookings: readonly BookingLike[]): boolean {
  return bookings.some((b) => {
    if (b.kind !== 'expense' || b.transferId) return false;
    if (Math.abs(daysBetween(charge.date, b.date)) > 3) return false;
    if (b.sourceRef === `subscription:${charge.subscriptionId}`) return true;
    return b.amountMinor === charge.amountMinor && payeeMatches(b.payee, charge.name);
  });
}

/**
 * A planned item (CONCEPT §1.2): an occurrence of a repeating booking, a booking linked to an invoice or subscription,
 * or one the "counts once" predicate matches. Planned items were in "Geht sicher ab", so they are not "spent today".
 */
export function isPlannedItem(
  booking: BookingLike & { repeatOf?: string },
  charges: readonly FreeCharge[],
  invoices: readonly FreeInvoice[],
): boolean {
  if (booking.repeatOf) return true;
  if (booking.sourceRef?.startsWith('invoice:') || booking.sourceRef?.startsWith('subscription:'))
    return true;
  return (
    charges.some((c) => chargeCovered(c, [booking])) ||
    invoices.some((i) => paidByBooking(i, booking))
  );
}

/**
 * QA 8 G1: no balance was ever entered – every counting account opens at 0,00 € and none has received money up to
 * today (an income or a transfer in). Spending alone then drives the figure below 0, which only says "fehlen".
 */
export function noBalanceSet(
  counting: readonly Pick<Acc, 'id' | 'openingBalanceMinor'>[],
  txs: readonly Pick<Tx, 'accountId' | 'kind' | 'date'>[],
  today: string,
): boolean {
  if (counting.length === 0 || counting.some((a) => a.openingBalanceMinor !== 0)) return false;
  const ids = new Set(counting.map((a) => a.id));
  return !txs.some((x) => x.kind === 'income' && x.date <= today && ids.has(x.accountId));
}

/** At most this many occurrences per series are expanded (a weekly series over two months is 9). */
const MAX_PER_SERIES = 60;

export function computeFree(input: FreeInput): FreeResult {
  const { today, currency } = input;
  const inCurrency = input.accounts.filter((a) => currencyOf(a) === currency);
  const counting = inCurrency.filter(accountCounts);
  const countingIds = new Set(counting.map((a) => a.id));
  const leftOut = inCurrency.filter((a) => !accountCounts(a)).map((a) => a.id);
  const txs = input.txs.filter((x) => inCurrency.some((a) => a.id === x.accountId));
  const charges = input.charges.filter((c) => c.currency === currency);
  const invoices = input.invoices
    .filter((i) => i.currency === currency && i.amountMinor > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));

  const empty: FreeResult = {
    state: 'noAccount',
    noBalance: false,
    lastDay: false,
    noIncome: true,
    freeMinor: 0,
    todayMinor: 0,
    weekMinor: 0,
    todayOverMinor: 0,
    weekOverMinor: 0,
    horizon: today,
    days: 1,
    weekDays: 1,
    dayRateMinor: 0,
    spentTodayMinor: 0,
    spendableMinor: 0,
    goingMinor: 0,
    reservedMinor: 0,
    parts: { spendable: [], leftOut, going: [], reserved: [] },
  };
  if (counting.length === 0) return empty;

  const perAccount = balances(counting, txs, today);
  const spendable = counting.map((a) => ({ accountId: a.id, minor: perAccount.get(a.id) ?? 0 }));
  const spendableMinor = spendable.reduce((s, p) => s + p.minor, 0);

  const main = mainIncomeOf(inCurrency, txs, currency, today);
  const waiting = main !== undefined && main.due <= today;
  const horizon = waiting ? today : horizonOf(today, main);

  // Bookings the "counts once" rule looks at: what is booked from three days back, plus the planned occurrences.
  const recent: BookingLike[] = txs.filter((x) => x.date >= addDaysStr(today, -3));
  const going: FreeGoing[] = [];
  /** The repeating expenses' occurrences counted in "going". */
  const planned: BookingLike[] = [];
  const anchors = seriesAnchors(txs);
  for (const head of txs) {
    if (!head.repeat || head.kind !== 'expense' || isTransfer(head)) continue;
    if (!countingIds.has(head.accountId)) continue;
    const root = head.repeatOf ?? head.id;
    const anchor = seriesAnchor(head, anchors);
    let date = occurrenceDue(head);
    // A first booking dated after today is not in the balance yet: it goes out on its own date.
    if (head.date > today && date <= horizon) {
      going.push({
        date,
        minor: head.amountMinor,
        label: head.payee ?? '',
        source: 'repeat',
        ref: root,
      });
      recent.push({ ...head, date });
      planned.push({ ...head, date });
    }
    for (let i = 0; i < MAX_PER_SERIES; i++) {
      date = nextRepeatDate(date, head.repeat, anchor);
      if (date > horizon) break;
      // A missed occurrence is booked at the next start; until then it lands on today.
      const at = date < today ? today : date;
      going.push({
        date: at,
        minor: head.amountMinor,
        label: head.payee ?? '',
        source: 'repeat',
        ref: root,
      });
      recent.push({ ...head, date });
      planned.push({ ...head, date });
    }
  }
  // A one-off expense dated after today is not in the balance yet: it goes out on its own date.
  for (const x of txs) {
    if (x.repeat || x.kind !== 'expense' || isTransfer(x)) continue;
    if (!countingIds.has(x.accountId) || x.date <= today || x.date > horizon) continue;
    going.push({
      date: x.date,
      minor: x.amountMinor,
      label: x.payee ?? '',
      source: 'scheduled',
      ref: x.id,
    });
    planned.push(x);
  }
  for (const c of charges) {
    if (c.date < today || c.date > horizon) continue;
    if (chargeCovered(c, recent)) continue;
    going.push({
      date: c.date,
      minor: c.amountMinor,
      label: c.name,
      source: 'subscription',
      ref: c.subscriptionId,
    });
  }
  // A booking pays at most one invoice (the earliest deadline first), and only once it has happened.
  const paidWith = new Set<BookingLike>();
  const booked = txs.filter((b) => b.date <= today);
  for (const inv of invoices) {
    if (inv.dueDate > horizon) continue;
    const paid = booked.find((b) => !paidWith.has(b) && paidByBooking(inv, b, today));
    if (paid) {
      paidWith.add(paid);
      continue;
    }
    // A planned expense in "going" already that stands for this invoice (it would pay it, or same payee and amount
    // with its date in the invoice's window) counts once; again one invoice per occurrence.
    const payee = normalizePayee(inv.payee);
    const stands = planned.find(
      (b) =>
        !paidWith.has(b) &&
        (paidByBooking(inv, b) ||
          (payee !== '' &&
            (b.amountMinor === inv.amountMinor || b.amountMinor === inv.plainMinor) &&
            inInvoiceWindow(inv, b.date) &&
            normalizePayee(b.payee ?? '') === payee)),
    );
    if (stands) {
      paidWith.add(stands);
      continue;
    }
    going.push({
      date: inv.dueDate < today ? today : inv.dueDate,
      minor: inv.amountMinor,
      label: inv.payee,
      source: 'invoice',
      ref: inv.id,
      ...(inv.dueDate < today ? { overdue: true, due: inv.dueDate } : {}),
    });
  }
  going.sort((a, b) => a.date.localeCompare(b.date) || a.label.localeCompare(b.label));
  const goingMinor = going.reduce((s, g) => s + g.minor, 0);

  const reserved = input.reserves
    .filter((r) => r.currency === currency && r.accountId && countingIds.has(r.accountId))
    .map((r) => ({ goalId: r.goalId, minor: r.amountMinor, accountId: r.accountId! }));
  const reservedMinor = reserved.reduce((s, r) => s + r.minor, 0);

  const freeMinor = spendableMinor - goingMinor - reservedMinor;
  const spentTodayMinor = txs
    .filter(
      (x) =>
        x.date === today &&
        x.kind === 'expense' &&
        !isTransfer(x) &&
        countingIds.has(x.accountId) &&
        !isPlannedItem(x, charges, invoices),
    )
    .reduce((s, x) => s + x.amountMinor, 0);

  const days = daysBetween(today, horizon) + 1;
  const dayRateMinor = Math.max(0, Math.floor((freeMinor + spentTodayMinor) / days));
  const rawToday = dayRateMinor - spentTodayMinor;
  // The week's last day: Sunday (weeks from Monday) or Saturday (weeks from Sunday), never past the horizon.
  const iso = isoWeekday(today);
  const weekEnd = addDaysStr(today, input.weekStart === 7 ? (13 - iso) % 7 : 7 - iso);
  const lastWeekDay = weekEnd < horizon ? weekEnd : horizon;
  const afterToday = daysBetween(today, lastWeekDay);
  const rawWeek = rawToday + dayRateMinor * afterToday;
  // Clamped at 0 for the figure; what went past 0 is kept on its own ("12,90 € fehlen"), never subtracted elsewhere.
  const todayMinor = Math.max(0, rawToday);
  const weekMinor = Math.max(0, rawWeek);

  const mainIncome = main
    ? {
        root: main.root,
        due: main.due,
        amountMinor: main.head.amountMinor,
        ...(main.head.categoryId ? { categoryId: main.head.categoryId } : {}),
      }
    : undefined;
  const base = {
    noBalance: noBalanceSet(counting, txs, today),
    lastDay: !waiting && horizon === today,
    noIncome: !main,
    freeMinor,
    todayMinor,
    weekMinor,
    todayOverMinor: Math.max(0, -rawToday),
    weekOverMinor: Math.max(0, -rawWeek),
    horizon,
    days,
    weekDays: afterToday + 1,
    dayRateMinor,
    spentTodayMinor,
    spendableMinor,
    goingMinor,
    reservedMinor,
    ...(mainIncome ? { mainIncome } : {}),
    parts: { spendable, leftOut, going, reserved },
  };
  if (waiting) {
    // Only what is there: what is due up to today goes (the horizon is today), never below 0.
    return {
      ...base,
      state: 'waiting',
      todayOverMinor: 0,
      weekOverMinor: 0,
      stillThereMinor: Math.max(0, freeMinor),
    };
  }
  const state: FreeState =
    freeMinor < 0
      ? 'belowZero'
      : freeMinor === 0
        ? 'zero'
        : rawToday <= 0
          ? 'todayUsedUp'
          : 'normal';
  return { ...base, state };
}

/** Period rest (CONCEPT §1.1): max(0, Noch frei – or Noch da while waiting) just before the main income is settled. */
export function periodRestAt(input: FreeInput): number {
  const r = computeFree(input);
  if (r.state === 'noAccount') return 0;
  return Math.max(0, r.state === 'waiting' ? (r.stillThereMinor ?? 0) : r.freeMinor);
}
