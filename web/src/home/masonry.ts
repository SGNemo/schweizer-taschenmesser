import { useLayoutEffect, useRef, useState } from 'react';
import misc from '@/ui/Misc.module.css';
import { packGrid, type PackItem, type PackPlace } from './pack';

/** Longest time a step of cards waits for its slowest card before they show anyway (a card that never loads must not hide the rest). */
export const SETTLE_CAP_MS = 1500;

/** Grids that have shown their first cards: `aria-busy` is only set until then. */
const settled = new WeakSet<HTMLElement>();
/** Cards a grid has taken in: a card is held back once, when it first mounts, never again on a re-pack. */
const seen = new WeakSet<HTMLElement>();

/** Columns of a grid as laid out right now (its `grid-template-columns` tracks); at least one. */
export function gridColumns(grid: HTMLElement): number {
  const tracks = getComputedStyle(grid).gridTemplateColumns.trim();
  // Not laid out (no tracks resolved, e.g. inside a hidden ancestor): one column, so the first step stays small.
  if (!tracks || tracks === 'none' || tracks.includes('(')) return 1;
  return tracks.split(/\s+/).length;
}

/**
 * The cards the overview mounts: while it builds up, the first step (`first` cards, the column count; nothing while
 * that is unknown) when a second step holds more than one more row; else all of them.
 */
export function stagedCards<T>(shown: readonly T[], first: number, built: boolean): readonly T[] {
  return !built && shown.length > 2 * first ? shown.slice(0, first) : shown;
}

/** True while one of the cards still shows a loading skeleton (its code or its data is not there yet). */
export function stillLoading(cards: readonly HTMLElement[], skeleton: string): boolean {
  return cards.some((el) => el.querySelector(skeleton) !== null);
}

/**
 * The overview grid's build-up and its empty-card mark. Where the cards stand is `usePackedGrid` (below), or plain CSS
 * flow on one column and in the edit mode. A card whose body is only the
 * compact empty state (it carries `data-empty`, never found by a style class) is marked `data-empty` too. Measurements only write attributes (no React state).
 * `enabled = false` (the overview's edit mode) shows every card at once and holds nothing back.
 * Build-up (decision "Overview builds up in grid order"): a card that mounts waits hidden (`data-wait`,
 * `visibility: hidden` in `Home.module.css`) until every waiting card has its content, or `SETTLE_CAP_MS` after the
 * step could start; then they show together and `onShown` runs (the overview then mounts its next step). Grid
 * placement puts a card by the cards before it only, so cards that show later never move one already shown. Until
 * that, the grid is `data-settling` (the "Mehr anzeigen" row below it waits too) and, the first time, `aria-busy`.
 */
export function useGridBuildUp<T extends HTMLElement>(
  keys: string,
  enabled = true,
  ready = true,
  onShown?: () => void,
  // false once the page has built up: a card that mounts later (another view, a new card) shows at once, as before.
  holdNew = true,
) {
  // A callback ref: a grid element that mounts again (same keys) is taken in again.
  const [grid, setGrid] = useState<T | null>(null);
  const shownRef = useRef(onShown);
  useLayoutEffect(() => {
    shownRef.current = onShown;
  });
  useLayoutEffect(() => {
    if (!grid) return;
    if (!enabled || typeof ResizeObserver === 'undefined') {
      // Edit mode shows every card at once: they count as taken in, so leaving it holds none of them back. An engine
      // without a ResizeObserver (old WebViews, jsdom) holds nothing either: the page counts as shown.
      for (const el of Array.from(grid.children)) seen.add(el as HTMLElement);
      if (enabled) shownRef.current?.();
      return;
    }
    const mark = (el: HTMLElement) => {
      const empty = el.querySelector('[data-empty]') !== null;
      if (empty !== el.hasAttribute('data-empty')) el.toggleAttribute('data-empty', empty);
    };
    const children = () => Array.from(grid.children) as HTMLElement[];
    for (const el of children()) {
      mark(el);
      if (!seen.has(el)) {
        seen.add(el);
        if (holdNew) el.setAttribute('data-wait', '');
      }
    }
    const waiting = () => children().filter((el) => el.hasAttribute('data-wait'));
    let cap = 0;
    const release = () => {
      window.clearTimeout(cap);
      cap = 0;
      for (const el of waiting()) el.removeAttribute('data-wait');
      grid.removeAttribute('data-settling');
      grid.removeAttribute('aria-busy');
      settled.add(grid);
      shownRef.current?.();
    };
    const check = () => {
      if (!ready || !grid.hasAttribute('data-settling')) return;
      const held = waiting();
      // Nothing to wait for (a calm view without the "Heute" card): the row below the grid may show.
      if (held.length === 0 || !stillLoading(held, `.${misc.skeleton}`)) release();
      // The step can start: its cap runs from now (from the mount of its cards, not from the page load).
      else if (!cap) cap = window.setTimeout(release, SETTLE_CAP_MS);
    };
    if (!settled.has(grid) || waiting().length > 0) {
      grid.setAttribute('data-settling', 'true');
      if (!settled.has(grid)) grid.setAttribute('aria-busy', 'true');
      check();
    }
    // A body that swaps its skeleton for its content may end the wait: content changes re-mark and re-check, once
    // per frame.
    let frame = 0;
    const mutations = new MutationObserver(() => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        for (const el of children()) mark(el);
        check();
      });
    });
    mutations.observe(grid, { childList: true, subtree: true });
    return () => {
      mutations.disconnect();
      cancelAnimationFrame(frame);
      window.clearTimeout(cap);
      // A card still waiting is taken in again by the next run (same commit, nothing is painted between); with the
      // grid disabled (edit mode) it shows.
      for (const el of waiting()) {
        el.removeAttribute('data-wait');
        seen.delete(el);
      }
      grid.removeAttribute('data-settling');
      grid.removeAttribute('aria-busy');
    };
  }, [enabled, grid, keys, ready, holdNew]);
  return setGrid;
}

