import { addDaysStr, daysBetween } from '@/core/time/dates';
import { eventRepo } from './repo';

/**
 * The planner's „Verschieben …“ of an appointment (`calendar.moveRequested`, QA 7 P28): a single event that starts on
 * `from` starts on `to`; a multi-day event keeps its length, times stay. A series, a gone event or one that starts on
 * another day by now (moved meanwhile) is left alone – false. The undo is the same call with `from` and `to` swapped.
 */
export async function moveEventDay(eventId: string, from: string, to: string): Promise<boolean> {
  if (from === to) return false;
  const ev = await eventRepo.get(eventId);
  if (!ev || ev.deletedAt || ev.recurrence || ev.startDate !== from) return false;
  const shift = daysBetween(from, to);
  await eventRepo.update(eventId, {
    startDate: to,
    ...(ev.endDate ? { endDate: addDaysStr(ev.endDate, shift) } : {}),
  });
  return true;
}
