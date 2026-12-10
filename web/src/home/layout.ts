import { z } from 'zod';
import { ALL_WIDGET_SIZES, type WidgetSize } from '@/core/modules/types';
import { inSettingsOrder, settingsRepo } from '@/core/settings/settings';
import { useLiveQuery } from 'dexie-react-hooks';

/**
 * Home-screen configuration, one record in the synced `_settings` table (scope "home"). One layout
 * for all devices; the grid adapts to the width of the page, not the stored data.
 */
export const homeLayoutSchema = z.object({
  /** Widget keys (`<moduleId>:<widgetId>`) in display order. */
  order: z.array(z.string()),
  /** Keys hidden on the home screen. Hiding never deactivates the module. */
  hidden: z.array(z.string()),
  /** Chosen size per key; missing = the widget's `defaultSize`. */
  sizes: z.record(z.string(), z.enum(ALL_WIDGET_SIZES as [WidgetSize, ...WidgetSize[]])),
  /** Keys pinned by the user: they stay visible in the calm view. Absent in older records = none. */
  pinned: z.array(z.string()).default([]),
  /** Cockpit only: tighter grid with more columns. Absent = off. */
  dense: z.boolean().optional(),
  /** Cockpit only: large figures (time, next appointment, "Jetzt wichtig") above the widgets. Absent = off. */
  stats: z.boolean().optional(),
  /**
   * Overview only: the head's morning lines „Heute · Fällig · Morgen“ in „Kurz“ (QA 8 T2, „Der Tag im Kopf“). Absent in
   * older records = on (the default), no migration write.
   */
  dayLines: z.boolean().default(true),
});

export type HomeLayout = z.output<typeof homeLayoutSchema>;

export const HOME_SCOPE = 'home';
/** The cockpit's own arrangement (order, sizes, hidden, dense, stats), stored apart from the overview. */
export const COCKPIT_SCOPE = 'cockpit';
export type LayoutScope = typeof HOME_SCOPE | typeof COCKPIT_SCOPE;
/** The scope used before the home screen existed ("Übersicht" customisation); migrated, not deleted. */
export const LEGACY_DASHBOARD_SCOPE = 'dashboard';
export const DEFAULT_LAYOUT: HomeLayout = {
  order: [],
  hidden: [],
  sizes: {},
  pinned: [],
  dayLines: true,
};

export const widgetKey = (moduleId: string, widgetId: string): string => `${moduleId}:${widgetId}`;

const legacySchema = z.object({
  order: z.array(z.string()).catch([]),
  hidden: z.array(z.string()).catch([]),
});

/** Turns the stored legacy dashboard values (order, hidden) into the home layout. */
export function migrateLegacyLayout(legacy: Record<string, unknown> | undefined): HomeLayout {
  const parsed = legacySchema.safeParse(legacy ?? {});
  return parsed.success
    ? { ...parsed.data, sizes: {}, pinned: [], dayLines: true }
    : DEFAULT_LAYOUT;
}

/** Widget keys of modules that were merged into another one (Systeminfo → "Dieser PC"). */
export const LEGACY_WIDGET_KEYS: Readonly<Record<string, string>> = {
  'system:status': 'disk:system',
  // Mail's three widgets became the one "Posteingang" (identity v3.1, G13).
  'mail:unread': 'mail:inbox',
  'mail:top': 'mail:inbox',
  'mail:invoices': 'mail:inbox',
  // "Diesen Monat" became the card "Geld" (finance & saving, package 1).
  'finance:month': 'finance:free',
  // "Offene ToDos" became part of the one ToDo card (pictures round 2, package 1).
  'todos:open': 'todos:next',
};

/** The one "Heute" card (ToDos): "Jetzt dran", the plan, the time to the next appointment and today's appointments. */
export const TODAY_KEY = 'todos:next';

/**
 * Widgets whose content the "Heute" card now shows (focus audit 2): the time to the next
 * appointment and the "Heute & Morgen" timeline. Not renames: the keys stay valid for an app without
 * the ToDos module, and a user's hidden/size choices for them are kept in the stored layout. They
 * are only left out while the card is there.
 */
export const FOLDED_INTO_TODAY: readonly string[] = ['calendar:next', 'calendar:today'];

/** Drops the folded widgets while the "Heute" card is among the available ones. */
export function withoutFolded<T extends { key: string }>(entries: T[]): T[] {
  return entries.some((e) => e.key === TODAY_KEY)
    ? entries.filter((e) => !FOLDED_INTO_TODAY.includes(e.key))
    : entries;
}

/**
 * Old keys whose successor already stood beside them on the overview (handoff 1 §4.7: "Offene ToDos" next to the
 * ToDo card). The successor takes the old key's place only where it has none of its own, and its own size before the
 * old one's; it stays hidden only while the old key is hidden too – an old key that is not in `hidden` was on the page
 * (widgets are visible by default). So hiding the successor also stores the old key (`toggleHidden`,
 * `togglePinned`), and the mapped layout keeps it beside a hidden successor (it names no widget; an older app version
 * hides its old card too). Every other old key simply becomes its successor (first place wins, hidden and pinned
 * carry over), as before.
 */
