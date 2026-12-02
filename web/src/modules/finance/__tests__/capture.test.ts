import { describe, expect, it } from 'vitest';
import { guessCategory, readCapture, topCategories } from '../capture';

const TODAY = '2026-11-12';

describe('readCapture', () => {
  it.each([
    ['12,90', 1290, undefined],
    ['12.90', 1290, undefined],
    ['12,90 Bäcker', 1290, 'Bäcker'],
    // The field's example (QA 7 G5): the word may come first.
    ['Tanken 62,40', 6240, 'Tanken'],
    ['1.234,56', 123456, undefined],
  ])('%s', (text, amount, payee) => {
    const r = readCapture(text, TODAY);
    expect(r).toMatchObject({ ok: true, amountMinor: amount });
    if (r.ok) expect(r.payee).toBe(payee);
  });
  it('a word alone is no amount', () => {
    expect(readCapture('Bäcker', TODAY)).toEqual({ ok: false, reason: 'unreadable' });
    expect(readCapture('', TODAY)).toEqual({ ok: false, reason: 'unreadable' });
  });
  it('refuses an amount in another currency like the quick capture', () => {
    expect(readCapture('12 USD Kino', TODAY)).toMatchObject({
      ok: false,
      reason: 'currency',
      currency: 'USD',
    });
  });
});

describe('guessCategory', () => {
  const categoryIds = new Set(['food', 'fun', 'cat-groceries', 'own']);
  const txs = [
    {
      kind: 'expense' as const,
      payee: 'Bäcker',
      categoryId: 'fun',
      accountId: 'a',
      amountMinor: 1,
      date: '2026-11-01',
      createdAt: 1,
    },
  ];
  it('own rule first', () => {
    expect(
      guessCategory('Bäcker', {
        rules: [{ id: 'r', match: 'backer', categoryId: 'own' }],
        txs,
        categoryIds,
      }),
    ).toBe('own');
  });
  it('then the payee’s last category', () => {
    expect(guessCategory('Bäcker', { rules: [], txs, categoryIds })).toBe('fun');
  });
  it('no word, no category', () => {
    expect(guessCategory(undefined, { rules: [], txs, categoryIds })).toBeUndefined();
  });
});

describe('topCategories', () => {
  const cats = [
    { id: 'a', name: 'Alpha', kind: 'expense' },
    { id: 'b', name: 'Beta', kind: 'expense' },
    { id: 'c', name: 'Gamma', kind: 'expense' },
    { id: 'd', name: 'Delta', kind: 'expense' },
  ];
  const e = (categoryId: string, date: string, createdAt = 1) => ({
    kind: 'expense' as const,
    categoryId,
    date,
    createdAt,
  });
  it('most used in 30 days; ties by most recent, then name', () => {
    const r = topCategories(
      [
        e('a', '2026-11-01'),
        e('a', '2026-11-02'),
        e('b', '2026-11-10'),
        e('c', '2026-11-10'),
        e('d', '2026-10-01'),
        e('d', '2026-10-02'),
      ],
      cats,
      TODAY,
    );
    expect(r.map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});
