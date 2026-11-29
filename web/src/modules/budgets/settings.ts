import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';
import { t } from '@/strings';

export const settingsSchema = z.object({
  /** Default warning threshold of a budget (percent of its limit). */
  warnAtPercent: z.number().int().min(10).max(99),
  /** One line per budget: where the period ends at the pace so far. */
  showForecast: z.boolean(),
  /** The charts above the cards (spent and limit, daily rate, forecast, trend, breakdown). */
  showCharts: z.boolean(),
  /** Finance & saving (CONCEPT §6, §8): a proposal when the main income is in (on). */
  proposeOnIncome: z.boolean(),
  /** The rest of the period offered with the next income, on the device that settled it (off). */
  proposeRest: z.boolean(),
  /*
   * The proposal's answers, synced so no other device asks again (hand-off 03). Not shown as settings.
   * `proposalIncomeId`: the income the answers in `answeredGoalIds` belong to; `answeredIncomeId`: an income that is
   * answered in full; `answeredMonth`: 'YYYY-MM' in which a proposal was last answered (one income per month).
   */
  proposalIncomeId: z.string(),
  answeredGoalIds: z.array(z.string()),
  answeredIncomeId: z.string(),
  answeredMonth: z.string(),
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
  proposalIncomeId: '',
  answeredGoalIds: [],
  answeredIncomeId: '',
  answeredMonth: '',
};

export const settings: ModuleSettings = {
  schema: settingsSchema,
  defaults: DEFAULTS,
  fields: [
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
