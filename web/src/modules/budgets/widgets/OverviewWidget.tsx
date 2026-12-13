import { useLiveQuery } from 'dexie-react-hooks';
import { useAmountLabel } from '@/core/focus/maskAmounts';
import { currencyOf, formatMoney } from '@/core/money';
import { useSettings } from '@/core/settings/settings';
import { today } from '@/core/time/dates';
import { t } from '@/strings';
import { FortschrittBody, SensitiveValue, Skeleton, useWidgetSize, WidgetBody } from '@/ui';
import { Spark } from '@/ui/charts';
import { useBudgetData, useBudgetInsights } from '../data';
import styles from './OverviewWidget.module.css';
import { goalProgress } from '../compute';
import { trendValues } from '../insights';
import { DEFAULTS, settingsSchema } from '../settings';
import { depositRepo, goalRepo } from '../repo';
import { tBudgets } from '@/strings.budgets';

/** The two budgets that need the most attention (healthy ones too: "75 %" is information), and the goals; recording an expense is the card "Geld". */
export default function OverviewWidget() {
  const day = today();
  // The running budget month (with "ab Zahltag" not always today's calendar month).
  const { data } = useBudgetData();
  const month = data?.current;
  const size = useWidgetSize();
  const [prefs] = useSettings('module.budgets', settingsSchema, DEFAULTS);
  // The curve only from size m on and while the charts are on (the module setting switches it off too).
  const showTrend = size !== 's' && Boolean(prefs?.showCharts);
  const insights = useBudgetInsights(month ?? '', data, showTrend);
  const goals = useLiveQuery(() => goalRepo.active().toArray(), []);
  const deposits = useLiveQuery(() => depositRepo.active().toArray(), []);
  // "Werte ausblenden": an overrun's amount becomes "Ausgeblendet" (the body takes plain strings).
  const label = useAmountLabel();
  const trend =
    insights &&
    trendValues(insights.months, insights.spentPerMonth, insights.hasSpending, insights.month);
  if (!data || !goals || !deposits) return <Skeleton width="60%" height="1.25rem" />;

  const name = (id: string) =>
    data.categories.find((c) => c.id === id)?.name ?? tBudgets.unknownCategory;
  const ranked = [...data.rows].sort((a, b) => b.status.pct - a.status.pct).slice(0, 2);
  const over = data.rows.filter((r) => r.status.tone === 'over');
  const budgetEntries = ranked.map((r) => ({
    key: `b-${r.budget.id}`,
    title: name(r.budget.categoryId),
    value: r.spent,
    max: r.limit,
    detail: `${r.status.pct} %`,
    overText:
      r.status.tone === 'over'
        ? label(tBudgets.over(formatMoney(-r.status.remaining, currencyOf(r.budget))))
        : undefined,
  }));
  const goalEntries = goals.map((g) => {
    const p = goalProgress(
      g,
      deposits.filter((d) => d.goalId === g.id),
      day,
    );
    return { key: `g-${g.id}`, title: g.name, value: p.pct, max: 100, detail: `${p.pct} %` };
  });
  return (
    <>
      {/* The `fortschritt` shape as bars (F05): budgets and goals fill in the module hue, an overrun says so in words. */}
      <WidgetBody
        loading={false}
        isEmpty={budgetEntries.length + goalEntries.length === 0}
        empty={tBudgets.widgetEmpty}
        emptyAction={{ label: t.homeEmpty.budgets, to: '/budgets?tab=goals&new=1' }}
      >
        <FortschrittBody
          kind="bars"
          summary={budgetEntries.length > 0 ? t.widgets.budgetsSummary(over.length) : undefined}
          entries={[...budgetEntries, ...goalEntries]}
        />
      </WidgetBody>
      {/* The card's one reveal while an overrun's amount is hidden: the placeholder alone, no extra figure when shown. */}
      {over.length > 0 ? <SensitiveValue>{null}</SensitiveValue> : null}
      {/* The last six months as a shape (no values to read; the rows above carry the numbers), from size m on. */}
      {showTrend && budgetEntries.length > 0 && trend?.some((v) => v !== null) ? (
        <p className={styles.trend} data-testid="budgets-widget-trend">
          <Spark values={trend} />
          <span>{t.budgets.ext.charts.widgetTrend}</span>
        </p>
      ) : null}
    </>
  );
}
