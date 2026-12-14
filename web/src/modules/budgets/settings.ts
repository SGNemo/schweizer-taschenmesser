import { z } from 'zod';
import type { ModuleSettings } from '@/core/modules/types';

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
  fields: () => import('./settingsFields').then((m) => m.fields),
};
