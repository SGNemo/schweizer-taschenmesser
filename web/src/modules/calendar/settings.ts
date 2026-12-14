import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { HOLIDAY_REGIONS } from './holidays';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const settingsSchema = z.object({
  defaultView: z.enum(['month', 'week', 'day', 'agenda', 'year']),
  /** Public holidays shown in the grids; off by default (computed offline, see holidays.ts). */
  holidayRegion: z.enum(HOLIDAY_REGIONS),
  /** Time of day a new reminder starts with. */
  defaultReminderTime: z.string().regex(TIME),
  /** Time of day all-day events notify at. */
  allDayNotifyTime: z.string().regex(TIME),
});

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: {
    defaultView: 'month',
    holidayRegion: 'off',
    defaultReminderTime: '09:00',
    allDayNotifyTime: '09:00',
  },
  keywords: ['Feiertage', 'Ferien', 'KW', 'Jahresansicht', 'Agenda'],
  fields: () => import('./settingsFields').then((m) => m.fields({ HOLIDAY_REGIONS })),
};
