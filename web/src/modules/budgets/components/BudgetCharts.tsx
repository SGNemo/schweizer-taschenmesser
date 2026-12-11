import { currencyOf, formatMoney, formatMoneyAxis } from '@/core/money';
import { formatDay, monthOf, today } from '@/core/time/dates';
import { t } from '@/strings';
import { useAmountLabel, useAmountMask } from '@/core/focus/maskAmounts';
import { Card, Icon, SensitiveValue } from '@/ui';
import { Bars, Donut, Trend } from '@/ui/charts';
import { mainCurrencyOf, type BudgetData, type BudgetInsights, type BudgetRow } from '../data';
import { headTotals, trendValues } from '../insights';
import styles from '../routes/budgets.module.css';

/**
 * What a card's bar draws, as `Bars` reads it: one row whose scale is the larger of spent and limit, so a limit not
 * reached is the whole track and the bar fills `spent / limit` of it; over the limit the bar is full and the part
 * beyond the mark (`1 - limit / spent`) is red. `fill` and `overShare` are the same numbers, for tests and readers.
 */
export function cardBar(spent: number, limit: number) {
  const value = Math.max(0, spent);
  const target = Math.max(0, limit);
  const top = Math.max(value, target);
  const fill = top > 0 ? value / top : 0;
  const over = value > target;
  return { value, target, fill, over, overShare: over ? 1 - target / value : 0 };
}

/**
 * One budget's bar inside its card: `Bars` from `@/ui/charts` with its labels off (the card's lines say name, amounts
 * and the overrun), the track its own limit (0–100 %), the limit as the mark, red only for the part over it.
 */
export function CardBar({ row, name, testId }: { row: BudgetRow; name: string; testId?: string }) {
  const s = row.status;
  const label = useAmountLabel();
  const { value, target } = cardBar(s.spent, s.limit);
  const cur = currencyOf(row.budget);
  const words = `${name}: ${t.budgets.ext.charts.cardBar(
    formatMoney(s.spent, cur),
    formatMoney(s.limit, cur),
    s.pct,
  )}`;
  return (
    <Bars
      className={styles.calmBars}
      labels={false}
      title={label(words)}
      data={[{ id: row.budget.id, label: name, value, target }]}
      data-testid={testId}
    />
  );
}

/**
 * The month-end forecast as one calm line above the cards (running month, monthly limits in the main currency):
 * "Prognose Monatsende: … von … · etwa … bleiben übrig." Above the month's limits it says so in words with a sign;
 * never red (a forecast is not an overrun yet).
 */
export function ForecastLine({ rows, currency }: { rows: readonly BudgetRow[]; currency: string }) {
  const f = t.budgets.ext.charts.forecast;
  const mask = useAmountMask();
  const head = headTotals(rows.filter((r) => currencyOf(r.budget) === currency));
  if (head.projected === undefined) return null;
  const money = (cents: number) => formatMoney(cents, currency);
  const over = head.projected > head.limit;
  const text = `${f.line(money(head.projected), money(head.limit))} · ${
    over ? f.over(money(head.projected - head.limit)) : f.under(money(head.limit - head.projected))
  }`;
  return (
    <p className={over ? styles.forecastOver : styles.forecast} data-testid="budget-forecast">
      {over ? <Icon name="alert" size={16} /> : null}
      <span>{mask(text)}</span>
    </p>
  );
}

/**
 * The budget charts below the cards, drawn only with `@/ui/charts`: the last six months and where all of the month's
 * money went. Speaks in the main currency; budgets in other currencies keep their cards. Each card carries its own
 * bar (`CardBar`), so there is no chart of the limits above the cards (QA 8 T4-O11).
 */
export function BudgetCharts({
  month,
  data,
  rows,
  insights,
  categoryName,
}: {
  month: string;
  data: BudgetData;
  /** The rows in the page's order (by name). */
  rows: readonly BudgetRow[];
  insights: BudgetInsights | null | undefined;
  categoryName: (id: string) => string;
}) {
  const c = t.budgets.ext.charts;
  const currency = mainCurrencyOf(data.budgets);
  if (!currency) return null;
  const own = rows.filter((r) => currencyOf(r.budget) === currency);
  if (own.length === 0) return null;
  const money = (cents: number) => formatMoney(cents, currency);
  const thisMonth = monthOf(today());
  if (!insights || insights.currency !== currency || insights.month !== month) return null;
  const spent = trendValues(
    insights.months,
    insights.spentPerMonth,
    insights.hasSpending,
    thisMonth,
  );
  return (
    <section
      className={`${styles.charts} ${styles.chartsMore}`}
      aria-label={c.more}
      data-testid="budget-charts-more"
    >
      <Card title={c.trend}>
        <Trend
          title={c.trend}
          labels={insights.months.map((m) => formatDay(`${m}-01`, 'LLL'))}
          series={[{ id: 'spent', label: c.spent, values: spent }]}
          // The limit is the yardstick, not a second measurement: the grey comparison line.
          compare={{
            id: 'planned',
            label: c.planned,
            values: insights.months.map(() => insights.plannedPerMonth),
          }}
          format={money}
          formatAxis={formatMoneyAxis}
          sensitive
          data-testid="budget-trend"
        />
        <p className={styles.note}>{c.trendContext}</p>
      </Card>
      <Card title={c.donut}>
        <Donut
          title={c.donut}
          data={insights.shares.map((s) => ({
            id: s.id || '__none',
            label: s.id ? categoryName(s.id) : c.uncategorised,
            value: s.value,
          }))}
          centreLabel={c.donutCentre}
          format={money}
          sensitive
          emptyText={c.donutEmpty}
          data-testid="budget-donut"
        />
        {insights.monthTotal > 0 ? (
          <SensitiveValue>
            <p className={styles.note}>
              {c.donutContext(
                money(insights.monthTotal),
                money(insights.spentPerMonth[insights.spentPerMonth.length - 1] ?? 0),
              )}
            </p>
          </SensitiveValue>
        ) : null}
      </Card>
    </section>
  );
}

/** The empty view's example: three made-up limits, so the first budget's look is known before it exists. */
export function ExampleBars() {
  const e = t.budgets.ext.charts.example;
  const money = (cents: number) => formatMoney(cents, 'EUR');
  return (
    <div className={styles.example} data-testid="budgets-example">
      <Bars
        className={styles.calmBars}
        title={e.title}
        showTitle
        data={[
          { id: 'food', label: e.food, value: 31200, target: 40000 },
          { id: 'leisure', label: e.leisure, value: 9000, target: 15000 },
          { id: 'transport', label: e.transport, value: 6400, target: 12000 },
        ]}
        targetLabel={t.budgets.ext.charts.target}
        format={money}
      />
      <p className={styles.note}>{e.caption}</p>
    </div>
  );
}
