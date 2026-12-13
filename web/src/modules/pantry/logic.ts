import { capitalize, compareText } from '@/core/i18n/format';
import { daysBetween, formatDay } from '@/core/time/dates';
import { pastDay } from '@/core/time/due';
import type { PantryItem } from './schema';
import { tPantry } from '@/strings.pantry';

export type ExpiryState = 'expired' | 'soon' | 'ok' | 'none';

/** Days until the best-before date (negative = expired); undefined without a date. */
export const daysLeft = (item: Pick<PantryItem, 'expires'>, today: string): number | undefined =>
  item.expires ? daysBetween(today, item.expires) : undefined;

/**
 * The page's best-before line. An expired item names its day like every overdue label (N08,
 * `core/time/due.ts`): „MHD war Mo.“ within the last week, the date before that – never a count
 * of days that grows every day.
 */
export function expiryText(
  item: Pick<PantryItem, 'expires'>,
  today: string,
  soonDays: number,
  /** Phone (0b-8 follow-up 15): without the weekday, so "Wird knapp" fits beside it and the label keeps two lines. */
  opts: { weekday?: boolean } = {},
): string | null {
  const d = daysLeft(item, today);
  if (d === undefined) return null;
  if (d < 0) return capitalize(tPantry.expiredOn(pastDay(item.expires!, today)));
  if (d === 0) return tPantry.today;
  if (d <= soonDays) return tPantry.inDays(d);
  // Short weekday date like every other list; the year only when it is not this one.
  const day = item.expires!.slice(0, 4) === today.slice(0, 4) ? 'd. MMM' : 'd. MMM yyyy';
  const pattern = opts.weekday === false ? day : `EEE, ${day}`;
  return tPantry.until(formatDay(item.expires!, pattern));
}

/** Empty stock never expires: there is nothing left that could spoil. */
export function expiryState(item: PantryItem, today: string, soonDays: number): ExpiryState {
  const d = daysLeft(item, today);
  if (d === undefined || item.count === 0) return 'none';
  if (d < 0) return 'expired';
  return d <= soonDays ? 'soon' : 'ok';
}

/** Stock at or below the chosen minimum (also when it is used up and a minimum is set). */
export const needsRestock = (item: PantryItem): boolean =>
  item.minCount !== undefined ? item.count <= item.minCount : item.count === 0;

const RANK: Record<ExpiryState, number> = { expired: 0, soon: 1, ok: 2, none: 3 };

/** Expired first, then soon, then by date; items without a date by name. */
export function sortItems<T extends PantryItem>(
  items: readonly T[],
  today: string,
  soonDays: number,
): T[] {
  return [...items].sort(
    (a, b) =>
      RANK[expiryState(a, today, soonDays)] - RANK[expiryState(b, today, soonDays)] ||
      (a.expires ?? '9999').localeCompare(b.expires ?? '9999') ||
      compareText(a.name, b.name),
  );
}

export type Filter = 'all' | 'expiring' | 'restock';

export function applyFilter<T extends PantryItem>(
  items: readonly T[],
  f: Filter,
  today: string,
  soonDays: number,
): T[] {
  if (f === 'expiring')
    return items.filter((i) => ['expired', 'soon'].includes(expiryState(i, today, soonDays)));
  if (f === 'restock') return items.filter(needsRestock);
  return [...items];
}

/** Whole numbers only, 0 up to 9999; anything else is rejected. */
export function parseCount(text: string): number | undefined {
  const v = text.trim();
  if (!/^\d{1,4}$/.test(v)) return undefined;
  return Number(v);
}

/** The count with its unit, e.g. "2 kg"; `fallback` formats a bare count (the pieces wording). */
export const countLabel = (
  item: Pick<PantryItem, 'count' | 'unit'>,
  fallback: (n: number) => string,
): string => (item.unit ? `${item.count} ${item.unit}` : fallback(item.count));

/** Words that name a piece (pack, bottle, can …): "2 Packungen" is two pieces. */
const PIECE_UNIT =
  /^(x|×|stk\.?|st\.?|stück|pkg\.?|pack|packung(en)?|flasche(n)?|dose(n)?|glas|gläser)$/i;
