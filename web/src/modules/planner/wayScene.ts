import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta } from '@/core/db/metaKv';
import { today } from '@/core/time/now';
import type { WayVars } from '@/ui/scene/spots/way';
import { CLOSED_DAY_KEY, closedToday } from './close';
import { useOverviewBoard } from './overviewBoard';
import { useWayVars } from './wayVars';

/**
 * The vars of the planner's panorama-only picture (`manifest.scene`, living scenes package 3b): the way of today in
 * „Mein Tag“, the same vars as the room's strip – today's done list, window and closed state, never its rows.
 * `undefined` while the board loads, `null` without a day of today.
 */
export default function useWayScene(): WayVars | null | undefined {
  // The overview's one board read, shared with the week card and its sign.
  const data = useOverviewBoard();
  const stored = useLiveQuery(async () => (await getMeta<unknown>(CLOSED_DAY_KEY)) ?? null, []);
  const date = data?.today ?? today();
  const day = data?.days.find((d) => d.isToday && d.date === date);
  const vars = useWayVars(day, closedToday(stored, date), !!day);
  if (!data || stored === undefined) return undefined;
  return day ? (vars ?? null) : null;
}