/** The inline placement `usePackedGrid` writes on each child (and removes again). */
const PACK_PROPS = [
  'grid-column-start',
  'grid-column-end',
  'grid-row-start',
  'grid-row-end',
] as const;

/**
 * The height a card is stretched to (`pack.ts`, rule 3), written inline. A pack takes it off before it measures (a
 * card's own height is read) and writes it with the final places only. Not through an attribute on the grid with a
 * `> *` rule: such a rule makes the browser restyle the grid's whole subtree (every picture) on each pack.
 */
const FILL_PROP = 'min-height';

/** Removes the packing: the grid flows by its CSS again (one column, edit mode, unmount). */
export function clearPack(grid: HTMLElement): void {
  grid.removeAttribute('data-packed');
  grid.removeAttribute('data-pack-rounds');
  for (const el of Array.from(grid.children) as HTMLElement[]) {
    for (const prop of PACK_PROPS) el.style.removeProperty(prop);
    el.style.removeProperty(FILL_PROP);
  }
}

/** A child's span by its CSS (size class, `1 / -1` of a heading), from its computed `grid-column-start/end`. */
export function cssSpan(start: string, end: string): Pick<PackItem, 'span' | 'full'> {
  if (end.trim() === '-1') return { span: 1, full: true };
  const m = /span\s+(\d+)/.exec(end) ?? /span\s+(\d+)/.exec(start);
  return { span: m ? Number(m[1]) : 1, full: false };
}

/** Most pack rounds before the dead-space widening is given up for this pack (see `packElement`). */
export const PACK_ROUNDS = 4;

const spansOf = (places: readonly PackPlace[]) => places.map((p) => p.span);
const sameSpans = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((x, i) => x === b[i]);

/** The column span written on each child (NaN where none is). */
function writtenSpans(kids: readonly HTMLElement[]): number[] {
  return kids.map((el) => Number(/span\s+(\d+)/.exec(el.style.gridColumnEnd)?.[1] ?? NaN));
}

/** Writes the places (only the properties that change) and `data-packed`; `gap` given: each card's stretched height too. */
function writePlaces(
  grid: HTMLElement,
  kids: readonly HTMLElement[],
  places: readonly PackPlace[],
  gap?: number,
) {
  if (!grid.hasAttribute('data-packed')) grid.setAttribute('data-packed', '');
  kids.forEach((el, i) => {
    const p = places[i]!;
    if (gap !== undefined) el.style.setProperty(FILL_PROP, `${Math.max(0, p.rows - gap)}px`);
    const want = [String(p.col + 1), `span ${p.span}`, String(p.row + 1), `span ${p.rows}`];
    const have = [
      el.style.gridColumnStart,
      el.style.gridColumnEnd,
      el.style.gridRowStart,
      el.style.gridRowEnd,
    ];
    PACK_PROPS.forEach((prop, k) => {
      if (have[k] !== want[k]) el.style.setProperty(prop, want[k]!);
    });
  });
}

