import { useMemo, type ReactNode } from 'react';
import { formatMoney } from '@/core/money';
import { useCurrency } from '../currency';
import { t } from '@/strings';
import { Amount, Card, SectionTitle } from '@/ui';
import { monthSummary, monthlyTrend } from '../logic';
import { compareMonths, topCategoryTotals, type Delta } from '../analysis';
import { ForecastCard } from './ForecastCard';
import type { FinanceData } from '../types';
import { monthBalanceSeries } from '../balanceSeries';
import { tFinance } from '@/strings.finance';
// The shared chart blocks (`@/ui/charts`): loaded with the overview, so the cards never wait on a chunk.
import {
  CategoryDonut,
  ChartCard,
  DayBalanceChart,
  IncomeExpenseChart,
  MonthTable,
} from './MoneyCharts';
import { formatDay, formatMonth, today } from '@/core/time/dates';
import { useValuesMasked } from '@/core/focus/reveal';
import type { MoneyNotice, MoneyRow } from '@/core/modules/types';
import type { FreeInput, FreeResult } from '../free';
import { incomeCategoryName, incomeName } from '../incomeName';
import { asksForBalance } from '../emptyHead';
import { FreeBlock } from './FreeBlock';
import { FormulaBlock } from './FormulaBlock';
import { ComingList } from './ComingList';
import { MoneyRowsBlock } from './MoneyRowsBlock';
import { sentence, slot } from './Amounts';
import styles from '../routes/finance.module.css';
import blocks from './pageBlocks.module.css';

/**
 * "▲ +120,00 € (+8 %) zum Vormonat": arrow and sign as text, no colour of its own (more spending is not "bad" by
 * itself). A percent that rounds to 0 says nothing next to an amount and is left out. In a narrow row (phone) the card
 * shows "▲ 120,00 €" (the arrow is the sign) and the full sentence stays for screen readers; the note under the cards
 * names the month once.
 */
function DeltaLine({ d, money }: { d: Delta; money: (m: number) => string }) {
  // "Werte ausblenden": the amount is masked, the arrow and the percent stay (they carry no sum).
  const masked = useValuesMasked();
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
        {sentence(
          t.finance.ext.compare.vsPrevious(`${arrow} ${slot(0)}${percent}`),
          [amount],
          masked,
        )}
      </span>
      {/* Wraps after the arrow when a long amount does not fit the card; the amount itself never breaks. */}
      <span className={styles.deltaShort} aria-hidden="true">
        {arrow}{' '}
        <span className={styles.nowrap}>
          <Amount>{value}</Amount>
        </span>
      </span>
    </span>
  );
}

/**
 * The look ahead on top of "Monat" (hand-off 06): "Noch frei", "So entsteht die Zahl", "Was noch kommt" with the folded
 * "Ausblick", budgets and one goal. Main currency only: another currency (`?cur=`) has no free money. Without an account
 * only the first block's empty state.
 */
export function LookAhead({
  res,
  rows,
  data,
  currency,
  withForecast = false,
  viewSwitch,
}: {
  res: { input: FreeInput; free: FreeResult } | undefined;
  /** `useMoneyRows()`, read by the page on its first render (it can take over the overview's running query). */
  rows: { rows: MoneyRow[]; notices: MoneyNotice[] } | undefined;
  data: FinanceData;
  currency: string;
  withForecast?: boolean;
  /** The page's switch, in the block "Noch frei" (desktop and phone; QA 7 K3). */
  viewSwitch?: ReactNode;
}) {
  const hide = useValuesMasked();
  if (!res) return null;
  // Another currency: no free money, the curve of that currency stays.
  if (res.input.currency !== currency)
    return withForecast ? (
      <div className={blocks.ahead}>
        <ForecastCard data={data} />
      </div>
    ) : null;
  const { free } = res;
  if (free.state === 'noAccount')
    return (
      <div className={blocks.ahead}>
        <FreeBlock res={res} data={data} />
      </div>
    );
  const income = incomeName(incomeCategoryName(free.mainIncome?.categoryId, data.categories), true);
  return (
    <div className={blocks.ahead}>
      <FreeBlock res={res} data={data} viewSwitch={viewSwitch} />
      {/* No balance yet (QA 8 G1): nothing to work out, the block asks for the balance. */}
      {asksForBalance(free) ? null : (
        <FormulaBlock
          title={tFinance.page.howBlock}
          free={free}
          data={data}
          currency={currency}
          hide={hide}
          income={income}
          goals={(rows?.rows ?? []).filter((r) => r.currency === currency)}
          today={res.input.today}
        />
      )}
      <ComingList free={free} currency={currency} hide={hide} />
      {withForecast ? <ForecastCard data={data} /> : null}
      <MoneyRowsBlock rows={rows?.rows ?? []} currency={currency} hide={hide} />
    </div>
  );
}

