/** App-wide preferences (synced scope `core`): display name, first day of the week, main currency. */
import { z } from 'zod';
import { isCurrencyCode, STORED_CURRENCY } from '@/core/money';
import { getSettings, useSettings } from './settings';

export const CORE_SCOPE = 'core';

export const coreSettingsSchema = z.object({
  /** Optional name for greetings; empty = none. */
  displayName: z.string().max(60),
  /** First weekday of calendar weeks: Monday (ISO 1) or Sunday (7). */
  weekStart: z.enum(['mon', 'sun']),
  /** Main currency (ISO 4217); read through `core/money.ts` `mainCurrency()`, written by `setMainCurrency`. */
  currency: z.string().refine(isCurrencyCode).catch(STORED_CURRENCY),
});
export type CoreSettings = z.infer<typeof coreSettingsSchema>;
export const DEFAULT_CORE: CoreSettings = {
  displayName: '',
  weekStart: 'mon',
  currency: STORED_CURRENCY,
};

/** ISO weekday number of the first day of the week. */
export type WeekStart = 1 | 7;

export function useWeekStart(): WeekStart {
  const [values] = useSettings(CORE_SCOPE, coreSettingsSchema, DEFAULT_CORE);
  return values?.weekStart === 'sun' ? 7 : 1;
}

/** `useWeekStart` outside React (notification and plan sources). */
export async function getWeekStart(): Promise<WeekStart> {
  const values = await getSettings(CORE_SCOPE, coreSettingsSchema, DEFAULT_CORE);
  return values.weekStart === 'sun' ? 7 : 1;
}
