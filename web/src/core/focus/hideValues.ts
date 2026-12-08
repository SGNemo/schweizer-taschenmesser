/**
 * "Werte ausblenden": device-local switch in `_meta` (never synced, never in a backup). Default off.
 * Money figures in widgets are replaced by a neutral placeholder while it is on (see `ui/SensitiveValue`).
 */
import { db } from '@/core/db/db';
import { useSharedLiveQuery } from '@/core/modules/sharedQuery';

export const HIDE_VALUES_KEY = 'focus.hideValues';

const meta = () => db.table<{ key: string; value: unknown }, string>('_meta');

export async function getHideValues(): Promise<boolean> {
  return (await meta().get(HIDE_VALUES_KEY))?.value === true;
}

export async function setHideValues(on: boolean): Promise<void> {
  if (on) await meta().put({ key: HIDE_VALUES_KEY, value: true });
  else await meta().delete(HIDE_VALUES_KEY);
}

/**
 * One live query for every reader: each calendar line, amount and chart reads this, and a page that mounts a hundred
 * of them at once (the month view switching from marks to lines on a window jump) ran a hundred `_meta` reads, each
 * answer a React commit of its own (docs/perf/FEEL-2026-12.md, "calendar jump"). Shared, a new reader gets the known
 * value in its first render.
 */
const useHideValuesQuery = (): boolean | undefined =>
  useSharedLiveQuery(HIDE_VALUES_KEY, getHideValues);

/** Live value; `true` while loading, so a figure is never shown for a moment by mistake. */
export const useHideValues = (): boolean => useHideValuesQuery() ?? true;

/**
 * For the switch in the settings: `undefined` until the value is read. The switch must not stand on "on" for that
 * moment: a tap then would have switched it "off" and left the figures visible.
 */
export const useHideValuesSetting = (): boolean | undefined => useHideValuesQuery();
