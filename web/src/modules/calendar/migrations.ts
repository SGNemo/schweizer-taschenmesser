import type { ModuleManifest } from '@/core/modules/types';

/**
 * Data migrations, keyed by target version. Example (bump manifest.version to 2 as well):
 *   2: (ctx) => ctx.forEachRecord('entry', (r) => ({ note: r.note ?? '' })),
 */
export const migrations: ModuleManifest['migrations'] = {
  // 2: events gained the optional `personId` ("Für"); old records stay valid as they are.
  2: async () => {},
  // 3: events gained the optional `exdates` (skipped occurrences of a recurring event).
  3: async () => {},
  // 4: named calendars (`calendar_calendar`) and the optional `calendarId` on events; nothing to rewrite.
  4: async () => {},
  // 5: reminders gained the optional `once` („einmal“); old records keep the global repeat rule.
  5: async () => {},
  // 6: synced events gained the optional `exdates`; recurrence the optional `skipMissingDays` (ICS).
  6: async () => {},
  // 7: recurrence gained the optional `bySetPos` (n-th weekday, „letzter Freitag“) and keeps unknown keys. Nothing to rewrite.
  7: async () => {},
  // 8: events gained the optional `travelMinutes` („Wegzeit“, leave-on-time aid). Nothing to rewrite.
  8: async () => {},
};
