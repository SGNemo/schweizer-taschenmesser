/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'remindDaysBefore',
    get label() {
      return t.people.meta.settings.remindDaysBefore;
    },
    type: 'number',
    get help() {
      return t.people.meta.settings.remindDaysBeforeHelp;
    },
  },
  {
    key: 'remindTime',
    get label() {
      return t.people.meta.settings.remindTime;
    },
    type: 'text',
    get help() {
      return t.people.meta.settings.remindTimeHelp;
    },
  },
  {
    key: 'showInPlan',
    get label() {
      return t.people.meta.settings.showInPlan;
    },
    type: 'boolean',
    get help() {
      return t.people.meta.settings.showInPlanHelp;
    },
  },
];