/**
 * Packs the grid (`pack.ts`) and returns the rounds it took (0: one column, the packing removed). Each round reads
 * everything (heights), then writes. The rule it keeps: the rows written for a card always come from its height
 * measured at the column span written for it, so a cell is never shorter than its card.
 * 1. The spans that do not depend on heights (size class, `widenedSpans`) are put on first, so the result does not
 *    depend on an earlier layout (another window width, an earlier pack).
 * 2. A round packs with every rule; when its spans are the ones the heights were measured at, it is final. Else (a card
 *    takes dead space, so its height changes) it writes them and measures again.
 * 3. After `PACK_ROUNDS` rounds without agreement the dead-space widening is left out for this pack: put on the plain
 *    spans, measure, pack once more (those spans never depend on heights, so it agrees).
 */
export function packElement(grid: HTMLElement, complete: boolean): number {
  const kids = (Array.from(grid.children) as HTMLElement[]).filter(
    (el) => getComputedStyle(el).display !== 'none',
  );
  // Heights are read without the stretch; the final write puts it back (same task, never painted without it).
  for (const el of kids) el.style.removeProperty(FILL_PROP);
  // The CSS span and the grid's own columns, without the inline placement (one pass): take it off, read, put it back.
  // With it on, places written for more columns (before the window got narrower) would add implicit columns (cards
  // with a fixed row that overlap in it are put side by side), and the grid would count them as its own.
  const saved = kids.map((el) => PACK_PROPS.map((prop) => el.style.getPropertyValue(prop)));
  for (const el of kids) for (const prop of PACK_PROPS) el.style.removeProperty(prop);
  const natural = kids.map((el) => {
    const cs = getComputedStyle(el);
    return cssSpan(cs.gridColumnStart, cs.gridColumnEnd);
  });
  const cols = gridColumns(grid);
  if (cols < 2) {
    clearPack(grid);
    return 0;
  }
  kids.forEach((el, i) =>
    PACK_PROPS.forEach((prop, k) => {
      if (saved[i]![k]) el.style.setProperty(prop, saved[i]![k]!);
    }),
  );
  const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
  const measure = () => kids.map((el) => el.getBoundingClientRect().height);
  const pack = (heights: number[], deadSpace = true) =>
    packGrid(
      kids.map((_, i) => ({ ...natural[i]!, height: heights[i]! })),
      cols,
      gap,
      { complete, deadSpace },
    );
  const write = (places: readonly PackPlace[], final = false) =>
    writePlaces(grid, kids, places, final ? gap : undefined);
  let heights = measure();
  const plain = pack(heights, false);
  let measuredAt = spansOf(plain);
  // Measured where the written places do not fit these columns (a narrower window) or have other spans: put the plain
  // ones on and measure there.
  const fits = kids.every((el) => {
    const start = Number(el.style.gridColumnStart);
    const span = Number(/span\s+(\d+)/.exec(el.style.gridColumnEnd)?.[1] ?? NaN);
    return start >= 1 && start + span - 1 <= cols;
  });
  if (!fits || !sameSpans(writtenSpans(kids), measuredAt)) {
    write(plain);
    heights = measure();
  }
  for (let round = 1; round <= PACK_ROUNDS; round++) {
    const places = pack(heights);
    const agreed = sameSpans(spansOf(places), measuredAt);
    write(places, agreed);
    if (agreed) return round;
    measuredAt = spansOf(places);
    heights = measure();
  }
  write(plain);
  write(pack(measure(), false), true);
  return PACK_ROUNDS + 1;
}

/**
 * The parts of a card that have a box and are not stretched: the children of its `Card`, and through a wrapper
 * with `display: contents` (no box, a ResizeObserver never reports it: the ToDo and bookmark widgets) its children.
 */
function contentOf(card: Element): Element[] {
  const parts: Element[] = [];
  const walk = (el: Element, depth: number) => {
    for (const child of Array.from(el.children)) {
      if (depth < 3 && getComputedStyle(child).display === 'contents') walk(child, depth + 1);
      else parts.push(child);
    }
  };
  if (card.firstElementChild) walk(card.firstElementChild, 0);
  return parts;
}

/** True when a packed card's new size is the height it was stretched to: nothing to pack again. */
function fitsItsCell(entry: ResizeObserverEntry, grid: HTMLElement): boolean {
  const el = entry.target as HTMLElement;
  if (el.parentElement !== grid) return false;
  const fill = parseFloat(el.style.getPropertyValue(FILL_PROP));
  const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
  return Number.isFinite(fill) && Math.abs(height - fill) <= 1;
}

/** Packs and notes the rounds it took on the grid (`data-pack-rounds`, for the seed specs). */
function packSettled(grid: HTMLElement, complete: boolean) {
  const rounds = String(packElement(grid, complete));
  if (grid.getAttribute('data-pack-rounds') !== rounds)
    grid.setAttribute('data-pack-rounds', rounds);
}

