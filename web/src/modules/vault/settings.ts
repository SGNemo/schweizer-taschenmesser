import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

export const settingsSchema = z.object({
  remindDaysBefore: z.number().int().min(0).max(365),
  remindDaysBeforeDeadline: z.number().int().min(0).max(365),
  remindTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  /** Deadlines and expiry dates appear in the planner (`plannable.ts`); only read while the planner is on. */
  showInPlan: z.boolean(),
});

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: {
    remindDaysBefore: 30,
    remindDaysBeforeDeadline: 14,
    remindTime: '09:00',
    showInPlan: true,
  },
  fields: () => import('./settingsFields').then((m) => m.fields),
};
