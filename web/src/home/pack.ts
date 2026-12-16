/**
 * Skyline packing of the overview grid (fix "home tiles"): the cards stay in their DOM order and as high as their
 * content or taller, and no hole is left between cards (a band's end may be ragged). Pure: the hook in `masonry.ts` measures and writes.
 *
 * The grid works in px rows (`grid-auto-rows: 1px`, no row gap): an item takes `ceil(height + gap)` rows, the gap
 * being its bottom margin. A `full` item (an area heading, anything spanning `1 / -1`) starts a new band below
 * everything before it, so no card of a later band ever stands above its heading. A card goes to the start column
 * where it stands highest (the lowest top over the columns it covers; ties: the leftmost); `packGrid` lists the three
 * rules that close what that leaves (order search, dead-space widening, stretch) and the closing rows of compact cards.
 */
export interface PackItem {
  /** Columns the item spans by its size class (clamped to the grid's columns). */
  span: number;
  /** Its height in px (its border box, without the gap). */
  height: number;
  /** Spans the whole row (an area heading, `1 / -1`): starts a band of its own. */
  full: boolean;
  /** A full item that is an area heading: only above one does the stretch close a band's end (see `packGrid`). */
  heading?: boolean;
  /**
   * A card that shows only its empty state, drawn as one slim row (`data-compact`, `Home.tsx`): in a settled band it
   * stands after the band's other cards in closing rows (see `packGrid`, rule 4), never in their order search.
   */
  compact?: boolean;
}

export interface PackPlace {
  /** 0-based start column. */
  col: number;
  /** 0-based start row (px). */
  row: number;
  /** Rows (px) it takes, its gap included. */
  rows: number;
  /** Columns it takes (after widening). */
  span: number;
}

/** Rows an item of `height` takes with the gap under it. */
export function packedRows(height: number, gap: number): number {
  // A rounding hair (a 120.0001 px card) must not cost a whole row.
  return Math.max(1, Math.ceil(height + gap - 0.01));
}

/**
 * Spans after widening: in every band (the cards between two full items) whose spans add up to less than `cols`, the
 * free columns go one at a time to its cards, from the last card backwards (cyclically), until the band fills the row.
 * It depends on the spans only, never on heights, so a re-pack after a widened card grew never changes it again.
 * `widenLast = false` leaves the last band as it is (it may still grow while the page builds up).
 * Compact cards (`PackItem.compact`) are left out of their band's widening (the other cards widen as if they were not
 * there); they take span 1 each in rows of `cols` in DOM order, and each such row shares its free columns out the same
 * way, so every closing row fills the width (`packGrid`, rule 4). Not in a band left as it is.
 */
export function widenedSpans(
  items: readonly Pick<PackItem, 'span' | 'full' | 'compact'>[],
  cols: number,
  widenLast = true,
): number[] {
  const spans = items.map((it) => (it.full ? cols : clamp(it.span, cols)));
  const widen = (idx: readonly number[]) => {
    if (idx.length === 0) return;
    let free = cols - idx.reduce((sum, i) => sum + spans[i]!, 0);
    for (let k = idx.length - 1; free > 0; k = (k - 1 + idx.length) % idx.length) {
      const i = idx[k]!;
      if (spans[i]! < cols) {
        spans[i] = spans[i]! + 1;
        free -= 1;
      }
    }
  };
  let start = 0;
  const band = (end: number, last: boolean) => {
    const idx: number[] = [];
    for (let i = start; i < end; i++) idx.push(i);
    if (idx.length === 0 || (last && !widenLast)) return;
    widen(idx.filter((i) => !items[i]!.compact));
    const tail = idx.filter((i) => items[i]!.compact);
    for (let s = 0; s < tail.length; s += cols) {
      const row = tail.slice(s, s + cols);
      for (const i of row) spans[i] = 1;
      widen(row);
    }
  };
  items.forEach((it, i) => {
    if (!it.full) return;
    band(i, false);
    start = i + 1;
  });
  band(items.length, true);
  return spans;
}

/** Cost of moving a card one place away from its DOM order in the search (px of hole it must save per place). */
export const MOVE_COST = 16;
/**
 * Cards the search orders at a time (every order of them is tried; see `bestOrder`): 5, or 4 in a band of more than
 * `WIDE_BAND` cards (the cockpit is one band of 20 and more; 5 there cost about 2.6 ms a pack, 4 about 0.7 ms).
 */