/**
 * Skyline masonry on the overview's CSS grid (fix "home tiles", after U19's packing and the holes of QA round 7): the
 * cards keep their DOM order (drag and drop, keyboard and tests rely on it; only where a later one-column card closes a
 * hole does it stand earlier) and their content height, and stand without holes – each in the column where it stands
 * highest, an area heading below everything before it, a card widened over an empty column beside it (`pack.ts`). The grid gets `data-packed` (1 px rows, the gap as each child's bottom margin, `Home.module.css`) and each
 * child its inline placement. The first pack runs before the first paint; children that mount or leave re-pack at once
 * (a mutation callback runs before the paint), sizes that change (content, fonts, the window) once per frame. On one
 * column, with `enabled = false` (edit mode) and on cleanup the grid flows by its CSS. `complete = false` (the page still
 * builds up) leaves the last band as it is (no widening, no gap fill), so a band that grows never moves or narrows a
 * card already shown.
 * `probe` (an empty, zero-high element as wide as the grid, `widthProbe` in `Home.tsx`): a width change (window resize,
 * sidebar folded, fullscreen) packs at once in its ResizeObserver callback, before the paint. Through the grid's own
 * observer it waited for the next frame, and that one frame was painted with the old places on the new columns
 * (implicit columns, cards and pictures stretched: fix "sidebar jump", 2026-12). The probe never changes its size by
 * the pack (it has no height), so this adds no ResizeObserver loop; a card that outgrows its cell still packs once per
 * frame, a size the pack gave it (span, stretch) packs nothing again (`fitsItsCell`). A card whose content gets
 * shorter keeps its stretched height, so the content of each card is observed as well (not in the frame of a pack).
 */
export function usePackedGrid(
  grid: HTMLElement | null,
  enabled = true,
  complete = true,
  probe: HTMLElement | null = null,
  // The grid's shape (its classes): a change (the overview turning into the cockpit, sections on or off) re-packs in
  // the same commit; the observers below would only catch a column change a frame later, after a paint.
  shape = '',
) {
  const packedShape = useRef(shape);
  useLayoutEffect(() => {
    if (packedShape.current === shape) return;
    packedShape.current = shape;
    if (grid && enabled) packSettled(grid, complete);
  }, [grid, enabled, complete, shape]);
  useLayoutEffect(() => {
    if (!grid) return;
    if (!enabled) {
      clearPack(grid);
      return;
    }
    if (typeof ResizeObserver === 'undefined') {
      packSettled(grid, complete);
      return () => clearPack(grid);
    }
    let frame = 0;
    // Set while the sizes this frame are the pack's own (until the next frame starts): the content observer below
    // skips them, the pack measured that layout already.
    let fresh = 0;
    // A stretched card keeps its height when its content gets shorter (a ToDo ticked off): its own observer never
    // fires then. The content of each card (the children of its `Card`) is not stretched, so it is watched too.
    // A part's first notification only reports the size it had when the pack measured it.
    const watched = new WeakSet<Element>();
    const content = new ResizeObserver((entries) => {
      const changed = entries.filter((e) => watched.has(e.target) || !watched.add(e.target));
      if (frame || fresh || changed.length === 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        pack();
      });
    });
    const pack = () => {
      packSettled(grid, complete);
      for (const el of Array.from(grid.children))
        for (const part of contentOf(el)) content.observe(part);
      if (!fresh) fresh = requestAnimationFrame(() => (fresh = 0));
    };
    pack();
    const resizes = new ResizeObserver((entries) => {
      if (frame) return;
      // With the probe the width is handled there; a card that is as high as the cell it was given (its stretch)
      // changed through the pack itself (span, stretch) and needs no second pack in the next frame. Only a card that
      // outgrows its cell (content, fonts, pictures) does.
      if (probe && grid.hasAttribute('data-packed') && entries.every((e) => fitsItsCell(e, grid)))
        return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        pack();
      });
    });
    // The width comes from the probe when there is one; the grid's own height follows the pack and needs none.
    if (!probe) resizes.observe(grid);
    for (const el of Array.from(grid.children)) resizes.observe(el);
    const widths =
      probe &&
      new ResizeObserver(() => {
        cancelAnimationFrame(frame);
        frame = 0;
        pack();
      });
    if (widths && probe) widths.observe(probe);
    const mutations = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of Array.from(r.addedNodes)) if (n instanceof Element) resizes.observe(n);
        for (const n of Array.from(r.removedNodes)) if (n instanceof Element) resizes.unobserve(n);
      }
      pack();
    });
    mutations.observe(grid, { childList: true });
    return () => {
      resizes.disconnect();
      widths?.disconnect();
      content.disconnect();
      mutations.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(fresh);
      clearPack(grid);
    };
  }, [grid, enabled, complete, probe]);
}
