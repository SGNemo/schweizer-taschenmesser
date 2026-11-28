/**
 * Contribution `moneyRows` (finance & saving, CONCEPT §2): budget and goal rows for the card "Geld" and the finance
 * page, sorted as the concept says (budgets with the least left in per cent first, then by name; goals nearest to
 * their target first). Reads finance's spending exports only, never `freeToSpend()` (no circle).
 */
import { compareText } from '@/core/i18n/format';
import { loadModuleStates } from '@/core/modules/activation';
import type { MoneyRow, MoneyRowsSource } from '@/core/modules/types';
import { currencyOf } from '@/core/money';
import { monthOf } from '@/core/time/dates';
import { t } from '@/strings';
import { goalProgress } from './compute';
import { loadBudgetRows } from './data';
import { depositRepo, goalRepo } from './repo';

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
      data.categories.find((c) => c.id === id)?.name ?? t.budgets.unknownCategory;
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
    return { rows: sortMoneyRows(rows), notices: [] };
  },
};

export default source;
