/**
 * QA 7 G1/G2: the line under "Noch frei" speaks of the view the switch shows, and a view past 0 says "… über" instead
 * of a clamped 0,00 €. Every sentence per view, on 01's E1 (Thu 12 Nov: Heute 36,42 · Woche 145,68 · bis 30. Nov.
 * 692,02 for 19 days) and its variants. All data invented, amounts in cents.
 */
import { describe, expect, it } from 'vitest';
import { formatMoney } from '@/core/money';
import { plain } from '../components/Amounts';
import { figureText, freeLine } from '../components/FreeParts';
import { computeFree, type FreeResult } from '../free';
import { freeFigure, freeOver, type FreeView } from '../freeView';
import { e1, e2, eur, scenario, TODAY1, type TxSpec } from './freeFixtures';

const money = (m: number) => formatMoney(m, 'EUR');
const spend = (amount: number, date = TODAY1): TxSpec => ({
  id: `x-${amount}-${date}`,
  accountId: 'giro',
  amountMinor: eur(amount),
  date,
});
/** The line as the person reads it (slots filled). */
const line = (free: FreeResult, view: FreeView): string => {
  const l = freeLine(free, view, 'Gehalt', money);
  return plain(l.text, l.amounts, false);
};
const VIEWS: FreeView[] = ['today', 'week', 'until'];
const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

describe('freeLine – one sentence per view (G1)', () => {
  it('normal: today names the stretch, the week its end and day rate, "bis" the days', () => {
    const r = computeFree(e1());
    expect(r.state).toBe('normal');
    expect(nbsp(line(r, 'today'))).toBe('Gehalt kommt am 1. Dez. · 692,02 € für 19 Tage');
    expect(nbsp(line(r, 'week'))).toBe('Bis So., 15. Nov. · 36,42 € am Tag');
    expect(nbsp(line(r, 'until'))).toBe('Gehalt kommt am 1. Dez. · für 19 Tage');
  });

  it('today used up: "nichts mehr frei" only under Heute (T1#3, T2#6)', () => {
    const r = computeFree(e1({ extra: [spend(50)] }));
    expect(r.state).toBe('todayUsedUp');
    expect(nbsp(line(r, 'today'))).toMatch(/^Heute ist nichts mehr frei · diese Woche noch .+ €$/);
    expect(nbsp(line(r, 'week'))).toMatch(/^Bis So\., 15\. Nov\. · ab morgen wieder .+ € am Tag$/);
    expect(line(r, 'until')).toBe('Gehalt kommt am 1. Dez. · für 19 Tage');
    for (const v of ['week', 'until'] as const) expect(line(r, v)).not.toMatch(/Heute/);
  });

  it("today used up on the week's last day: the week says it is used up, from Monday on", () => {
    const r = computeFree(e1({ today: '2026-11-15', extra: [spend(80, '2026-11-15')] }));
    expect(r.state).toBe('todayUsedUp');
    expect(r.weekMinor).toBe(0);
    expect(nbsp(line(r, 'today'))).toBe(
      'Heute ist nichts mehr frei · ab Mo., 16. Nov. geht es weiter',
    );
    expect(nbsp(line(r, 'week'))).toBe(
      'Diese Woche ist nichts mehr frei · ab Mo., 16. Nov. geht es weiter',
    );
    expect(line(r, 'until')).toMatch(/^Gehalt kommt am 1\. Dez\. · für 16 Tage$/);
  });

  it('no income: rest of the month, per view', () => {
    const r = computeFree(
      scenario({ today: TODAY1, accounts: [{ id: 'giro', name: 'Giro', balance: eur(190) }] }),
    );
    expect(r.noIncome).toBe(true);
    expect(nbsp(line(r, 'today'))).toBe('190,00 € für 19 Tage');
    expect(nbsp(line(r, 'week'))).toBe('Bis So., 15. Nov. · 10,00 € am Tag');
    expect(line(r, 'until')).toBe('Gerechnet bis Monatsende · für 19 Tage');
  });

  it('last day: every view is today', () => {
    const r = computeFree(e1({ today: '2026-11-30' }));
    expect(r.lastDay).toBe(true);
    for (const v of VIEWS)
      expect(nbsp(line(r, v))).toMatch(/^Gehalt kommt morgen · .+ € für heute$/);
  });

  it('zero, below zero and waiting read the same under every view', () => {
    const zero = computeFree(
      scenario({ today: TODAY1, accounts: [{ id: 'giro', name: 'Giro', balance: 0 }] }),
    );
    expect(zero.state).toBe('zero');
    const below = computeFree(
      scenario({
        today: TODAY1,
        accounts: [{ id: 'giro', name: 'Giro', balance: 0 }],
        extra: [spend(12.9)],
      }),
    );
    expect(below.state).toBe('belowZero');
    const waiting = computeFree(e2('2026-11-15'));
    expect(waiting.state).toBe('waiting');
    for (const v of VIEWS) {
      expect(line(zero, v)).toBe('Bis zum 30. Nov. ist alles verplant.');
      expect(nbsp(line(below, v))).toBe('Bis zum 30. Nov. ist 12,90 € mehr verplant, als da ist.');
      expect(line(waiting, v)).toBe('Bis es gebucht ist, zählt nur, was da ist.');
    }
  });
});

describe('the figure past 0 (G2)', () => {
  it('computeFree keeps what went past 0 in cents beside the clamped figure', () => {
    const r = computeFree(e1({ extra: [spend(50)] }));
    expect(r.todayMinor).toBe(0);
    expect(r.todayOverMinor).toBe(5000 - 3642);
    expect(r.weekOverMinor).toBe(0);
    for (const v of [r.todayOverMinor, r.weekOverMinor]) expect(Number.isInteger(v)).toBe(true);
    const fine = computeFree(e1());
    expect([fine.todayOverMinor, fine.weekOverMinor]).toEqual([0, 0]);
  });

  it('0,00 € before, "12,90 € über" after an expense (T2#2), the danger colour only for a real overdraft', () => {
    const at = (extra: TxSpec[]) =>
      computeFree(
        scenario({ today: TODAY1, accounts: [{ id: 'giro', name: 'Giro', balance: 0 }], extra }),
      );
    const before = at([]);
    expect(VIEWS.map((v) => nbsp(figureText(before, v, money).text))).toEqual([
      '0,00 €',
      '0,00 €',
      '0,00 €',
    ]);
    const after = at([spend(12.9)]);
    for (const v of VIEWS) {
      expect(nbsp(figureText(after, v, money).text)).toBe('12,90 € über');
      expect(figureText(after, v, money)).toMatchObject({ over: true, real: true });
    }
  });

  it('today used up is calm: "… über" under Heute, never the danger colour', () => {
    const r = computeFree(e1({ extra: [spend(50)] }));
    expect(figureText(r, 'today', money)).toMatchObject({ over: true, real: false });
    expect(nbsp(figureText(r, 'today', money).text)).toBe('13,58 € über');
    expect(figureText(r, 'week', money).over).toBe(false);
    expect(figureText(r, 'until', money).over).toBe(false);
  });

  it('the figure itself never goes below 0; waiting has no over', () => {
    const below = computeFree(
      scenario({
        today: TODAY1,
        accounts: [{ id: 'giro', name: 'Giro', balance: 0 }],
        extra: [spend(12.9)],
      }),
    );
    for (const v of VIEWS) expect(freeFigure(below, v)).toBe(0);
    expect(freeOver(below, 'until')).toBe(1290);
    const waiting = computeFree(e2('2026-11-15'));
    for (const v of VIEWS) expect(freeOver(waiting, v)).toBe(0);
  });
});