export const SEARCH_WINDOW = 5;
export const WIDE_BAND = 12;
/** Most partial orders the search looks at per placed card. */
export const SEARCH_NODES = 2000;
/** A hole the stretch cannot close costs this many times its size in the search. */
export const RESIDUAL_COST = 12;
/**
 * Most open space (px) at a band's end that the stretch closes above an area heading: a card with nothing under it
 * grows down to the band's end when the distance from its bottom edge to the band's end, the grid gap included, is at
 * most this (a flush card reads one gap); larger distances stay open (P5c, variant B). The card's rows already hold one
 * gap, so it closes when the extra rows are at most `BAND_CLOSE_MAX - gap`.
 */
export const BAND_CLOSE_MAX = 72;

export interface PackOptions {
  /**
   * False while the page still builds up: the last band keeps its cards as they are (DOM order, no widening, no
   * stretching), so cards that mount later never move or narrow a card already shown. Default true.
   */
  complete?: boolean;
  /** Order search: per band the order that leaves the least hole (see `packGrid`). Default true. */
  search?: boolean;
  /** Dead-space widening: a card takes the empty columns to its right (see `packGrid`). Default true. */
  deadSpace?: boolean;
  /**
   * Stretch: a card grows down to the next card under it; with none, only above an area heading and when the band's
   * end is at most `BAND_CLOSE_MAX` (gap included) below it (see `packGrid`). Default true.
   */
  stretch?: boolean;
}

/**
 * Places the items on `cols` columns; the result is in the items' order. Per band (the cards between two full items):
 * 1. Order search: the cards go in the order (skyline: each where it stands highest, ties leftmost) that leaves the
 *    least empty space – holes over a card plus the ragged band end, in px over columns – plus `MOVE_COST` per place a
 *    card moves away from its DOM order. A branch-and-bound that tries DOM order first and keeps it on a tie, so the
 *    order changes only where it closes a hole (fix "overview holes" 2026-12: DOM-order skyline left up to 343 px).
 * 2. Dead-space widening: then, in DOM order, a card takes each column directly to its right that no card of the band
 *    touches over the card's whole height. This depends on heights: the caller measures the card again at its new
 *    span (see `usePackedGrid`).
 * 3. Stretch: a card with a card of its band under it grows down to it (the highest of its columns' next tops), so no
 *    hole is left between cards; `rows` then is more than `packedRows(height)` and the caller gives the card that
 *    height (its own height is still measured without it). A card with nothing under it keeps its height (the band's
 *    end stays ragged, never pulled to its row's tallest card: QA round 7 Ü2, maintainer 2026-12-09), except in a band
 *    ended by an area heading (a full item with `heading`; not "Mehr anzeigen" or the setup line): there it grows down
 *    to the band's end when its bottom edge is at most `BAND_CLOSE_MAX` px from it, the grid gap included (small band
 *    ends closed, P5c variant B). The page's last band never closes ("Kurz" has no headings).
 * 4. Compact cards (`PackItem.compact`, a card that shows only its empty state; maintainer 2026-12-16): rules 1–3 run on
 *    the band's other cards as if they were not there; then they stand in closing rows below the band's lowest point,
 *    left to right in DOM order, `cols` to a row, each row sharing its free columns (`widenedSpans`), each card as high
 *    as its row (with the stretch). No search of their own. A band that is not settled (the last one while the page
 *    builds up) places them like any card.
 */
export function packGrid(
  items: readonly PackItem[],
  cols: number,
  gap: number,
  opts: PackOptions = {},
): PackPlace[] {
  // The same input again (a re-pack after the stretch was written, the rounds of `packElement`): the last answers.
  const key = JSON.stringify([items, cols, gap, opts]);
  const known = recent.get(key);
  if (known) return known.map((p) => ({ ...p }));
  const places = packFresh(items, cols, gap, opts);
  recent.set(
    key,
    places.map((p) => ({ ...p })),
  );
  if (recent.size > RECENT) recent.delete(recent.keys().next().value!);
  return places;
}

/** Last results of `packGrid` by their input (oldest first). */
const recent = new Map<string, PackPlace[]>();
const RECENT = 8;

