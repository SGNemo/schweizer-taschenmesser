import { useMemo } from 'react';
import { compareText } from '@/core/i18n/format';
import type { PileEntry } from './pile';
import type { PileArea } from './types';
import { STEPS_MAX } from './types';
import { NEVER_LINKED, refKey, type EntityRef } from '@/core/entitylinks/types';
import { loadModuleStates, useModuleStates } from './activation';
import { availableManifests } from '@/core/modules/available';
import { useSharedLiveQueries, useSharedLiveQuery } from './sharedQuery';
import { noteSource } from '@/core/notifications/source';
import { today } from '@/core/time/now';
import type {
  AttentionItem,
  CalendarItem,
  DateRange,
  DueNotification,
  HeadlineFigure,
  ModuleHue,
  ModuleManifest,
  PlanBlock,
  MoneyNotice,
  MoneyRow,
  PlannableItem,
  PlanToday,
  Reserve,
  TodayRow,
  ResolvedState,
} from './types';

/** Loads the lazy sources of one contribution kind, so a live query over them starts with them cached. */
const preload =
  (
    kind:
      | 'calendarItems'
      | 'notifications'
      | 'attention'
      | 'headline'
      | 'plannable'
      | 'linkTarget'
      | 'pile'
      | 'reserves'
      | 'moneyRows'
      | 'planToday',
    manifests: readonly ModuleManifest[],
  ) =>
  () =>
    Promise.all(manifests.map((m) => m.contributions?.[kind]?.() ?? undefined));

export function compareCalendarItems(a: CalendarItem, b: CalendarItem): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  if (a.allDay !== b.allDay) return a.allDay ? -1 : 1; // all-day first
  const ta = a.time ?? '';
  const tb = b.time ?? '';
  if (ta !== tb) return ta < tb ? -1 : 1;
  return compareText(a.title, b.title);
}

/** Calendar items from all given (active) modules. A failing module never breaks the others. */
export async function collectCalendarItems(
  range: DateRange,
  manifests: readonly ModuleManifest[],
): Promise<CalendarItem[]> {
  const lists = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.calendarItems;
      if (!load) return [];
      try {
        return await (await load()).default(range);
      } catch (e) {
        console.error(`[calendar] source "${m.id}" failed`, e);
        return [];
      }
    }),
  );
  return lists.flat().sort(compareCalendarItems);
}

/** What the planner may plan, with the module that offered it. */
export type PlannableEntry = PlannableItem & { moduleId: string };

/** Module id → the ids of that module the person asked into the plan (the planner's item rows; CONCEPT-SOURCES §3.3). */
export type RequestedIds = Readonly<Record<string, readonly string[]>>;

/**
 * Plannable things of all given (active) modules, in manifest order. A failing source never breaks
 * the others; the planner reaches the write-back of a source through `plannableSource`. `requested` reaches
 * each source as `ctx.requested` (its own ids only): a thing without a date is listed only when asked for.
 */
/**
 * The things of every given source, and (planner day room 4, L10) which sources answered this very read: a thing a
 * source that answered does not list is gone from its module; one of a failed source is only unknown for now.
 */
export type PlannableList = PlannableEntry[] & {
  readonly answered?: readonly string[];
  /** The days this read listed for: a source lists only what falls inside them. */
  readonly window?: { readonly today: string; readonly until: string };
};

export async function collectPlannable(
  ctx: { today: string; until: string },
  manifests: readonly ModuleManifest[],
  requested?: RequestedIds,
): Promise<PlannableList> {
  const answered: string[] = [];
  const lists = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.plannable;
      if (!load) return [];
      const asked = requested?.[m.id];
      const own = asked?.length ? { ...ctx, requested: [...asked] } : ctx;
      try {
        const listed = (await (await load()).default.list(own)).map((i) => ({
          ...withSteps(i),
          moduleId: m.id,
        }));
        answered.push(m.id);
        return listed;
      } catch (e) {
        // The module id and the error's name only: a source's error may carry a title.
        console.error(
          `[plannable] source "${m.id}" failed`,
          e instanceof Error ? e.name : typeof e,
        );
        return [];
      }
    }),
  );
  // Not enumerable: the list stays a plain array for every other reader (equality, JSON, the run's hash).
  const out = lists.flat();
  Object.defineProperty(out, 'answered', { value: answered, enumerable: false });
  Object.defineProperty(out, 'window', {
    value: { today: ctx.today, until: ctx.until },
    enumerable: false,
  });
  return out;
}

