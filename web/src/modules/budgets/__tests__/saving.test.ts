/**
 * Saving end to end over the stores (hand-off 03 "Tests"): the proposal appears once per arrived main income – also
 * across two starts – "Zurücklegen" books the deposit and the transfer, "Rückgängig" takes both back, "Diesen Monat
 * nicht" closes the income. Invented data.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setMeta } from '@/core/db/metaKv';
import { createRepo } from '@/core/db/repo';
import { bus } from '@/core/events';
import { setNow } from '@/core/time/now';
import { z } from 'zod';
import attention from '../attention';
import { planLine } from '../components/GoalCard';
import { savingNotices } from '../moneyRows';
import { depositRepo, goalRepo } from '../repo';
import {
  acceptProposal,
  declineProposal,
  loadSaving,
  restInto,
  setRecentAnswer,
  transferFor,
  undoRecent,
} from '../saving';
import { setSettings } from '@/core/settings/settings';
import type { EventMap } from '@/core/events';

// Finance's tables, written as raw rows (a module test never imports another module's repo).
const accounts = createRepo('finance_account', z.looseObject({}));
const txs = createRepo('finance_transaction', z.looseObject({}));
const TODAY = '2026-11-12';
const INCOME = 'rep-sal-2026-11-01';
const sent: EventMap['transfer.requested'][] = [];

beforeEach(async () => {
  setNow(() => new Date(`${TODAY}T10:00:00`).getTime());
  bus.clear();
  sent.length = 0;
  // Finanzen books it (its own test, finance/__tests__/transfer.test.ts); here only what Budgets asks for.
  bus.on('transfer.requested', (p) => {
    sent.push(p);
  });
  for (const t of [
    'finance_account',
    'finance_category',
    'finance_transaction',
    'budgets_goal',
    'budgets_deposit',
    '_settings',
    '_meta',
  ])
    await db.table(t).clear();
  await accounts.create(
    { name: 'Girokonto', openingBalanceMinor: 100000, order: 0, kind: 'checking' },
    { id: 'giro' },
  );
  await accounts.create(
    { name: 'Sparkonto', openingBalanceMinor: 275000, order: 1, kind: 'savings' },
    { id: 'save' },
  );
  await txs.create(
    {
      accountId: 'giro',
      kind: 'income',
      amountMinor: 240000,
      date: '2026-10-01',
      repeatOf: 'sal',
      payee: 'Arbeitgeber',
    },
    { id: 'sal' },
  );
  await txs.create(
    {
      accountId: 'giro',
      kind: 'income',
      amountMinor: 240000,
      date: '2026-11-01',
      repeat: 'monthly',
      repeatOf: 'sal',
      payee: 'Arbeitgeber',
    },
    { id: INCOME },
  );
  await goalRepo.create(
    { name: 'Urlaub', targetMinor: 120000, monthlyRateMinor: 15000, accountId: 'save' },
    { id: 'urlaub' },
  );
  await depositRepo.create({ goalId: 'urlaub', amountMinor: 79000, date: '2026-10-01' });
});

afterEach(() => {
  setRecentAnswer(undefined);
  setNow();
});

describe('the proposal', () => {
  it('appears for the arrived income, on the card and as a plain item without an amount', async () => {
    const state = await loadSaving(TODAY);
    expect(state?.income?.id).toBe(INCOME);
    expect(state?.proposal).toEqual({
      incomeId: INCOME,
      incomeDate: '2026-11-01',
      goalId: 'urlaub',
      amountMinor: 15000,
    });
    const [notice] = await savingNotices(TODAY);
    expect(notice?.text.replace(/⁣\d⁣/, '#')).toBe('Gehalt ist da. # für Urlaub zurücklegen?');
    expect(notice?.amounts).toEqual(['150,00 €']);
    expect(notice?.hiddenText).toBe('Gehalt ist da. Etwas für Urlaub zurücklegen?');
    expect(notice?.actions.map((a) => [a.label, a.variant])).toEqual([
      ['Zurücklegen', 'secondary'],
      ['Anderer Betrag', 'secondary'],
      ['Diesen Monat nicht', 'ghost'],
    ]);
    const items = await attention({ today: TODAY });
    const item = items.find((i) => i.id === `budgets:proposal:${INCOME}:urlaub`);
    expect(item).toMatchObject({ title: 'Gehalt ist da. Etwas für Urlaub zurücklegen?', to: '/' });
    expect(item?.detail).toBeUndefined();
  });

  it('"Zurücklegen" books the deposit and the transfer once; after a second start it asks no more', async () => {
    await acceptProposal((await loadSaving(TODAY))!, TODAY);
    const deposits = await depositRepo.active().toArray();
    expect(deposits.map((d) => d.amountMinor).sort((a, b) => a - b)).toEqual([15000, 79000]);
    const deposit = deposits.find((d) => d.amountMinor === 15000)!;
    expect(sent).toEqual([
      {
        id: deposit.id,
        fromAccountId: 'giro',
        toAccountId: 'save',
        amountMinor: 15000,
        date: TODAY,
      },
    ]);
    const notices = await savingNotices(TODAY);
    expect(notices.map((n) => [n.done, n.actions[0]?.label])).toEqual([[true, 'Rückgängig']]);
    // The next day the line has gone by itself (no timer, no lingering confirmation).
    expect(await savingNotices('2026-11-13')).toEqual([]);
    // A second start: the line after the answer is gone, the question does not come back.
    setRecentAnswer(undefined);
    expect(await savingNotices(TODAY)).toEqual([]);
    expect(
      (await attention({ today: TODAY })).filter((i) => i.id.startsWith('budgets:proposal')),
    ).toEqual([]);
    expect((await loadSaving('2026-11-20'))?.proposal).toBeUndefined();
  });

  it('"Rückgängig" takes the deposit and the transfer back and asks again', async () => {
    await acceptProposal((await loadSaving(TODAY))!, TODAY);
    await undoRecent();
    expect((await depositRepo.active().toArray()).map((d) => d.amountMinor)).toEqual([79000]);
    expect(sent.map((e) => [e.id, Boolean(e.undo)])).toEqual([
      [sent[0]!.id, false],
      [sent[0]!.id, true],
    ]);
    expect((await loadSaving(TODAY))?.proposal?.goalId).toBe('urlaub');
  });

  it('"Diesen Monat nicht" stores the answer and nothing else', async () => {
    await declineProposal((await loadSaving(TODAY))!);
    expect((await depositRepo.active().toArray()).length).toBe(1);
    expect(sent).toEqual([]);
    expect((await loadSaving(TODAY))?.proposal).toBeUndefined();
    expect(await savingNotices(TODAY)).toEqual([]);
  });

  it('switched off: no proposal', async () => {
    await setSettings('module.budgets', { proposeOnIncome: false });
    expect((await loadSaving(TODAY))?.proposal).toBeUndefined();
  });
});

describe('the rest', () => {
  it('is off by default; when on, offered for the income it belongs to on this device', async () => {
    await setMeta('finance.periodRest', { incomeId: INCOME, minor: 3800, date: '2026-11-01' });
    expect((await loadSaving(TODAY))?.rest).toBeUndefined();
    await setSettings('module.budgets', { proposeRest: true });
    const state = (await loadSaving(TODAY))!;
    expect(state.rest).toEqual({ incomeId: INCOME, amountMinor: 3800, goalIds: ['urlaub'] });
    await restInto(state, 'urlaub', TODAY);
    expect((await loadSaving(TODAY))?.rest).toBeUndefined();
  });

  it('a rest stored for an earlier income is not offered', async () => {
    await setSettings('module.budgets', { proposeRest: true });
    await setMeta('finance.periodRest', { incomeId: 'sal', minor: 3800, date: '2026-10-01' });
    expect((await loadSaving(TODAY))?.rest).toBeUndefined();
  });
});

describe('transfer line and plan line', () => {
  const list = [
    { id: 'giro', name: 'Girokonto', counts: true, currency: 'EUR' },
    { id: 'save', name: 'Sparkonto', counts: false, currency: 'EUR' },
  ];
  it('only for another own account of the main currency', () => {
    expect(transferFor({ accountId: 'save' }, list)?.to.name).toBe('Sparkonto');
    expect(transferFor({ accountId: 'giro' }, list)).toBeUndefined();
    expect(transferFor({ accountId: 'elsewhere' }, list)).toBeUndefined();
    expect(transferFor({}, list)).toBeUndefined();
    expect(transferFor({ accountId: 'save', currency: 'CHF' }, list)).toBeUndefined();
  });

  it('790 of 1.200 at 150 a month from 2026-11-12 → "im Februar"', () => {
    expect(
      planLine({ name: 'Urlaub', targetMinor: 120000, monthlyRateMinor: 15000 }, 79000, TODAY),
    ).toBe('150,00 € im Monat · im Februar erreicht');
    expect(planLine({ name: 'Rad', targetMinor: 75000 }, 8000, TODAY)).toBe('ohne festen Betrag');
  });
});