function packFresh(
  items: readonly PackItem[],
  cols: number,
  gap: number,
  opts: PackOptions,
): PackPlace[] {
  const { complete = true, search = true, deadSpace = true, stretch = true } = opts;
  const n = Math.max(1, Math.floor(cols));
  const spans = widenedSpans(items, n, complete);
  const rows = items.map((it) => packedRows(it.height, gap));
  const places: PackPlace[] = new Array<PackPlace>(items.length);
  const heights = new Array<number>(n).fill(0);
  const put = (i: number, col: number, row: number, span: number) => {
    places[i] = { col, row, rows: rows[i]!, span };
    for (let c = col; c < col + span; c++) heights[c] = row + rows[i]!;
  };
  const widenDead = (band: number[]) => {
    for (const i of band) {
      const p = places[i]!;
      while (p.col + p.span < n) {
        const c = p.col + p.span;
        const taken = band.some((j) => {
          const q = places[j]!;
          return (
            j !== i &&
            q.col <= c &&
            c < q.col + q.span &&
            q.row < p.row + p.rows &&
            p.row < q.row + q.rows
          );
        });
        if (taken) break;
        p.span += 1;
        heights[c] = Math.max(heights[c]!, p.row + p.rows);
      }
    }
  };
  const stretchDown = (band: number[], closeEnd: boolean) => {
    const end = Math.max(...heights);
    for (const i of band) {
      const p = places[i]!;
      // down to the next card under it; with none (the band's end) it keeps its own height, unless the band stands
      // above an area heading and the gap to the band's end is small
      let target = Infinity;
      for (const j of band) {
        const q = places[j]!;
        if (j !== i && q.row >= p.row + p.rows && q.col < p.col + p.span && p.col < q.col + q.span)
          target = Math.min(target, q.row);
      }
      if (target === Infinity && closeEnd && end - (p.row + p.rows) <= BAND_CLOSE_MAX - gap)
        target = end;
      if (target !== Infinity && target > p.row + p.rows) p.rows = target - p.row;
    }
    for (let c = 0; c < n; c++) heights[c] = end;
  };
  /** Rule 4: the compact cards in rows from the band's lowest point (their spans fill each row, `widenedSpans`). */
  const closingRows = (tail: readonly number[]) => {
    let top = Math.max(...heights);
    for (let s = 0; s < tail.length; s += n) {
      const row = tail.slice(s, s + n);
      let col = 0;
      let bottom = top;
      for (const i of row) {
        put(i, col, top, spans[i]!);
        col += spans[i]!;
        bottom = Math.max(bottom, top + rows[i]!);
      }
      if (stretch) for (const i of row) places[i]!.rows = bottom - top;
      top = bottom;
    }
    heights.fill(top);
  };
  /** `closeEnd`: the band is ended by an area heading (its end may be closed). */
  const doBand = (band: number[], last: boolean, closeEnd: boolean) => {
    const settled = !last || complete;
    const main = settled ? band.filter((i) => !items[i]!.compact) : band;
    const order =
      search && settled && main.length > 1 ? bestOrder(main, spans, rows, heights, n) : main;
    for (const i of order) {
      const at = skyline(heights, spans[i]!);
      put(i, at.col, at.row, spans[i]!);
    }
    if (deadSpace && settled) widenDead(main);
    if (stretch && settled && main.length > 0) stretchDown(main, closeEnd);
    if (settled && main.length < band.length) closingRows(band.filter((i) => items[i]!.compact));
  };
  let band: number[] = [];
  items.forEach((it, i) => {
    if (!it.full) {
      band.push(i);
      return;
    }
    doBand(band, false, it.heading === true);
    band = [];
    put(i, 0, Math.max(...heights), n);
  });
  doBand(band, true, false);
  return places;
}

/** Where a card of `span` stands highest on the skyline `heights` (ties: leftmost). */
function skyline(heights: readonly number[], span: number): { col: number; row: number } {
  let col = 0;
  let row = Infinity;
  for (let c = 0; c + span <= heights.length; c++) {
    let top = 0;
    for (let k = c; k < c + span; k++) top = Math.max(top, heights[k]!);
    if (top < row) {
      row = top;
      col = c;
    }
  }
  return { col, row };
}

