/**
 * The saving proposal and the rest as a table (hand-off 03 "Tests", CONCEPT §6). Integer cents; invented data.
 */
import { describe, expect, it } from 'vitest';
import {
  answered,
  planWhen,
  proposalFor,
  restFor,
  type ProposalAnswers,
  type ProposalGoal,
} from '../proposal';

const NONE: ProposalAnswers = {
  proposalIncomeId: '',
  answeredGoalIds: [],
  answeredIncomeId: '',
  answeredMonth: '',
};
const URLAUB: ProposalGoal = {
  id: 'urlaub',
  name: 'Urlaub',
  targetMinor: 120000,
  monthlyRateMinor: 15000,
  savedMinor: 79000,
  currency: 'EUR',
};
const RAD: ProposalGoal = {
  id: 'rad',
  name: 'Neues Rad',
  targetMinor: 75000,
  monthlyRateMinor: 5000,
  savedMinor: 8000,
  currency: 'EUR',
};
const NOTGROSCHEN: ProposalGoal = {
  id: 'not',
  name: 'Notgroschen',
  targetMinor: 500000,
  savedMinor: 240000,
  currency: 'EUR',
};
const NOV = { id: 'rep-sal-2026-11-01', date: '2026-11-01' };
const TODAY = '2026-11-12';

const propose = (o: Partial<Parameters<typeof proposalFor>[0]> = {}) =>
  proposalFor({
    income: NOV,
    goals: [URLAUB],
    answers: NONE,
    currency: 'EUR',
    today: TODAY,
    ...o,
  });

describe('proposal', () => {
  it('proposes the rate for the goal with a rate: 150,00 for Urlaub', () => {
    expect(propose()).toEqual({
      incomeId: NOV.id,
      incomeDate: NOV.date,
      goalId: 'urlaub',
      amountMinor: 15000,
    });
  });

  it('two goals with a rate: the smaller remaining first, the other only after an answer', () => {
    const first = propose({ goals: [RAD, URLAUB] })!;
    expect(first.goalId).toBe('urlaub'); // 410,00 left against 670,00
    const after = answered(NONE, first, false);
    expect(propose({ goals: [RAD, URLAUB], answers: after })).toEqual({
      incomeId: NOV.id,
      incomeDate: NOV.date,
      goalId: 'rad',
      amountMinor: 5000,
    });
    const done = answered(after, propose({ goals: [RAD, URLAUB], answers: after })!, true);
    expect(propose({ goals: [RAD, URLAUB], answers: done })).toBeUndefined();
  });

  it('an answered income is never asked again (a second start, a second device with the synced answer)', () => {
    const answers = answered(NONE, propose()!, true);
    expect(answers.answeredIncomeId).toBe(NOV.id);
    expect(propose({ answers })).toBeUndefined();
    expect(propose({ answers: { ...answers }, today: '2026-11-13' })).toBeUndefined();
  });

  it('no goal with a rate, no income, or an old income: nothing', () => {
    expect(propose({ goals: [NOTGROSCHEN] })).toBeUndefined();
    expect(propose({ income: null })).toBeUndefined();
    expect(propose({ today: '2026-12-20' })).toBeUndefined();
  });

  it('a reached goal or one of another currency is not proposed', () => {
    expect(propose({ goals: [{ ...URLAUB, savedMinor: 120000 }] })).toBeUndefined();
    expect(propose({ goals: [{ ...URLAUB, currency: 'CHF' }] })).toBeUndefined();
  });

  it('never more than the goal still needs', () => {
    expect(propose({ goals: [{ ...URLAUB, savedMinor: 110000 }] })?.amountMinor).toBe(10000);
  });

  it('weekly main income: a second arrival in the same calendar month asks nothing (also after "Diesen Monat nicht")', () => {
    const w1 = { id: 'rep-wk-2026-11-06', date: '2026-11-06' };
    const w2 = { id: 'rep-wk-2026-11-13', date: '2026-11-13' };
    const first = propose({ income: w1, today: '2026-11-06' })!;
    const yes = answered(NONE, first, true);
    expect(propose({ income: w2, answers: yes, today: '2026-11-13' })).toBeUndefined();
    const no = answered(NONE, first, true);
    expect(propose({ income: w2, answers: no, today: '2026-11-20' })).toBeUndefined();
    // The next calendar month asks again.
    const w5 = { id: 'rep-wk-2026-12-04', date: '2026-12-04' };
    expect(propose({ income: w5, answers: yes, today: '2026-12-04' })?.incomeId).toBe(w5.id);
  });
});

describe('the rest', () => {
  it('38,00 with three goals: the two nearest to their target', () => {
    expect(
      restFor({ income: NOV, rest: 3800, goals: [NOTGROSCHEN, RAD, URLAUB], currency: 'EUR' }),
    ).toEqual({ incomeId: NOV.id, amountMinor: 3800, goalIds: ['urlaub', 'rad'] });
  });

  it('nothing at zero, without goals or once answered on this device', () => {
    expect(restFor({ income: NOV, rest: 0, goals: [URLAUB], currency: 'EUR' })).toBeUndefined();
    expect(restFor({ income: NOV, rest: 3800, goals: [], currency: 'EUR' })).toBeUndefined();
    expect(
      restFor({
        income: NOV,
        rest: 3800,
        goals: [URLAUB],
        currency: 'EUR',
        answeredIncomeId: NOV.id,
      }),
    ).toBeUndefined();
  });
});

describe('plan line month', () => {
  it('790 / 1.200, 150 a month from 2026-11-12: reached in three months → February, name only', () => {
    expect(planWhen('2027-02-12', '2026-11-12')).toEqual({ kind: 'month', month: '2027-02' });
  });
  it('beyond twelve months the year follows', () => {
    expect(planWhen('2027-11-12', '2026-11-12')).toEqual({ kind: 'year', month: '2027-11' });
    expect(planWhen('2027-10-12', '2026-11-12')).toEqual({ kind: 'month', month: '2027-10' });
  });
});
