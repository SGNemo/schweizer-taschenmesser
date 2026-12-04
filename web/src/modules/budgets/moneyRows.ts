/**
 * Contribution `moneyRows` (finance & saving, CONCEPT §2): budget and goal rows for the card "Geld" and the finance
 * page, sorted as the concept says (budgets with the least left in per cent first, then by name; goals nearest to
 * their target first). Reads finance's spending exports only, never `freeToSpend()` (no circle).
 */
import { compareText } from '@/core/i18n/format';
import { loadModuleStates } from '@/core/modules/activation';
import type { MoneyNotice, MoneyRow, MoneyRowsSource } from '@/core/modules/types';
import { currencyOf, formatMoney } from '@/core/money';
import { monthOf } from '@/core/time/dates';
import { t } from '@/strings';
import { goalProgress } from './compute';
import { loadBudgetRows } from './data';
import { depositRepo, goalRepo } from './repo';
import {
  acceptProposal,
  declineProposal,
  leaveRest,
  loadSaving,
  otherAmount,
  recentAnswer,
  restInto,
  undoRecent,
} from './saving';
import { tBudgets } from '@/strings.budgets';

/** An amount slot in a notice's text (`MoneyNotice.text`): the card swaps it for the amount or the mask. */
const slot = (i: number): string => `\u2063${i}\u2063`;

/**
 * Budgets' lines on the card "Geld" (hand-off 03): the line after an answer, else the proposal, and the rest. Buttons
 * are secondary or ghost: the card's one primary stays "Erfassen".
 */
export async function savingNotices(today: string): Promise<MoneyNotice[]> {
  const notices: MoneyNotice[] = [];
  const state = await loadSaving(today);
  if (!state) return notices;
  const recent = recentAnswer(today, state.income?.id);
  if (recent && (await depositRepo.get(recent.depositId))) {
    notices.push({
      id: `budgets:done:${recent.depositId}`,
      text: t.budgets.saving.propose.done(slot(0), recent.goalName),
      amounts: [formatMoney(recent.amountMinor, recent.currency)],
      done: true,
      actions: [{ label: t.ui.undo, variant: 'ghost', run: undoRecent }],
    });
  }
  const name = (id: string) => state.goals.find((g) => g.id === id)?.name ?? '';
  const p = state.proposal;
  // While the answer is being written, the answered question does not stand beside its own confirmation.
  if (p && !(recent?.kind === 'propose' && recent.goalId === p.goalId)) {
    const goal = name(p.goalId);
    notices.push({
      id: `budgets:proposal:${p.incomeId}:${p.goalId}`,
      text: t.budgets.saving.propose.ask(state.incomeName, slot(0), goal),
      amounts: [formatMoney(p.amountMinor, state.currency)],
      hiddenText: t.budgets.saving.propose.askHidden(state.incomeName, goal),
      actions: [
        {
          label: t.budgets.saving.propose.yes,
          variant: 'secondary',
          run: () => acceptProposal(state, today),
        },
        {
          label: t.budgets.saving.propose.other,
          variant: 'secondary',
          run: () => otherAmount(state),
          to: `/budgets?tab=goals&deposit=${encodeURIComponent(p.goalId)}&amount=${p.amountMinor}`,
        },
        {
          label: t.budgets.saving.propose.no,
          variant: 'ghost',
          run: () => declineProposal(state),
        },
      ],
    });
  }
  const r = state.rest;
  if (r && recent?.kind !== 'rest') {
    notices.push({
      id: `budgets:rest:${r.incomeId}`,
      text: t.budgets.saving.rest.ask(slot(0)),
      amounts: [formatMoney(r.amountMinor, state.currency)],
      actions: [
        ...r.goalIds.map((id) => ({
          label: t.budgets.saving.rest.to(name(id)),
          variant: 'secondary' as const,
          run: () => restInto(state, id, today),
        })),
        {
          label: t.budgets.saving.rest.leave,
          variant: 'ghost' as const,
          run: () => leaveRest(state),
        },
      ],
    });
  }
  return notices;
}

/** Pure sort of CONCEPT §2. */
export function sortMoneyRows(rows: MoneyRow[]): MoneyRow[] {
  const budgets = rows.filter((r) => r.kind === 'budget');
  const goals = rows.filter((r) => r.kind === 'goal');
  budgets.sort((a, b) => b.pct - a.pct || compareText(a.title, b.title));
  const share = (g: (typeof goals)[number]) => (g.savedMinor * 10000) / g.targetMinor;
  goals.sort((a, b) => {
    const ra = a.savedMinor >= a.targetMinor;
    const rb = b.savedMinor >= b.targetMinor;
    if (ra !== rb) return ra ? 1 : -1;
    return share(b) - share(a) || compareText(a.title, b.title);
  });
  return [...budgets, ...goals];
}

const source: MoneyRowsSource = {
  async list({ today }) {
    const states = await loadModuleStates();
    const data = await loadBudgetRows(monthOf(today), today, Boolean(states.finance));
    const name = (id: string) =>
      data.categories.find((c) => c.id === id)?.name ?? tBudgets.unknownCategory;
    const rows: MoneyRow[] = data.rows.map((r) => ({
      kind: 'budget',
      key: `b-${r.budget.id}`,
      title: name(r.budget.categoryId),
      to: '/budgets',
      categoryId: r.budget.categoryId,
      currency: currencyOf(r.budget),
      limitMinor: r.limit,
      spentMinor: r.spent,
      remainingMinor: r.status.remaining,
      pct: r.status.pct,
      tone: r.status.tone,
    }));
    const [goals, deposits] = await Promise.all([
      goalRepo.active().toArray(),
      depositRepo.active().toArray(),
    ]);
    for (const g of goals) {
      const p = goalProgress(
        g,
        deposits.filter((d) => d.goalId === g.id),
        today,
      );
      rows.push({
        kind: 'goal',
        key: `g-${g.id}`,
        title: g.name,
        to: '/budgets?tab=goals',
        currency: currencyOf(g),
        savedMinor: p.saved,
        targetMinor: g.targetMinor,
      });
    }
    return { rows: sortMoneyRows(rows), notices: await savingNotices(today) };
  },
};

export default source;
