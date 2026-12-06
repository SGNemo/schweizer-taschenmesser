import { AREAS, type AreaId } from '@/core/modules/types';
import { FRONT_WIDGETS } from './layout';

/**
 * "Ausführlich" in sections (QA round 7 H2): row 1 holds the cards that start the day (`FRONT_WIDGETS`: "Heute",
 * "Noch frei"); every other card stands in the section of its area, in `AREAS` order. Cards without an area
 * come last. Only the display is grouped: the saved order stays as it is (the order inside an area follows it).
 */
export type SectionId = AreaId | 'other';
export const SECTION_ORDER: readonly SectionId[] = [...AREAS, 'other'];

export interface Section<T> {
  id: SectionId;
  entries: T[];
}
export interface Grouped<T> {
  front: T[];
  sections: Section<T>[];
}

export function groupByArea<T extends { key: string }>(
  ordered: readonly T[],
  areaOf: (e: T) => AreaId | undefined,
): Grouped<T> {
  const front = ordered.filter((e) => FRONT_WIDGETS.includes(e.key));
  const rest = ordered.filter((e) => !FRONT_WIDGETS.includes(e.key));
  const sections = SECTION_ORDER.map((id) => ({
    id,
    entries: rest.filter((e) => (areaOf(e) ?? 'other') === id),
  })).filter((s) => s.entries.length > 0);
  return { front, sections };
}

/** Areas that start closed on a wide page. */
const CLOSED_ON_WIDE: readonly SectionId[] = ['vault', 'system'];
/** Open areas on the phone: the first two sections that have cards. */
const OPEN_ON_PHONE = 2;

/** Whether each section is open: the person's choice (this device), else the default for the page's width. */
export function openSections(
  ids: readonly SectionId[],
  stored: Readonly<Record<string, boolean>>,
  phone: boolean,
): Record<string, boolean> {
  return Object.fromEntries(
    ids.map((id, i) => [
      id,
      stored[id] ?? (phone ? i < OPEN_ON_PHONE : !CLOSED_ON_WIDE.includes(id)),
    ]),
  );
}

/** Device-local fold state (not synced: a phone and a PC want different defaults). */
export const SECTIONS_KEY = 'tm-home-areas';

export function readSectionState(): Record<string, boolean> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SECTIONS_KEY) ?? '{}');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(
      Object.entries(raw).filter((kv): kv is [string, boolean] => typeof kv[1] === 'boolean'),
    );
  } catch {
    return {};
  }
}

export function writeSectionState(state: Readonly<Record<string, boolean>>): void {
  try {
    localStorage.setItem(SECTIONS_KEY, JSON.stringify(state));
  } catch {
    // Storage may be blocked; the choice still applies for this session.
  }
}
