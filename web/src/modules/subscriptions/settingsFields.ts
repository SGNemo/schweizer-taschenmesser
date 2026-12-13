/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'cancelRemindDaysBefore',
    get label() {
      return t.subscriptions.meta.settings.cancelRemindDaysBefore;
    },
    type: 'number',
    get help() {
      return t.subscriptions.meta.settings.cancelRemindDaysBeforeHelp;
    },
  },
  {
    key: 'trialRemindDaysBefore',
    get label() {
      return t.subscriptions.ext.trial.remindDaysBefore;
    },
    type: 'number',
    get help() {
      return t.subscriptions.ext.trial.remindDaysBeforeHelp;
    },
  },
  {
    key: 'remindTime',
    get label() {
      return t.subscriptions.meta.settings.remindTime;
    },
    type: 'text',
    get help() {
      return t.subscriptions.meta.settings.remindTimeHelp;
    },
  },
  {
    key: 'priceHint',
    get label() {
      return t.subscriptions.meta.settings.priceHint;
    },
    type: 'boolean',
    get help() {
      return t.subscriptions.meta.settings.priceHintHelp;
    },
  },
  {
    key: 'showInPlan',
    get label() {
      return t.subscriptions.meta.settings.showInPlan;
    },
    type: 'boolean',
    get help() {
      return t.subscriptions.meta.settings.showInPlanHelp;
    },
  },
];
