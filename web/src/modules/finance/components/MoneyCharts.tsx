import { useState, type ReactNode } from 'react';
import { formatMoney, formatMoneyAxis } from '@/core/money';
import { dateTimeFormat } from '@/core/i18n/format';
import { formatDay, formatMonth, parseDate } from '@/core/time/dates';
import { useValuesMasked } from '@/core/focus/reveal';
import { HIDDEN_AMOUNT } from '@/core/focus/maskAmounts';
import { t } from '@/strings';
import { Button, Card, SensitiveValue, SectionTitle } from '@/ui';
import { Donut, Trend } from '@/ui/charts';
import { useCurrency } from '../currency';
import type { CategoryTotal, MonthPoint as IncomePoint } from '../logic';
import { changeOver, type MonthPoint as WorthPoint } from '../netWorth';
import styles from '../routes/finance.module.css';
import { tFinance } from '@/strings.finance';

/**
 * The finance charts, all drawn by the shared blocks of `@/ui/charts` (round "Tiefe & Politur", p2): one chart per
 * question, money as `formatMoney` in the shown currency, every one `sensitive` ("Werte ausblenden" masks every
 * amount, the shapes stay). The blocks carry the screen-reader summary and table; the card carries the heading.
 */
/** Short day labels in the app's date format: "5." / "5" alone, "3.10." / "10/3" across months. */
const dayFormat = (dayOnly: boolean) =>
  dateTimeFormat(dayOnly ? { day: 'numeric' } : { day: 'numeric', month: 'numeric' });

/**
 * "Feb." for a month, with the year only where it starts or turns ("Okt. 2025", "Jan. 2026"): "Feb. 26" read as a day.
 */
export const monthLabel = (month: string, index: number): string =>
  formatDay(`${month}-01`, index === 0 || month.endsWith('-01') ? 'MMM yyyy' : 'MMM');

/**
 * A table cell that holds only an amount: with "Werte ausblenden" the whole cell is the mask, sign and currency
 * included (a text mask by pattern would miss "SEK" or keep a "−"), as text, no reveal button per cell.
 */
export function useMoneyCell() {
  const money = useMoney();
  const hide = useValuesMasked();
  return (minor: number): ReactNode =>
    hide ? (
      <>
        <span aria-hidden="true">{HIDDEN_AMOUNT}</span>
        <span className="sr-only">{t.widgets.valueHidden}</span>
      </>
    ) : (
      money(minor)
    );
}

function useMoney() {
  const currency = useCurrency();
  return (minor: number) => formatMoney(minor, currency);
}

/**
 * A balance by day ("Verlauf im Monat", the outlook's curve): one line, labels thinned by the block. Inside one month
 * the day is enough ("1." … "30.", the month switch names the month); the outlook can cross months ("3.10.").
 */
export function DayBalanceChart({
  points,
  title,
  testId,
  dayOnly = false,
}: {
  points: readonly { date: string; balanceMinor: number }[];
  title: string;
  testId: string;
  dayOnly?: boolean;
}) {
  const money = useMoney();
  const days = dayFormat(dayOnly);
  return (
    <Trend
      title={title}
      labels={points.map((p) => days.format(parseDate(p.date)))}
      series={[
        { id: 'balance', label: tFinance.balance, values: points.map((p) => p.balanceMinor) },
      ]}
      format={money}
      formatAxis={formatMoneyAxis}
      sensitive
      data-testid={testId}
    />
  );
}

/** Where the month's (or year's) money went: the donut names every category with its amount and share. */
export function CategoryDonut({
  rows,
  title,
  testId = 'chart-categories',
}: {
  rows: readonly CategoryTotal[];
  title: string;
  testId?: string;
}) {
  const money = useMoney();
  return (
    <Donut
      title={title}
      data={rows.map((r) => ({
        id: r.categoryId ?? `name:${r.name}`,
        label: r.name,
        value: r.amountMinor,
      }))}
      centreLabel={tFinance.expense}
      format={money}
      sensitive
      emptyText={tFinance.noExpenses}
      data-testid={testId}
    />
  );
}

