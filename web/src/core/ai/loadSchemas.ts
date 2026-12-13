/**
 * Loads every module's `aiSchema` (lazy chunks, `core/ai/scope.ts`). `preloadAiSchemas` runs once after the
 * first render, when the browser is idle, so the schemas are there long before anyone asks; entry points
 * that read them (assistant, search, data API, local API, local model, training) still await
 * `ensureAiSchemas` (or `loadAiSchemas` with their own manifests) first.
 */
import { useEffect } from 'react';
import { allManifests } from '@/core/modules/registry';
import { loadAiSchemas, useAiSchemas } from './scope';

export const ensureAiSchemas = (): Promise<void> => loadAiSchemas(allManifests);

/** After the first render: idle callback where there is one, else a short timeout. */
export function preloadAiSchemas(): void {
  const run = () => void ensureAiSchemas();
  if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 200);
}

/**
 * For components that read schemas while rendering: starts the load (if the preload has not run yet)
 * and re-renders once the schemas arrived.
 */
export function useLoadedAiSchemas(): number {
  useEffect(() => void ensureAiSchemas(), []);
  return useAiSchemas();
}
