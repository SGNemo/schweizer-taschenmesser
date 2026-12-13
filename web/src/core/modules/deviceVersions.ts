import { z } from 'zod';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { getDeviceContext } from '@/core/db/device';
import { compareHlc, HLC_RE, maxHlc } from '@/core/db/hlc';
import { createRepo } from '@/core/db/repo';
import type { ModuleManifest } from './types';

/**
 * Which module versions a device ran, and since when (`docs/features/data-versions.md`, "Who wrote a field").
 *
 * Each device keeps one synced `_settings` row `device.<deviceId>`: `{ modules: { <id>: [[version, sinceHlc], …] } }`.
 * An op's HLC names its writer device; the writer's module version at that time is the last entry with
 * `sinceHlc <= op.hlc`. No row, or no entry that early = unknown (the device ran an app older than this record).
 * `_settings` is synced and loose: no `db:bump`, no server change, older apps carry the row along untouched.
 */
export const DEVICE_ROW_PREFIX = 'device.';
/** Entries kept per module: the newest ones. */
export const MAX_VERSION_ENTRIES = 8;

export const deviceRowId = (deviceId: string) => `${DEVICE_ROW_PREFIX}${deviceId}`;

/**
 * A device's version row: history, not state of the person. `device.` is a reserved `_settings` scope prefix (no
 * settings scope may start with it): a replace restore merges these rows, the fresh-start check ignores them.
 */
export const isDeviceVersionRow = (table: string, id: string): boolean =>
  table === '_settings' && id.startsWith(DEVICE_ROW_PREFIX);

export type VersionEntry = [version: number, sinceHlc: string];
export type VersionHistory = Record<string, VersionEntry[]>;

const MODULE_ID_RE = /^[a-z][a-z0-9-]{0,63}$/;
const entrySchema = z.tuple([z.number().int().min(0), z.string().regex(HLC_RE)]);

/**
 * The history of a stored row, read leniently: a row is written by other devices (any app version), so an
 * entry that does not fit is dropped instead of failing the whole row.
 */
export function readHistory(row: unknown): VersionHistory {
  const modules = (row as { modules?: unknown } | undefined)?.modules;
  if (typeof modules !== 'object' || modules === null || Array.isArray(modules)) return {};
  const out: VersionHistory = {};
  for (const [id, list] of Object.entries(modules)) {
    // Rows come from other devices: a key like `__proto__` must not reach a plain object.
    if (!Array.isArray(list) || !MODULE_ID_RE.test(id)) continue;
    const entries = list.flatMap((e) => {
      const p = entrySchema.safeParse(e);
      return p.success ? [p.data as VersionEntry] : [];
    });
    if (entries.length > 0) out[id] = entries.sort((a, b) => compareHlc(a[1], b[1]));
  }
  return out;
}

/** The module version that wrote an op stamped `hlc`, or `undefined` when unknown. */
export function writerVersion(
  history: VersionHistory,
  moduleId: string,
  hlc: string,
): number | undefined {
  let found: number | undefined;
  for (const [version, since] of Object.hasOwn(history, moduleId) ? history[moduleId]! : []) {
    if (compareHlc(since, hlc) <= 0) found = version;
    else break;
  }
  return found;
}

/**
 * Appends the current version of every module whose last entry differs (first start with this feature, an update,
 * a downgrade). Pure: returns `undefined` when nothing changed. `tick` gives one fresh local stamp per new entry.
 */
export function nextHistory(
  history: VersionHistory,
  manifests: readonly Pick<ModuleManifest, 'id' | 'version'>[],
  tick: () => string,
): VersionHistory | undefined {
  let changed = false;
  const out: VersionHistory = { ...history };
  for (const m of manifests) {
    const list = Object.hasOwn(history, m.id) ? history[m.id]! : [];
    if (list.at(-1)?.[0] === m.version) continue;
    out[m.id] = [...list, [m.version, tick()] as VersionEntry].slice(-MAX_VERSION_ENTRIES);
    changed = true;
  }
  return changed ? out : undefined;
}

const settings = (database: TaschenmesserDB) =>
  createRepo('_settings', z.looseObject({}), database);

/**
 * At start, before the module migrations (their writes then sort after the new entry, as written by the new version):
 * writes this device's row when a module version changed since its last entry. A failure only means arriving data
 * from this device counts as "unknown version" (all steps run), so callers never let it block.
 *
 * The clock first observes every stamp of the stored row, so a new entry sorts after the earlier ones even when the
 * wall clock went back. Accepted limit (as for every local stamp, the clock is not persisted): ops this device wrote
 * ahead of the wall clock in an earlier session can sort after the new entry.
 */
export async function recordDeviceVersions(
  manifests: readonly Pick<ModuleManifest, 'id' | 'version'>[],
  database: TaschenmesserDB = defaultDb,
): Promise<boolean> {
  const { deviceId, clock } = await getDeviceContext(database);
  const id = deviceRowId(deviceId);
  // Raw read: a row found deleted (never on purpose) keeps its history and is brought back.
  const row = await database
    .table<{ id: string; deletedAt: number | null; _f: Record<string, string> }, string>(
      '_settings',
    )
    .get(id);
  const history = readHistory(row);
  const seen = maxHlc([
    ...Object.values(row?._f ?? {}),
    ...Object.values(history).flatMap((list) => list.map((e) => e[1])),
  ]);
  if (seen) clock.receive(seen);
  const next = nextHistory(history, manifests, () => clock.tick());
  const deleted = row !== undefined && row.deletedAt !== null;
  if (!next && !deleted) return false;
  const repo = settings(database);
  if (deleted) await repo.restore(id);
  if (next) await repo.upsert(id, { modules: next });
  return true;
}

/** Every device's history that is stored here (own row and synced rows of the others), by device id. */
export async function loadDeviceVersions(
  database: TaschenmesserDB = defaultDb,
): Promise<Map<string, VersionHistory>> {
  const rows = await database
    .table<{ id: string; deletedAt: number | null }, string>('_settings')
    .where('id')
    .startsWith(DEVICE_ROW_PREFIX)
    .toArray();
  const out = new Map<string, VersionHistory>();
  for (const row of rows) {
    if (row.deletedAt !== null) continue;
    out.set(row.id.slice(DEVICE_ROW_PREFIX.length), readHistory(row));
  }
  return out;
}
