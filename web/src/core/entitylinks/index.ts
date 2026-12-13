/**
 * Links between entities of different modules – the only writer and reader of the synced table `_links`
 * (docs/design/planner-hub/CONCEPT-LINKS.md §1.1–§1.4). One row per link with a hashed, deterministic id
 * (`./store`), so adds on two devices commute and a removal is the tombstone of that one link.
 *
 *  - `addLink` is a tap: idempotent, brings a removed link back, returns its undo.
 *  - `addLinkIfAbsent` is every other writer (the copy of the ToDo links, a programmatic add): it creates only
 *    when no row exists – a tombstone counts as present, so a removal wins over a stale re-add.
 *  - Reads drop every row with an end in the vault or in a module without `linkTarget` (`readLink`).
 *
 * No data API, local API, assistant, search, share file, automation or diagnostics text ever sees a row: those
 * surfaces enumerate manifests, and this table belongs to none (`exclusion.test.ts`).
 */
import { useMemo } from 'react';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { resolveLink, useResolvedLinks } from '@/core/modules/contributions';
import { getManifest } from '@/core/modules/registry';
import { useSharedLiveQuery } from '@/core/modules/sharedQuery';
import type { ResolvedState } from '@/core/modules/types';
import { planMarkOf } from './planMarkRead';
import {
  carrierStamp,
  linkId,
  linksRepo,
  readLink,
  toRow,
  writeStamped,
  type LinkRow,
  type StoredLink,
} from './store';
import {
  refKey,
  refOfKind,
  type EntityLink,
  type EntityRef,
  type LegacyLink,
  type LinkRel,
} from './types';

export { isLinkable, linkId } from './store';
export type { EntityLink, EntityRef, LinkRel } from './types';

/** A link as stored, seen from one of its ends. */
export interface LinkEntry {
  /** The row id (`removeLink`). */
  id: string;
  link: EntityLink;
  /** `out`: the asked thing carries the link; `in`: the link leads to it. */
  direction: 'out' | 'in';
  /** The other end. */
  other: EntityRef;
}

/** A link with what its other end is on this device (`resolveLink`). */
export interface ResolvedLink extends LinkEntry {
  state: ResolvedState;
}

const noop = async (): Promise<void> => undefined;

/**
 * Adds a link by a tap. Nothing there → the row is created. Removed before → the same row comes back (with the
 * label and day of now). Already live → nothing is written, except for a `dunning` link: a later reminder in
 * the same thread takes over its label and day (the undo puts the earlier ones back). Returns the undo of what
 * it did.
 * Throws for the vault, a module that is no link target, a link to itself or a malformed day.
 */
export async function addLink(
  link: EntityLink,
  database: TaschenmesserDB = defaultDb,
): Promise<() => Promise<void>> {
  const data = toRow(link);
  const id = await linkId(data as EntityLink);
  const repo = linksRepo(database);
  const existing = await repo.table.get(id);
  if (existing?.deletedAt === null) {
    // A later reminder in the same thread is the same link: it carries the latest reminder's day and subject.
    // Every other live link stays as it is (a tap on what is there writes nothing).
    if (data.rel !== 'dunning' || (existing.on === data.on && existing.label === data.label))
      return noop;
    const before = { label: existing.label, on: existing.on };
    await repo.update(id, { label: data.label, on: data.on });
    return async () => {
      await repo.update(id, before);
    };
  }
  if (!existing) {
    // `createMany` skips an id that appeared meanwhile (a pull): the add stays idempotent.
    const created = await repo.createMany([{ data, id }]);
    return created.length > 0 ? () => repo.remove(id) : noop;
  }
  await repo.restore(id);
  await repo.update(id, data);
  return () => repo.remove(id);
}

/**
 * Adds links for a writer that is not a tap: each only when no row has its id – live or removed. One
 * transaction for all. A link that must not be stored (the vault, no link target, malformed) is skipped, not
 * thrown: the callers are copies of data that arrived from elsewhere. Returns how many rows were written.
 */
export async function addLinksIfAbsent(
  links: readonly EntityLink[],
  database: TaschenmesserDB = defaultDb,
): Promise<number> {
  const items = new Map<string, LinkRow>();
  for (const link of links) {
    let data: LinkRow;
    try {
      data = toRow(link);
    } catch {
      continue;
    }
    items.set(await linkId(data as EntityLink), data);
  }
  if (items.size === 0) return 0;
  const created = await linksRepo(database).createMany(
    [...items].map(([id, data]) => ({ id, data })),
  );
  return created.length;
}

/**
 * Adds a link for a writer that is not a tap: only when no row has its id – live or removed. Returns whether
 * a row was written. Same guards as `addLink` (it throws for them).
 */
