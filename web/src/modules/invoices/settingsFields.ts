/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'remindDaysBefore',
    get label() {
      return t.invoices.meta.settings.remindDaysBefore;
    },
    type: 'number',
    get help() {
      return t.invoices.meta.settings.remindDaysBeforeHelp;
    },
  },
  {
    key: 'remindTime',
    get label() {
      return t.invoices.meta.settings.remindTime;
    },
    type: 'text',
    get help() {
      return t.invoices.meta.settings.remindTimeHelp;
    },
  },
  {
    key: 'bookWhenPaid',
    get label() {
      return t.invoices.meta.settings.bookWhenPaid;
    },
    type: 'boolean',
    get help() {
      return t.invoices.meta.settings.bookWhenPaidHelp;
    },
  },
  {
    key: 'showInPlan',
    get label() {
      return t.invoices.meta.settings.showInPlan;
    },
    type: 'boolean',
    get help() {
      return t.invoices.meta.settings.showInPlanHelp;
    },
  },
];
