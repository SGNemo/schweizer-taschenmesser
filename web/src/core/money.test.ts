import { afterEach, describe, expect, it } from 'vitest';
import {
  applyMainCurrency,
  byMainCurrency,
  currencyOf,
  editCurrency,
  formatMoney,
  formatMoneyAxis,
  formatMoneyInput,
  formatTotals,
  isCurrencyCode,
  mainCurrency,
  parseMoney,
  storedCurrency,
  sumByCurrency,
  sumMinor,
  withCurrency,
} from './money';

describe('parseMoney', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12,50', 1250],
    ['12.5', 1250],
    ['12.50', 1250],
    ['0,99', 99],
    ['1.234,56', 123456],
    ['1.234', 123400],
    ['1.234.567,8', 123456780],
    ['1234.56', 123456],
    ['  12,50 € ', 1250],
    ['0', 0],
  ])('parses %s', (input, expected) => {
    expect(parseMoney(input)).toBe(expected);
  });

  it.each(['', 'abc', '12,345', '1,2,3', '12,5x', '--5', ',5', '1e3'])('rejects %s', (input) => {
    expect(parseMoney(input)).toBeUndefined();
  });

  it('only accepts negatives when allowed', () => {
    expect(parseMoney('-5,50')).toBeUndefined();
    expect(parseMoney('-5,50', { allowNegative: true })).toBe(-550);
  });

  it('requires three digits in every thousands group after the first (X32)', () => {
    expect(parseMoney('1.234.567')).toBe(123456700);
    expect(parseMoney('1.234.567,89')).toBe(123456789);
    expect(parseMoney('1,234,567', { decimal: '.' })).toBe(123456700);
    for (const input of ['1.2.3', '1.23.456', '1.2345', '1.2.3,45', '12.34.567,8']) {
      expect(parseMoney(input), input).toBeUndefined();
    }
    expect(parseMoney('1,2,3.45', { decimal: '.' })).toBeUndefined();
  });

  it('never returns negative zero (X32)', () => {
    for (const input of ['-0', '-0,00', '-0.00', '- 0']) {
      const v = parseMoney(input, { allowNegative: true });
      expect(v, input).toBe(0);
      expect(Object.is(v, -0), input).toBe(false);
    }
  });
});

describe('formatting', () => {
  it('formats euros the German way', () => {
    expect(formatMoney(123456).replace(/\s/g, ' ')).toBe('1.234,56 €');
    expect(formatMoney(-500).replace(/\s/g, ' ')).toBe('\u22125,00 €');
    expect(formatMoneyAxis(-50000)).toBe('\u2212500');
    expect(parseMoney(formatMoney(-500), { allowNegative: true })).toBe(-500);
    expect(formatMoneyAxis(120000)).toBe('1.200');
  });

  it('round-trips through the input format', () => {
    expect(formatMoneyInput(123456)).toBe('1234,56');
    for (const v of [0, 5, 99, 100, 123456, 100000000]) {
      expect(parseMoney(formatMoneyInput(v))).toBe(v);
    }
  });

  it('sums minor units exactly', () => {
    expect(sumMinor([10, 20, 30])).toBe(60);
    expect(sumMinor([])).toBe(0);
  });
});

describe('currencies', () => {
  it('knows valid ISO codes and falls back to the euro', () => {
    expect(isCurrencyCode('MXN')).toBe(true);
    expect(isCurrencyCode('mxn')).toBe(false);
    expect(isCurrencyCode('EURO')).toBe(false);
    expect(isCurrencyCode('ZZZ')).toBe(false);
    expect(currencyOf(undefined)).toBe('EUR');
    expect(currencyOf({ currency: 'USD' })).toBe('USD');
    expect(currencyOf({ currency: 'nonsense' })).toBe('EUR');
    expect(currencyOf(null)).toBe('EUR');
  });

  it('formats in the given currency and never converts', () => {
    expect(formatMoney(1234, 'USD')).toMatch(/12[.,]34/);
    expect(formatMoney(1234, 'USD')).toMatch(/\$|USD/);
    expect(formatMoney(1234)).toContain('€');
  });

  it('sums per currency, the euro first, and writes them side by side', () => {
    const totals = sumByCurrency([
      { amountMinor: 100, currency: 'MXN' },
      { amountMinor: 250 },
      { amountMinor: 50, currency: 'EUR' },
      { amountMinor: 900, currency: 'MXN' },
    ]);
    expect([...totals]).toEqual([
      ['EUR', 300],
      ['MXN', 1000],
    ]);
    expect(formatTotals(totals)).toContain(' · ');
    expect(formatTotals(new Map())).toContain('€');
  });

  it('parses an amount typed with a currency symbol', () => {
    expect(parseMoney('$12,50')).toBe(1250);
    expect(parseMoney('12.50 £')).toBe(1250);
  });
});

describe('main currency', () => {
  afterEach(() => applyMainCurrency('EUR'));

  it('is the euro until another one is picked, and ignores codes that are no currency', () => {
    expect(mainCurrency()).toBe('EUR');
    applyMainCurrency('CHF');
    expect(mainCurrency()).toBe('CHF');
    applyMainCurrency('nonsense');
    expect(mainCurrency()).toBe('EUR');
  });

  it('never changes what a stored record without a code means', () => {
    applyMainCurrency('CHF');
    expect(currencyOf({})).toBe('EUR');
    expect(currencyOf({ currency: 'CHF' })).toBe('CHF');
    // A new record starts in the main currency, an existing one in its own.
    expect(editCurrency(undefined)).toBe('CHF');
    expect(editCurrency({})).toBe('EUR');
    // What gets stored: nothing for the euro (as before), the code for anything else.
    expect(storedCurrency('EUR')).toBeUndefined();
    expect(storedCurrency('CHF')).toBe('CHF');
    expect(withCurrency('EUR')).toEqual({});
    expect(withCurrency('CHF')).toEqual({ currency: 'CHF' });
  });

  it('formats amounts without a currency of their own in it and puts it first in sums', () => {
    applyMainCurrency('CHF');
    expect(formatMoney(1234)).toContain('CHF');
    expect(formatTotals(new Map())).toContain('CHF');
    const totals = sumByCurrency([
      { amountMinor: 250 },
      { amountMinor: 100, currency: 'CHF' },
      { amountMinor: 900, currency: 'BRL' },
    ]);
    expect([...totals.keys()]).toEqual(['CHF', 'BRL', 'EUR']);
    expect(['USD', 'CHF', 'EUR'].sort(byMainCurrency)).toEqual(['CHF', 'EUR', 'USD']);
  });

  it('reads amounts typed with a currency code or the Swiss "Fr."', () => {
    expect(parseMoney('CHF 12.50', { decimal: '.' })).toBe(1250);
    expect(parseMoney("1'234.50 CHF", { decimal: '.' })).toBe(123450);
    expect(parseMoney('12,50 Fr.', { decimal: ',' })).toBe(1250);
    expect(parseMoney('CHF', { decimal: '.' })).toBeUndefined();
  });
});
