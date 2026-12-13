/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'notify',
    get label() {
      return t.exchange.meta.notify;
    },
    type: 'boolean',
    get help() {
      return t.exchange.meta.notifyHelp;
    },
  },
];