/** `narrow`: the overview shares the row with a side panel, so the charts stay in one column. */
export function OverviewTab({
  data,
  month,
  narrow = false,
  free,
  rows,
  viewSwitch,
  monthNav,
}: {
  data: FinanceData;
  month: string;
  narrow?: boolean;
  /** The one `useFree()` result of the page. */
  free?: { input: FreeInput; free: FreeResult };
  /** The page's `useMoneyRows()` result. */
  rows?: { rows: MoneyRow[]; notices: MoneyNotice[] };
  /** The page's switch for the block "Noch frei" (phone). */
  viewSwitch?: ReactNode;
  /**
   * The page's month navigation. It stands above the look back (handoff 06, block 5), not above "Noch frei":
   * the blocks on top are about now, only the look back belongs to the chosen month.
   */
  monthNav?: ReactNode;
}) {
  const currency = useCurrency();
  const hide = useValuesMasked();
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
  const ahead = (
    <LookAhead
      res={free}
      rows={rows}
      data={data}
      currency={currency}
      withForecast
      viewSwitch={viewSwitch}
    />
  );
  // No account yet: the first block's empty state only, no row of zeros below it.
  // The look ahead comes from two reads of its own (free money, Budgets' rows): the tab waits for both and paints
  // once, so the look back below never jumps down when they arrive (finance-cls.seed.spec.ts, CLS ≤ 0.05).
  if (!free || !rows) return null;
  if (data.accounts.length === 0) return ahead;
  // QA 8 G2: the month's sums first – "Ausgegeben im Dezember … · Eingenommen …" – then "Noch frei". The month is named
  // (the year only when it is not this one), so the line stays true when the month switch further down moves.
  const monthName =
    month.slice(0, 4) === day.slice(0, 4) ? formatDay(`${month}-01`, 'LLLL') : formatMonth(month);
  return (
    <>
      <p className={blocks.monthSums} data-testid="month-sums">
        {sentence(
          tFinance.page.monthSums(monthName, slot(0), slot(1)),
          [money(sum.expense), money(sum.income)],
          hide,
        )}
      </p>
      {ahead}
      {monthNav}
      <div className={styles.kpis}>
        {/* The label says which figure it is; green stays with the "+" amounts in the list (one colour, one job). */}
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{tFinance.income}</span>
          <span className={styles.kpiValue} data-testid="kpi-income">
            <Amount>{money(sum.income)}</Amount>
          </span>
          {hasPrevious ? <DeltaLine d={cmp.income} money={money} /> : null}
        </Card>
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{tFinance.expense}</span>
          <span className={styles.kpiValue} data-testid="kpi-expense">
            <Amount>{money(sum.expense)}</Amount>
          </span>
          {hasPrevious ? <DeltaLine d={cmp.expense} money={money} /> : null}
        </Card>
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{tFinance.net}</span>
          <span
            className={`${styles.kpiValue} ${sum.net < 0 ? styles.negative : ''}`}
            data-testid="kpi-net"
          >
            <Amount>{money(sum.net)}</Amount>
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
            <SectionTitle className={styles.chartTitle}>{tFinance.balanceCurve}</SectionTitle>
            <DayBalanceChart
              points={curve}
              title={tFinance.balanceCurve}
              testId="month-curve"
              dayOnly
            />
          </Card>
        ) : null}
        {/* One chart for the month's categories (the ring and a bar chart said the same twice and disagreed). */}
        <Card>
          <SectionTitle className={styles.chartTitle}>{tFinance.ringTitle}</SectionTitle>
          <CategoryDonut rows={byCategory} title={tFinance.ringTitle} />
        </Card>
      </div>

      <ChartCard
        title={tFinance.trend}
        chart={<IncomeExpenseChart points={trend} title={tFinance.trend} />}
        table={<MonthTable points={trend} />}
      />
    </>
  );
}
