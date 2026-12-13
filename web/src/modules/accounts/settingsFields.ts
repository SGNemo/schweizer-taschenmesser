/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';
import type { tSecurity } from '@/strings.security';

/** Start-path values, passed in by `settings.ts`: a static import here would split the start chunk. */
export interface FieldDeps {
  tSecurity: typeof tSecurity;
}

export const fields = ({ tSecurity }: FieldDeps): SettingField[] => [
  {
    key: 'autoLockMinutes',
    get label() {
      return t.accounts.meta.settings.autoLockMinutes;
    },
    type: 'select',
    options: [
      {
        value: '1',
        get label() {
          return t.accounts.meta.settings.autoLockMinutes_1;
        },
      },
      {
        value: '5',
        get label() {
          return t.accounts.meta.settings.autoLockMinutes_5;
        },
      },
      {
        value: '15',
        get label() {
          return t.accounts.meta.settings.autoLockMinutes_15;
        },
      },
      {
        value: '30',
        get label() {
          return t.accounts.meta.settings.autoLockMinutes_30;
        },
      },
    ],
  },
  {
    key: 'backgroundLock',
    get label() {
      return t.accounts.meta.settings.backgroundLock;
    },
    type: 'select',
    options: [
      {
        value: 'now',
        get label() {
          return t.accounts.meta.settings.backgroundLock_now;
        },
      },
      {
        value: '30s',
        get label() {
          return t.accounts.meta.settings.backgroundLock_30s;
        },
      },
    ],
  },
  {
    key: 'clipboardSeconds',
    get label() {
      return tSecurity.get().clipboard.label;
    },
    get help() {
      return tSecurity.get().clipboard.help;
    },
    type: 'select',
    options: (['10', '30', '60', '120'] as const).map((value) => ({
      value,
      get label() {
        return tSecurity.get().clipboard[`s${value}`];
      },
    })),
  },
  {
    key: 'originMatch',
    get label() {
      return t.accounts.meta.settings.originMatch;
    },
    type: 'select',
    options: [
      {
        value: 'domain',
        get label() {
          return t.accounts.meta.settings.originMatch_domain;
        },
      },
      {
        value: 'host',
        get label() {
          return t.accounts.meta.settings.originMatch_host;
        },
      },
    ],
  },
  {
    key: 'genLength',
    get label() {
      return t.accounts.meta.settings.genLength;
    },
    type: 'select',
    options: [
      {
        value: '16',
        get label() {
          return t.accounts.meta.settings.genLength_16;
        },
      },
      {
        value: '20',
        get label() {
          return t.accounts.meta.settings.genLength_20;
        },
      },
      {
        value: '24',
        get label() {
          return t.accounts.meta.settings.genLength_24;
        },
      },
      {
        value: '32',
        get label() {
          return t.accounts.meta.settings.genLength_32;
        },
      },
    ],
  },
  {
    key: 'genSymbols',
    get label() {
      return t.accounts.meta.settings.genSymbols;
    },
    type: 'boolean',
  },
  {
    key: 'genAvoidAmbiguous',
    get label() {
      return t.accounts.meta.settings.genAvoidAmbiguous;
    },
    type: 'boolean',
  },
  {
    key: 'breachCheck',
    get label() {
      return t.accounts.meta.settings.breachCheck;
    },
    type: 'boolean',
  },
];
