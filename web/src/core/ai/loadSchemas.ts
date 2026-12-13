/**
 * Loads every module's `aiSchema` (lazy chunks, `core/ai/scope.ts`). `preloadAiSchemas` runs once after the
 * first render, when the browser is idle, so the schemas are there long before anyone asks; entry points
 * that read them still await `loadAiSchemas` (assistant, search, local model, training) or
 * `requireAiSchemas` (data API, JSON import, local API: no answer without them) first.
 */
import { useEffect } from 'react';
import { allManifests } from '@/core/modules/registry';
import { loadAiSchemas, useAiSchemas } from './scope';

export const ensureAiSchemas = (): Promise<void> => loadAiSchemas(allManifests);

let scheduled = false;

/** After the first render: idle callback where there is one, else a short timeout (scheduled once). */
export function preloadAiSchemas(): void {
  if (scheduled) return;
  scheduled = true;
  const run = () => void ensureAiSchemas();
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 200);
}

/**
 * For components that read schemas while rendering; re-renders once the schemas arrived. By default it
 * only schedules the idle preload (shell parts mounted at start never compete with it); `eager` is for
 * pages that are useless without schemas: they load at mount (also when restored as the start route; accepted, it is one small chunk), and a failed
 * load is tried again on the next visit.
 */
export function useLoadedAiSchemas(eager = false): number {
  useEffect(() => (eager ? void ensureAiSchemas() : preloadAiSchemas()), [eager]);
  return useAiSchemas();
}
