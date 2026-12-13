/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'soonDays',
    get label() {
      return t.pantry.meta.settings.soonDays;
    },
    type: 'number',
  },
  {
    key: 'autoRestock',
    get label() {
      return t.pantry.meta.settings.autoRestock;
    },
    type: 'boolean',
    get help() {
      return t.pantry.meta.settings.autoRestockHelp;
    },
  },
  {
    key: 'remindDaysBefore',
    get label() {
      return t.pantry.meta.settings.remindDaysBefore;
    },
    type: 'number',
  },
  {
    key: 'remindTime',
    get label() {
      return t.pantry.meta.settings.remindTime;
    },
    type: 'text',
    get help() {
      return t.pantry.meta.settings.remindTimeHelp;
    },
  },
];
