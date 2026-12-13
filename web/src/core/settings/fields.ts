/**
 * The rows of the modules' settings pages (`manifest.settings.fields`). A module declares them as a loader,
 * so they stay out of the start bundle (`core/modules/lazyPart.ts`); `preloadSettingFields` fetches them once
 * the first screen is up, settings pages load them at mount. Until then a module reads as having no rows,
 * but `hasSettingFields` already knows that it has some (navigation and the settings file need no load).
 */
import { useSyncExternalStore } from 'react';
import { lazyPart } from '@/core/modules/lazyPart';
import type { ModuleManifest, SettingField } from '@/core/modules/types';

const part = lazyPart<SettingField[]>('settings.fields', (m) => m.settings.fields);
const none: SettingField[] = [];

/** The module has settings rows (declared; loaded or not). */
export const hasSettingFields = (m: ModuleManifest): boolean => {
  const f = m.settings.fields;
  return typeof f === 'function' || f.length > 0;
};

/** The loaded rows; empty while they load (or when there are none). */
export const settingFieldsOf = (m: ModuleManifest | undefined): SettingField[] =>
  part.of(m) ?? none;

/** Some of these manifests have rows that are still loading (show no empty state meanwhile). */
export const settingFieldsPending = part.pending;

export const loadSettingFields = part.load;

/** The rows could not be loaded (the page says so and offers a retry instead of looking empty). */
export const settingFieldsFailed = part.failed;

/** Re-renders when rows arrive (returns a counter that changes with every load). */
export const useSettingFieldsVersion = (): number =>
  useSyncExternalStore(part.subscribe, part.version);
