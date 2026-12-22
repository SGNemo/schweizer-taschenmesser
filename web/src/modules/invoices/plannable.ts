/**
 * Open invoices as a source of the planner (`contributions.plannable`, docs/design/plan/CONCEPT.md §4):
 * „<Empfänger> bezahlen“, 10 minutes, priority 2 (3 while a reminder is noted), due date = hard (it must be paid
 * by then; a noted reminder's own deadline replaces it: `dunnedDueDate ?? dueDate`). Only invoices due within the
 * planned days (or overdue) are listed. A tick in the plan pays the invoice as of today (`onDone` = `markPaid`, planner
 * day room 3, CONCEPT-LINKS L1 – this supersedes „invoices have no `onDone`“ and „money rows get an action, never a
 * tick“); the row keeps its `action` „Bezahlt …“ for a part payment or another date, a route to this module's own pay
 * step (docs/design/planner-hub/CONCEPT-LINKS.md §2, L5–L7). No `onAssign`. A paid invoice simply leaves the list. The links the
 * invoice carries (the mail it came from, the reminder's mail) are handed over for display. Switch: `showInPlan`.
 */
import { doneAtOn } from '@/core/plan/doneAt';
import { live } from '@/core/db/live';
import { notDeleted, untouchedSinceCreated } from '@/core/db/repo';
import { linkEntries } from '@/core/entitylinks';
import { formatMoney } from '@/core/money';
import type { PlannableItem, PlannableSource } from '@/core/modules/types';
import { getSettings } from '@/core/settings/settings';
import { formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import { markOpen, markPaid } from './actions';
import { remainingMinor } from './logic';
import { invoiceRepo } from './repo';
import type { Invoice } from './schema';
import type { ReturnFrom } from '@/core/entitylinks/returnTo';
import { settings } from './settings';
import { tInvoices } from '@/strings.invoices';

export const PAY_MINUTES = 10;
export const PAY_PRIORITY = 2;
/** While a reminder is noted the invoice goes first among the things of its day. */
export const DUNNED_PRIORITY = 3;

/**
 * The route of the invoice's own pay step. The page treats every parameter as untrusted and only opens the step;
 * `from` (a key of `returnTo.ts`) lets „Bezahlt“ hand the person back to where they came from.
 */
export const payRoute = (id: string, from?: ReturnFrom): string =>
  `/invoices?open=${encodeURIComponent(id)}&do=pay${from ? `&from=${from}` : ''}`;

/** The day the invoice must be paid by: the noted reminder's deadline, else the invoice's own. */
export const hardDue = (i: { dueDate: string; dunnedDueDate?: string }): string =>
  i.dunnedDueDate ?? i.dueDate;

/**
 * „Mahnung · 92,40 € bis 13.10.“: a noted payment reminder as the plan row's detail line (the title stays
 * „<Empfänger> bezahlen“, so the planner head's next step reads plainly). The new amount and deadline come from
 * the fields the reminder wrote (`dunnedAmountMinor`, `dunnedDueDate`, since version 5) – in the language and
 * format of now. A reminder noted before has only its note line: that line is still read (matched by its own
 * prefix, so the person's own note text never appears; written in another language: just „Mahnung“). Amount and
 * due date of the invoice stay.
 */
export function planDetail(i: {
  dunningLevel?: number;
  dunnedAt?: string;
  dunnedDueDate?: string;
  dunnedAmountMinor?: number;
  currency?: string;
  note?: string;
}): string | undefined {
  if (!i.dunningLevel || !i.dunnedAt) return undefined;
  if (i.dunnedDueDate || i.dunnedAmountMinor) {
    const amount = i.dunnedAmountMinor ? formatMoney(i.dunnedAmountMinor, i.currency) : undefined;
    const until = i.dunnedDueDate ? formatDay(i.dunnedDueDate, 'd. MMM') : undefined;
    return tInvoices.planDunned(
      amount && until
        ? tInvoices.planDunnedUntil(amount, until)
        : (amount ?? tInvoices.planDunnedBy(until!)),
    );
  }
  const prefix = t.quickCapture
    .dunningNote(formatDay(i.dunnedAt, 'dd.MM.yyyy'), '\u0000')
    .split('\u0000')[0]!;
  const last = (i.note ?? '').split('\n').at(-1) ?? '';
  return tInvoices.planDunned(last.startsWith(prefix) ? last.slice(prefix.length) : undefined);
}

/**
 * The plan row's detail (QA 7 P22): a noted reminder as before; else the amount – „132,50 €“, after a part payment
 * „82,50 € offen von 132,50 €“ as on the invoice itself. The planner hides it with the other amounts (reading aid).
 */
const detailOf = (i: Parameters<typeof planDetail>[0] & Parameters<typeof remainingMinor>[0]) => {
  const dunned = planDetail(i);
  if (dunned) return { detail: dunned };
  const money = (minor: number) => formatMoney(minor, i.currency);
  const rest = remainingMinor(i);
  return {
    detail:
      rest < i.amountMinor
        ? tInvoices.ext.detail.rest(money(rest), money(i.amountMinor))
        : money(i.amountMinor),
  };
};

/** An open next invoice of the series changed since it was created: `markOpen` would remove it. */
const changedSuccessor = (
  all: readonly (Pick<Invoice, 'repeatOf' | 'status'> &
    Parameters<typeof untouchedSinceCreated>[0])[],
  id: string,
): boolean =>
  all.some((n) => n.repeatOf === id && n.status === 'open' && !untouchedSinceCreated(n));

const source: PlannableSource = {
  async list(ctx) {
    const prefs = await getSettings('module.invoices', settings.schema, settings.defaults);
    if (!prefs.showInPlan) return [];
    const open = await live(
      invoiceRepo.table.where('dueDate').belowOrEqual(ctx.until),
      (i) => i.status === 'open',
    ).toArray();
    const items: PlannableItem[] = [];
    for (const i of open) {
      // Display only: where the invoice came from and which mail the reminder was (two indexed reads each).
      const links = (await linkEntries({ module: 'invoices', id: i.id }))
        .filter((e) => e.direction === 'out')
        .map(({ link: { to, rel, label, on } }) => ({ to, rel, label, ...(on ? { on } : {}) }));
      items.push({
        id: i.id,
        kind: 'invoice',
        title: tInvoices.planTitle(i.payee),
        ...detailOf(i),
        to: `/invoices?open=${encodeURIComponent(i.id)}`,
        durationMin: PAY_MINUTES,
        priority: i.dunningLevel ? DUNNED_PRIORITY : PAY_PRIORITY,
        // The planner takes the earlier of this and a hard deadline the person set on the plan row.
        due: { date: hardDue(i), hard: true },
        action: { label: tInvoices.planAction, to: payRoute(i.id, 'plan') },
        ...(links.length ? { links } : {}),
        createdAt: i.createdAt,
      });
    }
    return items;
  },
  /**
   * Ticked in the plan: paid in full, as of today – the same step as the module's own (finance books the open rest, a
   * series gets its next invoice). Called inside the planner's undoable action, whose replay takes all of it back. Not
   * `payWithUndo`: that brings its own toast and undo. An invoice paid meanwhile stays as it is.
   */
  async onDone(id) {
    const i = await invoiceRepo.get(id);
    if (i && notDeleted(i) && i.status === 'open') await markPaid(id);
  },
  // „Geschafft“ (planner day room 5): paid on `day` (`paidAt`). Reopened only without part payments and while the next
  // invoice it brought is untouched – `markOpen` removes that one.
  async listDone(day) {
    const prefs = await getSettings('module.invoices', settings.schema, settings.defaults);
    if (!prefs.showInPlan) return [];
    const all = (await invoiceRepo.active().toArray()).filter(notDeleted);
    return all
      .filter((i) => i.status === 'paid' && i.paidAt === day)
      .map((i) => {
        const keep = !!i.payments?.length || changedSuccessor(all, i.id);
        const at = doneAtOn(i.updatedAt, day);
        return {
          key: i.id,
          title: tInvoices.planTitle(i.payee),
          ...(keep ? { reopen: false as const } : {}),
          // the way's cairn (living scenes, package 3): the paid row's own time, when it is of that day
          ...(at !== undefined ? { doneAt: at } : {}),
        };
      });
  },
  async onReopen(id) {
    const i = await invoiceRepo.get(id);
    if (!i || !notDeleted(i) || i.status !== 'paid' || i.payments?.length) return;
    if (changedSuccessor(await invoiceRepo.active().toArray(), id)) return;
    await markOpen(id);
  },
  doneNote: () => ({ one: tInvoices.planDoneNote, many: tInvoices.planDoneNoteMany }),
};

export default source;