/**
 * The modules whose plan source answered the read that produced `list` (L10) – taken from the list itself, so a
 * module switched on while an older list is still shown never counts as „answered with nothing“. A row whose thing
 * such a source no longer lists is gone at once – no write, the stored row stays until a run tidies it.
 */
export function listingSources(list: PlannableList | undefined): ReadonlySet<string> {
  return new Set(list?.answered ?? []);
}

/**
 * A thing's steps as the planner may show them (package 5a): well-formed and at most `STEPS_MAX`, else none at all – a
 * cut list would read „40 von 40“ or end the thing with steps still open.
 */
export function withSteps<T extends PlannableItem>(i: T): T {
  if (i.steps === undefined) return i;
  const ok =
    Array.isArray(i.steps) &&
    i.steps.length > 0 &&
    i.steps.length <= STEPS_MAX &&
    i.steps.every(
      (s) =>
        typeof s?.id === 'string' && typeof s.title === 'string' && typeof s.done === 'boolean',
    );
  if (ok) return i;
  const { steps: _dropped, ...rest } = i;
  return rest as T;
}

/** Live plannable things of all active modules; `undefined` while loading. `requested`: see `collectPlannable`. */
export function usePlannable(
  ctx: { today: string; until: string },
  requested?: RequestedIds,
): PlannableList | undefined {
  const states = useModuleStates();
  const ids = activeManifests(states)
    .map((m) => m.id)
    .join(',');
  const asked = requested ? JSON.stringify(requested) : '';
  return useSharedLiveQuery(
    `plannable|${ctx.today}|${ctx.until}|${ids}|${states === undefined}|${asked}`,
    async () => (states ? collectPlannable(ctx, activeManifests(states), requested) : undefined),
    preload('plannable', activeManifests(states)),
  );
}

/** One thing finished on a day, as the planner reads it (`PlannableSource.listDone`, planner day room 5). */
export interface PlanDoneEntry {
  moduleId: string;
  /** `<module>:<key>`, the plan's item key. */
  itemKey: string;
  title: string;
  entityId?: string;
  /** The source can take the tick back from the plan for this one (`onReopen`, and the source did not say no). */
  reopen: boolean;
  /** `PlanDone.doneAt` / `.minutes`, kept only when finite (the way picture, living scenes package 3). */
  doneAt?: number;
  minutes?: number;
}

/** A finite positive number, else nothing (a source's optional `doneAt` / `minutes`). */
const finite = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;

/**
 * „Geschafft“ of `day` (planner day room 5): the union of the given (active) modules' `listDone`, in manifest order, a
 * key once. Nothing is stored for it. A failing source is missing (its id and the error's name are logged, never a
 * title); the others stay. Never `accounts` (it has no plan source).
 */
export async function collectPlanDone(
  day: string,
  manifests: readonly ModuleManifest[],
): Promise<PlanDoneEntry[]> {
  const lists = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.plannable;
      if (!load || m.id === 'accounts') return [];
      try {
        const source = (await load()).default;
        if (!source.listDone) return [];
        return (await source.listDone(day)).map((d): PlanDoneEntry => {
          const doneAt = finite(d.doneAt);
          const minutes = finite(d.minutes);
          return {
            moduleId: m.id,
            itemKey: `${m.id}:${d.key}`,
            title: d.title,
            ...(d.entityId ? { entityId: d.entityId } : {}),
            reopen: !!source.onReopen && d.reopen !== false,
            ...(doneAt !== undefined ? { doneAt } : {}),
            ...(minutes !== undefined ? { minutes } : {}),
          };
        });
      } catch (e) {
        console.error(
          `[plannable] done of "${m.id}" failed`,
          e instanceof Error ? e.name : typeof e,
        );
        return [];
      }
    }),
  );
  const seen = new Set<string>();
  return lists.flat().filter((d) => !seen.has(d.itemKey) && !!seen.add(d.itemKey));
}

/** `collectPlanDone` of `day` for the active modules, live (the planner's own surfaces only). */
export function usePlanDone(day: string, on = true): PlanDoneEntry[] | undefined {
  const states = useModuleStates();
  const ids = activeManifests(states)
    .map((m) => m.id)
    .join(',');
  return useSharedLiveQuery(
    `planDone|${day}|${ids}|${states === undefined}|${on}`,
    async () => (!on ? [] : states ? collectPlanDone(day, activeManifests(states)) : undefined),
    preload('plannable', activeManifests(states)),
  );
}

