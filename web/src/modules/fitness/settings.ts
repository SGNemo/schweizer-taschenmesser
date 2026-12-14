import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

/** `kcalGoal` and `weekSessions`: 0 = no goal (then the widget only counts). Never computed by itself. */
export const settingsSchema = z.object({
  nutrition: z.boolean(),
  kcalGoal: z.number().int().min(0).max(9999),
  weekSessions: z.number().int().min(0).max(21),
  /** Rest timer of „Einheit starten“ in seconds; 0 = no timer. */
  restSec: z.number().int().min(0).max(600),
});
export type FitnessSettings = z.output<typeof settingsSchema>;

export const DEFAULTS: FitnessSettings = {
  nutrition: true,
  kcalGoal: 0,
  weekSessions: 0,
  restSec: 90,
};

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: DEFAULTS,
  keywords: ['training', 'kalorien', 'kcal', 'sport', 'essen', 'pause', 'timer'],
  fields: () => import('./settingsFields').then((m) => m.fields),
};
