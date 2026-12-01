import { useLiveQuery } from 'dexie-react-hooks';
import { currencyOf, formatMoney, formatTotals } from '@/core/money';
import { formatDay, today } from '@/core/time/dates';
import { dueState } from '@/core/time/due';
import { t } from '@/strings';
import { DueList, SensitiveValue } from '@/ui';
import { nextCharge, pickTotals, sortSubscriptions, totalsByCurrency } from '../logic';
import { subscriptionRepo } from '../repo';

export default function NextChargesWidget() {
  const subs = useLiveQuery(
    async () => (await subscriptionRepo.active().toArray()).filter((s) => s.active),
    [],
  );
  const day = today();
  const rows = sortSubscriptions(subs ?? [], day).map((s) => ({
    s,
    charge: nextCharge(s, day),
  }));
  const first = rows.find((r) => r.charge);
  const list = (
    <DueList
      loading={!subs}
      empty={t.subscriptions.widgetEmpty}
      emptyAction={{ label: t.homeEmpty.subscriptions, to: '/subscriptions?new=1' }}
      summary={
        // The sum of what still runs (an ended one no longer counts) and the next charge by name; when nothing
        // runs any more there is no sum to name.
        first?.charge
          ? t.subscriptions.ext.widgetSummary(
              formatTotals(pickTotals(totalsByCurrency(subs ?? [], day), 'monthly')),
              first.s.name,
              formatDay(first.charge, 'd. MMM'),
            )
          : undefined
      }
      entries={rows.map(({ s, charge }) => {
        const state = charge ? dueState(charge, day) : undefined;
        return {
          key: s.id,
          title: s.name,
          amount: formatMoney(s.amountMinor, currencyOf(s)),
          tone: state?.tone ?? 'none',
          label: state?.label ?? '–',
        };
      })}
      moreLabel={t.widgets.more}
    />
  );
  // "Werte ausblenden": the list's sum and row amounts are plain text, so the card is one figure to reveal (as the
  // finance card); its note names the count and the next charge without amounts. Never the loading or empty state.
  if (!subs || subs.length === 0) return list;
  const note = [
    t.subscriptions.ext.head.context(subs.length, 0),
    first?.charge
      ? `${t.subscriptions.nextCharge}: ${first.s.name} · ${formatDay(first.charge, 'd. MMM')}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return <SensitiveValue note={note}>{list}</SensitiveValue>;
}
