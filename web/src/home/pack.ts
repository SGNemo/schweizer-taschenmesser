/**
 * Skyline packing of the overview grid (fix "home tiles"): the cards stay in their DOM order and as high as their
 * content, and none leaves a hole beside a taller one. Pure: the hook in `masonry.ts` measures and writes.
 *
 * The grid works in px rows (`grid-auto-rows: 1px`, no row gap): an item takes `ceil(height + gap)` rows, the gap
 * being its bottom margin. A `full` item (an area heading, anything spanning `1 / -1`) starts a new band below
 * everything before it, so no card of a later band ever stands above its heading. A card goes to the start column
 * where it stands highest (the lowest top over the columns it covers; ties: the leftmost); `packGrid` lists the two
 * rules that close what that leaves (gap fill, dead-space widening).
 */
export interface PackItem {
  /** Columns the item spans by its size class (clamped to the grid's columns). */
  span: number;
  /** Its height in px (its border box, without the gap). */
  height: number;
  /** Spans the whole row (an area heading, `1 / -1`): starts a band of its own. */
  full: boolean;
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
 */
export function widenedSpans(
  items: readonly Pick<PackItem, 'span' | 'full'>[],
  cols: number,
  widenLast = true,
): number[] {
  const spans = items.map((it) => (it.full ? cols : clamp(it.span, cols)));
  let start = 0;
  const band = (end: number, last: boolean) => {
    const idx: number[] = [];
    for (let i = start; i < end; i++) idx.push(i);
    if (idx.length === 0 || (last && !widenLast)) return;
    let free = cols - idx.reduce((sum, i) => sum + spans[i]!, 0);
    for (let k = idx.length - 1; free > 0; k = (k - 1 + idx.length) % idx.length) {
      const i = idx[k]!;
      if (spans[i]! < cols) {
        spans[i] = spans[i]! + 1;
        free -= 1;
      }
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

/** A hole under a wide card larger than this is worth filling with a later one-column card (px). */
export const FILL_MIN = 8;

export interface PackOptions {
  /**
   * False while the page still builds up: the last band keeps its cards as they are (no widening, no gap fill), so
   * cards that mount later never move or narrow a card already shown. Default true.
   */
  complete?: boolean;
  /** Gap fill: a later one-column card of the band may go into a hole under the next wide card. Default true. */
  fill?: boolean;
  /** Dead-space widening: a card takes the empty columns to its right (see `packGrid`). Default true. */
  deadSpace?: boolean;
}

/**
 * Places the items on `cols` columns; the result is in the items' order. Per band (the cards between two full items):
 * 1. Skyline in DOM order: each card where it stands highest (ties: leftmost), with the spans of `widenedSpans`.
 * 2. Gap fill: when the next card is wide and would leave a hole of more than `FILL_MIN` px over one of its columns,
 *    the first later one-column card of the band that fits into the lowest of those holes (its bottom not below the
 *    wide card's top) goes there first; then the same again. The order changes only where it closes a hole.
 * 3. Dead-space widening: then, in DOM order, a card takes each column directly to its right that no card of the band
 *    touches over the card's whole height. This depends on heights: the caller measures the card again at its new
 *    span (see `usePackedGrid`).
 */
export function packGrid(
  items: readonly PackItem[],
  cols: number,
  gap: number,
  opts: PackOptions = {},
): PackPlace[] {
  const { complete = true, fill = true, deadSpace = true } = opts;
  const n = Math.max(1, Math.floor(cols));
  const spans = widenedSpans(items, n, complete);
  const rows = items.map((it) => packedRows(it.height, gap));
  const places: PackPlace[] = new Array<PackPlace>(items.length);
  const heights = new Array<number>(n).fill(0);
  const best = (span: number) => {
    let col = 0;
    let row = Infinity;
    for (let c = 0; c + span <= n; c++) {
      const top = Math.max(...heights.slice(c, c + span));
      if (top < row) {
        row = top;
        col = c;
      }
    }
    return { col, row };
  };
  const put = (i: number, col: number, row: number, span: number) => {
    places[i] = { col, row, rows: rows[i]!, span };
    for (let c = col; c < col + span; c++) heights[c] = row + rows[i]!;
  };
  // A later one-column card into the lowest hole under the wide card at (col, row); true when one went there.
  const fillUnder = (pending: number[], col: number, row: number, span: number): boolean => {
    let low = -1;
    for (let c = col; c < col + span; c++)
      if (row - heights[c]! > FILL_MIN && (low < 0 || heights[c]! < heights[low]!)) low = c;
    if (low < 0) return false;
    for (let k = 1; k < pending.length; k++) {
      const j = pending[k]!;
      if (spans[j] === 1 && heights[low]! + rows[j]! <= row) {
        put(j, low, heights[low]!, 1);
        pending.splice(k, 1);
        return true;
      }
    }
    return false;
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
  const doBand = (from: number, to: number, last: boolean) => {
    const settled = !last || complete;
    const band: number[] = [];
    for (let i = from; i < to; i++) band.push(i);
    const pending = [...band];
    while (pending.length > 0) {
      const i = pending[0]!;
      const span = spans[i]!;
      const at = best(span);
      if (fill && settled && span > 1 && fillUnder(pending, at.col, at.row, span)) continue;
      put(i, at.col, at.row, span);
      pending.shift();
    }
    if (deadSpace && settled) widenDead(band);
  };
  let from = 0;
  items.forEach((it, i) => {
    if (!it.full) return;
    doBand(from, i, false);
    put(i, 0, Math.max(...heights), n);
    from = i + 1;
  });
  doBand(from, items.length, true);
  return places;
}

function clamp(span: number, cols: number): number {
  return Math.min(cols, Math.max(1, Math.floor(span) || 1));
}
