import { useCallback, useEffect, useRef, useState } from 'react';
import misc from '@/ui/Misc.module.css';
import type { CalmFrame } from './calmBand';

/**
 * The heights the overview stood at last time on this device (P5 A, replaces `attentionReserve.ts`): per view and window
 * width, the blocks above the grid ("Der Tag im Kopf", "Jetzt wichtig", the agenda) and every card by its entry key and
 * its place (`CardPlace`: in „Kurz“ beside the aside, over the full width or in the opened rest). The
 * overview reserves them while their content loads (placeholders in their final size, `Home.tsx`), so what arrives
 * fills its space and nothing below it moves. Unknown (a first start, a width far from every note, a new card): the blocks wait as
 * before, a card takes the default of its size class (`Home.module.css`). Only numbers in this device's storage:
 * nothing of the entries, never synced, bounded (`MAX_HEIGHT`, `MAX_WIDTHS`, `MAX_CARDS`). A width without a note of
 * its own takes the nearest one of the same view close by (`NEAR_WIDTH`, P5 B): a resized window is not unknown.
 */
const KEY = 'tm-overview-sizes';
/** The strip's note before (`attentionReserve.ts`): simply ignored, removed with the first write. */
const OLD_KEY = 'tm-attention-reserve';
/** Anything this tall is not a card or a block that stood closed; not trusted. */
export const MAX_HEIGHT = 3000;
/** Window widths kept per view on this device (the most recently written last). */
export const MAX_WIDTHS = 6;
/** Cards kept per width (the most recently measured last). */
export const MAX_CARDS = 64;
/** A write waits this long after the last change (a card that grows in steps is written once). */
export const WRITE_DELAY_MS = 1000;

/** `dense`: the cockpit's dense grid (other columns than the cockpit's). */
export type SizeView = 'all' | 'calm' | 'cockpit' | 'dense';
/**
 * `lines`: the day lines over the full width (or in the head); `linesZone`: in the main zone beside the aside of „Kurz“
 * (narrower, so taller). Which one a start reads is decided like a card's place (`placeOf`).
 */
export type BlockId = 'lines' | 'linesZone' | 'strip' | 'agenda';
/**
 * Where a card stood when it was measured („Kurz“, P5 B): `''` the full-width grid (and every other view), `zone` the
 * main grid beside the aside (one column less), `rest` the opened „Mehr anzeigen“ grid. Its height differs by place,
 * so each place keeps its own note (`zone:<key>`, `rest:<key>`; the plain key for `''`).
 */
export type CardPlace = '' | 'zone' | 'rest';

export interface Sizes {
  blocks: Partial<Record<BlockId, number>>;
  cards: Record<string, number>;
}
interface Bucket extends Sizes {
  view: SizeView;
  w: number;
}
/** A change to one bucket: a block set to `null` is forgotten (it had nothing to show). */
export interface SizePatch {
  blocks?: Partial<Record<BlockId, number | null>>;
  cards?: Record<string, number>;
}

const VIEWS: readonly SizeView[] = ['all', 'calm', 'cockpit', 'dense'];
const BLOCKS: readonly BlockId[] = ['lines', 'linesZone', 'strip', 'agenda'];

const valid = (h: unknown): h is number => typeof h === 'number' && h > 0 && h < MAX_HEIGHT;
const rounded = (h: number) => Math.round(h * 100) / 100;

function parseBucket(raw: unknown): Bucket | null {
  if (!raw || typeof raw !== 'object') return null;
  const { view, w, blocks, cards } = raw as Record<string, unknown>;
  if (!VIEWS.includes(view as SizeView) || typeof w !== 'number' || !(w > 0)) return null;
  const out: Bucket = { view: view as SizeView, w, blocks: {}, cards: {} };
  if (blocks && typeof blocks === 'object')
    for (const id of BLOCKS) {
      const h = (blocks as Record<string, unknown>)[id];
      if (valid(h)) out.blocks[id] = h;
    }
  if (cards && typeof cards === 'object')
    for (const [key, h] of Object.entries(cards as Record<string, unknown>).slice(-MAX_CARDS))
      if (valid(h)) out.cards[key] = h;
  return out;
}

