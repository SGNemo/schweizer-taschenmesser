/** The days proposed for things „Noch ohne Tag“ (the chip „Vorschlag: Do · Frist Fr“). */
import { useEffect, useEffectEvent, useState } from 'react';
import type { Board } from '../../board';
import { proposeUser } from '../../services';
import type { useBoard } from '../../useBoard';

type WaitRow = Board['waiting'][number];

export function useProposals(data: ReturnType<typeof useBoard>, waiting: readonly WaitRow[]) {
  // „Vorschlag: Do · Frist Fr“ (CONCEPT §2): things without a day that carry a deadline get a day proposed by one dry
  // run over all of them – computed here, never stored; two chips never claim the same room.
  // A ToDo date still ahead gets its own chip („In ToDos“): such a thing takes no room in the proposal either.
  const todoAhead = (w: WaitRow) => !!w.todoDate && data !== undefined && w.todoDate >= data.today;
  const chipKeys = waiting
    .filter(
      (w) =>
        w.reason !== 'later' && w.reason !== 'excluded' && w.hardDue && w.entry && !todoAhead(w),
    )
    .map((w) => w.itemKey)
    .sort();
  // „Neues automatisch vorschlagen“ (package 6): things without a deadline and without a ToDo date get a chip too,
  // proposed after every deadline thing (a deadline chip's day never changes by the switch).
  const laterKeys = data?.settings.suggestNew
    ? waiting
        .filter(
          (w) =>
            w.reason !== 'later' &&
            w.reason !== 'excluded' &&
            !w.hardDue &&
            !w.todoDate &&
            w.entry &&
            w.of === 1,
        )
        .map((w) => w.itemKey)
        .sort()
    : [];
  const chipSig = data
    ? JSON.stringify([
        data.today,
        chipKeys,
        laterKeys,
        waiting.map((w) => [
          w.itemKey,
          w.hardDue,
          w.minutes,
          w.item?.priority ?? w.entry?.priority,
          w.entry?.earliest,
          w.item?.part,
        ]),
        data.settings,
        data.board.days.map((d) => [d.date, d.usable, d.rows.map((r) => [r.unitId, r.minutes])]),
      ])
    : '';
  const [proposals, setProposals] = useState<{ sig: string; days: Record<string, string> }>();
  const propose = useEffectEvent(() => proposeUser(chipKeys, laterKeys));
  const wanted = chipKeys.length + laterKeys.length > 0;
  // `chipSig` holds the keys and the days they depend on.
  useEffect(() => {
    if (!chipSig || !wanted) return;
    let live = true;
    void propose()
      .catch(() => ({}))
      .then((days) => {
        if (live) setProposals({ sig: chipSig, days });
      });
    return () => {
      live = false;
    };
  }, [chipSig, wanted]);
  // Only a proposal for the plan as it is now (a stale one could lay the thing on a day that filled up since).
  // A date the person set in ToDos comes first: its chip, never a proposal over it.
  return (w: WaitRow): string | undefined =>
    (w.hardDue ? !todoAhead(w) : laterKeys.includes(w.itemKey)) && proposals?.sig === chipSig
      ? proposals.days[w.itemKey]
      : undefined;
}
