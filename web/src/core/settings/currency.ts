/** Picking the main currency (setup, Settings → Allgemein); the running app follows it through `startMainCurrency`. */
import { applyMainCurrency, isCurrencyCode, STORED_CURRENCY } from '@/core/money';
import type { FormatRegion } from '@/core/i18n/format';
import { CORE_SCOPE } from './core';
import { setSettings } from './settings';

/** Picks the main currency: written to the synced setting and taken into the running app at once. */
export async function setMainCurrency(code: string): Promise<void> {
  if (!isCurrencyCode(code)) return;
  applyMainCurrency(code);
  await setSettings(CORE_SCOPE, { currency: code }, { currency: STORED_CURRENCY });
}

/** The currency a region's country suggests in the setup (a suggestion only; any code can be picked). */
const COUNTRY_CURRENCY: Readonly<Record<string, string>> = {
  AT: 'EUR',
  BR: 'BRL',
  CH: 'CHF',
  DE: 'EUR',
  ES: 'EUR',
  FR: 'EUR',
  GB: 'GBP',
  IE: 'EUR',
  MX: 'MXN',
  PT: 'EUR',
  US: 'USD',
};

export const regionCurrency = (region: FormatRegion): string =>
  COUNTRY_CURRENCY[region.split('-')[1] ?? ''] ?? STORED_CURRENCY;
