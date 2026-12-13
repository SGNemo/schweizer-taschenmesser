/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'remindDaysBefore',
    get label() {
      return t.vault.meta.settings.remindDaysBefore;
    },
    type: 'number',
  },
  {
    key: 'remindDaysBeforeDeadline',
    get label() {
      return t.vault.meta.settings.remindDaysBeforeDeadline;
    },
    type: 'number',
  },
  {
    key: 'remindTime',
    get label() {
      return t.vault.meta.settings.remindTime;
    },
    type: 'text',
    get help() {
      return t.vault.meta.settings.remindTimeHelp;
    },
  },
  {
    key: 'showInPlan',
    get label() {
      return t.vault.meta.settings.showInPlan;
    },
    type: 'boolean',
    get help() {
      return t.vault.meta.settings.showInPlanHelp;
    },
  },
];
