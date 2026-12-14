import { z } from 'zod';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { createCollectionRepo, createRepo } from '@/core/db/repo';
import { removeLinksFromModule } from '@/core/entitylinks/store';
import { bus, type DataPolicy } from '@/core/events';
import { isSafeMode } from '@/core/safemode/safeMode';
import { runMigrations } from './migrate';
import { availableManifests } from '@/core/modules/available';
import {
  defaultsHeld,
  loadDefaultsOverlay,
  NO_OVERLAY,
  putBackIntoDefaults,
  takeOutOfDefaults,
  type DefaultsOverlay,
} from './defaults';
import type { ModuleManifest } from './types';
import { useSharedLiveQuery } from './sharedQuery';

const moduleStateSchema = z.object({
  enabled: z.boolean(),
  /** What happened to the data when the module was last disabled. */
  dataPolicy: z.enum(['keep', 'delete']).nullable(),
});

function stateRepo(database: TaschenmesserDB = defaultDb) {
  return createRepo('_modules', moduleStateSchema, database);
}

export type ModuleStates = Record<string, boolean>;

/**
 * Explicit user choice wins; otherwise the default set of a fresh installation (device-local, `./defaults`), then the
 * manifest default.
 */
export async function loadModuleStates(
  manifests: readonly ModuleManifest[] = availableManifests(),
  database: TaschenmesserDB = defaultDb,
): Promise<ModuleStates> {
  // Safe mode: everything off for this run, nothing written (the saved choices stay as they were).
  if (database === defaultDb && isSafeMode()) {
    return Object.fromEntries(manifests.map((m) => [m.id, false]));
  }
  const rows = await stateRepo(database).active().toArray();
  return resolveStates(manifests, rows, await loadDefaultsOverlay(database));
}

export function resolveStates(
  manifests: readonly ModuleManifest[],
  rows: { id: string; enabled: boolean }[],
  overlay: DefaultsOverlay = NO_OVERLAY,
): ModuleStates {
  const byId = new Map(rows.map((r) => [r.id, r.enabled]));
  // First what rows and manifests say; the overlay then fills the gaps, and only where everything a module needs is on.
  const states: ModuleStates = Object.fromEntries(
    manifests.map((m) => [m.id, byId.get(m.id) ?? m.defaultEnabled]),
  );
  for (const m of manifests) {
    if (byId.has(m.id) || !overlay.on.has(m.id)) continue;
    states[m.id] = (m.requires ?? []).every((id) => states[id]);
  }
  return states;
}

/** Is the module on only because of the default set of this device (no row of its own)? */
export async function isOnByDefaultSetOnly(
  moduleId: string,
  database: TaschenmesserDB = defaultDb,
): Promise<boolean> {
  if (await stateRepo(database).get(moduleId)) return false;
  return (await loadDefaultsOverlay(database)).on.has(moduleId);
}

/**
 * "Rückgängig" after a module was switched off. Normally that is switching it on again (a row). A module that was on
 * only through this device's default set had no row before: undo takes the row away again, so the device is back
 * where it was and no other device gets a `true` it never had.
 */
export async function undoDisable(
  manifest: ModuleManifest,
  wasOnByDefaultSetOnly: boolean,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  if (!wasOnByDefaultSetOnly) return enableModule(manifest, database);
  await stateRepo(database).remove(manifest.id);
  await bus.emit('module.enabled', { moduleId: manifest.id });
}

/**
 * The profile step of the setup deselects a module: a household choice (`enabled: false`) as before, except for a
 * module that is on only through this device's default set. That one is taken out device-locally: a `false` row
 * written on a fresh installation would later beat the household's `true` by last-write-wins.
 */
export async function deselectInSetup(
  manifest: ModuleManifest,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  if (await isOnByDefaultSetOnly(manifest.id, database)) {
    await takeOutOfDefaults(manifest.id, database);
    return;
  }
  await disableModule(manifest, 'keep', database);
}

/** The stored choice for one module (none = the manifest default applies); for clean-ups that must only run on an explicit "off". */
export async function loadStoredModuleState(
  moduleId: string,
  database: TaschenmesserDB = defaultDb,
): Promise<{ enabled: boolean; dataPolicy: DataPolicy | null } | undefined> {
  const row = await stateRepo(database).get(moduleId);
  return row ? { enabled: row.enabled, dataPolicy: row.dataPolicy } : undefined;
}

/**
 * Live module states; every component shares one query (it is read in many places on every page). `undefined` until
 * the first read has completed, and that read only starts once the start has noted this device's default set: the
 * routes are built from these states, and states without the set would send a first `/planner` to the library.
 */
export function useModuleStates(): ModuleStates | undefined {
  const held = defaultsHeld();
  return useSharedLiveQuery('moduleStates', () => loadModuleStates(), held && (() => held));
}