/** Weights and volumes that convert into each other, as a factor of the base unit (g, ml). */
const MEASURE: Record<string, { base: string; factor: number }> = {
  g: { base: 'g', factor: 1 },
  kg: { base: 'g', factor: 1000 },
  ml: { base: 'ml', factor: 1 },
  l: { base: 'ml', factor: 1000 },
};

/**
 * How much a bought quantity adds to a stock counted in `unit` (the item's unit, none = pieces).
 * "3" or "2 Packungen" are pieces; "500 g" adds 500 to an item counted in g and 1 (one pack) to an item counted
 * in pieces; "1,5 kg" adds 1500 to an item in g. For a new item (`unit` undefined, `isNew`) a weight or volume
 * becomes its unit. Always at least 1, at most 9999.
 */
export function restockAmount(
  quantity: string | undefined,
  unit: string | undefined,
  isNew = false,
): { count: number; unit?: string } {
  const clamp = (n: number) => Math.min(9999, Math.max(1, Math.round(n)));
  const m = /^\s*(\d{1,6}(?:[.,]\d+)?)\s*([^\d\s][^\s]*)?\s*$/.exec(quantity ?? '');
  if (!m) return { count: 1 };
  const amount = Number(m[1]!.replace(',', '.'));
  const given = m[2]?.trim();
  if (!given || PIECE_UNIT.test(given)) return { count: clamp(amount) };
  const from = MEASURE[given.toLowerCase()];
  const to = unit ? MEASURE[unit.trim().toLowerCase()] : undefined;
  if (isNew) return from ? { count: clamp(amount), unit: given } : { count: 1 };
  if (unit && given.toLowerCase() === unit.trim().toLowerCase()) return { count: clamp(amount) };
  if (from && to && from.base === to.base)
    return { count: clamp((amount * from.factor) / to.factor) };
  // A weight or volume for a stock counted in pieces (or an unknown word): one pack was bought.
  return { count: 1 };
}

/** True when taking one away moved the stock from above the minimum down to it (or below). */
export const crossedMinimum = (item: PantryItem, next: number): boolean =>
  item.minCount !== undefined && item.count > item.minCount && next <= item.minCount;

/** EAN-8, UPC-A (12) or EAN-13 digits with a correct check digit. */
export function isEan(code: string): boolean {
  if (!/^\d{8}$|^\d{12,13}$/.test(code)) return false;
  const digits = [...code].map(Number);
  const check = digits.pop()!;
  // From the right (before the check digit) the weights are 3, 1, 3, 1 …
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 === 0 ? 3 : 1), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** The item that carries this barcode, if any. */
export const findByEan = <T extends Pick<PantryItem, 'ean'>>(
  items: readonly T[],
  code: string,
): T | undefined => items.find((i) => i.ean === code);

/** Stocked for the sign: at least the minimum when one is set, else at least one piece. */
const stocked = (item: Pick<PantryItem, 'count' | 'minCount'>): boolean =>
  item.minCount !== undefined ? item.count >= item.minCount : item.count > 0;

/**
 * The sign "Vorräte" (living scenes, package 8): the three storage places with the most items (ties: by `names`), top
 * board first, each as 0–3 jars = its share of stocked items in thirds (rounded). Fewer than three places with items:
 * the rest are empty boards (0). Only numbers – never a place's name.
 */
export function shelfJars(
  items: readonly Pick<PantryItem, 'place' | 'count' | 'minCount'>[],
  names: Readonly<Record<string, string>>,
): [number, number, number] {
  const by = new Map<string, { n: number; ok: number }>();
  for (const i of items) {
    const p = by.get(i.place) ?? { n: 0, ok: 0 };
    p.n++;
    if (stocked(i)) p.ok++;
    by.set(i.place, p);
  }
  const top = [...by.entries()]
    .sort(([a, x], [b, y]) => y.n - x.n || compareText(names[a] ?? a, names[b] ?? b))
    .slice(0, 3)
    .map(([, p]) => Math.round((p.ok / p.n) * 3));
  return [top[0] ?? 0, top[1] ?? 0, top[2] ?? 0];
}
