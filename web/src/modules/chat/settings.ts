import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { EFFORTS } from '@/core/ai/providers/types';

export const KEEP_OPTIONS = ['0', '30', '90', '365'] as const;
/** Output limits a chat can choose (tokens per answer). */
export const MAX_TOKEN_OPTIONS = ['1024', '4096', '16000', '32000'] as const;

const schema = z.object({
  defaultEngine: z.enum(['local', 'router']),
  /** Days after which unused, unpinned chats are deleted; '0' = never. */
  keepDays: z.enum(KEEP_OPTIONS),
  /** Agent options new chats start with ('' = provider default); each chat can change them. */
  defaultEffort: z.enum(['', ...EFFORTS]).default(''),
  defaultLength: z.enum(['', ...MAX_TOKEN_OPTIONS]).default(''),
  /** Short hints in the chat when a conversation costs more tokens than needed (never blocks). */
  savingTips: z.boolean().default(true),
});

export const settings: ModuleSettings = {
  schema,
  defaults: {
    defaultEngine: 'router',
    keepDays: '0',
    defaultEffort: '',
    defaultLength: '',
    savingTips: true,
  },
  fields: () =>
    import('./settingsFields').then((m) => m.fields({ EFFORTS, KEEP_OPTIONS, MAX_TOKEN_OPTIONS })),
  // Cloud use per month below the chat's own settings (Komfort package 3).
  extra: { after: 'savingTips', component: () => import('./components/UsageOverview') },
};