export async function enableModule(
  manifest: ModuleManifest,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  await putBackIntoDefaults(manifest.id, database);
  await stateRepo(database).upsert(manifest.id, { enabled: true, dataPolicy: null });
  await runMigrations(manifest, database);
  await bus.emit('module.enabled', { moduleId: manifest.id });
}

/**
 * `enableModule` for several modules with as few writes as possible: the state rows of modules that never had one go
 * in ONE transaction. Every write makes the live queries of the open page run again; the test data loader switched
 * about 40 modules on one by one and the overview re-ran its sources after each (QA 8, Z8). Same steps and order per
 * module as `enableModule`: back into the default set, state row, migrations, event.
 */
export async function enableModules(
  manifests: readonly ModuleManifest[],
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  if (manifests.length === 0) return;
  for (const m of manifests) await putBackIntoDefaults(m.id, database);
  const repo = stateRepo(database);
  // A row that exists (also as a tombstone) goes through `upsert`, exactly as `enableModule` does.
  const existing = await repo.table.bulkGet(manifests.map((m) => m.id));
  await repo.createMany(
    manifests
      .filter((_, i) => existing[i] === undefined)
      .map((m) => ({ id: m.id, data: { enabled: true, dataPolicy: null } })),
  );
  for (const [i, m] of manifests.entries())
    if (existing[i] !== undefined) await repo.upsert(m.id, { enabled: true, dataPolicy: null });
  for (const m of manifests) await runMigrations(m, database);
  for (const m of manifests) await bus.emit('module.enabled', { moduleId: m.id });
}

/**
 * Switches a module on once, only if the user never chose: a connector that brings a module of its own
 * (Spotify → music) activates it when it is connected. Returns true when it did switch it on.
 *
 * "Never chose" is no stored state and not already on through this device's default set: such a module has no row
 * either, and a `true` written for it here would sync and switch it on for the whole household.
 */
export async function enableModuleIfUnset(
  manifest: ModuleManifest,
  database: TaschenmesserDB = defaultDb,
): Promise<boolean> {
  const repo = stateRepo(database);
  if (await repo.get(manifest.id)) return false;
  const overlay = await loadDefaultsOverlay(database);
  if (overlay.on.has(manifest.id)) {
    // The set only counts where everything the module needs is on (`resolveStates`); otherwise it is off and unset.
    const known = availableManifests();
    const manifests = known.some((m) => m.id === manifest.id) ? known : [...known, manifest];
    if (resolveStates(manifests, await repo.active().toArray(), overlay)[manifest.id]) return false;
  }
  await enableModule(manifest, database);
  return true;
}

/** Soft-delete every record of the module (tombstones, so the deletion syncs). */
export async function wipeModuleData(
  manifest: ModuleManifest,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  for (const collection of Object.keys(manifest.dataSchema.collections)) {
    const repo = createCollectionRepo(manifest, collection, database);
    await repo.removeMany((await repo.active().primaryKeys()) as string[]);
  }
  // The links its things carried go with them (tombstones, like the entries; links that lead here stay).
  await removeLinksFromModule(manifest.id, database);
}

/** Does the module hold any entries (not counting deleted ones)? Decides whether switching it off has to ask. */
export async function moduleHasData(
  manifest: ModuleManifest,
  database: TaschenmesserDB = defaultDb,
): Promise<boolean> {
  for (const collection of Object.keys(manifest.dataSchema.collections)) {
    if ((await createCollectionRepo(manifest, collection, database).active().count()) > 0)
      return true;
  }
  return false;
}

/**
 * Does the module hold entries of the person's own? Like `moduleHasData`, but collections that the
 * module fills by itself (the ToDo inbox list, the shopping list, the default account and
 * categories, connector data) do not count, so a fresh module is still "empty".
 */
export async function moduleHasEntries(
  manifest: ModuleManifest,
  ignore: readonly string[] = [],
  database: TaschenmesserDB = defaultDb,
): Promise<boolean> {
  for (const collection of Object.keys(manifest.dataSchema.collections)) {
    if (ignore.includes(collection)) continue;
    if ((await createCollectionRepo(manifest, collection, database).active().count()) > 0)
      return true;
  }
  return false;
}

export async function disableModule(
  manifest: ModuleManifest,
  policy: DataPolicy,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  // Before the state and before the wipe, awaited: `bus.emit` swallows handler errors, so a failing
  // listener never keeps the module switched on.
  await bus.emit('module.disabling', { moduleId: manifest.id, policy });
  if (policy === 'delete') await wipeModuleData(manifest, database);
  await stateRepo(database).upsert(manifest.id, { enabled: false, dataPolicy: policy });
  await bus.emit('module.disabled', { moduleId: manifest.id, policy });
}