const BESIDE: ReadonlySet<string> = new Set(['todos:open']);

/** A key and the old keys beside it (`BESIDE`) that are hidden and shown together with it. */
const withBeside = (key: string): string[] => [
  key,
  ...[...BESIDE].filter((k) => LEGACY_WIDGET_KEYS[k] === key),
];

function mapLegacyKeys(layout: HomeLayout): HomeLayout {
  const to = (k: string) => LEGACY_WIDGET_KEYS[k] ?? k;
  // an old key beside a successor that has a place of its own gives way to it
  const gives = (k: string) => BESIDE.has(k) && layout.order.includes(to(k));
  const map = (keys: string[]) => [...new Set(keys.filter((k) => !gives(k)).map(to))];
  const sizes = Object.fromEntries(
    Object.entries(layout.sizes)
      .filter(([k]) => !(BESIDE.has(k) && to(k) in layout.sizes))
      .map(([k, v]) => [to(k), v]),
  );
  const shownBeside = new Set([...BESIDE].filter((k) => !layout.hidden.includes(k)).map(to));
  const hidden = [...new Set(layout.hidden.filter((k) => !BESIDE.has(k)).map(to))].filter(
    (k) => !shownBeside.has(k),
  );
  return {
    ...layout,
    order: map(layout.order),
    hidden: hidden.flatMap((k) => withBeside(k)),
    sizes,
    pinned: [...new Set(layout.pinned.map(to))],
  };
}

/** The stored home layout; falls back to the legacy dashboard record until the first edit. */
export function resolveLayout(
  home: Record<string, unknown> | undefined,
  legacy: Record<string, unknown> | undefined,
): HomeLayout {
  if (home) {
    const parsed = homeLayoutSchema.safeParse({ ...DEFAULT_LAYOUT, ...home });
    return parsed.success ? mapLegacyKeys(parsed.data) : DEFAULT_LAYOUT;
  }
  return mapLegacyKeys(migrateLegacyLayout(legacy));
}

/** The layout of a scope; only the overview falls back to the legacy dashboard record. */
export async function loadLayout(scope: LayoutScope = HOME_SCOPE): Promise<HomeLayout> {
  const [stored, legacy] = await Promise.all([
    settingsRepo.get(scope),
    scope === HOME_SCOPE ? settingsRepo.get(LEGACY_DASHBOARD_SCOPE) : undefined,
  ]);
  return resolveLayout(stored, legacy);
}

/** Live layout; `undefined` until loaded. */
export const useHomeLayout = (scope: LayoutScope = HOME_SCOPE): HomeLayout | undefined =>
  useLiveQuery(() => loadLayout(scope), [scope]);

/**
 * The overview's and the cockpit's live layouts in one query; `undefined` until loaded. The page and the cockpit are
 * one `Home` instance (`layout/AppShell.tsx`): with both scopes at hand, switching the cockpit draws the new layout in
 * the same render, never the other scope's for a frame and never none (an empty grid would unmount every card).
 */
export const useHomeLayouts = (): Readonly<Record<LayoutScope, HomeLayout>> | undefined =>
  useLiveQuery(async () => {
    const [home, cockpit] = await Promise.all([loadLayout(HOME_SCOPE), loadLayout(COCKPIT_SCOPE)]);
    return { [HOME_SCOPE]: home, [COCKPIT_SCOPE]: cockpit };
  }, []);

/** Writes the complete layout (so the first edit also completes the migration). */
export async function saveLayout(
  layout: HomeLayout,
  scope: LayoutScope = HOME_SCOPE,
): Promise<void> {
  await inSettingsOrder(scope, () => writeLayout(layout, scope));
}

async function writeLayout(layout: HomeLayout, scope: LayoutScope): Promise<void> {
  await settingsRepo.upsert(scope, homeLayoutSchema.parse(layout));
}

/** Patches the layout on top of what is stored (or migrated). */
export async function updateLayout(
  patch: Partial<HomeLayout>,
  scope: LayoutScope = HOME_SCOPE,
): Promise<void> {
  // Read and write in one queued step: two quick toggles on the overview must both stay.
  await inSettingsOrder(scope, async () =>
    writeLayout({ ...(await loadLayout(scope)), ...patch }, scope),
  );
}

/** Back to the defaults: manifest order, everything visible, default sizes. */
export const resetLayout = (scope: LayoutScope = HOME_SCOPE): Promise<void> =>
  saveLayout(DEFAULT_LAYOUT, scope);

/**
 * Default first positions of widgets without a saved position: the "Heute" card (or, without it, the time to the next
 * appointment), then the money card "Noch frei" – row 1 beside "Heute" on a wide page, right after it on the phone
 * (QA round 7 H1, G7). A saved position always wins; „Zurücksetzen“ brings this order.
 */
