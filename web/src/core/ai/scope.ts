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
import type { ModuleAiSchema, ModuleManifest } from '@/core/modules/types';

/** A manifest with its loaded schema in place of the loader. */
export type AiModule = Omit<ModuleManifest, 'aiSchema'> & { aiSchema: ModuleAiSchema };

const schemas = new WeakMap<ModuleManifest, ModuleAiSchema>();
const resolved = new WeakMap<ModuleManifest, AiModule>();
const pending = new WeakMap<ModuleManifest, Promise<void>>();
const failed = new WeakSet<ModuleManifest>();
const listeners = new Set<() => void>();
let version = 0;
let loaded = 0;

const isResolved = (m: ModuleManifest): m is AiModule => typeof m.aiSchema === 'object';

/** The module declares a schema (loaded or not). */
export const declaresAiSchema = (m: ModuleManifest): boolean => m.aiSchema !== undefined;

/** The loaded schema, or undefined (none declared, or not loaded yet). */
export const aiSchemaOf = (m: ModuleManifest | undefined): ModuleAiSchema | undefined =>
  !m ? undefined : isResolved(m) ? m.aiSchema : schemas.get(m);

/** The manifest with its loaded schema (same object on every call), or undefined. */
function asAiModule(m: ModuleManifest): AiModule | undefined {
  if (isResolved(m)) return m;
  const schema = schemas.get(m);
  if (!schema) return undefined;
  let r = resolved.get(m);
  if (!r) {
    r = { ...m, aiSchema: schema };
    resolved.set(m, r);
  }
  return r;
}

/** The module has a loaded schema. */
export const hasAiSchema = (m: ModuleManifest): boolean => aiSchemaOf(m) !== undefined;

/** Some of these manifests declare a schema that has not loaded yet (show no empty state meanwhile). */
export const aiSchemasPending = (manifests: readonly ModuleManifest[]): boolean =>
  manifests.some((m) => declaresAiSchema(m) && !hasAiSchema(m) && !failed.has(m));

/** The modules the assistant may see, with their schemas. */
export const aiModules = (manifests: readonly ModuleManifest[]): AiModule[] =>
  manifests.flatMap((m) => asAiModule(m) ?? []);

function remember(m: ModuleManifest, schema: ModuleAiSchema): void {
  schemas.set(m, schema);
  resolved.delete(m);
  loaded++;
}

function notify(): void {
  version++;
  listeners.forEach((l) => l());
}

/** Loads the declared schemas of these manifests (each once; never rejects, a failed load is tried again next time). */
export async function loadAiSchemas(manifests: readonly ModuleManifest[]): Promise<void> {
  const before = loaded;
  await Promise.all(
    manifests.map((m) => {
      if (typeof m.aiSchema !== 'function' || schemas.has(m)) return undefined;
      let p = pending.get(m);
      if (!p) {
        failed.delete(m);
        p = m
          .aiSchema()
          .then((schema) => remember(m, schema))
          // A chunk that fails to load leaves the module out of the AI (the safe side) until the next try.
          .catch(() => {
            failed.add(m);
          })
          .finally(() => pending.delete(m));
        pending.set(m, p);
      }
      return p;
    }),
  );
  // One re-render per load, not one per module (they share one chunk, `ai-schemas` in scripts/lib/chunkGroups.ts).
  if (loaded !== before || manifests.some((m) => failed.has(m))) notify();
}

/**
 * For paths where a guess would change data (data API, JSON import, local API: title fields decide
 * duplicates and references): loads like `loadAiSchemas`, then rejects if a declared schema is missing.
 */
export async function requireAiSchemas(manifests: readonly ModuleManifest[]): Promise<void> {
  await loadAiSchemas(manifests);
  const missing = manifests.filter((m) => declaresAiSchema(m) && !aiSchemaOf(m)).map((m) => m.id);
  if (missing.length) throw new Error(`aiSchema not loaded: ${missing.join(', ')}`);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** Re-renders when schemas arrive (returns a counter that changes with every load). */
export const useAiSchemas = (): number => useSyncExternalStore(subscribe, () => version);