export async function addLinkIfAbsent(
  link: EntityLink,
  database: TaschenmesserDB = defaultDb,
): Promise<boolean> {
  toRow(link);
  return (await addLinksIfAbsent([link], database)) > 0;
}

/**
 * Removes a link by what it is, also when this device holds no row for it yet. For a link a ToDo carries that
 * matters: its entry may stand only in the task's `links[]` here (the copy has not run, or the row is on
 * another device) – stripping the array alone would leave no tombstone, and the other device's row would bring
 * the link back. So the row is first written the way the copy would (stamped like the task's `links` field)
 * and then removed: the removal is a fact that syncs. One undo of the calling action restores row and entry.
 */
export async function removeLinkOf(
  link: EntityLink,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  let data: LinkRow;
  try {
    data = toRow(link);
  } catch {
    return; // a link that could never be stored has no row to remove
  }
  const id = await linkId(data as EntityLink);
  if (!(await linksRepo(database).table.get(id))) {
    if (link.from.module !== 'todos') return; // nothing stored, nothing to remove
    const todos = getManifest('todos');
    if (!todos?.dataSchema.collections.task) return;
    const task = await createCollectionRepo(todos, 'task', database).table.get(link.from.id);
    if (!task) return;
    await writeStamped([{ id, data, stamp: carrierStamp(task) }], database);
  }
  await removeLink(id, database);
}

/**
 * Removes one link (soft delete: the removal reaches every device). A link a ToDo carries may also stand in
 * the task's own frozen `links[]` field: that entry goes with it (unless another live row still leads to the
 * same target), so the copy of the ToDo links can never bring the link back once the tombstone was purged.
 * Both writes report to the undo journal of the calling action: one undo restores row and entry.
 */
export async function removeLink(id: string, database: TaschenmesserDB = defaultDb): Promise<void> {
  const repo = linksRepo(database);
  const row = await repo.table.get(id);
  await repo.remove(id);
  const link = row && readLink(row);
  if (!link || link.from.module !== 'todos') return;
  const todos = getManifest('todos');
  if (!todos?.dataSchema.collections.task) return;
  const others = await repo.table.where('fromKey').equals(row.fromKey).toArray();
  if (others.some((r) => r.deletedAt === null && r.toKey === row.toKey)) return;
  const tasks = createCollectionRepo(todos, 'task', database);
  const task = await tasks.get(link.from.id);
  const stored = Array.isArray(task?.links) ? (task.links as unknown[]) : [];
  const rest = stored.filter((entry) => {
    const l = entry as Partial<LegacyLink> | null;
    const module = l && typeof l.kind === 'string' ? refOfKind[l.kind] : undefined;
    return !(module === link.to.module && l?.id === link.to.id);
  });
  if (rest.length !== stored.length)
    await tasks.update(link.from.id, { links: rest.length ? rest : undefined });
}

/**
 * Moves links from one thing to another (a series split in two: an occurrence's links follow it to the new entry).
 * Every live link that leads to `from` or leaves it is offered to `pick` with its day: `null` keeps it where it is,
 * `{ on }` moves it to `to` with that day (`on` missing: the whole thing). A moved link is the old one removed and the
 * new one added (`removeLink` + `addLink`), so the writes report to the undo journal of the calling action: run it
 * inside the same `undoable` as the change that needs it. Returns how many links moved.
 */
export async function relinkTo(
  from: EntityRef,
  to: EntityRef,
  pick: (on: string | undefined) => { on?: string } | null,
  database: TaschenmesserDB = defaultDb,
): Promise<number> {
  const key = refKey(from);
  const swap = (ref: EntityRef): EntityRef => (refKey(ref) === key ? to : ref);
  let moved = 0;
  for (const entry of await linkEntries(from, database)) {
    const target = pick(entry.link.on);
    if (!target) continue;
    const next: EntityLink = {
      ...entry.link,
      from: swap(entry.link.from),
      to: swap(entry.link.to),
    };
    if (target.on) next.on = target.on;
    else delete next.on;
    await removeLink(entry.id, database);
    await addLink(next, database);
    moved++;
  }
  return moved;
}

/**
 * Removes the links of a thing whose day `match` names (days of a series that were deleted: the things made for them
 * have nothing to stand before or after any more). Links without a day are offered with `undefined`. Each goes through
 * `removeLink`, so run it inside the `undoable` of the deletion: one undo brings the links back with it. Returns how
 * many links were removed.
 */
export async function unlinkDays(
  ref: EntityRef,
  match: (on: string | undefined) => boolean,
  database: TaschenmesserDB = defaultDb,
): Promise<number> {
  let removed = 0;
  for (const entry of await linkEntries(ref, database)) {
    if (!match(entry.link.on)) continue;
    await removeLink(entry.id, database);
    removed++;
  }
  return removed;
}