/**
 * The parts of the planner's collective rows (planner hub 2, package 2) of all given (active) modules, in manifest
 * order. A failing part is missing; the others stay. Never `accounts`.
 */
export async function collectPiles(
  ctx: { today: string; until: string },
  manifests: readonly ModuleManifest[],
): Promise<PileEntry[]> {
  const lists = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.pile;
      if (!load || m.id === 'accounts') return [];
      try {
        // Only the areas the manifest declares, and a route of the app itself (`/…`, never `//` or a scheme).
        const areas = new Set(m.contributions?.pileAreas ?? []);
        return (await (await load()).default(ctx))
          .filter((p) => areas.has(p.area) && /^\/(?![/\\])/.test(p.to))
          .map((p) => ({ ...p, moduleId: m.id }));
      } catch (e) {
        // The module id and the error's name only: a part's error may carry its data.
        console.error(`[pile] source "${m.id}" failed`, e instanceof Error ? e.name : typeof e);
        return [];
      }
    }),
  );
  return lists.flat();
}

/**
 * Live parts of the collective rows of the given areas from all active modules; `undefined` while loading. The
 * sources are loaded first, so the live query follows every table they read (a lazy import inside it would not).
 */
export function usePiles(
  ctx: { today: string; until: string },
  areas: readonly PileArea[],
): PileEntry[] | undefined {
  const states = useModuleStates();
  const list = activeManifests(states);
  const ids = list.map((m) => m.id).join(',');
  return useSharedLiveQuery(
    `piles|${ctx.today}|${ctx.until}|${ids}|${areas.join(',')}|${states === undefined}`,
    async () =>
      states
        ? areas.length === 0
          ? []
          : (await collectPiles(ctx, list)).filter((p) => areas.includes(p.area))
        : undefined,
    preload('pile', list),
  );
}

/**
 * Today's plan for the „Heute“ card (planner day room 4, L7): the first active module that provides `planToday` –
 * never `accounts`. A failing provider means no plan (the card stays as without a planner); its error's name only.
 */
export async function collectPlanToday(
  manifests: readonly ModuleManifest[],
): Promise<PlanToday | undefined> {
  // The planner only: the slot carries a plan row's title, so no other module can ever fill it (`accounts` least).
  const m = manifests.find((x) => x.id === 'planner' && x.contributions?.planToday);
  if (!m) return undefined;
  try {
    return await (await m.contributions!.planToday!()).default();
  } catch (e) {
    console.error(`[planToday] source "${m.id}" failed`, e instanceof Error ? e.name : typeof e);
    return undefined;
  }
}

/**
 * The „Heute“ card's read of today's plan (L7), live. `undefined` while loading, `null` without a provider (the planner
 * off) or when it has nothing to say. The „Heute“ card calls this; the overview reads the same query for the step's
 * key only (QA 8 T2, `home/dayLines.ts` `nowTodoOf`), never its title.
 */
export function usePlanToday(): PlanToday | null | undefined {
  const states = useModuleStates();
  const list = activeManifests(states);
  const ids = list.map((m) => m.id).join(',');
  return useSharedLiveQuery(
    `planToday|${today()}|${ids}|${states === undefined}`,
    async () => (states ? ((await collectPlanToday(list)) ?? null) : undefined),
    // The provider reads every source like the planner page: their lazy modules load first, so the live query keeps
    // its tracking across them.
    () =>
      Promise.all([
        preload('planToday', list)(),
        preload('plannable', list)(),
        preload('calendarItems', list)(),
        preload('pile', list)(),
      ]),
  );
}

/** A row of the card „Heute“ with the module that offered it (QA round 7 H3). */
export type TodayEntry = TodayRow & { moduleId: string };

/** The card „Heute“'s groups from the modules: present only with a row of an active module. */
export interface TodayGroups {
  due?: TodayEntry[];
  habits?: TodayEntry[];
}

/**
 * The card „Heute“'s rows of `day` (QA round 7 H3) from the given (active) modules' `plannable.todayRows`, in manifest
 * order – never `accounts`. A group is present only with a row; a module that is off gives none. A failing source never
 * breaks the others.
 */
