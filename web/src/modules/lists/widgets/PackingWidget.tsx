import { useLiveQuery } from 'dexie-react-hooks';
import { t } from '@/strings';
import { ProgressList } from '@/ui';
import { today } from '@/core/time/now';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import { CardPicture } from '@/ui/scene';
import { packingUnderWay, sortLists } from '../logic';
import { itemRepo, listRepo } from '../repo';
import { tLists } from '@/strings.lists';

/** Packing lists that are under way, with how much is packed; a list packed for a trip to come keeps its row. */
export default function PackingWidget() {
  // re-read at the minute tick: a packed list leaves the card the day after its trip
  useMinuteNow();
  const day = today();
  const data = useLiveQuery(async () => {
    const [lists, items] = await Promise.all([
      listRepo.active().toArray(),
      itemRepo.active().toArray(),
    ]);
    return packingUnderWay(sortLists(lists), items, day);
  }, [day]);
  const done = (data ?? []).reduce((n, x) => n + x.p.done, 0);
  const total = (data ?? []).reduce((n, x) => n + x.p.total, 0);
  return (
    <>
      <ProgressList
        loading={!data}
        empty={tLists.packingEmpty}
        emptyAction={{ label: tLists.packingAction, to: '/lists?new=1' }}
        summary={total > 0 ? t.widgets.packingSummary(done, total) : undefined}
        entries={(data ?? []).map(({ l, p }) => ({
          key: l.id,
          title: l.name,
          value: p.done,
          max: p.total,
          detail: `${p.done}/${p.total}`,
        }))}
      />
      {/* the camp on the near shore (living scenes, package 7): shown only where the overview gives the card a scene,
          and only in the empty state (QA round 7: beside a list only when nothing is there) */}
      {data && data.length === 0 ? <CardPicture widgetKey="lists:packing" /> : null}
    </>
  );
}
