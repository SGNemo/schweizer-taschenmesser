/** Currency conversion on ECB reference rates (pure). Rates are "units of currency per 1 EUR". */
import { z } from 'zod';
import { formatNumber } from '@/core/i18n/format';
import type { Lang } from '@/core/i18n/lang';

export interface Rates {
  /** 'YYYY-MM-DD' of the reference rates. */
  date: string;
  rates: Record<string, number>;
}

const responseSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rates: z.record(z.string(), z.number().positive()),
});

/** Frankfurter answer (base EUR) → `Rates` including EUR itself; undefined for anything odd. */
export function parseRates(json: unknown): Rates | undefined {
  const parsed = responseSchema.safeParse(json);
  if (!parsed.success || Object.keys(parsed.data.rates).length === 0) return undefined;
  return { date: parsed.data.date, rates: { EUR: 1, ...parsed.data.rates } };
}

export function convert(amount: number, from: string, to: string, r: Rates): number | undefined {
  const a = r.rates[from];
  const b = r.rates[to];
  if (a === undefined || b === undefined) return undefined;
  return (amount / a) * b;
}

export const currencies = (r: Rates): string[] => Object.keys(r.rates).sort();

/** An exchange rate with 4–6 significant digits: 1.0842, 0.0061234, 162.345 (2 decimals hide too much). */
export const formatRate = (value: number): string =>
  formatNumber(value, { minimumSignificantDigits: 4, maximumSignificantDigits: 6 });

const displayNames = new Map<Lang, Intl.DisplayNames>();
/** "USD – US-Dollar" / "USD – US Dollar": the currency's name in the app language. */
export function currencyLabel(code: string, lang: Lang): string {
  try {
    let names = displayNames.get(lang);
    if (!names) {
      names = new Intl.DisplayNames([lang], { type: 'currency' });
      displayNames.set(lang, names);
    }
    return `${code} – ${names.of(code) ?? code}`;
  } catch {
    return code;
  }
}
