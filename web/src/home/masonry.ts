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
  return trackCount(grid) ?? 1;
}

/** The grid's column tracks, or null when it is not laid out (no tracks resolved, e.g. inside a hidden ancestor). */
function trackCount(grid: HTMLElement): number | null {
  const tracks = getComputedStyle(grid).gridTemplateColumns.trim();
  // Not laid out: `gridColumns` takes one column, so the first step stays small.
  if (!tracks || tracks === 'none' || tracks.includes('(')) return null;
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

type HeldMark = 'data-wait' | 'data-loading';

/**
 * Sets or removes a card's wait mark (`data-wait`, `data-loading`) and, in the same step, `inert` on its content
 * wrapper (`[data-card-body]`, `Home.tsx`) and `aria-busy` on the card: while either mark stands, the laid-out but
 * hidden content is neither focusable nor announced (`Home.module.css`) and the card says it is loading (WCAG 4.1.3);
 * with the last mark gone both go and it is live again.
 */
export function setHeld(el: HTMLElement, mark: HeldMark, on: boolean): void {
  if (on) el.setAttribute(mark, '');
  else el.removeAttribute(mark);
  const body = el.querySelector<HTMLElement>('[data-card-body]');
  if (!body) return;
  const held = el.hasAttribute('data-wait') || el.hasAttribute('data-loading');
  if (held !== body.hasAttribute('inert')) body.toggleAttribute('inert', held);
  if (held !== el.hasAttribute('aria-busy')) {
    if (held) el.setAttribute('aria-busy', 'true');
    else el.removeAttribute('aria-busy');
  }
}

/**
 * The overview grid's build-up and its empty-card mark. Where the cards stand is `usePackedGrid` (below), or plain CSS
 * flow on one column and in the edit mode. A card whose body is only the
 * compact empty state (it carries `data-empty`, never found by a style class) is marked `data-empty` too. Measurements only write attributes (no React state).
 * `enabled = false` (the overview's edit mode) shows every card at once and holds nothing back.
 * Build-up (decision "Overview builds up in grid order"): a card that mounts waits (`data-wait`: painted, its shell
 * and a skeleton body, held at its remembered or default height, `Home.module.css`) until every waiting card has its
 * content, or `SETTLE_CAP_MS` after the step could start; then the step is released in one go (its reserves end, the
 * packer re-packs once) and `onShown` runs (the overview then mounts its next step in the places of its placeholders,
 * `data-placeholder`, which are never taken in themselves). Until that, the grid is `data-settling` and, the first
 * time, `aria-busy`.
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
      for (const el of Array.from(grid.children)) {
        seen.add(el as HTMLElement);
        setHeld(el as HTMLElement, 'data-loading', false);
      }
      if (enabled) shownRef.current?.();
      return;
    }
    const skeleton = `.${misc.skeleton}`;
    const mark = (el: HTMLElement) => {
      const empty = el.querySelector('[data-empty]') !== null;
      if (empty !== el.hasAttribute('data-empty')) el.toggleAttribute('data-empty', empty);
      // a card released still loading keeps its reserve until its content is there (then alone, `data-loading`)
      if (el.hasAttribute('data-loading') && !stillLoading([el], skeleton))
        setHeld(el, 'data-loading', false);
    };
    const children = () => Array.from(grid.children) as HTMLElement[];
    for (const el of children()) {
      mark(el);
      // A placeholder (a card of the next step, not mounted yet) is not taken in: it is when its card mounts.
      if (!seen.has(el) && !el.hasAttribute('data-placeholder')) {
        seen.add(el);
        if (holdNew) setHeld(el, 'data-wait', true);
      }
    }
    const waiting = () => children().filter((el) => el.hasAttribute('data-wait'));
    let cap = 0;
    const release = () => {
      window.clearTimeout(cap);
      cap = 0;
      for (const el of waiting()) {
        // released by the cap while its content still loads: it keeps its reserve (`Home.module.css`) until it is there
        // (the mark is set first: the body stays `inert` without a gap)
        if (stillLoading([el], skeleton)) setHeld(el, 'data-loading', true);
        setHeld(el, 'data-wait', false);
      }
      grid.removeAttribute('data-settling');
      grid.removeAttribute('aria-busy');
      settled.add(grid);
      shownRef.current?.();
    };
    const check = () => {
      if (!ready || !grid.hasAttribute('data-settling')) return;
      const held = waiting();
      // Nothing to wait for (a calm view without the "Heute" card): the row below the grid may show.
      if (held.length === 0 || !stillLoading(held, skeleton)) release();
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
        setHeld(el, 'data-wait', false);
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

/** Marks an area heading among the grid's children (`Home.tsx`). */
export const AREA_HEADING = 'data-area-heading';
/** Marks a card that shows only its empty state, drawn as one slim row (`Home.tsx`; `pack.ts`, rule 4). */
export const COMPACT = 'data-compact';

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

/** The natural layout a pack works from: the shown children, their CSS spans and the grid's columns. */
interface Natural {
  kids: HTMLElement[];
  natural: Pick<PackItem, 'span' | 'full' | 'heading'>[];
  cols: number;
}

/**
 * What the slow path read (`readNatural`), kept for the packs after it, per key: the last `KEPT_KEYS` keys of each grid
 * and each child, so coming back to a step visited before (a window dragged back and forth, a jump and back) reads
 * nothing. A key holds the probe's container step and the grid's classes (and for a child its own classes and inline
 * `display`/`hidden`): spans, `display: none` and the column count only change with a container step or a class
 * (`Home.module.css`), not on every width. A new child, a class or a step not seen under its key misses, and that pack
 * reads everything again.
 */
const KEPT_KEYS = 12;
type ChildRead = { shown: boolean } & Pick<PackItem, 'span' | 'full' | 'heading'>;
const gridReads = new WeakMap<HTMLElement, Map<string, number>>();
const childReads = new WeakMap<HTMLElement, Map<string, ChildRead>>();
const childKey = (base: string, el: HTMLElement) =>
  `${base}|${el.className}|${el.hidden}|${el.style.display}`;

/** Keeps `value` under `key` as the newest entry; the oldest goes beyond `KEPT_KEYS`. */
function keep<V>(
  store: WeakMap<HTMLElement, Map<string, V>>,
  el: HTMLElement,
  key: string,
  value: V,
) {
  let byKey = store.get(el);
  if (!byKey) store.set(el, (byKey = new Map()));
  byKey.delete(key);
  byKey.set(key, value);
  if (byKey.size > KEPT_KEYS) byKey.delete(byKey.keys().next().value!);
}

/** The cached natural layout, or null when one key misses. */
function cachedNatural(grid: HTMLElement, children: readonly HTMLElement[], base: string) {
  const cols = gridReads.get(grid)?.get(base);
  if (cols === undefined) return null;
  const read: Natural = { kids: [], natural: [], cols };
  for (const el of children) {
    const c = childReads.get(el)?.get(childKey(base, el));
    if (!c) return null;
    if (!c.shown) continue;
    read.kids.push(el);
    read.natural.push({ span: c.span, full: c.full, heading: c.heading });
  }
  return read;
}

/**
 * The natural layout read from the CSS, without the inline placement (one pass): take it off, read, put it back. With
 * it on, places written for more columns (before the window got narrower) would add implicit columns (cards with a
 * fixed row that overlap in it are put side by side), and the grid would count them as its own. `base` given: the
 * reads are kept (`cachedNatural`). On one column nothing is put back (the packing is removed anyway).
 */
function readNatural(grid: HTMLElement, children: readonly HTMLElement[], base: string | null) {
  const saved = children.map((el) => PACK_PROPS.map((prop) => el.style.getPropertyValue(prop)));
  for (const el of children) for (const prop of PACK_PROPS) el.style.removeProperty(prop);
  const read: Natural = { kids: [], natural: [], cols: 1 };
  const reads = children.map((el) => {
    const cs = getComputedStyle(el);
    const span = cssSpan(cs.gridColumnStart, cs.gridColumnEnd);
    // an area heading (`data-area-heading`, `Home.tsx`): only above one is a band's end closed (`packGrid`)
    return {
      shown: cs.display !== 'none',
      ...span,
      heading: span.full && el.hasAttribute(AREA_HEADING),
    };
  });
  reads.forEach(({ shown, ...span }, i) => {
    if (!shown) return;
    read.kids.push(children[i]!);
    read.natural.push(span);
  });
  const tracks = trackCount(grid);
  read.cols = tracks ?? 1;
  // Not laid out: nothing kept, or its one column would stand for this step until a class changes.
  if (base !== null && tracks !== null) {
    keep(gridReads, grid, base, tracks);
    children.forEach((el, i) => keep(childReads, el, childKey(base, el), reads[i]!));
  }
  if (read.cols >= 2)
    children.forEach((el, i) =>
      PACK_PROPS.forEach((prop, k) => {
        if (saved[i]![k]) el.style.setProperty(prop, saved[i]![k]!);
      }),
    );
  return read;
}

/**
 * Packs the grid (`pack.ts`) and returns the rounds it took (0: one column, the packing removed). Each round reads
 * everything (heights), then writes. The rule it keeps: the rows written for a card always come from its height
 * measured at the column span written for it, so a cell is never shorter than its card.
 * 1. The spans that do not depend on heights (size class, `widenedSpans`) are put on first, so the result does not
 *    depend on an earlier layout (another window width, an earlier pack).
 * 2. A round packs with every rule; when its spans are the ones the heights were measured at, it is final. Else (a card
 *    takes dead space, so its height changes) it writes them and measures again (or takes the heights measured at the
 *    places written before, when it comes back to their spans).
 * 3. After `PACK_ROUNDS` rounds without agreement the dead-space widening is left out for this pack: put on the plain
 *    spans, measure, pack once more (those spans never depend on heights, so it agrees).
 * Forced layouts (resize, phase 2): every read after a write lays the page out again. A pack writes first (the stretch
 * off), then reads everything in one go, then writes. With `probe` (`usePackedGrid`) the CSS spans and the columns are
 * kept by the probe's container step and the classes, so the common pack (the same step, the same spans as the last
 * pack) lays out once, or twice with a widened card (its plain span is measured); without it they are read every pack.
 */
export function packElement(
  grid: HTMLElement,
  complete: boolean,
  probe: HTMLElement | null = null,
  onHeight?: HeightNote,
): number {
  return packRun(grid, complete, probe, null, onHeight);
}

/** A card's natural height (no stretch) at the span it was placed with, as a pack measured it. */
export type HeightNote = (el: HTMLElement, height: number) => void;

function packRun(
  grid: HTMLElement,
  complete: boolean,
  probe: HTMLElement | null,
  parts: Element[] | null,
  onHeight?: HeightNote,
): number {
  const children = Array.from(grid.children) as HTMLElement[];
  // Write first: heights are read without the stretch; the final write puts it back (same task, never painted
  // without it).
  for (const el of children) el.style.removeProperty(FILL_PROP);
  // One read phase: the container step, the content to watch, the natural layout (kept: no read), gap and heights.
  const base = probe ? `${getComputedStyle(probe).outlineOffset}|${grid.className}` : null;
  if (parts) for (const el of children) contentOf(el, parts);
  const { kids, natural, cols } =
    (base !== null ? cachedNatural(grid, children, base) : null) ??
    readNatural(grid, children, base);
  if (cols < 2) {
    clearPack(grid);
    return 0;
  }
  const gap = parseFloat(getComputedStyle(grid).columnGap) || 0;
  // A card that shows only its empty state (`data-compact`, `Home.tsx`): read fresh on every pack (an attribute, no
  // layout), never kept with the natural layout; it is part of `packGrid`'s input and so of its cache key.
  const compact = kids.map((el) => el.hasAttribute(COMPACT));
  const measure = () => kids.map((el) => el.getBoundingClientRect().height);
  const pack = (heights: number[], deadSpace = true) =>
    packGrid(
      kids.map((_, i) => ({
        ...natural[i]!,
        height: heights[i]!,
        ...(compact[i] ? { compact: true } : {}),
      })),
      cols,
      gap,
      { complete, deadSpace },
    );
  const write = (places: readonly PackPlace[], final = false) =>
    writePlaces(grid, kids, places, final ? gap : undefined);
  // the heights the final places were packed with: measured at their spans, before the last write (no layout read)
  const note = (heights: readonly number[]) => {
    if (onHeight) kids.forEach((el, i) => onHeight(el, heights[i]!));
  };
  let heights = measure();
  const plain = pack(heights, false);
  let measuredAt = spansOf(plain);
  // Measured where the written places do not fit these columns (a narrower window) or have other spans: put the plain
  // ones on and measure there.
  const written = writtenSpans(kids);
  const fits = kids.every((el, i) => {
    const start = Number(el.style.gridColumnStart);
    return start >= 1 && start + written[i]! - 1 <= cols;
  });
  // The heights measured at the written spans (they fit): a card's height follows its own span alone (its width; the
  // stretch is off, it stands at the top of its cell). A round that comes back to those spans (the widening of the
  // last pack, the common case while the width changes) takes them instead of writing and measuring them again.
  const atWritten = fits ? { spans: written, heights } : null;
  if (!fits || !sameSpans(written, measuredAt)) {
    write(plain);
    heights = measure();
  }
  for (let round = 1; round <= PACK_ROUNDS; round++) {
    const places = pack(heights);
    const spans = spansOf(places);
    const agreed = sameSpans(spans, measuredAt);
    if (!agreed && atWritten && sameSpans(spans, atWritten.spans)) {
      measuredAt = spans;
      heights = atWritten.heights;
      continue;
    }
    if (agreed) note(heights);
    write(places, agreed);
    if (agreed) return round;
    measuredAt = spans;
    heights = measure();
  }
  write(plain);
  const last = measure();
  note(last);
  write(pack(last, false), true);
  return PACK_ROUNDS + 1;
}

/** Elements inside a card known to be (true) or not to be a `display: contents` wrapper: a wrapper's display is fixed while its class stays. */
const contentsWrapper = new WeakMap<Element, { cls: string; contents: boolean }>();
function isContents(el: Element): boolean {
  const cls = el.className;
  let known = contentsWrapper.get(el);
  if (known?.cls !== cls) {
    known = { cls, contents: getComputedStyle(el).display === 'contents' };
    contentsWrapper.set(el, known);
  }
  return known.contents;
}

/**
 * The parts of a card that have a box and are not stretched (added to `parts`): the children of its `Card`, and through
 * a wrapper with `display: contents` (no box, a ResizeObserver never reports it: the ToDo and bookmark widgets) its
 * children. Read in a pack's read phase; only an element not seen before is read at all.
 */
function contentOf(card: Element, parts: Element[]): void {
  const walk = (el: Element, depth: number) => {
    for (const child of Array.from(el.children)) {
      if (depth < 3 && isContents(child)) walk(child, depth + 1);
      else parts.push(child);
    }
  };
  if (card.firstElementChild) walk(card.firstElementChild, 0);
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
function packSettled(
  grid: HTMLElement,
  complete: boolean,
  probe: HTMLElement | null,
  parts: Element[] | null = null,
  onHeight?: HeightNote,
) {
  const rounds = String(packRun(grid, complete, probe, parts, onHeight));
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
  // Each child's natural height, as the packs measure it anyway (the overview's size memory, `sizeMemory.ts`); on
  // one column (no pack) as the children's own observer reports it. No read of its own.
  onHeight?: HeightNote,
) {
  const heightRef = useRef(onHeight);
  useLayoutEffect(() => {
    heightRef.current = onHeight;
  });
  const packedShape = useRef(shape);
  useLayoutEffect(() => {
    if (packedShape.current === shape) return;
    packedShape.current = shape;
    if (grid && enabled) packSettled(grid, complete, probe, null, heightRef.current);
  }, [grid, enabled, complete, probe, shape]);
  useLayoutEffect(() => {
    if (!grid) return;
    if (!enabled) {
      clearPack(grid);
      return;
    }
    if (typeof ResizeObserver === 'undefined') {
      packSettled(grid, complete, probe, null, heightRef.current);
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
      // the content to watch is collected in the pack's read phase (no read after its last write)
      const parts: Element[] = [];
      packSettled(grid, complete, probe, parts, heightRef.current);
      for (const part of parts) content.observe(part);
      if (!fresh) fresh = requestAnimationFrame(() => (fresh = 0));
    };
    pack();
    const resizes = new ResizeObserver((entries) => {
      // One column (no pack, no stretch): a child's own size is its natural height.
      const note = heightRef.current;
      if (note && !grid.hasAttribute('data-packed'))
        for (const e of entries)
          if (e.target.parentElement === grid)
            note(e.target as HTMLElement, e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height);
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
    // A card released still loading (`data-loading`, `useGridBuildUp`) drops its reserve alone once its content is
    // there, and a card turns compact or back (`data-compact`, its widget's empty state): the same observer watches
    // those attributes on each child, so the grid re-packs before that paint.
    const loading = { attributes: true, attributeFilter: ['data-loading', COMPACT] };
    const mutations = new MutationObserver((records) => {
      for (const r of records) {
        for (const n of Array.from(r.addedNodes))
          if (n instanceof Element) {
            resizes.observe(n);
            mutations.observe(n, loading);
          }
        for (const n of Array.from(r.removedNodes)) if (n instanceof Element) resizes.unobserve(n);
      }
      // A step that shows (`useGridBuildUp` ends `data-settling`) packs before its paint: a card whose body swapped
      // while it waited (skeleton for content, a new element no observer has) still had the skeleton's stretch, and
      // the next pack shrank it a frame after it showed (QA 8: „Mehr anzeigen“ moved up 37 px under load).
      if (records.some((r) => r.type === 'childList') || !grid.hasAttribute('data-settling'))
        pack();
      else if (records.some((r) => r.type === 'attributes' && r.target !== grid)) pack();
      // One column: a step that shows (or a card that has loaded) ends reserves; observed afresh, each card reports its
      // natural height after the next layout (no read here), also one that stood exactly at its reserve.
      if (heightRef.current && !grid.hasAttribute('data-packed'))
        for (const r of records) {
          if (r.type !== 'attributes') continue;
          const els =
            r.target === grid
              ? grid.hasAttribute('data-settling')
                ? []
                : Array.from(grid.children)
              : [r.target as Element];
          for (const el of els) {
            resizes.unobserve(el);
            resizes.observe(el);
          }
        }
    });
    mutations.observe(grid, {
      childList: true,
      attributes: true,
      attributeFilter: ['data-settling'],
    });
    for (const el of Array.from(grid.children)) mutations.observe(el, loading);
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
