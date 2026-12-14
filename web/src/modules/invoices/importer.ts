import { parseDateInput } from '@/core/io/dates';
import {
  formatMoney,
  formatMoneyInput,
  mainCurrency,
  parseMoney,
  withCurrency,
} from '@/core/money';
import type { ImporterRuntime, ImportParseResult, ImportInput } from '@/core/importer/types';
import { formatDay } from '@/core/time/dates';
import { mailCandidates } from '@/core/importer/mail';
import { t } from '@/strings';
import { tOnboarding } from '@/strings.onboarding';
import { invoiceRepo } from './repo';
import { tInvoices } from '@/strings.invoices';

const keyOf = (payee: string, amountMinor: number, dueDate: string) =>
  `${payee.trim().toLowerCase()}|${amountMinor}|${dueDate}`;

function fromMail(input: ImportInput): ImportParseResult {
  const m = t.onboarding.mail;
  const { candidates, skipped } = mailCandidates(input, 'invoice', (f, note) => {
    if (f.amountMinor === undefined) return 'skip';
    const due = f.date ?? f.mailDate;
    return {
      collection: 'invoice',
      data: {
        payee: f.title,
        amountMinor: f.amountMinor,
        ...withCurrency(mainCurrency()),
        dueDate: due,
        status: 'open',
        note,
      },
      label: f.title,
      detail: tInvoices.importDetail(formatMoney(f.amountMinor), formatDay(due, 'd. MMM yyyy')),
      dedupeKey: keyOf(f.title, f.amountMinor, due),
      ...(f.date ? {} : { warning: m.dueUnclear }),
    };
  });
  return { candidates, notes: skipped > 0 ? [m.noAmount(skipped)] : [] };
}

const runtime: ImporterRuntime = {
  parse(id, input) {
    if (id === 'mail') return fromMail(input);
    if (input.kind !== 'form') return { candidates: [], notes: [] };
    const v = input.values;
    const payee = (v.payee ?? '').trim();
    const amount = parseMoney(v.amount ?? '');
    const due = parseDateInput(v.due ?? '');
    if (!payee) return { candidates: [], notes: [tOnboarding.required] };
    if (amount === undefined || amount < 1)
      return { candidates: [], notes: [t.onboarding.invoices.badAmount(formatMoneyInput(4990))] };
    if (!due) return { candidates: [], notes: [t.onboarding.invoices.badDate] };
    const reference = (v.reference ?? '').trim();
    return {
      candidates: [
        {
          collection: 'invoice',
          data: {
            payee,
            amountMinor: amount,
            ...withCurrency(mainCurrency()),
            dueDate: due,
            status: 'open',
            ...(reference ? { reference } : {}),
          },
          label: payee,
          detail: tInvoices.importDetail(formatMoney(amount), formatDay(due, 'd. MMM yyyy')),
          dedupeKey: keyOf(payee, amount, due),
        },
      ],
      notes: [],
    };
  },
  async existingKeys() {
    const rows = await invoiceRepo.active().toArray();
    return new Set(rows.map((r) => keyOf(r.payee, r.amountMinor, r.dueDate)));
  },
};

export default runtime;
