/**
 * Recording in the card "Geld" (CONCEPT §3): the amount first, an optional word after it is the payee. Uses the quick
 * capture's parser (`$` prefix = finance), the import's category order and the categories used most lately.
 */
import { compareText } from '@/core/i18n/format';
import { DEFAULT_CURRENCY } from '@/core/money';
import { addDaysStr, parseDate } from '@/core/time/dates';
import { parseCapture } from '@/quickCapture/parser';
import { keywordCategory } from './categoryHints';
import { lastUsedFor } from './logic';
import { findRule, type BankRule } from './rules';
import type { Transaction } from './schema';

export type CaptureRead =
  | { ok: true; amountMinor: number; payee?: string }
  | { ok: false; reason: 'unreadable' }
  | { ok: false; reason: 'currency'; currency: string };

/** "12,90", "12.90", "12,90 Bäcker", "1.234,56" → an amount (and a payee); "Bäcker" alone → unreadable. */
export function readCapture(text: string, today: string): CaptureRead {
  const raw = text.trim();
  if (!raw) return { ok: false, reason: 'unreadable' };
  const r = parseCapture(`$ ${raw}`, { now: parseDate(today), defaultType: 'finance' });
  const f = r.fields;
  if (!f.amountMinor || f.amountMinor < 1) return { ok: false, reason: 'unreadable' };
  if (f.currency && f.currency !== DEFAULT_CURRENCY)
    return { ok: false, reason: 'currency', currency: f.currency };
  // Without a word the parser falls back to the whole text as its title: that is no payee.
  const title = f.title.trim();
  const payee = /^[\d.,\s€+-]*$/.test(title) ? '' : title;
  return { ok: true, amountMinor: f.amountMinor, ...(payee ? { payee } : {}) };
}

type TxLike = Pick<
  Transaction,
  'kind' | 'payee' | 'categoryId' | 'accountId' | 'amountMinor' | 'date'
> & {
  createdAt: number;
};

/**
 * The category for a typed word, in the import's order: own rule → the payee's last category → keyword table.
 * Without a word: none.
 */
export function guessCategory(
  payee: string | undefined,
  ctx: { rules: readonly BankRule[]; txs: readonly TxLike[]; categoryIds: ReadonlySet<string> },
): string | undefined {
  if (!payee?.trim()) return undefined;
  const known = (id: string | undefined) => (id && ctx.categoryIds.has(id) ? id : undefined);
  return (
    known(findRule(ctx.rules, { payee })?.categoryId) ??
    known(lastUsedFor(ctx.txs, payee, 'expense')?.categoryId) ??
    known(keywordCategory({ payee, kind: 'expense' }))
  );
}

/** The `n` categories used most by expenses of the last 30 days; ties: most recently used, then name. */
export function topCategories(
  txs: readonly (Pick<Transaction, 'kind' | 'categoryId' | 'date' | 'transferId'> & {
    createdAt: number;
  })[],
  categories: readonly { id: string; name: string; kind: string }[],
  today: string,
  n = 3,
): { id: string; name: string }[] {
  const from = addDaysStr(today, -29);
  const names = new Map(categories.filter((c) => c.kind === 'expense').map((c) => [c.id, c.name]));
  const stats = new Map<string, { count: number; last: string; at: number }>();
  for (const x of txs) {
    if (x.kind !== 'expense' || x.transferId || !x.categoryId || !names.has(x.categoryId)) continue;
    if (x.date < from || x.date > today) continue;
    const s = stats.get(x.categoryId) ?? { count: 0, last: '', at: 0 };
    s.count++;
    if (x.date > s.last || (x.date === s.last && x.createdAt > s.at)) {
      s.last = x.date;
      s.at = x.createdAt;
    }
    stats.set(x.categoryId, s);
  }
  return [...stats]
    .sort(
      ([a, sa], [b, sb]) =>
        sb.count - sa.count ||
        sb.last.localeCompare(sa.last) ||
        sb.at - sa.at ||
        compareText(names.get(a)!, names.get(b)!),
    )
    .slice(0, n)
    .map(([id]) => ({ id, name: names.get(id)! }));
}
