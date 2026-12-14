/**
 * "Since your last update": many builds folded into one list, ordered by importance (pure; no I/O).
 *
 * Both sources end up here: the embedded notes (`ChangelogEntry`, Settings → Updates) and the release text of an
 * offered update (`NoteSection`, the update banner). Builds without a note (only internal work, tests, docs: those
 * PRs carry no note) become one folded line; per area, small fixes fold into one line once there are several.
 */
import type { NoteSection } from './notes';
import type { ChangelogData, ChangelogEntry, ChangeType } from './types';

/** Display order: what to know before updating, the highlights, then by type. */
export const SUMMARY_KINDS = [
  'breaking',
  'highlight',
  'added',
  'changed',
  'removed',
  'security',
  'fixed',
  'performance',
] as const;
export type SummaryKind = (typeof SUMMARY_KINDS)[number];

export interface SummaryItem {
  kind: SummaryKind;
  /** Area id where known (`calendar`), else the label from the release text; '' for no area. */
  area: string;
  areaLabel: string;
  text: string;
  build?: number;
  /** 'YYYY-MM-DD' the change came (its note's date, else its version's); undefined where unknown. */
  date?: string;
}
export interface SummaryGroup {
  area: string;
  areaLabel: string;
  /** 0 = an active module, 1 = app-wide (no module), 2 = a module that is off here. */
  rank: 0 | 1 | 2;
  /** Shown as rows. */
  items: SummaryItem[];
  /** Small fixes folded into one line (empty unless there are at least `FOLD_SMALL`). */
  small: SummaryItem[];
}
export interface SummarySection {
  kind: SummaryKind;
  groups: SummaryGroup[];
}
export interface ChangeSummary {
  /** Lowest and highest build of the range (undefined without build numbers). */
  from?: number;
  to?: number;
  sections: SummarySection[];
  /** Builds in the range without any note: folded into one line. */
  quietBuilds: number[];
  /** Number of notes in the summary. */
  count: number;
}

/** From this many small fixes per area on, they fold into one line. */
export const FOLD_SMALL = 3;
const SMALL_KINDS: ReadonlySet<SummaryKind> = new Set(['fixed', 'performance']);

/**
 * The type headings of the release text (`scripts/lib/changelogRelease.ts` HEADINGS, both languages) → kind.
 * The text of an offered build comes from the build script; a test keeps this map in step with it.
 */
export const HEADING_KINDS: Record<string, SummaryKind> = {
  'wichtig vor dem update': 'breaking',
  'breaking changes': 'breaking',
  highlights: 'highlight',
  neu: 'added',
  added: 'added',
  geändert: 'changed',
  changed: 'changed',
  entfernt: 'removed',
  removed: 'removed',
  sicherheit: 'security',
  security: 'security',
  behoben: 'fixed',
  fixed: 'fixed',
  geschwindigkeit: 'performance',
  performance: 'performance',
};

/** The kind an embedded note sorts under. */
export const kindOf = (e: Pick<ChangelogEntry, 'type' | 'breaking' | 'highlight'>): SummaryKind =>
  e.breaking ? 'breaking' : e.highlight ? 'highlight' : (e.type satisfies ChangeType);

/** Embedded notes → items (label in the app language, every other language reads English). */
export function itemsFromEntries(
  entries: readonly ChangelogEntry[],
  areas: ChangelogData['areas'],
  lang: string,
): SummaryItem[] {
  const l = lang === 'de' ? 'de' : 'en';
  return entries.map((e) => ({
    kind: kindOf(e),
    area: e.area,
    areaLabel: areas[e.area]?.[l] ?? e.area,
    text: l === 'de' ? e.de : e.en,
    ...(e.build !== undefined ? { build: e.build } : {}),
    ...(e.date ? { date: e.date } : {}),
  }));
}

/**
 * Parsed release text → items. The area comes as its label ("Kalender:"); `areas` maps it back to the id where the
 * app knows it (so active modules can come first). Blocks under an unknown heading count as "changed".
 */
