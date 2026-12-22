import { formatMoney } from '@/core/money';
import { formatDay, monthOf } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { Amount, Card, SectionTitle } from '@/ui';
import { rollupYear, yearSummary } from '../analysis';
import { useCurrency } from '../currency';
import type { FinanceData } from '../types';
import { CategoryDonut, IncomeExpenseChart, useMoneyCell } from './MoneyCharts';
import styles from '../routes/finance.module.css';
import { tFinance } from '@/strings.finance';

/** The year as a table: income, expenses and result per month (numbers right-aligned), the savings rate, where the money went. */
export function YearView({ data, year }: { data: FinanceData; year: number }) {
  const currency = useCurrency();
  const money = (m: number) => formatMoney(m, currency);
  // "Werte ausblenden": the table masks like the chart above it.
  const cell = useMoneyCell();
  const sum = yearSummary(data.txs, year);
  // Every category: the donut folds the small ones itself.
  const top = rollupYear(data.txs, year, data.categories);
  const name = (id: string | undefined) =>
    (id && data.categories.find((c) => c.id === id)?.name) || tFinance.noCategory;
  const e = t.finance.ext.year;
  return (
    <>
      <div className={styles.kpis}>
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{tFinance.income}</span>
          <span className={styles.kpiValue} data-testid="year-income">
            <Amount>{money(sum.income)}</Amount>
          </span>
        </Card>
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{tFinance.expense}</span>
          <span className={styles.kpiValue} data-testid="year-expense">
            <Amount>{money(sum.expense)}</Amount>
          </span>
        </Card>
        <Card className={styles.kpi}>
          <span className={styles.kpiLabel}>{tFinance.net}</span>
          <span className={`${styles.kpiValue} ${sum.net < 0 ? styles.negative : ''}`}>
            <Amount>{money(sum.net)}</Amount>
          </span>
          <span className={styles.muted} data-testid="year-rate">
            {sum.savingsRate === undefined ? e.noIncome : e.savingsRate(String(sum.savingsRate))}
          </span>
        </Card>
      </div>
      <Card className={styles.block}>
        <SectionTitle className={styles.chartTitle}>{e.byMonth}</SectionTitle>
        {/* The months as two lines above their table; months still to come stay empty, not zero. */}
        <IncomeExpenseChart
          points={sum.months.map((m) => ({ ...m, label: formatDay(`${m.month}-01`, 'MMM') }))}
          title={e.byMonth}
          upTo={monthOf(today())}
          testId="year-chart"
        />
        <table className={styles.table} data-testid="year-months">
          <thead>
            <tr>
              <th scope="col">{t.finance.ext.period.month}</th>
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
            {sum.months.map((m) => (
              <tr key={m.month}>
                <th scope="row">{formatDay(`${m.month}-01`, 'LLLL')}</th>
                {m.month > monthOf(today()) ? (
                  // A month still to come has no figures yet: a quiet dash, not three times 0,00 €.
                  <>
                    <td className={`${styles.num} ${styles.muted}`}>–</td>
                    <td className={`${styles.num} ${styles.muted}`}>–</td>
                    <td className={`${styles.num} ${styles.muted}`}>–</td>
                  </>
                ) : (
                  <>
                    <td className={styles.num}>{cell(m.income)}</td>
                    <td className={styles.num}>{cell(m.expense)}</td>
                    <td className={styles.num}>{cell(m.net)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {top.length > 0 ? (
        <Card>
          <SectionTitle className={styles.chartTitle}>{e.topCategories}</SectionTitle>
          <CategoryDonut
            rows={top.map((r) => ({
              categoryId: r.categoryId,
              name: name(r.categoryId),
              amountMinor: r.amountMinor,
            }))}
            title={e.topCategories}
            testId="year-categories"
          />
        </Card>
      ) : null}
    </>
  );
}
