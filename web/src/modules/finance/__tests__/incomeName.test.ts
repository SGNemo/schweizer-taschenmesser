import { describe, expect, it } from 'vitest';
import { t } from '@/strings';
import { incomeName } from '../incomeName';
import { tFinance } from '@/strings.finance';

describe('{income}', () => {
  it('uses the main income’s category name and reads right with a feminine name', () => {
    const rente = incomeName('Rente', true);
    expect(t.finance.free.lineIncome(rente, '1. Dez.', '692,02 €', 19)).toBe(
      'Rente kommt am 1. Dez. · 692,02 € für 19 Tage',
    );
    expect(t.finance.free.payToday(rente)).toBe('Rente von heute ist noch nicht gebucht.');
    expect(t.finance.free.bookedToast(rente, '2.400,00 €')).toBe('Rente gebucht · 2.400,00 €');
    expect(tFinance.sheet.footIncome(rente, '1. Dez.')).toBe(
      'Rente am 1. Dez. zählt erst, wenn es da ist.',
    );
  });
  it('defaults to „Gehalt“ without a category', () => {
    expect(incomeName(undefined, true)).toBe('Gehalt');
    expect(t.finance.free.lineLastDay(incomeName(undefined, true), '944,30 €')).toBe(
      'Gehalt kommt morgen · 944,30 € für heute',
    );
  });
  it('capitalises at a sentence start only', () => {
    expect(incomeName('salary', true)).toBe('Salary');
    expect(incomeName('salary')).toBe('salary');
  });
});
