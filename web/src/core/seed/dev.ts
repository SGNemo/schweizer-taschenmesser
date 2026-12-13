/**
 * Test-data runner (Dev-Preview builds only; reach it through `./load`). Seeds go through the normal
 * repos (valid envelope, HLC stamps) but are registered in `_seeds` first, so sync and backup skip
 * them. Each run is one batch row in `_imports`; "remove" deletes exactly what the registry lists.
 */
import { z } from 'zod';
import { AUTOMATION_DEFAULTS } from '@/core/automation/settings';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { tableName } from '@/core/db/schema';
import { bulkWrite } from '@/core/modules/sharedQuery';
import { createCollectionRepo, createRepo } from '@/core/db/repo';
import { enableModules, loadModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import type { ModuleManifest } from '@/core/modules/types';
import type { ImportBatch } from '@/core/importer/types';
import { newBatchId } from '@/core/importer/batches';
import { appHasData, appHasEntries } from '@/core/setup/detect';
import { completeSetup, setChecklistHidden } from '@/core/setup/state';
import { getLang, type Lang } from '@/core/i18n/lang';
import { now, today as realToday } from '@/core/time/now';
import { createSeedContext } from './context';
import {
  SEED_SYNC_KEY,
  SEED_TABLE,
  seedKey,
  seededIdsOfTable,
  seedSyncAllowed,
  type SeedRegistryRow,
} from './guard';
import { loadSeedModule } from './modules';
import type { SeedModule, SeedRows, SeedScale } from './types';

/** Bump when the runner itself changes what it writes (module versions live in the manifests). */
export const SEED_FRAMEWORK_VERSION = 1;

export const SEED_STATE_KEY = 'seed.state';
const SEED_SYNCED_ONCE_KEY = 'seed.syncedOnce';
export const SEED_BANNER_KEY = 'seed.banner';
const AUTOFILL_MARK = 'tm-seed-autofilled';
const CHUNK = 500;
/** Keep equal to `DEMO_PASSPHRASE` in modules/accounts/seed.ts (core may not import modules). */
export const DEMO_PASSPHRASE = 'nemo-demo-tresor'; // gitleaks:allow

export interface SeedState {
  scale: SeedScale;
  today: string;
  appliedAt: number;
  batchIds: string[];
  version: string;
}

const meta = (database: TaschenmesserDB) =>
  database.table<{ key: string; value: unknown }, string>('_meta');
const registry = (database: TaschenmesserDB) => database.table<SeedRegistryRow, string>(SEED_TABLE);
const outbox = (database: TaschenmesserDB) => database.table('_outbox');
const imports = (database: TaschenmesserDB) => database.table<ImportBatch, string>('_imports');
const yieldToUi = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/** "frame.sum" – changes whenever any seed version changes. */
export function seedVersion(manifests: readonly ModuleManifest[] = availableManifests()): string {
  const sum = manifests.reduce((n, m) => n + m.seed.version, 0);
  return `${SEED_FRAMEWORK_VERSION}.${sum}`;
}

/** Manifests ordered so every module comes after the ones in its `dependsOn`. */
export function orderBySeedDeps(manifests: readonly ModuleManifest[]): ModuleManifest[] {
  const byId = new Map(manifests.map((m) => [m.id, m]));
  const done = new Set<string>();
  const out: ModuleManifest[] = [];
  const visit = (m: ModuleManifest, trail: string[]) => {
    if (done.has(m.id)) return;
    if (trail.includes(m.id))
      throw new Error(`seed dependency cycle: ${[...trail, m.id].join(' → ')}`);
    for (const dep of m.seed.dependsOn) {
      const d = byId.get(dep);
      if (d) visit(d, [...trail, m.id]);
    }
    done.add(m.id);
    out.push(m);
  };
  for (const m of manifests) visit(m, []);
  return out;
}

export interface PlannedWrite {
  manifest: ModuleManifest;
  collection: string;
  items: { id: string; data: Record<string, unknown> }[];
}

/** Resolves the collections of `rows` (own or `<module>.<collection>`) and checks the contract. */
export function planRows(
  owner: ModuleManifest,
  rows: SeedRows,
  manifests: readonly ModuleManifest[],
): PlannedWrite[] {
  const byId = new Map(manifests.map((m) => [m.id, m]));
  const plan: PlannedWrite[] = [];
  for (const [key, items] of Object.entries(rows)) {
    const dot = key.indexOf('.');
    const target = dot < 0 ? owner : byId.get(key.slice(0, dot));
    const collection = dot < 0 ? key : key.slice(dot + 1);
    if (!target) throw new Error(`${owner.id}: seed writes to unknown module "${key}"`);
    if (target.id !== owner.id && !owner.seed.dependsOn.includes(target.id))
      throw new Error(`${owner.id}: seed writes to ${target.id} without dependsOn`);
    if (!target.dataSchema.collections[collection])
      throw new Error(`${owner.id}: seed writes to unknown collection "${key}"`);
    plan.push({ manifest: target, collection, items });
  }
  return plan;
}

/**
 * Writes every planned row with as few transactions as possible (QA 8, Z8): every commit makes the live queries of the
 * open page run again, and a write waits for those reads. Reads find the rows that exist already, one write
 * registers all new rows, one `createMany` per table (and per CHUNK rows) writes them, one write clears their outbox
 * entries. Same rows as one write per plan and chunk: the first plan that names an id wins.
 */
async function writePlans(
  database: TaschenmesserDB,
  batchId: string,
  plans: readonly PlannedWrite[],
  recorded: Map<string, Set<string>>,
  onProgress?: (n: number) => void,
): Promise<void> {
  const byTable = new Map<string, PlannedWrite>();
  let repeated = 0;
  for (const write of plans) {
    const table = tableName(write.manifest.id, write.collection);
    const merged = byTable.get(table) ?? { ...write, items: [] };
    const seen = new Set(merged.items.map((it) => it.id));
    for (const it of write.items) {
      if (seen.has(it.id)) {
        repeated++;
        continue;
      }
      seen.add(it.id);
      merged.items.push(it);
    }
    byTable.set(table, merged);
  }
  // A row that exists already (a person's own day row under a natural id such as the date) is theirs:
  // neither registered nor overwritten. Reads, all at once: they make no live query run again.
  const fresh = new Map(
    await Promise.all(
      [...byTable].map(async ([table, write]) => {
        const present = await database.table(table).bulkGet(write.items.map((it) => it.id));
        return [table, write.items.filter((_, k) => present[k] === undefined)] as const;
      }),
    ),
  );
  const writing = [...fresh.values()].reduce((n, items) => n + items.length, 0);
  const total = [...byTable.values()].reduce((n, w) => n + w.items.length, 0);
  onProgress?.(repeated + total - writing);
  if (writing === 0) return;

  // Registry first: a crash in between leaves registered rows, never un-registered ones that sync.
  await registry(database).bulkPut(
    [...fresh].flatMap(([table, items]) =>
      items.map((it) => ({ id: seedKey(table, it.id), table, rowId: it.id, batchId })),
    ),
  );
  let sinceYield = 0;
  for (const [table, items] of fresh) {
    const write = byTable.get(table)!;
    const repo = createCollectionRepo(write.manifest, write.collection, database);
    const ids = recorded.get(write.collection + '|' + table) ?? new Set<string>();
    for (let i = 0; i < items.length; i += CHUNK) {
      const chunk = items.slice(i, i + CHUNK);
      await repo.createMany(chunk.map((it) => ({ data: it.data, id: it.id })));
      for (const it of chunk) ids.add(it.id);
      onProgress?.(chunk.length);
      // Let the page paint the progress (and stay responsive on the large set) every CHUNK rows.
      if ((sinceYield += chunk.length) >= CHUNK) {
        sinceYield = 0;
        await yieldToUi();
      }
    }
    if (ids.size > 0) recorded.set(write.collection + '|' + table, ids);
  }
  await outbox(database).bulkDelete(
    [...fresh].flatMap(([table, items]) => items.map((it) => [table, it.id])),
  );
}

export interface ApplyOptions {
  scale: SeedScale;
  /** Reference date; default is the real today. */
  today?: string;
  /** Language of the test texts; default is the UI language. */
  lang?: Lang;
  database?: TaschenmesserDB;
  manifests?: readonly ModuleManifest[];
  /** Switch all modules on and finish the setup assistant (the dev app default). */
  prepareApp?: boolean;
  /** Run the modules' `afterSeed` hooks (vault demo). Default true; unit tests switch it off. */
  afterSeed?: boolean;
  onProgress?: (done: number, total: number) => void;
  /**
   * Every module's rows are written (the setup is finished too): the app looks filled now. The `afterSeed` hooks
   * (vault demo, planner marks) still follow; awaited before them.
   */
  onRowsWritten?: () => void | Promise<void>;
}

/**
 * Writes the test data. The open page's shared queries do not re-run per written table meanwhile (`bulkWrite`; QA 8,
 * Z8: with the overview open that doubled the load at 4×): they run once when the rows are written, before
 * `onRowsWritten` (the page shows the data then), and once more after the `afterSeed` hooks.
 */
export async function applySeed(opts: ApplyOptions): Promise<SeedState> {
  const finish = await bulkWrite(() => writeSeedRows(opts));
  await opts.onRowsWritten?.();
  return bulkWrite(finish);
}

/** The rows; returns the rest (the `afterSeed` hooks and the batch record). */
async function writeSeedRows(opts: ApplyOptions): Promise<() => Promise<SeedState>> {
  const database = opts.database ?? defaultDb;
  const manifests = opts.manifests ?? availableManifests();
  const today = opts.today ?? realToday();
  const lang = opts.lang ?? getLang();
  const ordered = orderBySeedDeps(manifests);
  const enabledRows: string[] = [];

  if (opts.prepareApp !== false) {
    const states = await loadModuleStates(manifests, database);
    const off = ordered.filter((m) => !states[m.id]);
    const had = await database.table('_modules').bulkGet(off.map((m) => m.id));
    // All at once: switched on one by one, the open page re-ran its live queries after each (QA 8, Z8).
    await enableModules(off, database);
    // Switching a module on for the test data is part of the test data: register the new state
    // row (never one the user had) so it neither syncs nor survives "remove".
    off.forEach((m, i) => had[i] === undefined && enabledRows.push(m.id));
  }

  const batchId = `seed-${newBatchId()}`;
  if (enabledRows.length > 0) {
    await registry(database).bulkPut(
      enabledRows.map((id) => ({
        id: seedKey('_modules', id),
        table: '_modules',
        rowId: id,
        batchId,
      })),
    );
    await outbox(database).bulkDelete(enabledRows.map((id) => ['_modules', id]));
  }
  if (opts.prepareApp !== false) await seedAutomation(database, batchId);
  const modules = new Map<string, SeedModule>();
  const plans: PlannedWrite[] = [];
  // The seed files are separate chunks: fetch them together, not one after the other.
  const loaded = await Promise.all(
    ordered.map((m) => (m.seed.none ? undefined : loadSeedModule(m.id))),
  );
  for (const [i, m] of ordered.entries()) {
    if (m.seed.none) continue;
    const mod = loaded[i];
    if (!mod) throw new Error(`${m.id}: seed.ts is missing`);
    modules.set(m.id, mod);
    plans.push(
      ...planRows(
        m,
        mod.seed(createSeedContext({ moduleId: m.id, today, scale: opts.scale, lang })),
        manifests,
      ),
    );
  }

  const total = plans.reduce((n, p) => n + p.items.length, 0);
  let done = 0;
  const recorded = new Map<string, Set<string>>();
  await writePlans(database, batchId, plans, recorded, (n) =>
    opts.onProgress?.((done += n), total),
  );
  if (opts.prepareApp !== false) {
    await completeSetup(database);
    await setChecklistHidden(true, database);
  }
  return async () => {
    const records = [...recorded].map(([key, ids]) => ({
      collection: key.split('|')[0]!,
      ids: [...ids],
      table: key.split('|')[1]!,
    }));

    for (const m of ordered) {
      const mod = modules.get(m.id);
      if (!mod?.afterSeed || opts.afterSeed === false) continue;
      const ctx = {
        ...createSeedContext({ moduleId: m.id, today, scale: opts.scale, lang }),
        seeded: async (moduleId: string, collection: string) => [
          ...(await seededIdsOfTable(database, tableName(moduleId, collection))),
        ],
      };
      const created = (await mod.afterSeed(ctx)) ?? [];
      for (const c of created) {
        const table = tableName(m.id, c.collection);
        await registry(database).bulkPut(
          c.ids.map((id) => ({ id: seedKey(table, id), table, rowId: id, batchId })),
        );
        // The batch record lists every id once (a hook may name rows the seed wrote already).
        const known = new Set(records.filter((r) => r.table === table).flatMap((r) => r.ids));
        const fresh = c.ids.filter((id) => !known.has(id));
        if (fresh.length > 0) records.push({ collection: c.collection, ids: fresh, table });
      }
    }
    // Whatever the hooks wrote onto registered rows (the planner's marks on seed tasks) is test data too.
    if (opts.afterSeed !== false && !(await seedSyncAllowed(database))) {
      const all = await registry(database).toArray();
      await outbox(database).bulkDelete(all.map((r) => [r.table, r.rowId]));
    }

    const at = now();
    await imports(database).put({
      id: batchId,
      moduleId: 'seed',
      importerId: 'seed',
      source: `seed:${opts.scale}:${today}`,
      createdAt: at,
      committedAt: at,
      records: records.map(({ collection, ids }) => ({ collection, ids })),
      status: 'committed',
    });

    const previous = (await meta(database).get(SEED_STATE_KEY))?.value as SeedState | undefined;
    const state: SeedState = {
      scale: opts.scale,
      today,
      appliedAt: at,
      batchIds: [...(previous?.batchIds ?? []), batchId],
      version: seedVersion(manifests),
    };
    await meta(database).put({ key: SEED_STATE_KEY, value: state });
    return state;
  };
}

export async function readSeedState(
  database: TaschenmesserDB = defaultDb,
): Promise<SeedState | undefined> {
  return (await meta(database).get(SEED_STATE_KEY))?.value as SeedState | undefined;
}

/**
 * Removes exactly the registered seed rows; real data stays. Rows that were once allowed to sync are
 * tombstoned (so the removal reaches the server), all others are deleted outright. A bulk write (`bulkWrite`).
 */
export function removeSeed(
  database: TaschenmesserDB = defaultDb,
  manifests: readonly ModuleManifest[] = availableManifests(),
): Promise<{ removed: number }> {
  return bulkWrite(() => deleteSeed(database, manifests));
}

async function deleteSeed(
  database: TaschenmesserDB,
  manifests: readonly ModuleManifest[],
): Promise<{ removed: number }> {
  let removed = 0;
  try {
    for (const m of manifests) {
      const mod = m.seed.none ? undefined : await loadSeedModule(m.id);
      await mod?.beforeRemove?.();
    }
    const rows = await registry(database).toArray();
    const syncedOnce = (await meta(database).get(SEED_SYNCED_ONCE_KEY))?.value === true;
    const byTable = new Map<string, string[]>();
    for (const r of rows) byTable.set(r.table, [...(byTable.get(r.table) ?? []), r.rowId]);

    for (const [table, ids] of byTable) {
      if (!database.tables.some((t) => t.name === table)) continue;
      const owner = manifests.find((m) =>
        Object.keys(m.dataSchema.collections).some((c) => tableName(m.id, c) === table),
      );
      const collection =
        owner &&
        Object.keys(owner.dataSchema.collections).find((c) => tableName(owner.id, c) === table);
      if (syncedOnce && owner && collection && !owner.dataSchema.collections[collection]!.local) {
        await createCollectionRepo(owner, collection, database).removeMany(ids);
      } else {
        await database.table(table).bulkDelete(ids);
        await outbox(database).bulkDelete(ids.map((id) => [table, id]));
      }
      removed += ids.length;
    }
    await registry(database).clear();
    const at = now();
    // `moduleId` is the indexed field (`_imports: id, createdAt, moduleId`); a query on the unindexed
    // `importerId` threw, and the swallowed error left every seed batch "committed".
    try {
      for (const b of await imports(database).where('moduleId').equals('seed').toArray()) {
        await imports(database).put({ ...b, status: 'undone', undoneAt: at });
      }
    } catch (e) {
      // The rows are gone already: the history mark is not worth keeping the seed state for.
      console.warn('[seed] import history not marked:', e instanceof Error ? e.name : 'Error');
    }
    await meta(database).delete(SEED_STATE_KEY);
  } finally {
    // The hooks that paused something (the planner's runs) resume even when a delete threw.
    for (const m of manifests) {
      const mod = m.seed.none ? undefined : await loadSeedModule(m.id);
      await mod?.afterRemove?.();
    }
  }
  return { removed };
}

/** Allows (or stops) syncing of seed rows. Turning it on queues them once; turning it off keeps what was sent. */
export async function setSeedSync(
  on: boolean,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  await meta(database).put({ key: SEED_SYNC_KEY, value: on });
  if (!on) return;
  await meta(database).put({ key: SEED_SYNCED_ONCE_KEY, value: true });
  const rows = await registry(database).toArray();
  const queuedAt = now();
  await outbox(database).bulkPut(
    rows.map((r) => ({ collection: r.table, id: r.rowId, queuedAt, rev: 1 })),
  );
}

export async function isSeedSyncOn(database: TaschenmesserDB = defaultDb): Promise<boolean> {
  return (await meta(database).get(SEED_SYNC_KEY))?.value === true;
}

/** Deletes the whole local database and reloads – the typed-confirmation "reset all". */
export async function resetEverything(database: TaschenmesserDB = defaultDb): Promise<void> {
  // The auto-fill mark lives outside the database, so a reset really leaves an empty app.
  safeLocal(() => localStorage.setItem(AUTOFILL_MARK, '1'));
  database.close();
  await database.delete();
  location.reload();
}

function safeLocal(fn: () => void): void {
  try {
    fn();
  } catch {
    // storage blocked – nothing to remember
  }
}

export interface AutoFillOptions {
  /** A tap on "Mit Testdaten ansehen" (not a start-up fill). */
  asked?: boolean;
  /** Rows written so far, like the loader in Settings → Entwickler. */
  onProgress?: (done: number, total: number) => void;
  /** Every module is filled and the banner is set: the welcome card may go (QA 8, R2). */
  onRowsWritten?: () => void;
}

/**
 * "Mit Testdaten ansehen" on the welcome card of an empty dev app: fill it once (never over existing
 * data). Since round 5 nothing calls this at start-up any more; the tester chooses. A tap is guarded
 * like the card is shown (`appHasEntries`): defaults the app made itself, a switched module or a
 * changed setting are no reason to silently refuse (QA 8, T5-F1).
 */
export async function autoFillIfEmpty(
  database: TaschenmesserDB = defaultDb,
  opts: AutoFillOptions = {},
): Promise<boolean> {
  let marked = false;
  safeLocal(() => (marked = localStorage.getItem(AUTOFILL_MARK) === '1'));
  // A tap on "Mit Testdaten ansehen" is a fresh answer (also after "Alles zurücksetzen").
  if (marked && !opts.asked) return false;
  if (await readSeedState(database)) return false;
  const hasData = opts.asked
    ? await appHasEntries(database, availableManifests())
    : await appHasData(database, availableManifests());
  if (hasData) {
    safeLocal(() => localStorage.setItem(AUTOFILL_MARK, '1'));
    return false;
  }
  try {
    await applySeed({
      scale: 'medium',
      database,
      onProgress: opts.onProgress,
      // The banner comes with the filled modules, not after the slow hooks (QA 8, R2).
      onRowsWritten: async () => {
        await meta(database).put({ key: SEED_BANNER_KEY, value: true });
        opts.onRowsWritten?.();
      },
    });
  } catch (e) {
    // A hook failed after the banner: it must not say "geladen" for a load that did not finish.
    await meta(database)
      .delete(SEED_BANNER_KEY)
      .catch(() => undefined);
    throw e;
  }
  safeLocal(() => localStorage.setItem(AUTOFILL_MARK, '1'));
  return true;
}

/** Number of registered seed rows per module id (for the dev settings). */
export async function seedCounts(
  database: TaschenmesserDB = defaultDb,
): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  await registry(database).each((r) => {
    const id = r.table.split('_')[0]!;
    out[id] = (out[id] ?? 0) + 1;
  });
  return out;
}

/**
 * Example rules in dry run (`_settings` scope `automation`, master switch off), so the automation
 * sections have something to show once switched on, without ever changing data. Only when the user has no such settings row; the
 * row is registered first, so sync and backup skip it and "remove" deletes it again.
 */
async function seedAutomation(database: TaschenmesserDB, batchId: string): Promise<void> {
  if ((await database.table('_settings').get('automation')) !== undefined) return;
  await registry(database).put({
    id: seedKey('_settings', 'automation'),
    table: '_settings',
    rowId: 'automation',
    batchId,
  });
  await createRepo('_settings', z.looseObject({}), database).upsert('automation', {
    ...AUTOMATION_DEFAULTS,
    // The master switch stays off: the sections stay hidden and the pages as calm as without test
    // data; whoever wants to look switches it on (the rules and the dry run are already set).
    enabled: false,
    dryRun: true,
    rules: {
      invoiceDue: { enabled: true, params: {} },
      stockLow: { enabled: true, params: {} },
      weeklyReview: { enabled: true, params: {} },
    },
  });
  await outbox(database).delete(['_settings', 'automation']);
}