export async function collectTodayGroups(
  day: string,
  manifests: readonly ModuleManifest[],
): Promise<TodayGroups> {
  const lists = await Promise.all(
    manifests.map(async (m): Promise<{ id: string; rows: TodayRow[] } | undefined> => {
      const load = m.contributions?.plannable;
      if (!load || m.id === 'accounts') return undefined;
      try {
        const source = (await load()).default;
        if (!source.todayRows) return undefined;
        return { id: m.id, rows: await source.todayRows(day) };
      } catch (e) {
        console.error(`[today] source "${m.id}" failed`, e instanceof Error ? e.name : typeof e);
        return undefined;
      }
    }),
  );
  const out: TodayGroups = {};
  for (const l of lists) {
    if (!l) continue;
    for (const r of l.rows) (out[r.group] ??= []).push({ ...r, moduleId: l.id });
  }
  return out;
}

/** `collectTodayGroups` of today for the active modules, live (the card „Heute“ only). `undefined` while loading. */
export function useTodayGroups(day: string): TodayGroups | undefined {
  const states = useModuleStates();
  const list = activeManifests(states);
  const ids = list.map((m) => m.id).join(',');
  return useSharedLiveQuery(
    `todayGroups|${day}|${ids}|${states === undefined}`,
    async () => (states ? collectTodayGroups(day, list) : undefined),
    preload('plannable', list),
  );
}

/**
 * A tap on a row of the card „Heute“ (`onTodayTap`): the module's own write. Resolves without a write when the module
 * is not active or has no `onTodayTap`.
 */
export async function tapTodayRow(entry: TodayEntry, day: string): Promise<void> {
  if (entry.moduleId === 'accounts') return;
  const m = activeManifests(await loadModuleStates()).find((x) => x.id === entry.moduleId);
  const load = m?.contributions?.plannable;
  if (!load) return;
  await (await load()).default.onTodayTap?.(entry.id, day);
}

/** A block of time a module keeps free (`PlannableSource.blocks`), with the module that asked for it. */
export type PlanBlockEntry = PlanBlock & { moduleId: string };

/**
 * Blocks of time of all given (active) modules (habits: „Zeit im Plan freihalten“, planner hub S4), in manifest
 * order. A failing source never breaks the others; a block outside the range is dropped.
 */
export async function collectPlanBlocks(
  ctx: { today: string; until: string },
  manifests: readonly ModuleManifest[],
): Promise<PlanBlockEntry[]> {
  const lists = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.plannable;
      if (!load) return [];
      try {
        const source = (await load()).default;
        if (!source.blocks) return [];
        return (await source.blocks(ctx))
          .filter((b) => b.date >= ctx.today && b.date <= ctx.until && b.min > 0)
          .map((b) => ({ ...b, moduleId: m.id }));
      } catch (e) {
        console.error(`[plannable] blocks of "${m.id}" failed`, e);
        return [];
      }
    }),
  );
  return lists.flat();
}

/** Live blocks of time of all active modules; `undefined` while loading. */
export function usePlanBlocks(ctx: { today: string; until: string }): PlanBlockEntry[] | undefined {
  const states = useModuleStates();
  const ids = activeManifests(states)
    .map((m) => m.id)
    .join(',');
  return useSharedLiveQuery(
    `planBlocks|${ctx.today}|${ctx.until}|${ids}|${states === undefined}`,
    async () => (states ? collectPlanBlocks(ctx, activeManifests(states)) : undefined),
    preload('plannable', activeManifests(states)),
  );
}

/** Loads the plannable source of one module (for `onAssign`/`onDone`/`onEstimate`); `undefined` without one. */
export async function plannableSource(manifest: ModuleManifest | undefined) {
  const load = manifest?.contributions?.plannable;
  return load ? (await load()).default : undefined;
}

/** Notifications due in (from, to] from all given (active) modules, oldest first. */
/**
 * The address a link falls back to where its module cannot answer (off, or not on this platform): only a mail
 * thread has one – the provider's web mail, without any account. The id is untrusted; nothing is requested.
 */
async function fallbackUrl(ref: EntityRef): Promise<string | undefined> {
  if (ref.module !== 'mail') return undefined;
  const { mailThreadUrl, safeThreadId } = await import('@/core/mail/service');
  const id = safeThreadId(ref.id);
  return id ? mailThreadUrl(id) : undefined;
}

/**
 * What a link's target is on this device (docs/design/planner-hub/CONCEPT-LINKS.md §1.1, §1.4) – the one reader
 * of `contributions.linkTarget`. Core answers by itself, without calling a module: `gone` for the vault and for an
 * id that cannot be a record id; `unavailable` (with the fallback address, if any) while the target module is
 * unknown, not on this platform or switched off. A module without a resolver is `gone`. Never throws: a failing
 * resolver reads as `elsewhere` (it cannot be told) – never as `gone`, which would offer to remove the link.
 */
