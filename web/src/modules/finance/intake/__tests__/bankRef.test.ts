import { describe, expect, it } from 'vitest';
import type { BankTransaction } from '@/core/io/bank';
import { isKeyRef, occurrenceKeys, refOf } from '../bankRef';

const coffee: BankTransaction = {
  date: '2026-11-10',
  amountMinor: -320,
  currency: 'EUR',
  payee: 'Café',
  purpose: 'Karte',
};

describe('refOf', () => {
  it("the bank's reference wins", async () => {
    expect(await refOf({ ...coffee, bankRef: 'FITID-1' }, 1)).toBe('FITID-1');
  });
  it('without one: a stable `key:` hash per row that differs for the second equal row (#2)', async () => {
    const a = await refOf(coffee, 1);
    expect(a).toMatch(/^key:[0-9a-f]{32}$/);
    expect(isKeyRef(a)).toBe(true);
    expect(await refOf({ ...coffee }, 1)).toBe(a);
    expect(await refOf(coffee, 2)).not.toBe(a);
  });
  it('the occurrence number counts equal keys, not the row index', () => {
    const other = { ...coffee, payee: 'Kiosk' };
    expect(occurrenceKeys([coffee, other, coffee]).map((k) => k.n)).toEqual([1, 1, 2]);
  });
});
