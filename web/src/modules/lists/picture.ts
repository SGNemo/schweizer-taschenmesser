import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { today } from '@/core/time/now';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import type { CampVars } from '@/ui/scene/spots/camp';
import { packingUnderWay } from './logic';
import { itemRepo, listRepo } from './repo';
import type { Item, List } from './schema';

type Dated = Pick<List, 'kind' | 'tripDate'> & { id: string; updatedAt: number };

/**
 * The camp's variables (living scenes, package 7, modules/extras.md): of the packing lists under way (the ones the
 * packing widget shows, `packingUnderWay`) the one with the nearest trip date from today on, else the one changed last;
 * its progress packed / all items. None (no packing list, or none with items): the plain shore (`{ packed: null }`).
 * No name, place, date or item ever reaches the picture.
 */
export function campVars(
  lists: readonly Dated[],
  items: readonly Pick<Item, 'listId' | 'done'>[],
  day: string,
): CampVars {
  const shown = packingUnderWay(lists, items, day);
  const ahead = shown
    .filter((x) => x.l.tripDate !== undefined && x.l.tripDate >= day)
    .sort((a, b) => a.l.tripDate!.localeCompare(b.l.tripDate!) || b.l.updatedAt - a.l.updatedAt);
  const pick = ahead[0] ?? [...shown].sort((a, b) => b.l.updatedAt - a.l.updatedAt)[0];
  return { packed: pick ? pick.p.done / pick.p.total : null };
}

/**
 * The packing widget's picture vars (`picture.vars`): `undefined` while loading; the shore only in the empty state
 * (QA round 7: beside a list only when nothing is there), `null` (no picture) while a packing list is under way.
 */
export default function useCampVars(): CampVars | null | undefined {
  const data = useLiveQuery(
    () => Promise.all([listRepo.active().toArray(), itemRepo.active().toArray()]),
    [],
  );
  useMinuteNow();
  const day = today();
  return useMemo(() => {
    if (!data) return undefined;
    const v = campVars(data[0], data[1], day);
    return v.packed === null ? v : null;
  }, [data, day]);
}
