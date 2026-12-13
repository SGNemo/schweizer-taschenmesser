import type { SupporterTier } from '../../../packages/supporter-codes/src/index.ts';

/** "Kuchen" from this amount on (display only, nothing is unlocked by it). Unknown currency → kaffee. */
const KUCHEN_FROM: Readonly<Record<string, number>> = {
  EUR: 10,
  USD: 10,
  GBP: 9,
  CHF: 10,
  CAD: 14,
  AUD: 15,
  SEK: 110,
  NOK: 110,
  DKK: 75,
  PLN: 45,
  CZK: 250,
  JPY: 1500,
};

/**
 * Amount string → number, or null when it is not a plain amount. Accepts a decimal comma or point
 * and thousands separators ("1,234.50", "1.234,50", "1 234,50", "1,234,567"). With both separators
 * the last one is the decimal sign; a single separator followed by exactly three digits (after
 * 1–3 leading digits, not "0") counts as thousands, anything else as the decimal sign.
 */
export function parseAmount(raw: string): number | null {
  const s = raw.replace(/[\s\u00a0\u202f']/g, '');
  if (!/^[.,]?\d[\d.,]*$/.test(s)) return null;
  const last = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (last < 0) return Number(s);

  const decimalSign = s[last]!;
  const other = decimalSign === '.' ? ',' : '.';
  const count = (c: string) => s.split(c).length - 1;
  const asThousands = (t: string) => /^\d{1,3}([.,]\d{3})+$/.test(t);

  // Both separators: the last is the decimal sign, the other one only groups thousands.
  if (s.includes(other)) {
    if (count(decimalSign) !== 1) return null;
    const [whole = '', fraction = ''] = s.split(decimalSign);
    if (!asThousands(whole) || !/^\d+$/.test(fraction)) return null;
    return Number(`${whole.split(other).join('')}.${fraction}`);
  }
  // One kind only: repeated → thousands; once → thousands only if it looks like a group.
  if (count(decimalSign) > 1) return asThousands(s) ? Number(s.split(decimalSign).join('')) : null;
  const [whole = '', fraction = ''] = s.split(decimalSign);
  if (fraction.length === 3 && /^[1-9]\d{0,2}$/.test(whole)) return Number(whole + fraction);
  return Number(`${whole || '0'}.${fraction}`);
}

/** Tier for an amount string, or null when the amount is not a positive number. */
export function tierOf(
  amount: string,
  currency: string,
): Exclude<SupporterTier, 'developer'> | null {
  const value = parseAmount(amount);
  if (value === null || !Number.isFinite(value) || value <= 0) return null;
  const limit = KUCHEN_FROM[currency.toUpperCase()];
  return limit !== undefined && value >= limit ? 'kuchen' : 'kaffee';
}
