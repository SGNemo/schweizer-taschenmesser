import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

export const settingsSchema = z.object({
  /** Minutes without input after which a running timer asks; 0 = never ask. */
  idleMinutes: z.number().int().min(0).max(240),
});

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: { idleMinutes: 15 },
  // „Arbeitszeit“: the word a person types for it (the plan row „Arbeitszeit eintragen“ has no way here, W14).
  keywords: [
    'Arbeitszeit',
    'working hours',
    'Stempeluhr',
    'Stundenzettel',
    'Stundensatz',
    'Abwesenheitsfrage',
  ],
  fields: () => import('./settingsFields').then((m) => m.fields),
};
