/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'grouped',
    get label() {
      return t.feeds.meta.settings.grouped;
    },
    get help() {
      return t.feeds.meta.settings.groupedHelp;
    },
    type: 'boolean',
  },
];
