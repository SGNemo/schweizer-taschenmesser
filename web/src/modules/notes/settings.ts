import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

export const settingsSchema = z.object({
  width: z.enum(['narrow', 'medium', 'full']),
  wordCount: z.boolean(),
  view: z.enum(['list', 'cards']),
});
export type NotesSettings = z.output<typeof settingsSchema>;

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: { width: 'narrow', wordCount: true, view: 'list' } satisfies NotesSettings,
  fields: () => import('./settingsFields').then((m) => m.fields),
};
