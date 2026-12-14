/**
 * Writing the closed day (planner day room 5): `_meta` `planner.closedDay`, then the native schedule is rebuilt – the
 * evening notification „Tag abschließen?“ skips a closed day, and Android plans its alarms ahead, so a write the
 * schedule's own triggers do not see (`_meta`) must ask for it. Kept apart from `close.ts`, which the notification
 * source imports (the schedule reads that source).
 */
import { deleteMeta, setMeta } from '@/core/db/metaKv';
import { resyncNativeSchedule } from '@/core/notifications/nativeSchedule';
import { CLOSED_DAY_KEY } from './close';

/** `day`: closed on this device; `undefined`: open again („Wieder aufmachen“). */
export async function storeClosedDay(day: string | undefined): Promise<void> {
  if (day) await setMeta(CLOSED_DAY_KEY, day);
  else await deleteMeta(CLOSED_DAY_KEY);
  // Nothing to plan where the platform cannot schedule; a failure leaves the next regular rebuild.
  void resyncNativeSchedule().catch(() => undefined);
}
