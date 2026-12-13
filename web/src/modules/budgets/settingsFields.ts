/** The rows of the module's settings page: a lazy chunk (`settings.fields` loader, core/settings/fields.ts). */
import type { SettingField } from '@/core/modules/types';
import { t } from '@/strings';

export const fields: SettingField[] = [
  {
    key: 'periodStart',
    get label() {
      return t.budgets.ext.settings.periodStart;
    },
    type: 'select',
    options: [
      {
        value: 'month',
        get label() {
          return t.budgets.ext.settings.periodStartMonth;
        },
      },
      {
        value: 'payday',
        get label() {
          return t.budgets.ext.settings.periodStartPayday;
        },
      },
    ],
    get help() {
      return t.budgets.ext.settings.periodStartHelp;
    },
  },
  {
    key: 'warnAtPercent',
    get label() {
      return t.budgets.ext.settings.warnAtPercent;
    },
    type: 'number',
    get help() {
      return t.budgets.ext.settings.warnAtPercentHelp;
    },
  },
  {
    key: 'showForecast',
    get label() {
      return t.budgets.ext.settings.showForecast;
    },
    type: 'boolean',
    get help() {
      return t.budgets.ext.settings.showForecastHelp;
    },
  },
  {
    key: 'showCharts',
    get label() {
      return t.budgets.ext.charts.settings.showCharts;
    },
    type: 'boolean',
    get help() {
      return t.budgets.ext.charts.settings.showChartsHelp;
    },
  },
  // `{income}` is the default name here: a settings label is read without the finance data.
  {
    key: 'proposeOnIncome',
    get label() {
      return t.budgets.saving.settings.propose(t.finance.free.defaultIncome);
    },
    type: 'boolean',
    get help() {
      return t.budgets.saving.settings.proposeHint(t.finance.free.defaultIncome);
    },
  },
  {
    key: 'proposeRest',
    get label() {
      return t.budgets.saving.settings.rest;
    },
    type: 'boolean',
    get help() {
      return t.budgets.saving.settings.restHint;
    },
  },
];
