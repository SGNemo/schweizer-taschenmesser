import { createRepo } from '@/core/db/repo';
import { tableName } from '@/core/db/schema';
import type { Stored } from '@/core/db/types';
import { occurrenceFrom } from './exdates';
import { calendarSchema, eventSchema, externalEventSchema, type CalendarEvent } from './schema';

export const eventRepo = createRepo(tableName('calendar', 'event'), eventSchema);
export const externalRepo = createRepo(tableName('calendar', 'external'), externalEventSchema);
export const calendarRepo = createRepo(tableName('calendar', 'calendar'), calendarSchema);

/**
 * Takes single days out of a series (`exdates` = all its skipped days). When none is left the series goes too: it
 * would show nowhere and could never be opened again.
 */
export async function writeSkipped(
  series: Stored<CalendarEvent>,
  exdates: string[],
): Promise<void> {
  if (occurrenceFrom({ ...series, exdates }, series.startDate))
    await eventRepo.update(series.id, { exdates });
  else await eventRepo.remove(series.id);
}
