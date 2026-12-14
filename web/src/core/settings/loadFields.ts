/**
 * Loads every module's settings rows (lazy chunk, `core/settings/fields.ts`): once after the first render
 * when the browser is idle, and at mount on settings pages. Kept apart from `fields.ts` so the readers
 * there (navigation, settings file) do not pull the registry in.
 */
import { useEffect } from 'react';
import { allManifests } from '@/core/modules/registry';
import type { ModuleManifest } from '@/core/modules/types';
import { loadSettingFields, settingFieldsFailed, useSettingFieldsVersion } from './fields';

export const ensureSettingFields = (): Promise<void> => loadSettingFields(allManifests);

let scheduled = false;

/** After the first render: idle callback where there is one, else a short timeout (scheduled once). */
export function preloadSettingFields(): void {
  if (scheduled) return;
  scheduled = true;
  // A failed load is tried again by the next reader that mounts (search, palette), not only by settings pages.
  const run = () =>
    void ensureSettingFields().then(() => {
      if (allManifests.some(settingFieldsFailed)) scheduled = false;
    });
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 200);
}

/**
 * For components that read the rows while rendering; re-renders once they arrived. By default it only
 * schedules the idle preload; `eager` (settings pages: `true` = every module, or the page's manifest) loads at
 * mount, and a failed load is tried again
 * on the next visit.
 */
export function useSettingFields(eager: boolean | ModuleManifest = false): number {
  useEffect(() => {
    if (eager === false) preloadSettingFields();
    else void (eager === true ? ensureSettingFields() : loadSettingFields([eager]));
  }, [eager]);
  return useSettingFieldsVersion();
}
