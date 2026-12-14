import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useSharedSky } from '@/core/scene/sharedSky';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import type { WayVars } from '@/ui/scene/spots/way';
import type { BoardDay } from './board';
import { measuredOn, wayOfDay } from './picture';
import { measureRepo } from './repo';

/**
 * The way's vars of today's board day (living scenes, package 3), live: the minute, the shared sky's phase and the
 * measured minutes of today's rounds – one source for the room's strip and the panorama („Mein Tag“, package 3b).
 * `undefined` without a day. Never reads the day's rows (`wayOfDay`).
 */
export function useWayVars(
  day: BoardDay | undefined,
  closed: boolean,
  on = true,
): WayVars | undefined {
  const sky = useSharedSky();
  const now = useMinuteNow();
  // measured minutes of today's rounds (package 8): the cairn's height before the estimate – the whole table is small
  // (at most five records per key, pruned in `recordMeasure`; only `key` is indexed, so no index on `on` to filter by)
  const records = useLiveQuery(() => (on ? measureRepo.active().toArray() : []), [on]);
  // known, cosmetic: a focus round's measured minutes may land one render after the board, so a new cairn's size can
  // change while it settles – the kit's `useArrival` then jumps to the end
  const date = day?.date;
  const measured = useMemo(() => measuredOn(records ?? [], date ?? ''), [records, date]);
  return useMemo(
    () => (day ? wayOfDay(day, now, closed, sky.phase, measured) : undefined),
    [day, now, closed, sky.phase, measured],
  );
}
