/**
 * What the assistant may see. A module without `aiSchema` does not exist for the AI: it is not in
 * the prompt, the tools, the full-text search or the executor. This is the single filter; the AI
 * entry points (`ask`, `searchEntries`, the prompt builders) all go through it, so a module that
 * holds secrets (`accounts`) is excluded by leaving the schema out – nothing else to remember.
 *
 * The manifest only declares a loader (`aiSchema: () => import('./ai')…`), so the schemas stay out of the
 * start bundle. `loadAiSchemas` fetches them (after the first render, `core/ai/loadSchemas.ts`, and again
 * at every AI entry point); until then a module reads as having none, so a schema that is not loaded yet
 * can only hide a module from the AI, never show one.
 */
import { useSyncExternalStore } from 'react';
import { lazyPart } from '@/core/modules/lazyPart';
import type { ModuleAiSchema, ModuleManifest } from '@/core/modules/types';

/** A manifest with its loaded schema in place of the loader. */
export type AiModule = Omit<ModuleManifest, 'aiSchema'> & { aiSchema: ModuleAiSchema };

const part = lazyPart<ModuleAiSchema>('aiSchema', (m) => m.aiSchema);
const resolved = new WeakMap<ModuleManifest, AiModule>();

/** The module declares a schema (loaded or not). */
export const declaresAiSchema = part.declares;

/** The loaded schema, or undefined (none declared, or not loaded yet). */
export const aiSchemaOf = part.of;

/** The manifest with its loaded schema (same object on every call), or undefined. */
function asAiModule(m: ModuleManifest): AiModule | undefined {
  const schema = part.of(m);
  if (!schema) return undefined;
  if (m.aiSchema === schema) return m as AiModule;
  let r = resolved.get(m);
  if (!r) {
    r = { ...m, aiSchema: schema };
    resolved.set(m, r);
  }
  return r;
}

/** The module has a loaded schema. */
export const hasAiSchema = (m: ModuleManifest): boolean => part.of(m) !== undefined;

/** Some of these manifests declare a schema that is still loading (show no empty state meanwhile). */
export const aiSchemasPending = part.pending;

/** The modules the assistant may see, with their schemas. */
export const aiModules = (manifests: readonly ModuleManifest[]): AiModule[] =>
  manifests.flatMap((m) => asAiModule(m) ?? []);

/** Loads the declared schemas of these manifests (each once; never rejects, a failed load is tried again next time). */
export const loadAiSchemas = part.load;

/**
 * For paths where a guess would change data (data API, JSON import, local API: title fields decide
 * duplicates and references): loads like `loadAiSchemas`, then rejects if a declared schema is missing.
 */
export const requireAiSchemas = part.require;

/** Re-renders when schemas arrive (returns a counter that changes with every load). */
export const useAiSchemas = (): number => useSyncExternalStore(part.subscribe, part.version);