export async function resolveLink(
  ref: EntityRef,
  manifests: readonly ModuleManifest[] = availableManifests(),
): Promise<ResolvedState> {
  if (ref.module === NEVER_LINKED) return { state: 'gone' };
  // A record id is capped at 128 characters everywhere (`core/sync/crypto.ts`); anything else names nothing.
  if (typeof ref.id !== 'string' || ref.id === '' || ref.id.length > 128) return { state: 'gone' };
  // Only a registry id is ever logged: `ref.module` is a stored string from outside.
  let known: string | undefined;
  try {
    const manifest = manifests.find((m) => m.id === ref.module);
    known = manifest?.id;
    if (!manifest || !(await loadModuleStates(manifests))[manifest.id]) {
      const url = await fallbackUrl(ref);
      return { state: 'unavailable', ...(url ? { url } : {}) };
    }
    const load = manifest.contributions?.linkTarget;
    if (!load) return { state: 'gone' };
    return await (await load()).default.resolve(ref.id);
  } catch (e) {
    console.error(`[linkTarget] "${known ?? 'unknown module'}" failed`, e);
    return { state: 'elsewhere' };
  }
}

/**
 * Live states of several links by `refKey`; `undefined` while loading. Follows the targets (a deleted note turns
 * `gone`) and the module switches. A map, not a list: while another set of refs loads, the previous answer stays,
 * and it is still right for every key it holds.
 */
export function useResolvedLinks(
  refs: readonly EntityRef[],
): ReadonlyMap<string, ResolvedState> | undefined {
  const key = JSON.stringify(refs.map((r) => [r.module, r.id]));
  return useSharedLiveQuery(
    `links|${key}`,
    async () =>
      new Map(await Promise.all(refs.map(async (r) => [refKey(r), await resolveLink(r)] as const))),
    async () => {
      const modules = new Set(refs.map((r) => r.module));
      modules.delete(NEVER_LINKED);
      if (modules.has('mail')) await import('@/core/mail/service');
      await preload(
        'linkTarget',
        availableManifests().filter((m) => modules.has(m.id)),
      )();
    },
  );
}

export async function collectNotifications(
  range: { from: number; to: number },
  manifests: readonly ModuleManifest[],
): Promise<DueNotification[]> {
  const lists = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.notifications;
      if (!load) return [];
      try {
        const items = await (await load()).default(range);
        for (const n of items) noteSource(n.key, m.id);
        return items;
      } catch (e) {
        console.error(`[notifications] source "${m.id}" failed`, e);
        return [];
      }
    }),
  );
  return lists.flat().sort((a, b) => a.at - b.at);
}

export function activeManifests(states: Record<string, boolean> | undefined): ModuleManifest[] {
  return states ? availableManifests().filter((m) => states[m.id]) : [];
}

/** Goal money of all given (active) modules (`contributions.reserves`); a failing source never breaks the others. */
export async function collectReserves(
  ctx: { today: string },
  manifests: readonly ModuleManifest[],
): Promise<Reserve[]> {
  const lists = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.reserves;
      if (!load) return [];
      try {
        return await (await load()).default.list(ctx);
      } catch (e) {
        console.error(`[reserves] source "${m.id}" failed`, e);
        return [];
      }
    }),
  );
  return lists.flat();
}

/** Budget and goal rows plus notices of all given (active) modules (`contributions.moneyRows`), in manifest order. */
export async function collectMoneyRows(
  ctx: { today: string },
  manifests: readonly ModuleManifest[],
): Promise<{ rows: MoneyRow[]; notices: MoneyNotice[] }> {
  const parts = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.moneyRows;
      if (!load) return { rows: [], notices: [] };
      try {
        return await (await load()).default.list(ctx);
      } catch (e) {
        console.error(`[moneyRows] source "${m.id}" failed`, e);
        return { rows: [], notices: [] };
      }
    }),
  );
  return { rows: parts.flatMap((p) => p.rows), notices: parts.flatMap((p) => p.notices) };
}

/** Live money rows of all active modules; `undefined` while loading. */
export function useMoneyRows(): { rows: MoneyRow[]; notices: MoneyNotice[] } | undefined {
  const states = useModuleStates();
  const day = today();
  const ids = activeManifests(states)
    .map((m) => m.id)
    .join(',');
  return useSharedLiveQuery(
    `moneyRows|${day}|${ids}|${states === undefined}`,
    async () => (states ? collectMoneyRows({ today: day }, activeManifests(states)) : undefined),
    preload('moneyRows', activeManifests(states)),
  );
}

