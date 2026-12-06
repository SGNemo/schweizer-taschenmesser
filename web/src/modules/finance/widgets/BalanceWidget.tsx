import { dateTimeFormat } from '@/core/i18n/format';
import { currencyOf, DEFAULT_CURRENCY, formatMoney, sumMinor } from '@/core/money';
import { endOfMonthStr, monthOf, parseDate, today } from '@/core/time/dates';
import { t } from '@/strings';
import { KpiWidget, SensitiveValue, useWidgetSize } from '@/ui';
import { BankCard } from '@/ui/identity';
import {
  balances,
  changeSinceMonthEnd,
  currenciesOf,
  filterByCurrency,
  monthlyTrend,
  sortAccounts,
} from '../logic';
import { totalBalance, useFinanceData } from '../summary';
import { tFinance } from '@/strings.finance';

export default function BalanceWidget() {
  const all = useFinanceData();
  // The widget shows the first currency (the euro if there is a euro account); the others are named below.
  const currencies = all ? currenciesOf(all.accounts) : [DEFAULT_CURRENCY];
  const currency = currencies[0] ?? DEFAULT_CURRENCY;
  const data = all && currencies.length > 1 ? filterByCurrency(all, currency) : all;
  const others = all
    ? currencies
        .slice(1)
        .map((c) => formatMoney(totalBalance(filterByCurrency(all, c)) ?? 0, c))
        .join(' · ')
    : '';
  const balance = totalBalance(data);
  const loading = !data || balance === undefined;
  const noAccounts = Boolean(data && data.accounts.length === 0);

  const day = today();
  const trend = data ? monthlyTrend(data.txs, monthOf(day), 6) : [];
  // The chip: what the accounts hold now against the end of last month (balances, not this month's
  // income − expense), so it names a fixed point ("seit Ende Oktober") instead of setting a part month
  // against a whole one; opening balances of accounts added this month cancel out.
  const { change: net, since } = data
    ? changeSinceMonthEnd(data.accounts, data.txs, day)
    : { change: 0, since: day };
  const sinceMonth = dateTimeFormat({ month: 'long' }).format(parseDate(since));
  const series = data
    ? trend.map((p) => {
        const asOf = p.month === monthOf(day) ? day : endOfMonthStr(`${p.month}-01`);
        return sumMinor(balances(data.accounts, data.txs, asOf).values());
      })
    : [];
  const size = useWidgetSize();
  const first = data
    ? sortAccounts(data.accounts).find((a) => currencyOf(a) === currency)
    : undefined;
  const firstBalance =
    first && data ? (balances(data.accounts, data.txs, day).get(first.id) ?? 0) : 0;
  const accountsLabel = tFinance.headline.accounts(data?.accounts.length ?? 0);
  const body = (
    <>
      {/* The module's signature in small (identity v2): the first account as a card; the figure below is the total. */}
      {size !== 's' && data && first && data.accounts.length > 1 ? (
        <BankCard compact name={first.name} balance={formatMoney(firstBalance, currency)} />
      ) : null}
      {/* The kennzahl shape (identity v3.1, KpiWidget = WidgetBody + KennzahlBody): figure, context line, trend, sparkline at l. */}
      <KpiWidget
        loading={loading && !noAccounts}
        value={noAccounts || balance === undefined ? undefined : formatMoney(balance, currency)}
        empty={tFinance.noAccounts}
        emptyAction={{ label: tFinance.title, to: '/finance?tab=accounts' }}
        // The figure is the net worth ("Vermögen", what the accounts hold; tab "Verlauf"): the context line names it
        // first instead of showing it as a second number. The second money card (after "Geld"): the net worth in the smaller figure; free money is the card "Geld".
        figure="secondary"
        context={[
          tFinance.netWorth.widget,
          others,
          // No comparison of the month's spending here: mid-month it set a part month against a whole one (the page's
          // cards and the card "Geld" carry the month). What the figure is, then how many accounts it covers.
          accountsLabel,
        ]
          .filter(Boolean)
          .join(' · ')}
        trend={
          net !== 0
            ? {
                direction: net > 0 ? 'up' : 'down',
                text: t.widgets.kpiSinceMonthEnd(
                  `${net > 0 ? '+' : ''}${formatMoney(net, currency)}`,
                  sinceMonth,
                ),
              }
            : undefined
        }
        series={series}
        seriesLabel={t.widgets.kpiSeries}
      />
    </>
  );
  return (
    <>
      {/* Hidden amounts ("Werte ausblenden"): only real data is masked, never the loading or empty state. */}
      {loading || noAccounts ? (
        body
      ) : (
        <SensitiveValue note={tFinance.netWorth.named(data?.accounts.length ?? 0)}>
          {body}
        </SensitiveValue>
      )}
    </>
  );
}