/**
 * The band's order with the least cost, DOM order first and kept on a tie. A sliding window: of the next
 * `SEARCH_WINDOW` cards left (in DOM order) every order is tried (branch-and-bound, at most `SEARCH_NODES`), the first
 * card of the best one is placed, and the window moves on. Cost: every hole over a card (px over columns; the stretch
 * closes it) and the ragged band end (left open since 2026-12-09 except small ones above a heading, counted as before), a hole `RESIDUAL_COST` times
 * more where it stands under a card that something stops earlier in another of its columns (a wide card's L-shaped
 * gap, also at the band's end) or right under the band's start, plus `MOVE_COST` per place a card moves away from its
 * DOM position.
 */
function bestOrder(
  band: readonly number[],
  spans: readonly number[],
  rows: readonly number[],
  start: readonly number[],
  cols: number,
): number[] {
  // Per column the card whose bottom is its top (-1: the band's start); each placement links the owner of every
  // column it covers to its own top there (the stretch of an owner ends at the highest top linked to it).
  const links: { owner: number; row: number; top: number }[] = [];
  const residual = (owners: readonly number[], heights: readonly number[], end: number) => {
    const stop = new Map<number, number>();
    const ends = owners.map((owner, c) => ({ owner, row: end, top: heights[c]! }));
    for (const l of [...links, ...ends])
      if (l.owner >= 0) stop.set(l.owner, Math.min(stop.get(l.owner) ?? Infinity, l.row));
    let sum = 0;
    for (const l of [...links, ...ends]) {
      if (l.row <= l.top) continue;
      const reach = l.owner < 0 ? l.top : Math.max(l.top, stop.get(l.owner)!);
      sum += Math.max(0, l.row - reach);
    }
    return sum;
  };
  /** Places card `i` on the skyline: the hole it leaves; heights, owners and links updated. */
  const place = (i: number, heights: number[], owners: number[]) => {
    const span = spans[i]!;
    const at = skyline(heights, span);
    let hole = 0;
    for (let c = at.col; c < at.col + span; c++) {
      hole += at.row - heights[c]!;
      links.push({ owner: owners[c]!, row: at.row, top: heights[c]! });
      heights[c] = at.row + rows[i]!;
      owners[c] = i;
    }
    return hole;
  };
  const position = new Map(band.map((i, k) => [i, k]));
  const order: number[] = [];
  const left = [...band];
  const heights = start.slice(0, cols);
  const owners = new Array<number>(cols).fill(-1);
  while (left.length > 0) {
    const window = left.slice(0, band.length > WIDE_BAND ? SEARCH_WINDOW - 1 : SEARCH_WINDOW);
    let best = window[0]!;
    let bestCost = Infinity;
    let nodes = 0;
    const used = new Array<boolean>(window.length).fill(false);
    let first = -1;
    const walk = (h: number[], o: number[], depth: number, cost: number) => {
      if (cost >= bestCost || nodes > SEARCH_NODES) return;
      nodes += 1;
      if (depth === window.length) {
        const end = Math.max(...h);
        let total = cost;
        for (const x of h) total += end - x;
        if (total >= bestCost) return;
        total += (RESIDUAL_COST - 1) * residual(o, h, end);
        if (total < bestCost) {
          bestCost = total;
          best = first;
        }
        return;
      }
      const tried = new Set<string>();
      for (let k = 0; k < window.length; k++) {
        if (used[k]) continue;
        const i = window[k]!;
        // two cards of the same span and height are interchangeable: the earlier one stands for both
        const kind = `${spans[i]}:${rows[i]}`;
        if (tried.has(kind)) continue;
        tried.add(kind);
        const nh = h.slice();
        const no = o.slice();
        const mark = links.length;
        const hole = place(i, nh, no);
        const moved = MOVE_COST * Math.abs(order.length + depth - position.get(i)!);
        used[k] = true;
        if (depth === 0) first = i;
        walk(nh, no, depth + 1, cost + hole + moved);
        used[k] = false;
        links.length = mark;
      }
    };
    walk(heights, owners, 0, 0);
    place(best, heights, owners);
    order.push(best);
    left.splice(left.indexOf(best), 1);
  }
  return order;
}

function clamp(span: number, cols: number): number {
  return Math.min(cols, Math.max(1, Math.floor(span) || 1));
}
