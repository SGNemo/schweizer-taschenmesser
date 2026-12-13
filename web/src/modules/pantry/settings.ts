import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

export const settingsSchema = z.object({
  soonDays: z.number().int().min(0).max(60),
  remindDaysBefore: z.number().int().min(0).max(30),
  autoRestock: z.boolean(),
  remindTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: { soonDays: 3, autoRestock: true, remindDaysBefore: 1, remindTime: '18:00' },
  fields: () => import('./settingsFields').then((m) => m.fields),
};