function entries(rows: readonly StoredLink[], key: string): LinkEntry[] {
  const out: LinkEntry[] = [];
  for (const row of rows) {
    if (row.deletedAt !== null) continue;
    const link = readLink(row);
    if (!link) continue;
    const direction = row.fromKey === key ? 'out' : 'in';
    out.push({ id: row.id, link, direction, other: direction === 'out' ? link.to : link.from });
  }
  // Stable order: outgoing first, then by the time the link was made.
  const made = new Map(rows.map((r) => [r.id, r.createdAt]));
  return out.sort(
    (a, b) =>
      (a.direction === b.direction ? 0 : a.direction === 'out' ? -1 : 1) ||
      (made.get(a.id) ?? 0) - (made.get(b.id) ?? 0) ||
      a.id.localeCompare(b.id),
  );
}

/** The live links of a thing in both directions, unresolved (two indexed reads). */
export async function linkEntries(
  ref: EntityRef,
  database: TaschenmesserDB = defaultDb,
): Promise<LinkEntry[]> {
  const key = refKey(ref);
  const table = linksRepo(database).table;
  const [from, to] = await Promise.all([
    table.where('fromKey').equals(key).toArray(),
    table.where('toKey').equals(key).toArray(),
  ]);
  return entries([...from, ...to], key);
}

/**
 * The live links that leave any of `refs` with one of `rels` (one indexed read): a page that shows many things reads
 * their links at once (the planner's appointment chips, package 9). Unresolved.
 */
export async function linksFrom(
  refs: readonly EntityRef[],
  rels: readonly LinkRel[],
  database: TaschenmesserDB = defaultDb,
): Promise<EntityLink[]> {
  if (refs.length === 0) return [];
  const want = new Set<string>(rels);
  const rows = await linksRepo(database).table.where('fromKey').anyOf(refs.map(refKey)).toArray();
  return rows
    .filter((r) => r.deletedAt === null && want.has(r.rel))
    .flatMap((r) => {
      const link = readLink(r);
      return link ? [link] : [];
    });
}

/**
 * The live links that lead to any of `refs` with one of `rels` (one indexed read), with their row id and when they were
 * last written: a reader that must pick one of several (two devices gave a thing two topics offline) takes the later.
 * Unresolved.
 */
export async function linksTo(
  refs: readonly EntityRef[],
  rels: readonly LinkRel[],
  database: TaschenmesserDB = defaultDb,
): Promise<{ id: string; link: EntityLink; updatedAt: number }[]> {
  if (refs.length === 0) return [];
  const want = new Set<string>(rels);
  const rows = await linksRepo(database).table.where('toKey').anyOf(refs.map(refKey)).toArray();
  return rows
    .filter((r) => r.deletedAt === null && want.has(r.rel))
    .flatMap((r) => {
      const link = readLink(r);
      return link ? [{ id: r.id, link, updatedAt: r.updatedAt }] : [];
    });
}

/** The links of a thing in both directions, the other end resolved through its module. */
export async function linksOf(
  ref: EntityRef,
  database: TaschenmesserDB = defaultDb,
): Promise<ResolvedLink[]> {
  const list = await linkEntries(ref, database);
  return Promise.all(list.map(async (e) => ({ ...e, state: await resolveLink(e.other) })));
}

/** Live `linksOf`; `undefined` while loading. Follows the rows, the targets and the module switches. */
export function useLinks(ref: EntityRef): ResolvedLink[] | undefined {
  const key = refKey(ref);
  const list = useSharedLiveQuery(`entitylinks|${key}`, () => linkEntries(ref));
  const others = useMemo(() => (list ?? []).map((e) => e.other), [list]);
  const states = useResolvedLinks(others);
  return useMemo(() => {
    if (!list || !states) return undefined;
    const out: ResolvedLink[] = [];
    for (const e of list) {
      const state = states.get(refKey(e.other));
      // The states of another set of refs are still shown while this one loads.
      if (!state) return undefined;
      out.push({ ...e, state });
    }
    return out;
  }, [list, states]);
}

/**
 * „Im Plan · Di“: the earliest day from today on that the planner gave the thing – its own rows (`<module>:<id>` or an
 * occurrence `<module>:<id>:…`) first, then a ToDo linking to it with `origin` / `about` (`planMarkRead.ts`). `undefined`
 * while the planner module is off (or not in this build). Dexie reads only; nothing is written.
 */
export async function plannedDay(
  ref: EntityRef,
  database: TaschenmesserDB = defaultDb,
): Promise<string | undefined> {
  const mark = await planMarkOf(ref.module, { id: ref.id }, database);
  return mark?.kind === 'day' ? mark.date : undefined;
}
