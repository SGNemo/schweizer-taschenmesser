import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

export const settingsSchema = z.object({
  /** Off = no reminders at all (the rings and the history stay). */
  remindersEnabled: z.boolean(),
});

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: { remindersEnabled: true },
  keywords: ['Trinkerinnerung', 'Wassertimer', 'Durst', 'Pausentage', 'Heatmap'],
  fields: () => import('./settingsFields').then((m) => m.fields),
};
