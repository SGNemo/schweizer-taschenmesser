import { useLiveQuery } from 'dexie-react-hooks';
import { getPlatform } from '@/core/platform';
import { StatusWidget } from '@/ui';
import { itemRepo } from '../repo';
import { useExchangeView } from '../state';
import { tExchange } from '@/strings.exchange';

/**
 * Home screen: what is new from the other device (not looked at since the page was open), never
 * a counter that only grows – it clears when the page is opened. Files that wait for _Annehmen_ are
 * said calmly (package 4: neutral tone, no red, no urgency): as the state when nothing else is new,
 * else as the hint line. One action: open the page.
 */
export default function ExchangeWidget() {
  const fresh = useLiveQuery(
    async () =>
      (
        await itemRepo
          .active()
          .filter((r) => r.direction === 'in' && r.unseen)
          .toArray()
      ).length,
    [],
  );
  const asking = useExchangeView(
    (v) => v.files.filter((f) => f.direction === 'in' && f.state === 'asking').length,
  );
  if (!getPlatform().exchange.side) {
    return (
      <StatusWidget
        icon="swap"
        state={tExchange.unsupported}
        action={{ label: tExchange.widget.open, to: '/exchange' }}
      />
    );
  }
  return (
    <StatusWidget
      icon="swap"
      state={
        fresh
          ? tExchange.widget.fresh(fresh)
          : asking
            ? tExchange.widget.asking(asking)
            : tExchange.widget.nothing
      }
      hint={fresh && asking ? tExchange.widget.asking(asking) : undefined}
      action={{ label: tExchange.widget.open, to: '/exchange' }}
    />
  );
}