/**
 * Income and expenses per month as two lines (solid and dashed, named in the key with their latest value). `upTo`
 * leaves months after it out (a year that is not over yet does not drop to zero).
 */
export function IncomeExpenseChart({
  points,
  title,
  upTo,
  testId = 'chart-trend',
}: {
  points: readonly IncomePoint[];
  title: string;
  upTo?: string;
  testId?: string;
}) {
  const money = useMoney();
  const known = (p: IncomePoint) => !upTo || p.month <= upTo;
  return (
    <Trend
      title={title}
      labels={points.map((p) => p.label)}
      series={[
        {
          id: 'income',
          label: tFinance.income,
          values: points.map((p) => (known(p) ? p.income : null)),
        },
        {
          id: 'expense',
          label: tFinance.expense,
          values: points.map((p) => (known(p) ? p.expense : null)),
        },
      ]}
      format={money}
      formatAxis={formatMoneyAxis}
      sensitive
      data-testid={testId}
    />
  );
}

/** Table of the months: what the income/expense chart shows, for reading off every value (a visible switch). */
export function MonthTable({ points }: { points: readonly IncomePoint[] }) {
  // "Werte ausblenden" masks the table like the chart it stands for.
  const cell = useMoneyCell();
  return (
    <table className={styles.table} data-testid="table-trend">
      <thead>
        <tr>
          <th scope="col">{tFinance.month_}</th>
          <th scope="col" className={styles.num}>
            {tFinance.income}
          </th>
          <th scope="col" className={styles.num}>
            {tFinance.expense}
          </th>
          <th scope="col" className={styles.num}>
            {tFinance.net}
          </th>
        </tr>
      </thead>
      <tbody>
        {points.map((p) => (
          <tr key={p.month}>
            <td>{p.label}</td>
            <td className={styles.num}>{cell(p.income)}</td>
            <td className={styles.num}>{cell(p.expense)}</td>
            <td className={styles.num}>{cell(p.net)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** A card with a heading and a chart that can be switched to a table of its values. */
export function ChartCard({
  title,
  chart,
  table,
}: {
  title: string;
  chart: ReactNode;
  table: ReactNode;
}) {
  const [asTable, setAsTable] = useState(false);
  return (
    <Card>
      <div className={styles.chartHead}>
        <SectionTitle className={styles.chartTitle}>{title}</SectionTitle>
        <Button
          variant="ghost"
          size="sm"
          aria-label={asTable ? tFinance.showChart : tFinance.showTable}
          onClick={() => setAsTable(!asTable)}
        >
          {asTable ? tFinance.chartShort : tFinance.tableShort}
        </Button>
      </div>
      {asTable ? table : chart}
    </Card>
  );
}

/**
 * The net worth at each month's end ("Verlauf"). The scale does not start at zero (a small change stays visible); the
 * sentence below names the change since the first month. Today's value is the head's figure, so it is not repeated.
 */
export function NetWorthChart({ points, title }: { points: readonly WorthPoint[]; title: string }) {
  const money = useMoney();
  const change = changeOver([...points]);
  const since = change ? formatMonth(change.since) : '';
  return (
    <Card>
      <SectionTitle className={styles.chartTitle}>{title}</SectionTitle>
      <Trend
        title={title}
        labels={points.map((p, i) => monthLabel(p.month, i))}
        series={[
          {
            id: 'worth',
            label: tFinance.netWorth.widget,
            values: points.map((p) => p.valueMinor),
          },
        ]}
        format={money}
        formatAxis={formatMoneyAxis}
        sensitive
        data-testid="net-worth-chart"
      />
      {change ? (
        <p className={styles.curveFoot} data-testid="net-worth-chart-change">
          {change.diffMinor === 0 ? (
            tFinance.netWorthUnchanged(since)
          ) : (
            <SensitiveValue compact>
              {tFinance.netWorthChange(
                `${change.diffMinor > 0 ? '+' : '−'}${money(Math.abs(change.diffMinor))}`,
                since,
              )}
            </SensitiveValue>
          )}
        </p>
      ) : null}
    </Card>
  );
}
