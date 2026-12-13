import { describe, expect, it } from 'vitest';
import { convert, currencies, currencyLabel, formatRate, parseRates } from './logic';

const answer = {
  amount: 1,
  base: 'EUR',
  date: '2026-09-29',
  rates: { USD: 1.25, JPY: 160, CHF: 0.95 },
};

describe('currency logic', () => {
  it('reads the Frankfurter answer and adds EUR', () => {
    const r = parseRates(answer)!;
    expect(r.date).toBe('2026-09-29');
    expect(r.rates.EUR).toBe(1);
    expect(currencies(r)).toEqual(['CHF', 'EUR', 'JPY', 'USD']);
  });

  it('rejects malformed answers', () => {
    for (const bad of [
      null,
      {},
      { date: 'heute', rates: { USD: 1 } },
      { date: '2026-09-29', rates: {} },
      { date: '2026-09-29', rates: { USD: -1 } },
      'x',
    ])
      expect(parseRates(bad)).toBeUndefined();
  });

  it('converts through EUR in both directions', () => {
    const r = parseRates(answer)!;
    expect(convert(100, 'EUR', 'USD', r)).toBe(125);
    expect(convert(125, 'USD', 'EUR', r)).toBe(100);
    expect(convert(160, 'JPY', 'USD', r)).toBeCloseTo(1.25);
    expect(convert(1, 'EUR', 'XXX', r)).toBeUndefined();
  });
});

describe('rate display', () => {
  it('shows 4–6 significant digits instead of two decimals', () => {
    expect(formatRate(1.08423)).toBe('1,08423');
    expect(formatRate(0.00612345)).toBe('0,00612345');
    expect(formatRate(162.3456)).toBe('162,346');
    expect(formatRate(1)).toBe('1,000');
  });
  it('names currencies in the app language', () => {
    expect(currencyLabel('USD', 'de')).toBe('USD – US-Dollar');
    expect(currencyLabel('USD', 'en')).toBe('USD – US Dollar');
  });
});
