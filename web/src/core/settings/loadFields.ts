/**
 * Loads every module's settings rows (lazy chunk, `core/settings/fields.ts`): once after the first render
 * when the browser is idle, and at mount on settings pages. Kept apart from `fields.ts` so the readers
 * there (navigation, settings file) do not pull the registry in.
 */
import { useEffect } from 'react';
import { allManifests } from '@/core/modules/registry';
import { loadSettingFields, useSettingFieldsVersion } from './fields';

export const ensureSettingFields = (): Promise<void> => loadSettingFields(allManifests);

let scheduled = false;

/** After the first render: idle callback where there is one, else a short timeout (scheduled once). */
export function preloadSettingFields(): void {
  if (scheduled) return;
  scheduled = true;
  const run = () => void ensureSettingFields();
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 200);
}

/**
 * For components that read the rows while rendering; re-renders once they arrived. By default it only
 * schedules the idle preload; `eager` (settings pages) loads at mount, and a failed load is tried again
 * on the next visit.
 */
export function useSettingFields(eager = false): number {
  useEffect(() => (eager ? void ensureSettingFields() : preloadSettingFields()), [eager]);
  return useSettingFieldsVersion();
}
