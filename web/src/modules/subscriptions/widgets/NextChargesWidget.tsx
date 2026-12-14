import { useLiveQuery } from 'dexie-react-hooks';
import { currencyOf, formatMoney, formatTotals } from '@/core/money';
import { formatDay, today } from '@/core/time/dates';
import { dueState } from '@/core/time/due';
import { t } from '@/strings';
import { Amount, DueList, SensitiveValue } from '@/ui';
import { nextCharge, pickTotals, sortSubscriptions, totalsByCurrency } from '../logic';
import { subscriptionRepo } from '../repo';
import { tSubscriptions } from '@/strings.subscriptions';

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
  // "Werte ausblenden": the sum line is the card's figure to reveal (its note names the count and the next charge
  // without amounts); every row keeps its name and state, only its amount is the dots.
  const note = [
    t.subscriptions.ext.head.context(subs?.length ?? 0, 0),
    first?.charge
      ? `${tSubscriptions.nextCharge}: ${first.s.name} · ${formatDay(first.charge, 'd. MMM')}`
      : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <DueList
      loading={!subs}
      empty={tSubscriptions.widgetEmpty}
      emptyAction={{ label: t.homeEmpty.subscriptions, to: '/subscriptions?new=1' }}
      summary={
        // The sum of what still runs (an ended one no longer counts) and the next charge by name; when nothing
        // runs any more there is no sum to name.
        first?.charge ? (
          <SensitiveValue compact note={note}>
            {t.subscriptions.ext.widgetSummary(
              formatTotals(pickTotals(totalsByCurrency(subs ?? [], day), 'monthly')),
              first.s.name,
              formatDay(first.charge, 'd. MMM'),
            )}
          </SensitiveValue>
        ) : undefined
      }
      entries={rows.map(({ s, charge }) => {
        const state = charge ? dueState(charge, day) : undefined;
        return {
          key: s.id,
          title: s.name,
          amount: <Amount>{formatMoney(s.amountMinor, currencyOf(s))}</Amount>,
          tone: state?.tone ?? 'none',
          label: state?.label ?? '–',
        };
      })}
      moreLabel={t.widgets.more}
    />
  );
}
