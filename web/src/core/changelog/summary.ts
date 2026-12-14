/**
 * Changes as plain items (pure; no I/O), the input of the week view (`weeks.ts`). Both sources end up here: the
 * embedded notes (`ChangelogEntry`, Settings) and the release text of an offered update (`NoteSection`, the pop-up).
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

/** 0 = an active module, 1 = app-wide (no module id here), 2 = a module that is off here. */
export const rankOf = (area: string, states: Readonly<Record<string, boolean>> = {}): 0 | 1 | 2 =>
  !(area in states) ? 1 : states[area] ? 0 : 2;
