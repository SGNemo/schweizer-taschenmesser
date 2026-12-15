/**
 * The patch notes by calendar week (pure; no I/O): ISO weeks (Monday to Sunday, local dates), newest first, weeks
 * without a change left out. Per week the relevant changes come open (what to know first), the minor ones behind one
 * count, grouped by area: little text at once (FOCUS-GUIDELINES).
 */
import { rankOf, type SummaryItem, type SummaryKind } from './summary';
import type { ChangelogEntry, ChangelogVersion } from './types';

/** Shown open, in this order. `changed` only outside modules that are off here; `breaking` always. */
export const RELEVANT_KINDS = ['breaking', 'highlight', 'added', 'security', 'changed'] as const;

export interface CalendarWeek {
  /** ISO week-numbering year (the year of the week's Thursday). */
  year: number;
  week: number;
  /** Monday and Sunday, 'YYYY-MM-DD'. */
  start: string;
  end: string;
}
export interface MinorArea {
  area: string;
  areaLabel: string;
  items: SummaryItem[];
}
export interface WeekGroup extends CalendarWeek {
  /** `2026-W51`. */
  key: string;
  relevant: SummaryItem[];
  /** The minor changes by area (active modules first, then by label). */
  minor: MinorArea[];
  minorCount: number;
  count: number;
}
export interface WeekOptions {
  moduleStates?: Readonly<Record<string, boolean>>;
  lang: string;
  /** 'YYYY-MM-DD' for items without a date (open notes not committed yet: this build's day). */
  fallbackDate: string;
}

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (ms: number): string => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** The ISO week of a local date 'YYYY-MM-DD' (calendar arithmetic in UTC: no daylight-saving shifts). */
export function calendarWeek(date: string): CalendarWeek {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const ms = Date.UTC(y, m - 1, d);
  const monday = ms - ((new Date(ms).getUTCDay() + 6) % 7) * DAY;
  const thursday = new Date(monday + 3 * DAY);
  const year = thursday.getUTCFullYear();
  const week = Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / DAY / 7) + 1;
  return { year, week, start: iso(monday), end: iso(monday + 6 * DAY) };
}

/** Shown open: breaking always; highlights, new, security and changes unless their module is off here. */
export function isRelevant(
  item: Pick<SummaryItem, 'kind' | 'area'>,
  moduleStates?: Readonly<Record<string, boolean>>,
): boolean {
  if (item.kind === 'breaking') return true;
  return (
    (RELEVANT_KINDS as readonly SummaryKind[]).includes(item.kind) &&
    rankOf(item.area, moduleStates) !== 2
  );
}

const kindIndex = (k: SummaryKind) => (RELEVANT_KINDS as readonly SummaryKind[]).indexOf(k);

export function groupByWeek(items: readonly SummaryItem[], opts: WeekOptions): WeekGroup[] {
  const l = opts.lang === 'de' ? 'de' : 'en';
  const byWeek = new Map<string, { week: CalendarWeek; items: SummaryItem[] }>();
  for (const item of items) {
    const week = calendarWeek(item.date || opts.fallbackDate);
    const key = `${week.year}-W${pad(week.week)}`;
    const slot = byWeek.get(key) ?? { week, items: [] };
    slot.items.push(item);
    byWeek.set(key, slot);
  }
  const newer = (a: SummaryItem, b: SummaryItem) =>
    (b.date ?? '').localeCompare(a.date ?? '') || (b.build ?? 0) - (a.build ?? 0);
  return [...byWeek.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, { week, items: list }]) => {
      const relevant = list
        .filter((i) => isRelevant(i, opts.moduleStates))
        .sort(
          (a, b) =>
            kindIndex(a.kind) - kindIndex(b.kind) ||
            rankOf(a.area, opts.moduleStates) - rankOf(b.area, opts.moduleStates) ||
            newer(a, b),
        );
      const byArea = new Map<string, SummaryItem[]>();
      for (const i of list)
        if (!isRelevant(i, opts.moduleStates))
          byArea.set(i.area, [...(byArea.get(i.area) ?? []), i]);
      const minor = [...byArea.entries()]
        .map(([area, group]) => ({
          area,
          areaLabel: group[0]!.areaLabel,
          items: [...group].sort(newer),
        }))
        .sort(
          (a, b) =>
            rankOf(a.area, opts.moduleStates) - rankOf(b.area, opts.moduleStates) ||
            a.areaLabel.localeCompare(b.areaLabel, l),
        );
      return {
        ...week,
        key,
        relevant,
        minor,
        minorCount: list.length - relevant.length,
        count: list.length,
      };
    });
}

/** The entries of the shown versions, each with a date: its own, else its version's (none for open notes). */
export function datedEntries(
  versions: readonly (ChangelogVersion | undefined)[],
): ChangelogEntry[] {
  return versions.flatMap((v) =>
    v ? v.entries.map((e) => (e.date || !v.date ? e : { ...e, date: v.date })) : [],
  );
}
