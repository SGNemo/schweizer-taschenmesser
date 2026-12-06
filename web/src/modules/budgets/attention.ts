import { currencyOf, formatMoney } from '@/core/money';
import type { AttentionSource } from '@/core/modules/types';
import { tBudgets } from '@/strings.budgets';

type Items = Awaited<ReturnType<AttentionSource>>;
import { monthOf } from '@/core/time/dates';
import { t } from '@/strings';
import { loadBudgetRows } from './data';
import { loadSaving } from './saving';

/**
 * Budgets over their limit (danger) and, calmer, budgets that reached their warning threshold
 * (warning = "almost full", DESIGN-SPEC § 4a; nothing to do today, so it folds). Needs the finance module for the spending.
 */
const source: AttentionSource = async ({ today }) => {
  const [{ rows, categories }, proposal] = await Promise.all([
    loadBudgetRows(monthOf(today), today, true),
    proposalItem(today),
  ]);
  const name = (id: string) =>
    categories.find((c) => c.id === id)?.name ?? tBudgets.unknownCategory;
  return [
    ...proposal,
    ...rows.flatMap((r): Items => {
      const b = r.budget;
      if (r.status.tone === 'over')
        return [
          {
            id: `budgets:over:${b.id}`,
            tone: 'danger' as const,
            icon: 'piggy' as const,
            title: t.attention.budgetOver(name(b.categoryId)),
            detail: tBudgets.over(formatMoney(-r.status.remaining, currencyOf(b))),
            to: '/budgets',
            rank: 4,
          },
        ];
      // The running period only: a warning about a period that is over is no news.
      if (r.status.tone === 'warn' && r.running)
        return [
          {
            id: `budgets:warn:${b.id}`,
            tone: 'warning' as const,
            icon: 'piggy' as const,
            title: t.budgets.ext.warn.title(name(b.categoryId), r.status.pct),
            foldSummary: t.attention.budgetsWarnFold,
            detail: tBudgets.left(formatMoney(r.status.remaining, currencyOf(b))),
            to: '/budgets',
            rank: 5,
          },
        ];
      return [];
    }),
  ];
};

/**
 * The proposal (hand-off 03) as a plain item: no amount, no buttons; it leads to the card "Geld", where the buttons
 * stand. Gone with any answer (the answers sync).
 */
async function proposalItem(today: string): Promise<Items> {
  const state = await loadSaving(today);
  const p = state?.proposal;
  if (!state || !p) return [];
  const goal = state.goals.find((g) => g.id === p.goalId);
  if (!goal) return [];
  return [
    {
      id: `budgets:proposal:${p.incomeId}:${p.goalId}`,
      tone: 'accent' as const,
      icon: 'piggy' as const,
      title: t.budgets.saving.propose.attention(state.incomeName, goal.name),
      to: '/',
      rank: 6,
    },
  ];
}

export default source;
