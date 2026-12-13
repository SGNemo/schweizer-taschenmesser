/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'idleMinutes',
    get label() {
      return t.timetrack.meta.settings.idleMinutes;
    },
    type: 'number',
    get help() {
      return t.timetrack.meta.settings.idleHelp;
    },
  },
];