/** Live calendar items of all active modules for a date range; `undefined` while loading. */
export function useCalendarItems(range: DateRange): CalendarItem[] | undefined {
  const states = useModuleStates();
  const ids = activeManifests(states)
    .map((m) => m.id)
    .join(',');
  // One shared query per range and module set: the home page mounts this hook several times.
  return useSharedLiveQuery(
    `calendar|${range.from}|${range.to}|${ids}|${states === undefined}`,
    async () => (states ? collectCalendarItems(range, activeManifests(states)) : undefined),
    preload('calendarItems', activeManifests(states)),
  );
}

const TONE_ORDER: Record<AttentionItem['tone'], number> = { danger: 0, accent: 1, warning: 2 };

/**
 * Danger first, then accent, then warning; by rank and title inside a tone. Not capped: the overview shows
 * everything that is overdue or due today and counts the rest in "Kann warten · n", so a cut here would make
 * that number wrong. A caller with little room passes its own `limit` (`NowStrip`).
 */
export function rankAttention(items: readonly AttentionItem[], limit = Number.POSITIVE_INFINITY) {
  return [...items]
    .sort(
      (a, b) =>
        TONE_ORDER[a.tone] - TONE_ORDER[b.tone] ||
        (a.rank ?? 100) - (b.rank ?? 100) ||
        compareText(a.title, b.title),
    )
    .slice(0, limit);
}

/** One module's "Jetzt wichtig" items; a failing source gives none. */
async function attentionOf(m: ModuleManifest, day: string): Promise<AttentionItem[]> {
  const load = m.contributions?.attention;
  if (!load) return [];
  try {
    return await (await load()).default({ today: day });
  } catch (e) {
    console.error(`[attention] source "${m.id}" failed`, e);
    return [];
  }
}

/** "Jetzt wichtig" items of all given (active) modules. A failing module never breaks the others. */
export async function collectAttention(
  day: string,
  manifests: readonly ModuleManifest[],
): Promise<AttentionItem[]> {
  const lists = await Promise.all(manifests.map((m) => attentionOf(m, day)));
  return rankAttention(lists.flat());
}

/**
 * Live attention items; `undefined` while loading. `only` limits the sources to these modules (a module page's
 * "Jetzt" row needs its own, not the code and queries of every module). Every source is its own shared query (QA 8,
 * Z1): a write re-runs only the sources that read it (one source noting something in `_meta` re-ran all ten, the
 * slowest ones included), and a module page's row shares its source's query with the overview.
 */
export function useAttentionItems(
  only?: readonly string[],
  /** false: nothing runs yet and the items stay `undefined` (the overview starts them once its first cards stand). */
  run = true,
): AttentionItem[] | undefined {
  const states = useModuleStates();
  const sources = activeManifests(states).filter(
    (m) => m.contributions?.attention && (!only || only.includes(m.id)),
  );
  const lists = useSharedLiveQueries(
    states === undefined || !run
      ? undefined
      : sources.map((m) => ({
          key: `attention|${m.id}`,
          querier: () => attentionOf(m, today()),
          prepare: m.contributions!.attention,
        })),
  );
  return useMemo(() => (lists ? rankAttention(lists.flat()) : undefined), [lists]);
}

/** Large figures of all given (active) modules for the cockpit, in manifest order; a failing module is skipped. */
export async function collectHeadlines(
  day: string,
  manifests: readonly ModuleManifest[],
): Promise<(HeadlineFigure & { moduleId: string; hue: ModuleHue })[]> {
  const figures = await Promise.all(
    manifests.map(async (m) => {
      const load = m.contributions?.headline;
      if (!load) return undefined;
      try {
        const figure = await (await load()).default({ today: day });
        return figure ? { ...figure, moduleId: m.id, hue: m.identity.hue } : undefined;
      } catch (e) {
        console.error(`[headline] source "${m.id}" failed`, e);
        return undefined;
      }
    }),
  );
  return figures.filter((f) => f !== undefined);
}

/** Live headline figures; `undefined` while loading. */
export function useHeadlines():
  (HeadlineFigure & { moduleId: string; hue: ModuleHue })[] | undefined {
  const states = useModuleStates();
  const ids = activeManifests(states)
    .map((m) => m.id)
    .join(',');
  return useSharedLiveQuery(
    `headline|${ids}|${states === undefined}`,
    async () => (states ? collectHeadlines(today(), activeManifests(states)) : undefined),
    preload('headline', activeManifests(states)),
  );
}
