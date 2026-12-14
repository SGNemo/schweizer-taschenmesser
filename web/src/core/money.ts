import { useSyncExternalStore } from 'react';
import { decimalSeparator, formatWithMinus, numberFormat } from '@/core/i18n/format';

/**
 * Money is stored as integer minor units (1/100). Accounts, invoices, subscriptions and budgets carry an optional
 * ISO 4217 `currency`; a stored record without one is in the euro (`STORED_CURRENCY`), whatever the main currency
 * is: changing the main currency never changes what an existing record means. Nothing is ever converted.
 */
export const STORED_CURRENCY = 'EUR';

const KEY = 'tm-currency';
let main: string = readMain();
const listeners = new Set<() => void>();

function readMain(): string {
  try {
    const v = typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY);
    return v && isCurrencyCode(v) ? v : STORED_CURRENCY;
  } catch {
    return STORED_CURRENCY;
  }
}

/**
 * The main currency (Settings → Allgemein, setup "Grundlagen"; synced in the `core` settings, mirrored here for the
 * first paint by `core/settings/currency.ts`). New records get it, amounts without a currency of their own (list
 * prices, hourly rates, planner fields) are shown in it, and sums put it first. The euro until someone picks another.
 */
export const mainCurrency = (): string => main;

/** Takes a new main currency into the running app (the synced setting is written by `core/settings/currency.ts`). */
export function applyMainCurrency(code: string): void {
  const next = isCurrencyCode(code) ? code : STORED_CURRENCY;
  if (next === main) return;
  main = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // private mode: the synced setting brings it back at the next start
  }
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** The main currency; re-renders when it changes. */
export const useMainCurrency = (): string =>
  useSyncExternalStore(subscribe, mainCurrency, mainCurrency);

/** What a record stores for `code`: nothing for the euro (the meaning of no code), else the code itself. */
export const storedCurrency = (code: string): string | undefined =>
  code === STORED_CURRENCY ? undefined : code;

/** The `currency` part of a new record: `{}` for the euro, `{ currency }` for any other code. */
export const withCurrency = (code: string): { currency?: string } =>
  code === STORED_CURRENCY ? {} : { currency: code };

/** Sort order for currency codes: the main currency first, then by code. */
export const byMainCurrency = (a: string, b: string): number => {
  const m = mainCurrency();
  return a === m ? (b === m ? 0 : -1) : b === m ? 1 : a.localeCompare(b);
};

/** The choices the currency field offers; any other three-letter ISO code can be typed. */
export const CURRENCY_CHOICES = ['EUR', 'USD', 'MXN', 'GBP', 'CHF', 'BRL'] as const;

