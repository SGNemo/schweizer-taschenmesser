/**
 * A manifest part that the module declares as a loader (`() => import('./ai')…`), so it stays out of the
 * start bundle: `aiSchema` (`core/ai/scope.ts`) and `settings.fields` (`core/settings/fields.ts`).
 * The value form (a literal, tests) counts as loaded. Each part is loaded once per manifest; a failed
 * load is remembered as settled (not pending) and tried again on the next `load`.
 */
import type { ModuleManifest } from './types';

type Declared<T> = T | (() => Promise<T>) | undefined;

export interface LazyPart<T> {
  /** The module declares the part (loaded or not). */
  declares(m: ModuleManifest): boolean;
  /** The loaded part, or undefined (none declared, or not loaded yet). */
  of(m: ModuleManifest | undefined): T | undefined;
  /** Some of these manifests declare the part and it is still loading (show no empty state meanwhile). */
  pending(manifests: readonly ModuleManifest[]): boolean;
  /** Loads the declared parts (never rejects; one notification per call that changed something). */
  load(manifests: readonly ModuleManifest[]): Promise<void>;
  /** The last load of the part failed (settled, nothing to wait for; the next `load` tries again). */
  failed(m: ModuleManifest): boolean;
  /** Loads, then rejects if a declared part is missing (for paths where a guess would change data). */
  require(manifests: readonly ModuleManifest[]): Promise<void>;
  subscribe(listener: () => void): () => void;
  /** Changes with every notification (for `useSyncExternalStore`). */
  version(): number;
}

export function lazyPart<T>(name: string, read: (m: ModuleManifest) => Declared<T>): LazyPart<T> {
  const values = new WeakMap<ModuleManifest, T>();
  const inFlight = new WeakMap<ModuleManifest, Promise<void>>();
  const failed = new WeakSet<ModuleManifest>();
  const listeners = new Set<() => void>();
  let version = 0;
  let settled = 0;

  const declares = (m: ModuleManifest) => read(m) !== undefined;
  const of = (m: ModuleManifest | undefined): T | undefined => {
    if (!m) return undefined;
    const v = read(m);
    return typeof v === 'function' ? values.get(m) : v;
  };

  async function load(manifests: readonly ModuleManifest[]): Promise<void> {
    const before = settled;
    await Promise.all(
      manifests.map((m) => {
        const v = read(m);
        if (typeof v !== 'function' || values.has(m)) return undefined;
        let p = inFlight.get(m);
        if (!p) {
          failed.delete(m);
          p = (v as () => Promise<T>)()
            .then((value) => {
              values.set(m, value);
              settled++;
            })
            // A chunk that fails to load leaves the part out (the safe side) until the next try.
            .catch(() => {
              failed.add(m);
              settled++;
            })
            .finally(() => inFlight.delete(m));
          inFlight.set(m, p);
        }
        return p;
      }),
    );
    // At most one re-render per call, not one per module (the parts of all modules share one chunk). Each call
    // that saw a load settle notifies, so concurrent callers may cause a few; `version` keeps that cheap.
    if (settled !== before) {
      version++;
      listeners.forEach((l) => l());
    }
  }

  return {
    declares,
    of,
    pending: (manifests) =>
      manifests.some((m) => declares(m) && of(m) === undefined && !failed.has(m)),
    load,
    failed: (m) => failed.has(m),
    async require(manifests) {
      await load(manifests);
      const missing = manifests.filter((m) => declares(m) && of(m) === undefined).map((m) => m.id);
      if (missing.length) throw new Error(`${name} not loaded: ${missing.join(', ')}`);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    version: () => version,
  };
}
