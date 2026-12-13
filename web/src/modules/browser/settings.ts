import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { DEFAULT_ENGINE, SEARCH_ENGINES } from './lib/searchEngines';

const schema = z.object({
  engine: z.string(),
  customUrl: z.string(),
  history: z.boolean(),
  httpWarning: z.boolean(),
  blocker: z.boolean(),
  hint: z.boolean(),
  tabPreview: z.boolean(),
});

export type BrowserPrefs = z.output<typeof schema>;

export const settings: ModuleSettings = {
  schema,
  defaults: {
    engine: DEFAULT_ENGINE,
    customUrl: '',
    history: true,
    httpWarning: true,
    blocker: true,
    hint: true,
    tabPreview: false,
  },
  keywords: ['Browser', 'Internet', 'Suche', 'Werbung', 'Tracker'],
  // Desktop-only rows are left out on Android (settingsFields.ts); a lazy chunk (core/settings/fields.ts).
  fields: () => import('./settingsFields').then((m) => m.visibleFields({ SEARCH_ENGINES })),
};
