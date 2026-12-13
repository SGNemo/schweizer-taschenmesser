import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

export const settingsSchema = z.object({
  /** Open things appear in the planner (`plannable.ts`); only read while the planner is on. */
  showInPlan: z.boolean(),
  remindDaysBefore: z.number().int().min(0).max(60),
  remindTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  /** A paid invoice becomes an expense in Finances (the behaviour since the module exists). */
  bookWhenPaid: z.boolean(),
});

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: {
    showInPlan: true,
    remindDaysBefore: 2,
    remindTime: '09:00',
    bookWhenPaid: true,
  },
  fields: () => import('./settingsFields').then((m) => m.fields),
};