export function itemsFromSections(
  sections: readonly NoteSection[],
  areas: ChangelogData['areas'] = {},
): SummaryItem[] {
  const byLabel = new Map<string, string>();
  for (const [id, l] of Object.entries(areas)) {
    byLabel.set(l.de.toLowerCase(), id);
    byLabel.set(l.en.toLowerCase(), id);
  }
  const out: SummaryItem[] = [];
  for (const sec of sections)
    for (const b of sec.blocks) {
      const kind = b.warning
        ? 'breaking'
        : (HEADING_KINDS[(b.heading ?? '').trim().toLowerCase()] ?? 'changed');
      for (const it of b.items) {
        const label = (it.lead ?? '').replace(/:\s*$/, '').trim();
        out.push({
          kind,
          area: byLabel.get(label.toLowerCase()) ?? label,
          areaLabel: label,
          text: it.text,
          ...(sec.build !== undefined ? { build: sec.build } : {}),
          ...(sec.date ? { date: sec.date } : {}),
        });
      }
    }
  return out;
}

export interface SummaryOptions {
  /** Every build number of the range (also those without notes); newest or oldest first, any order. */
  builds?: readonly number[];
  /** Module on/off of this device; an area that is no module id here counts as app-wide. */
  moduleStates?: Readonly<Record<string, boolean>>;
  lang: string;
}

/** 0 = an active module, 1 = app-wide (no module id here), 2 = a module that is off here. */
export const rankOf = (area: string, states: Readonly<Record<string, boolean>> = {}): 0 | 1 | 2 =>
  !(area in states) ? 1 : states[area] ? 0 : 2;

export function summarize(items: readonly SummaryItem[], opts: SummaryOptions): ChangeSummary {
  const l = opts.lang === 'de' ? 'de' : 'en';
  const withNotes = new Set(items.map((i) => i.build).filter((b): b is number => b !== undefined));
  const allBuilds = [...new Set([...(opts.builds ?? []), ...withNotes])];
  const quietBuilds = (opts.builds ?? []).filter((b) => !withNotes.has(b)).sort((a, b) => a - b);
  const sections: SummarySection[] = [];
  for (const kind of SUMMARY_KINDS) {
    const ofKind = items.filter((i) => i.kind === kind);
    if (ofKind.length === 0) continue;
    const byArea = new Map<string, SummaryItem[]>();
    for (const i of ofKind) byArea.set(i.area, [...(byArea.get(i.area) ?? []), i]);
    const groups: SummaryGroup[] = [...byArea.entries()]
      .map(([area, list]) => {
        // Newest first inside an area: the latest wording of a feature is the one that holds.
        const sorted = [...list].sort((a, b) => (b.build ?? 0) - (a.build ?? 0));
        const fold = SMALL_KINDS.has(kind) && sorted.length >= FOLD_SMALL;
        return {
          area,
          areaLabel: sorted[0]!.areaLabel,
          rank: rankOf(area, opts.moduleStates),
          items: fold ? [] : sorted,
          small: fold ? sorted : [],
        };
      })
      .sort((a, b) => a.rank - b.rank || a.areaLabel.localeCompare(b.areaLabel, l));
    sections.push({ kind, groups });
  }
  return {
    ...(allBuilds.length > 0 ? { from: Math.min(...allBuilds), to: Math.max(...allBuilds) } : {}),
    sections,
    quietBuilds,
    count: items.length,
  };
}

/**
 * The `n` most important notes of a summary: in section order (breaking, highlights, new, …), within a section
 * active modules first; folded small fixes never count as "most important".
 */
export function topItems(summary: ChangeSummary, n: number): SummaryItem[] {
  const out: SummaryItem[] = [];
  for (const s of summary.sections)
    for (const g of s.groups)
      for (const i of g.items) {
        if (out.length >= n) return out;
        out.push(i);
      }
  return out;
}
