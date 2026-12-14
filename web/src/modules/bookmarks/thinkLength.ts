/**
 * The last chosen Bedenkzeit length (1 Tag · 1 Woche · 1 Monat · keine), device-local (`_meta` `bookmarks.thinkLength`;
 * never synced, never in a backup). Default: a week.
 */
import { getMeta, setMeta } from '@/core/db/metaKv';
import { addDaysStr, addMonthsStr } from '@/core/time/dates';

export const THINK_LENGTHS = ['day', 'week', 'month', 'none'] as const;
export type ThinkLength = (typeof THINK_LENGTHS)[number];
export const THINK_LENGTH_KEY = 'bookmarks.thinkLength';

export async function getThinkLength(): Promise<ThinkLength> {
  const v = await getMeta<string>(THINK_LENGTH_KEY);
  return (THINK_LENGTHS as readonly string[]).includes(v ?? '') ? (v as ThinkLength) : 'week';
}

export async function setThinkLength(v: ThinkLength): Promise<void> {
  await setMeta(THINK_LENGTH_KEY, v);
}

/** The last day of the Bedenkzeit from `day` on; "keine" → none. */
export function thinkUntilFrom(day: string, length: ThinkLength): string | undefined {
  if (length === 'none') return undefined;
  if (length === 'day') return addDaysStr(day, 1);
  if (length === 'week') return addDaysStr(day, 7);
  return addMonthsStr(day, 1);
}
