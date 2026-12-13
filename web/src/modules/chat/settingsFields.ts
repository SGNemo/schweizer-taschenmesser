/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import type { EFFORTS } from '@/core/ai/providers/types';
import { t } from '@/strings';
import type { KEEP_OPTIONS, MAX_TOKEN_OPTIONS } from './settings';

const s = t.chat.settings;

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  EFFORTS: typeof EFFORTS;
  KEEP_OPTIONS: typeof KEEP_OPTIONS;
  MAX_TOKEN_OPTIONS: typeof MAX_TOKEN_OPTIONS;
}

export const fields = ({ EFFORTS, KEEP_OPTIONS, MAX_TOKEN_OPTIONS }: FieldDeps): SettingField[] => [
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
];