/**
 * The place of „Kurz“'s main grid (its cards and the day lines): beside the aside (`zone`) only where the zones stand –
 * the grid carries the `zoned` class and the frame stands in the band or wider (`calmBand.ts`). Below the band the
 * page has no zones: everything stands over the full width and is noted under that place only (P5c).
 */
export const mainCardPlace = (zoned: boolean, frame: CalmFrame | null): CardPlace =>
  zoned && frame !== 'narrow' ? 'zone' : '';

/** The key a card's height is kept under for its place. */
export const placedKey = (key: string, place: CardPlace): string =>
  place === '' ? key : `${place}:${key}`;

/**
 * The height a card stood at in this place last time: its own place's note; else, in the main grid, the other place of
 * the same grid (full width ↔ beside the aside: the closest there is, as before the places were kept apart); the rest
 * grid falls back to the full-width note. `undefined`: none (the size-class default holds).
 */
export function cardReserve(
  sizes: Sizes | undefined,
  key: string,
  place: CardPlace,
): number | undefined {
  if (!sizes) return undefined;
  const { cards } = sizes;
  return cards[placedKey(key, place)] ?? cards[place === '' ? placedKey(key, 'zone') : key];
}

/**
 * The day lines' noted height for the place they will stand in (`linesZone` beside the aside, else `lines`), the
 * other place's as the fallback (as for a card); `undefined`: none.
 */
export function linesReserveOf(sizes: Sizes | undefined, zone: boolean): number | undefined {
  if (!sizes) return undefined;
  const { lines, linesZone } = sizes.blocks;
  return zone ? (linesZone ?? lines) : (lines ?? linesZone);
}

/** Every bucket this device keeps (none when the storage is blocked or holds something else). */
export function readSizeStore(): Bucket[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (!Array.isArray(saved)) return [];
    return saved
      .slice(-MAX_WIDTHS * VIEWS.length)
      .map(parseBucket)
      .filter((b): b is Bucket => b !== null);
  } catch {
    return [];
  }
}

/**
 * How far (window px) a remembered width may lie from the current one and still stand in for it (P5 B). The overview's
 * rows of layout steps (`Home.module.css`) are 72–141 px of page width apart, so a width this close is almost always in
 * the same row or the one beside it with the same column count (cards of about the same height); only within 96 px of
 * a column-count step (page 1112 / 1501 px) can it take the other count's heights, which the packer then corrects once
 * – still better than holding the grid unpainted. Farther away (another device form, a halved window) it is unknown.
 */
export const NEAR_WIDTH = 96;

/**
 * The heights noted for this view and width: the exact width's, else those of the nearest width of the same view
 * within `NEAR_WIDTH` (the more recent one on a tie), else none.
 */
export function sizesOf(
  store: readonly Bucket[],
  view: SizeView,
  width: number,
): Sizes | undefined {
  let best: Bucket | undefined;
  for (const x of store) {
    if (x.view !== view) continue;
    const d = Math.abs(x.w - width);
    // the store lists the most recent last: `<=` lets it win a tie
    if (d <= NEAR_WIDTH && (!best || d <= Math.abs(best.w - width))) best = x;
  }
  return best ? { blocks: best.blocks, cards: best.cards } : undefined;
}

/** Notes heights for this view and width (merged into what is kept); the bucket becomes the newest. */
export function rememberSizes(view: SizeView, width: number, patch: SizePatch): void {
  try {
    const store = readSizeStore();
    const at = store.findIndex((x) => x.view === view && x.w === width);
    const bucket: Bucket =
      at >= 0 ? store.splice(at, 1)[0]! : { view, w: width, blocks: {}, cards: {} };
    for (const id of BLOCKS) {
      if (!patch.blocks || !(id in patch.blocks)) continue;
      const h = patch.blocks[id];
      if (valid(h)) bucket.blocks[id] = rounded(h);
      else delete bucket.blocks[id];
    }
    for (const [key, h] of Object.entries(patch.cards ?? {})) {
      // moved to the end: the oldest go first beyond `MAX_CARDS`
      delete bucket.cards[key];
      if (valid(h)) bucket.cards[key] = rounded(h);
    }
    const keys = Object.keys(bucket.cards);
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_CARDS))) delete bucket.cards[key];
    store.push(bucket);
    // the cap holds per view: only the oldest bucket of this view goes, never another view's
    const same = store.filter((x) => x.view === view);
    const drop = new Set(same.slice(0, Math.max(0, same.length - MAX_WIDTHS)));
    localStorage.setItem(KEY, JSON.stringify(store.filter((x) => !drop.has(x))));
    localStorage.removeItem(OLD_KEY);
  } catch {
    // storage blocked: the next start reserves the defaults, as without a note
  }
}

