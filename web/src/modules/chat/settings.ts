import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { EFFORTS } from '@/core/ai/providers/types';
import { t } from '@/strings';

const s = t.chat.settings;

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
  fields: [
    {
      key: 'defaultEngine',
      get label() {
        return s.defaultEngine;
      },
      type: 'select',
      options: [
        {
          value: 'router',
          get label() {
            return t.chat.engineRouter;
          },
        },
        {
          value: 'local',
          get label() {
            return t.chat.engineLocal;
          },
        },
      ],
    },
    {
      key: 'keepDays',
      get label() {
        return s.keepDays;
      },
      type: 'select',
      options: KEEP_OPTIONS.map((v) => ({
        value: v,
        label: v === '0' ? s.keepForever : s.keepDaysOption(Number(v)),
      })),
      get help() {
        return s.keepHint;
      },
    },
    {
      key: 'defaultEffort',
      get label() {
        return s.defaultEffort;
      },
      type: 'select',
      get options() {
        return [
          { value: '', label: t.chat.agent.default },
          ...EFFORTS.map((level) => ({ value: level, label: t.chat.agent.effortLevel[level] })),
        ];
      },
      get help() {
        return t.chat.agent.effortHint;
      },
    },
    {
      key: 'defaultLength',
      get label() {
        return s.defaultLength;
      },
      type: 'select',
      get options() {
        return [
          { value: '', label: t.chat.agent.default },
          ...MAX_TOKEN_OPTIONS.map((n) => ({ value: n, label: t.chat.agent.tokens(Number(n)) })),
        ];
      },
      get help() {
        return t.chat.agent.maxTokensHint;
      },
    },
    {
      key: 'savingTips',
      get label() {
        return s.savingTips;
      },
      type: 'boolean',
      get help() {
        return s.savingTipsHint;
      },
    },
  ],
  // Cloud use per month below the chat's own settings (Komfort package 3).
  extra: { after: 'savingTips', component: () => import('./components/UsageOverview') },
};
