import { useMemo } from 'react';
import { formatMoney } from '@/core/money';
import { useCurrency } from '../currency';
import { t } from '@/strings';
import { Card } from '@/ui';
import { monthSummary, monthlyTrend } from '../logic';
import { compareMonths, topCategoryTotals, type Delta } from '../analysis';
import { ForecastCard } from './ForecastCard';
import { ComingList } from './ComingList';
import { FormulaBlock, FreeBlock, MoneyRowsBlock } from './FreeBlock';
import { useFree } from '../summary';
import { useHideValues } from '@/core/focus/hideValues';
import type { FinanceData } from '../types';
import { monthBalanceSeries } from '../balanceSeries';
// The shared chart blocks (`@/ui/charts`): loaded with the overview, so the cards never wait on a chunk.
import {
  CategoryDonut,
  ChartCard,
  DayBalanceChart,
  IncomeExpenseChart,
  MonthTable,
} from './MoneyCharts';
import { today } from '@/core/time/dates';
import styles from '../routes/finance.module.css';

/**
 * "▲ +120,00 € (+8 %) zum Vormonat": arrow and sign as text, no colour of its own (more spending is not "bad" by
 * itself). A percent that rounds to 0 says nothing next to an amount and is left out. In a narrow row (phone) the card
 * shows "▲ 120,00 €" (the arrow is the sign) and the full sentence stays for screen readers; the note under the cards
 * names the month once.
 */
function DeltaLine({ d, money }: { d: Delta; money: (m: number) => string }) {
  if (d.diffMinor === 0)
    return <span className={styles.delta}>{t.finance.ext.compare.unchanged}</span>;
  const arrow = d.diffMinor > 0 ? '▲' : '▼';
  const value = money(Math.abs(d.diffMinor));
  const amount = `${d.diffMinor > 0 ? '+' : '−'}${value}`;
  const percent =
    d.percent === undefined || d.percent === 0
      ? ''
      : ` (${d.percent > 0 ? '+' : '−'}${Math.abs(d.percent)} %)`;
  return (
    <span className={styles.delta}>
      <span className={styles.deltaFull}>
        {t.finance.ext.compare.vsPrevious(`${arrow} ${amount}${percent}`)}
      </span>
      {/* Wraps after the arrow when a long amount does not fit the card; the amount itself never breaks. */}
      <span className={styles.deltaShort} aria-hidden="true">
        {arrow} <span className={styles.nowrap}>{value}</span>
      </span>
    </span>
  );
}

/**
 * Blocks 1–4 of the tab "Monat" (and the top of the year view): "Noch frei", "So entsteht die Zahl" (folded), "Was
 * noch kommt" with the folded "Ausblick" under it, then the budget rows and one goal.
 */
export function NowBlocks({
  res,
  data,
  hide,
}: {
  res: NonNullable<ReturnType<typeof useFree>>;
  data: FinanceData;
  hide: boolean;
}) {
  return (
    <>
      <FreeBlock res={res} data={data} hide={hide} />
      {res.free.state === 'noAccount' ? null : (
        <>
          <FormulaBlock res={res} data={data} hide={hide} />
          <ComingList free={res.free} data={data} currency={res.input.currency} hide={hide} />
          <ForecastCard data={data} />
          <MoneyRowsBlock currency={res.input.currency} hide={hide} />
        </>
      )}
    </>
  );
}

/** `narrow`: the overview shares the row with a side panel, so the charts stay in one column. */
export function OverviewTab({
  data,
  month,
  narrow = false,
}: {
  data: FinanceData;
  month: string;
  narrow?: boolean;
}) {
  const currency = useCurrency();
  const money = (minor: number) => formatMoney(minor, currency);
  // Every figure below walks all bookings: once per data read and month, not on every render.
  const day = today();
  const { sum, byCategory, cmp, hasPrevious, trend, curve } = useMemo(
    () => ({
      sum: monthSummary(data.txs, month),
      // Every category: the donut folds the small ones into one slice itself (folding twice made a rest inside a rest).
      byCategory: topCategoryTotals(data.txs, month, data.categories, Number.POSITIVE_INFINITY),
      cmp: compareMonths(data.txs, month),
      hasPrevious: data.txs.some((x) => x.date.slice(0, 7) < month),
      trend: monthlyTrend(data.txs, month, 6),
      curve: monthBalanceSeries(data.accounts, data.txs, month, day),
    }),
    [data, month, day],
  );
  // Blocks 1–4 (package 6) are about now, in the main currency only: free money exists there alone.
  const free = useFree();
  const hide = useHideValues();
  const now = free && free.input.currency === currency ? free : undefined;
  return (
    <>
      {now ? <NowBlocks res={now} data={data} hide={hide} /> : null}
      <div className={styles.kpis}>
        {/* The label says which figure it is; green stays with the "+" amounts in the list (one colour, one job). */}
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{t.finance.income}</span>
          <span className={styles.kpiValue} data-testid="kpi-income">
            {money(sum.income)}
          </span>
          {hasPrevious ? <DeltaLine d={cmp.income} money={money} /> : null}
        </Card>
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{t.finance.expense}</span>
          <span className={styles.kpiValue} data-testid="kpi-expense">
            {money(sum.expense)}
          </span>
          {hasPrevious ? <DeltaLine d={cmp.expense} money={money} /> : null}
        </Card>
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{t.finance.net}</span>
          <span
            className={`${styles.kpiValue} ${sum.net < 0 ? styles.negative : ''}`}
            data-testid="kpi-net"
          >
            {money(sum.net)}
          </span>
          {hasPrevious ? <DeltaLine d={cmp.net} money={money} /> : null}
        </Card>
        {hasPrevious && [cmp.income, cmp.expense, cmp.net].some((d) => d.diffMinor !== 0) ? (
          <p className={styles.deltaNote} aria-hidden="true">
            {t.finance.ext.compare.note}
          </p>
        ) : null}
      </div>

      <div className={`${styles.visuals} ${narrow ? styles.visualsOne : ''}`}>
        {curve.length >= 2 ? (
          <Card>
            <h2 className={styles.chartTitle}>{t.finance.balanceCurve}</h2>
            <DayBalanceChart
              points={curve}
              title={t.finance.balanceCurve}
              testId="month-curve"
              dayOnly
            />
          </Card>
        ) : null}
        {/* One chart for the month's categories (the ring and a bar chart said the same twice and disagreed). */}
        <Card>
          <h2 className={styles.chartTitle}>{t.finance.ringTitle}</h2>
          <CategoryDonut rows={byCategory} title={t.finance.ringTitle} />
        </Card>
      </div>

      <ChartCard
        title={t.finance.trend}
        chart={<IncomeExpenseChart points={trend} title={t.finance.trend} />}
        table={<MonthTable points={trend} />}
      />
    </>
  );
}
