import { today } from '@/core/time/now';
import { bandStart } from './room';
import { useBoard } from './useBoard';
import { weekLoads } from './weekLoad';

/**
 * The vars of the sign "Wochenlast" (`picture.vars`, loaded only while the sign shows): the band's week as the planner
 * page shows it (Monday to Sunday; on Saturday and Sunday from today). `undefined` while loading.
 */
export default function usePlannerSign(): { sign: number[] | null } | undefined {
  const day = today();
  const from = bandStart(day);
  const data = useBoard(7, from === day ? undefined : { from, span: 7 });
  if (!data) return undefined;
  return { sign: weekLoads(data.view ?? data.board.days) };
}