/** A usable ISO 4217 code: three capital letters that the platform knows as a currency. */
export function isCurrencyCode(code: string): boolean {
  if (!/^[A-Z]{3}$/.test(code)) return false;
  try {
    // `supportedValuesOf` lists the real codes; older engines only check the shape through Intl.
    const known = (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf?.(
      'currency',
    );
    if (known) return known.includes(code);
    new Intl.NumberFormat('en', { style: 'currency', currency: code });
    return true;
  } catch {
    return false;
  }
}

/** The currency of a stored record: its own code, or the euro when it has none (or an invalid one). */
export const currencyOf = (record?: { currency?: string | undefined } | string | null): string => {
  const code = typeof record === 'string' ? record : record?.currency;
  return code && isCurrencyCode(code) ? code : STORED_CURRENCY;
};

/** The currency an editor starts with: the record's own, or the main currency for a new one. */
export const editCurrency = (existing?: { currency?: string | undefined } | null): string =>
  existing ? currencyOf(existing) : mainCurrency();

/**
 * 1234 → "12,34 €" / "€12.34" (format region of this device), in the given currency (the main currency by default:
 * for amounts that carry none, such as list prices or hourly rates).
 * A negative amount carries the typographic minus ("−5,00 €"), the same sign the pages put before an
 * expense themselves, never the hyphen `Intl` prints.
 */
export const formatMoney = (minor: number, currency: string = mainCurrency()): string =>
  formatWithMinus(numberFormat({ style: 'currency', currency: currencyOf(currency) }), minor / 100);

/** Whole-unit amount for chart axes: 120000 → "1.200" / "1,200", -50000 → "−500". */
export const formatMoneyAxis = (minor: number): string =>
  formatWithMinus(numberFormat({ maximumFractionDigits: 0 }), minor / 100);

/** 1234 → "12,34" / "12.34" (for editing in an input; no thousands separators). */
export const formatMoneyInput = (minor: number): string =>
  numberFormat({ minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false }).format(
    minor / 100,
  );

/**
 * Parses user input such as "12,50", "1.234,56", "12.5", "1,234.56", "12 €" into minor units.
 * The format region's decimal mark is always decimal; the other mark groups thousands, except when it
 * appears once with at most two digits after it, so "12.50" also works in German and "12,50" in English.
 * Returns undefined for anything that is not a clean amount with at most two decimals.
 */
export function parseMoney(
  input: string,
  opts: { allowNegative?: boolean; decimal?: string } = {},
): number | undefined {
  // The typographic minus the app prints ("−5,00 €") reads back like the hyphen.
  // A currency code or the Swiss "Fr." before or after the amount ("CHF 12.50", "12,50 Fr.") is no part of it.
  let s = input
    .replace(/^\s*(?:[A-Za-z]{3}|s?fr\.)\s*|\s*(?:[A-Za-z]{3}|s?fr\.?)\s*$/gi, '')
    .replace(/[\s€$£¥\u00a0\u202f']/g, '')
    .replace(/^\u2212/, '-');
  if (!s) return undefined;
  let negative = false;
  if (s.startsWith('-')) {
    if (!opts.allowNegative) return undefined;
    negative = true;
    s = s.slice(1);
  }
  const decimal = opts.decimal ?? decimalSeparator();
  const group = decimal === ',' ? '.' : ',';
  // Every thousands group after the first has exactly three digits ("1.234.567", never "1.2.3").
  const groupsOk = (parts: string[]): boolean => parts.slice(1).every((p) => /^\d{3}$/.test(p));
  if (s.includes(',') && s.includes('.')) {
    // Both marks: the region's decimal mark must come last ("1.234,56" in German, "1,234.56" in English).
    if (s.lastIndexOf(decimal) < s.lastIndexOf(group)) return undefined;
    if (s.split(decimal).length > 2) return undefined;
    if (!groupsOk(s.split(decimal)[0]!.split(group))) return undefined;
    s = s.split(group).join('').replace(decimal, '.');
  } else if (s.includes(decimal)) {
    // Only the region's decimal mark: one of them, at most two digits after it ("12,50").
    const parts = s.split(decimal);
    if (parts.length !== 2 || parts[1]!.length > 2) return undefined;
    s = parts.join('.');
  } else if (s.includes(group)) {
    // Only the other mark: "12.5" / "12.50" is a decimal, "1.234" / "1.234.567" groups thousands.
    const parts = s.split(group);
    const isDecimal = parts.length === 2 && parts[1]!.length <= 2;
    if (!isDecimal && !groupsOk(parts)) return undefined;
    s = isDecimal ? parts.join('.') : parts.join('');
  }
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) return undefined;
  const minor = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(minor)) return undefined;
  // "-0" / "-0,00" is zero, never negative zero (which would format as "-0,00 €").
  return negative && minor !== 0 ? -minor : minor;
}

export const sumMinor = (values: Iterable<number>): number => {
  let total = 0;
  for (const v of values) total += v;
  return total;
};

/** Sums per currency; the main currency comes first, then by code. Nothing is converted. */
export function sumByCurrency(
  items: Iterable<{ amountMinor: number; currency?: string | undefined }>,
): Map<string, number> {
  const totals = new Map<string, number>();
  for (const i of items) {
    const c = currencyOf(i);
    totals.set(c, (totals.get(c) ?? 0) + i.amountMinor);
  }
  return new Map([...totals].sort(([a], [b]) => byMainCurrency(a, b)));
}

/** "1.200,00 € · 8.500,00 MXN" for sums per currency (just one amount when there is one currency). */
export const formatTotals = (totals: Map<string, number>): string =>
  [...totals].map(([currency, minor]) => formatMoney(minor, currency)).join(' · ') ||
  formatMoney(0);
