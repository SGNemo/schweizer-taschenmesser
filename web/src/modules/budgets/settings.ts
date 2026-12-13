import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { t } from '@/strings';

export const settingsSchema = z.object({
  /** Default warning threshold of a budget (percent of its limit). */
  warnAtPercent: z.number().int().min(10).max(99),
  /** One line per budget: where the period ends at the pace so far. */
  showForecast: z.boolean(),
  /** The charts below the cards (trend, breakdown); the cards keep their bars and the forecast line stays. */
  showCharts: z.boolean(),
  /** Finance & saving (CONCEPT §6, §8): a proposal when the main income is in (on). */
  proposeOnIncome: z.boolean(),
  /** The rest of the period offered with the next income, on the device that settled it (off). */
  proposeRest: z.boolean(),
  /** Budget months: the calendar month, or from payday to payday (the main income's day, as "Noch frei"). */
  periodStart: z.enum(['month', 'payday']),
});

export type BudgetSettings = z.output<typeof settingsSchema>;

/** The scope the budgets settings live in. */
export const SETTINGS_SCOPE = 'module.budgets';

export const DEFAULTS: BudgetSettings = {
  warnAtPercent: 80,
  showForecast: true,
  showCharts: true,
  proposeOnIncome: true,
  proposeRest: false,
  periodStart: 'month',
};

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: DEFAULTS,
  fields: [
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
  ],
};