export const FRONT_WIDGETS: readonly string[] = ['todos:next', 'calendar:next', 'finance:free'];

/**
 * Applies the saved order to the currently available widgets. Widgets without a saved position
 * (new modules, new widgets) keep their manifest order and go to the end (identity v3.1: no spreading
 * by shape any more – the shapes differ by the manifest rules, and cards of one module stay together).
 */
export function orderWidgets<T extends { key: string }>(entries: T[], saved: HomeLayout): T[] {
  const index = new Map(saved.order.map((k, i) => [k, i]));
  // Widgets that start the day come first until the user moves them (no saved position yet).
  const front = (k: string) => {
    const f = FRONT_WIDGETS.indexOf(k);
    return f < 0 ? FRONT_WIDGETS.length : f;
  };
  const sorted = entries
    .map((e, i) => ({ e, i }))
    .sort((a, b) => {
      const ia = index.get(a.e.key);
      const ib = index.get(b.e.key);
      if (ia !== undefined && ib !== undefined) return ia - ib;
      if (ia !== undefined) return -1;
      if (ib !== undefined) return 1;
      return front(a.e.key) - front(b.e.key) || a.i - b.i;
    })
    .map((x) => x.e);
  return sorted;
}

/** Moves `activeKey` to the position of `overKey`. */
export function moveKey(keys: string[], activeKey: string, overKey: string): string[] {
  const from = keys.indexOf(activeKey);
  const to = keys.indexOf(overKey);
  if (from < 0 || to < 0 || from === to) return keys;
  const next = [...keys];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}

/**
 * New saved order after a reorder. Keys of currently unavailable widgets (e.g. a disabled
 * module) are kept at the end so their position survives re-enabling the module.
 */
export function mergeOrder(visibleKeys: string[], saved: HomeLayout): string[] {
  const known = new Set(visibleKeys);
  return [...visibleKeys, ...saved.order.filter((k) => !known.has(k))];
}

/** Pins or unpins `key`; pinning also shows a widget the user had hidden. */
export function togglePinned(
  saved: HomeLayout,
  key: string,
): Pick<HomeLayout, 'pinned' | 'hidden'> {
  if (saved.pinned.includes(key))
    return { pinned: saved.pinned.filter((k) => k !== key), hidden: saved.hidden };
  const keys = withBeside(key);
  return { pinned: [...saved.pinned, key], hidden: saved.hidden.filter((k) => !keys.includes(k)) };
}

/** The money month card stands in for the "Heute" card when ToDos are off. */
export const CALM_STAND_IN = 'finance:free';

/**
 * Cards "Ruhig" shows in every layout when there is no "Heute" card (QA round 7 H1, Ü12): "Heute dran" (routines) and
 * "Heute geschafft" (habits). Only when their module is on (the widget is available); a card the person hid stays away.
 * Beside the "Heute" card they are not repeated: it holds their rows as its groups (H3) – except at size s, which shows
 * no groups; a pinned one stays.
 */
export const CALM_DEFAULTS: readonly string[] = ['routines:due', 'habits:today'];

/**
 * What the calm view shows: the "Heute" card (or, without it, the month card, "Heute dran" and "Heute geschafft" –
 * `CALM_DEFAULTS`), the user's pins; the rest waits behind "Mehr anzeigen". `available` = keys of the widgets that
 * can be shown (missing: the "Heute" card counts as there).
 */
export const isCalmVisible = (
  key: string,
  saved: HomeLayout,
  available?: readonly string[],
): boolean =>
  key === TODAY_KEY ||
  (CALM_DEFAULTS.includes(key) &&
    ((available !== undefined && !available.includes(TODAY_KEY)) ||
      saved.sizes[TODAY_KEY] === 's')) ||
  saved.pinned.includes(key) ||
  (key === CALM_STAND_IN && available !== undefined && !available.includes(TODAY_KEY));

export function toggleHidden(saved: HomeLayout, key: string): string[] {
  const keys = withBeside(key);
  return saved.hidden.includes(key)
    ? saved.hidden.filter((k) => !keys.includes(k))
    : [...saved.hidden, ...keys.filter((k) => !saved.hidden.includes(k))];
}

/** The size to render: the user's choice if the widget still offers it, else its default. */
export function effectiveSize(
  w: { sizes: readonly WidgetSize[]; defaultSize: WidgetSize },
  key: string,
  saved: HomeLayout,
): WidgetSize {
  const chosen = saved.sizes[key];
  return chosen && w.sizes.includes(chosen) ? chosen : w.defaultSize;
}

/** Size picked in the edit mode; the default size is stored as "no choice". */
export function withSize(
  saved: HomeLayout,
  key: string,
  size: WidgetSize,
  defaultSize: WidgetSize,
): Record<string, WidgetSize> {
  const { [key]: _drop, ...rest } = saved.sizes;
  void _drop;
  return size === defaultSize ? rest : { ...rest, [key]: size };
}