/** The entry key of an overview card (`widget-<key>`), or null for anything else in the grid (a heading, a row). */
function cardKey(el: HTMLElement): string | null {
  const id = el.getAttribute('data-testid');
  return id?.startsWith('widget-') ? id.slice('widget-'.length) : null;
}

/** True while a card has no content of its own yet: a placeholder, a card of a step that waits, or a loading body. */
export function stillReserved(el: HTMLElement): boolean {
  return (
    el.hasAttribute('data-placeholder') ||
    el.hasAttribute('data-wait') ||
    el.hasAttribute('data-loading') ||
    el.querySelector(`[aria-busy="true"], .${misc.skeleton}`) !== null
  );
}

export interface SizeMemory {
  /** What was noted for this view at the width the page was opened at (read once, at mount). */
  sizes: Sizes | undefined;
  /** A card's natural height (the packer's read phase, or its own size on one column), kept for its place. */
  noteCard: (el: HTMLElement, height: number, place?: CardPlace) => void;
  /** A block's height; `undefined`: it has nothing to show (forgotten, the next start waits for it). */
  noteBlock: (id: BlockId, height: number | undefined) => void;
}

/**
 * The overview's size memory: read once at mount; heights noted meanwhile are written `WRITE_DELAY_MS` after the last
 * one, and only once `settled` (the page has built up: a card still loading is not how it stands). Never reads the
 * layout itself: callers note what they measure anyway (packer, ResizeObservers). The width is the window's at the
 * time of the note (called after a read phase, so it lays nothing out again).
 */
export function useSizeMemory(view: SizeView, settled: boolean): SizeMemory {
  const [store] = useState(readSizeStore);
  const [width] = useState(() => window.innerWidth);
  const viewRef = useRef(view);
  const settledRef = useRef(settled);
  useEffect(() => {
    viewRef.current = view;
    settledRef.current = settled;
  });
  const pending = useRef(new Map<string, { view: SizeView; w: number; patch: SizePatch }>());
  const timer = useRef(0);
  const flush = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    if (!settledRef.current) return;
    for (const { view: v, w, patch } of pending.current.values()) rememberSizes(v, w, patch);
    pending.current.clear();
  }, []);
  const schedule = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, WRITE_DELAY_MS);
  }, [flush]);
  const patchFor = useCallback(() => {
    const v = viewRef.current;
    const w = window.innerWidth;
    const k = `${v}|${w}`;
    let p = pending.current.get(k);
    if (!p) pending.current.set(k, (p = { view: v, w, patch: {} }));
    return p.patch;
  }, []);
  const noteCard = useCallback(
    (el: HTMLElement, height: number, place: CardPlace = '') => {
      const key = cardKey(el);
      if (key === null || stillReserved(el) || !valid(height)) return;
      const patch = patchFor();
      (patch.cards ??= {})[placedKey(key, place)] = height;
      schedule();
    },
    [patchFor, schedule],
  );
  const noteBlock = useCallback(
    (id: BlockId, height: number | undefined) => {
      const patch = patchFor();
      (patch.blocks ??= {})[id] = height === undefined ? null : height;
      schedule();
    },
    [patchFor, schedule],
  );
  // built up: what was noted meanwhile is written
  useEffect(() => {
    if (settled && pending.current.size > 0) schedule();
  }, [settled, schedule]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { sizes: sizesOf(store, view, width), noteCard, noteBlock };
}

/**
 * A callback ref that notes the element's height (border box) whenever it changes, through one ResizeObserver; none
 * while `onHeight` is undefined.
 */
export function useNoteHeight<T extends HTMLElement>(
  onHeight: ((height: number) => void) | undefined,
): (el: T | null) => void {
  const [el, setEl] = useState<T | null>(null);
  useEffect(() => {
    if (!el || !onHeight || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const e = entries[entries.length - 1];
      if (e) onHeight(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [el, onHeight]);
  return setEl;
}
