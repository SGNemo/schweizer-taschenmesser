/**
 * date-fns locales for month and weekday names. Only German is in the start bundle; the English ones
 * load with the English catalog (`core/i18n/catalogs.ts`, which always loads English as the fallback).
 * Frozen languages (es, fr, pt-BR; docs/i18n/FROZEN.md) have none: `dateLocale()` only returns de-* and
 * en-* regions. Until English is registered an English region falls back to German names, which only
 * a switch faster than the catalog load could show (`setLangPref` awaits the catalog first).
 */
import type { Locale } from 'date-fns';
import { de, deAT } from 'date-fns/locale';

const locales = new Map<string, Locale>([
  ['de-DE', de],
  ['de-AT', deAT],
  ['de-CH', de],
]);

/** Adds locales by region (`en-GB`); called by the catalog loader. */
export function registerDateLocales(more: Record<string, Locale>): void {
  for (const [region, locale] of Object.entries(more)) locales.set(region, locale);
}

/** The date-fns locale of a format region; German when the region has none (yet). */
export const dateFnsLocale = (region: string): Locale => locales.get(region) ?? de;
