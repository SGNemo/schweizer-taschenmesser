import { currencyOf, formatMoney, sumMinor } from '@/core/money';
import type { AiComputedResult } from '@/core/modules/types';
import { formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import { computeFree } from './free';
import { loadFreeInput } from './freeData';
import { balances, currenciesOf } from './logic';
import { tFinance } from '@/strings.finance';

/** Answers "Kontostand" style questions locally: the balances and "Noch frei", the same result as the card. */
export default async function compute(
  name: string,
  ctx: { today: string },
): Promise<AiComputedResult | undefined> {
  if (name !== 'balance') return undefined;
  const input = await loadFreeInput(ctx.today);
  const accounts = [...input.accounts];
  const txs = [...input.txs];
  const perAccount = balances(accounts, txs, ctx.today);
  const currencies = currenciesOf(accounts);
  const many = currencies.length > 1;

  const lines: AiComputedResult['lines'] = [
    ...(accounts.length > 1
      ? accounts.map((a) => ({
          label: a.name,
          value: formatMoney(perAccount.get(a.id) ?? 0, currencyOf(a)),
        }))
      : []),
  ];
  for (const currency of currencies) {
    const group = accounts.filter((a) => currencyOf(a) === currency);
    const total = sumMinor(group.map((a) => perAccount.get(a.id) ?? 0));
    const suffix = many ? ` (${currency})` : '';
    lines.push({ label: `${tFinance.balance}${suffix}`, value: formatMoney(total, currency) });
  }
  // "Noch frei" exists in the main currency only (free.ts).
  const free = computeFree(input);
  if (free.state === 'waiting')
    lines.push({
      label: t.finance.free.waitingLabel,
      value: formatMoney(free.stillThereMinor ?? 0, input.currency),
    });
  else if (free.state !== 'noAccount') {
    const until = t.finance.free.until(formatDay(free.horizon, 'd. MMM'));
    lines.push(
      {
        label: `${t.finance.free.label} ${until}`,
        value: formatMoney(free.freeMinor, input.currency),
      },
      {
        label: `${t.finance.free.label} ${t.finance.free.today}`,
        value: formatMoney(free.todayMinor, input.currency),
      },
    );
  }
  return { title: tFinance.title, lines };
}
