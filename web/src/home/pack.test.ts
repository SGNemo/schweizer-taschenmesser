import { describe, expect, it } from 'vitest';
import {
  BAND_CLOSE_MAX,
  packGrid,
  packedRows,
  widenedSpans,
  type PackItem,
  type PackPlace,
} from './pack';

const card = (height: number, span = 1): PackItem => ({ span, height, full: false });
/** An area heading. */
const head = (height = 44): PackItem => ({ span: 1, height, full: true, heading: true });
/** A full row that is no heading ("Mehr anzeigen", the setup line). */
const fullRow = (height = 44): PackItem => ({ span: 1, height, full: true });

function overlaps(a: PackPlace, b: PackPlace): boolean {
  return (
    a.col < b.col + b.span &&
    b.col < a.col + a.span &&
    a.row < b.row + b.rows &&
    b.row < a.row + a.rows
  );
}

function noOverlap(places: PackPlace[]) {
  for (let i = 0; i < places.length; i++)
    for (let j = i + 1; j < places.length; j++)
      expect(overlaps(places[i]!, places[j]!), `${i} / ${j}`).toBe(false);
}

describe('packGrid', () => {
  it('takes ceil(height + gap) rows', () => {
    expect(packedRows(100, 16)).toBe(116);
    expect(packedRows(100.4, 16)).toBe(117);
    expect(packedRows(0, 16)).toBe(16);
  });

  it('puts every card into the column where it stands highest, ties leftmost', () => {
    const places = packGrid([card(300), card(100), card(100), card(100)], 2, 10);
    expect(places.map((p) => [p.col, p.row])).toEqual([
      [0, 0],
      [1, 0],
      [1, 110],
      [1, 220],
    ]);
    noOverlap(places);
  });

  it('a wide card takes the start column with the lowest top', () => {
    const places = packGrid([card(300), card(100), card(100), card(50, 2)], 3, 10);
    // columns 1 and 2 end at 110: the wide card goes there, not under the tall one; nothing stands under it, so it
    // keeps its own height (the page's last band is never pulled to its end, 310)
    expect(places[3]).toEqual({ col: 1, row: 110, rows: 60, span: 2 });
    const items = [card(300), card(100), card(100), card(50, 2)];
    expect(packGrid(items, 3, 10, { stretch: false })[3]).toEqual({
      col: 1,
      row: 110,
      rows: 60,
      span: 2,
    });
    noOverlap(places);
  });

  it('is stable: a card is placed by the cards before it only', () => {
    const items = [card(120), card(80, 2), card(200), card(60), card(90), card(40)];
    const all = packGrid(items, 3, 8);
    const plain = { search: false, deadSpace: false, stretch: false };
    const all2 = packGrid(items, 3, 8, plain);
    for (let n = 1; n < items.length; n++)
      expect(packGrid(items.slice(0, n), 3, 8, { ...plain, complete: false })).toEqual(
        all2.slice(0, n),
      );
    // the order search only moves cards (the first one goes down to close the hole under the wide one) and never overlaps
    noOverlap(all);
    expect(all.map((p) => p.span)).toEqual(all2.map((p) => p.span));
  });

  it('a full item stands below everything before it, and nothing after it climbs above it', () => {
    const items = [card(300), card(100), head(), card(50), card(50), card(50), head(), card(10)];
    const places = packGrid(items, 3, 10);
    noOverlap(places);
    const [, , h1, , , , h2] = places as PackPlace[];
    expect(h1).toEqual({ col: 0, row: 310, rows: 54, span: 3 });
    for (const p of places.slice(3, 6)) expect(p.row).toBeGreaterThanOrEqual(h1!.row + h1!.rows);
    expect(h2!.row).toBe(h1!.row + h1!.rows + 60);
    expect(places[7]!.row).toBe(h2!.row + h2!.rows);
  });

  it('widens a band that does not fill its row, from the last card backwards', () => {
    // "Heute" (2) + "Geld" (1) on 4 columns: "Geld" takes 2
    expect(widenedSpans([card(1, 2), card(1)], 4)).toEqual([2, 2]);
    // one free column each for the last two, then nothing
    expect(widenedSpans([card(1), card(1)], 4)).toEqual([2, 2]);
    expect(widenedSpans([card(1), card(1), card(1)], 4)).toEqual([1, 1, 2]);
    // cyclic: a single card fills the row
    expect(widenedSpans([card(1)], 4)).toEqual([4]);
    // per band: the heading closes a band, the next one is counted on its own
    expect(widenedSpans([card(1, 2), card(1), head(), card(1), card(1), card(1)], 4)).toEqual([
      2, 2, 4, 1, 1, 2,
    ]);
  });

  it('never widens a band with more spans than columns, nor the last one when told so', () => {
    expect(widenedSpans([card(1), card(1), card(1)], 2)).toEqual([1, 1, 1]);
    expect(widenedSpans([card(1, 2), card(1), card(1)], 3)).toEqual([2, 1, 1]);
    expect(widenedSpans([card(1), head(), card(1)], 3, false)).toEqual([3, 3, 1]);
  });

  it('widened cards are packed with their new span', () => {
    const places = packGrid([card(200, 2), card(100), head(), card(80)], 4, 16);
    // the widened card keeps its own 116 rows beside its 216-row neighbour: nothing stands under it in the band, and
    // the 100 px gap to the band's end is more than `BAND_CLOSE_MAX`
    expect(places[1]).toEqual({ col: 2, row: 0, rows: 116, span: 2 });
    expect(places[3]).toEqual({ col: 0, row: 216 + 60, rows: 96, span: 4 });
  });

  it('clamps spans to the columns; one column is a plain stack', () => {
    const items = [card(100, 2), head(20), card(50), card(70, 3)];
    const places = packGrid(items, 1, 10);
    expect(places).toEqual([
      { col: 0, row: 0, rows: 110, span: 1 },
      { col: 0, row: 110, rows: 30, span: 1 },
      { col: 0, row: 140, rows: 60, span: 1 },
      { col: 0, row: 200, rows: 80, span: 1 },
    ]);
  });

  it('leaves no hole under a card whose lower neighbour is one column wide', () => {
    const heights = [310, 120, 90, 240, 60, 180, 75, 130, 200, 95, 150, 40];
    const places = packGrid(
      heights.map((h) => card(h)),
      4,
      16,
    );
    noOverlap(places);
    for (const [i, p] of places.entries()) {
      const below = places.slice(i + 1).find((q) => q.col === p.col);
      if (below) expect(below.row).toBe(p.row + p.rows);
    }
  });

  it('order search: a later one-column card goes before the wide card and closes the hole', () => {
    const items = [
      card(300),
      card(100),
      card(200),
      card(50, 2),
      card(150),
      card(60),
      head(),
      card(40),
    ];
    const places = packGrid(items, 3, 10);
    noOverlap(places);
    // DOM order would leave 100 px open over column 1 (the wide card on 210); the 60 px card moves before it and
    // fills the hole under the 100 px card, the wide card then stands on 280
    expect(places[5]).toEqual({ col: 2, row: 210, rows: 70, span: 1 });
    expect(places[3]).toEqual({ col: 1, row: 280, rows: 60, span: 2 });
    // never across a heading
    expect(places[6]!.row).toBe(340);
    expect(places[7]!.row).toBeGreaterThan(places[6]!.row);
    // without the search: plain DOM order, the hole stays (and the heading stands lower)
    const plain = packGrid(items, 3, 10, { search: false });
    expect(plain[3]).toMatchObject({ col: 1, row: 210, span: 2 });
    expect(plain[6]!.row).toBeGreaterThan(places[6]!.row);
  });

  it('order search: keeps DOM order when no other order closes a hole', () => {
    const places = packGrid([card(100), card(100), card(100), card(100)], 2, 10);
    expect(places.map((p) => [p.col, p.row])).toEqual([
      [0, 0],
      [1, 0],
      [0, 110],
      [1, 110],
    ]);
  });

  it('stretch: a card reaches down to the card under it; a large band end stays ragged (QA round 7 Ü2)', () => {
    const items = [
      card(500),
      card(100),
      card(100),
      card(50, 2),
      card(70),
      head(),
      card(40),
      card(90),
    ];
    const places = packGrid(items, 3, 10);
    noOverlap(places);
    const bandEnds = (idx: number[], list: PackPlace[]) =>
      [0, 1, 2].map((c) =>
        Math.max(
          ...idx
            .map((i) => list[i]!)
            .filter((p) => p.col <= c && c < p.col + p.span)
            .map((p) => p.row + p.rows),
        ),
      );
    // the band ends stay ragged where the gap is more than `BAND_CLOSE_MAX` (above the heading) or in the last band
    expect(new Set(bandEnds([0, 1, 2, 3, 4], places)).size).toBeGreaterThan(1);
    expect(new Set(bandEnds([6, 7], places)).size).toBeGreaterThan(1);
    // a card with a card under it reaches down to it; one with nothing under it keeps its own rows
    for (const band of [
      [0, 1, 2, 3, 4],
      [6, 7],
    ])
      for (const i of band) {
        const p = places[i]!;
        const under = band
          .map((j) => places[j]!)
          .filter(
            (q) =>
              q !== p &&
              q.row >= p.row + p.rows &&
              q.col < p.col + p.span &&
              p.col < q.col + q.span,
          )
          .map((q) => q.row);
        if (under.length > 0) expect(p.row + p.rows).toBe(Math.min(...under));
        else expect(p.rows).toBe(packedRows(items[i]!.height, 10));
      }
    // the heading of the next band stands below everything before it
    expect(places[5]!.row).toBe(Math.max(...bandEnds([0, 1, 2, 3, 4], places)));
  });

  it('stretch: above a heading a card at most BAND_CLOSE_MAX px (gap included) above the band end closes', () => {
    expect(BAND_CLOSE_MAX).toBe(72);
    // gap 10: the 200 px card takes 210 rows and its bottom edge is at 200. A 138 px card ends at 138: 72 px to the
    // band's end (210, the heading's top) with the gap; a 137 px card is 73 px away
    const closes = packGrid([card(200), card(138), head()], 2, 10);
    expect(closes[1]).toEqual({ col: 1, row: 0, rows: 210, span: 1 });
    expect(closes[2]!.row).toBe(210);
    const stays = packGrid([card(200), card(137), head()], 2, 10);
    expect(stays[1]).toEqual({ col: 1, row: 0, rows: 147, span: 1 });
    expect(stays[2]!.row).toBe(210);
    // its own height is still measured without the stretch: the card's natural rows are unchanged
    expect(packedRows(138, 10)).toBe(148);
  });

  it('stretch: a band above a full row that is no heading ("Mehr anzeigen") stays ragged', () => {
    const places = packGrid([card(200), card(138), fullRow()], 2, 10);
    expect(places[1]).toEqual({ col: 1, row: 0, rows: 148, span: 1 });
    expect(places[2]!.row).toBe(210);
  });

  it("stretch: the page's last band never closes its end ('Kurz' has no headings)", () => {
    expect(packGrid([card(200), card(128)], 2, 10)[1]).toEqual({
      col: 1,
      row: 0,
      rows: 138,
      span: 1,
    });
    // the last band after a heading neither
    const places = packGrid([card(50), head(), card(200), card(180)], 2, 10);
    expect(places[3]).toMatchObject({ col: 1, rows: 190 });
  });

  it('stretch: a wide card with nothing under it closes a small band end over all its columns', () => {
    // 3 columns: a 200 px card and a 2-column card of 150 px (gap 50); the wide one grows to the band's end
    const places = packGrid([card(200), card(150, 2), head()], 3, 10);
    expect(places[1]).toEqual({ col: 1, row: 0, rows: 210, span: 2 });
    expect(places[2]!.row).toBe(210);
    noOverlap(places);
    // 100 px open: it keeps its own rows
    expect(packGrid([card(200), card(100, 2), head()], 3, 10)[1]).toEqual({
      col: 1,
      row: 0,
      rows: 110,
      span: 2,
    });
  });

  it('adding or removing a card still packs without holes', () => {
    const base = [card(120), card(80), card(200), card(60), card(90), card(150, 2), card(40)];
    const check = (items: PackItem[]) => {
      const places = packGrid(items, 3, 8);
      noOverlap(places);
      // a card reaches down to the next card under it: no gap in any column; with none (the band's end) it keeps its
      // own rows
      for (const [i, p] of places.entries()) {
        const under = places
          .filter(
            (q, j) =>
              j !== i &&
              q.row >= p.row + p.rows &&
              q.col < p.col + p.span &&
              p.col < q.col + q.span,
          )
          .map((q) => q.row);
        if (under.length > 0) expect(p.row + p.rows).toBe(Math.min(...under));
        else expect(p.rows).toBe(packedRows(items[i]!.height, 8));
      }
    };
    check(base);
    check([...base, card(110)]);
    check([...base, card(30, 3)]);
    for (let k = 0; k < base.length; k++) check(base.filter((_, i) => i !== k));
  });

  it('dead-space widening: a card takes the empty column to its right', () => {
    // "Geld" on 4 columns: Kontostand, Fällige Rechnungen (2), Abos (2), Budgets (2)
    const items = [card(150), card(400, 2), card(300, 2), card(100, 2), head()];
    // (the order search is off here: with it the band is reordered and no column stays empty at all)
    const plain = { search: false };
    const places = packGrid(items, 4, 10, plain);
    noOverlap(places);
    // column 4 is empty beside the invoices over their whole height: they take it
    expect(places[1]).toEqual({ col: 1, row: 0, rows: 410, span: 3 });
    // the others have a neighbour on their right (or stand at the edge)
    expect(places.map((p) => p.span)).toEqual([1, 3, 2, 2, 4]);
    expect(packGrid(items, 4, 10, { ...plain, deadSpace: false })[1]!.span).toBe(2);
  });

  it('dead-space widening needs the whole height free and stays in its band', () => {
    // beside the tall middle card the right column is only partly taken: it stays one column wide, and so do the
    // short cards (the tall card is their right neighbour)
    const items = [card(100), card(400), card(100), card(100), card(100)];
    const places = packGrid(items, 3, 10);
    noOverlap(places);
    expect(places.map((p) => p.span)).toEqual([1, 1, 1, 1, 1]);
    // headings are never widened into, and a heading's band is closed before it
    const banded = packGrid([card(100), card(300), head(), card(50), card(50)], 3, 10);
    noOverlap(banded);
    expect(banded[2]).toMatchObject({ col: 0, span: 3 });
  });

  it('while the page builds up, the last band is left alone', () => {
    const items = [card(150), card(400, 2), card(300, 2), card(100, 2)];
    const places = packGrid(items, 4, 10, { complete: false });
    expect(places.map((p) => p.span)).toEqual([1, 2, 2, 2]);
  });
});

/** A card that shows only its empty state (`data-compact`). */
const compact = (height = 60, span = 1): PackItem => ({ span, height, full: false, compact: true });

describe('packGrid: compact (empty) cards', () => {
  it('stand in a closing row under the band; the other cards widen as if they were not there', () => {
    // Haushalt on 4 columns: Einkauf and Packlisten with content, Heute dran and Fitness empty
    const items = [head(), card(300), compact(), card(200), compact(), head()];
    const places = packGrid(items, 4, 10);
    noOverlap(places);
    expect(places[1]).toMatchObject({ col: 0, row: 54, span: 2 });
    expect(places[3]).toMatchObject({ col: 2, row: 54, span: 2 });
    // the shorter card keeps its height (ragged end, 100 px over `BAND_CLOSE_MAX`)
    expect(places[3]!.rows).toBe(210);
    // the closing row starts at the band's lowest point, left to right in DOM order, sharing the width
    expect(places[2]).toEqual({ col: 0, row: 364, rows: 70, span: 2 });
    expect(places[4]).toEqual({ col: 2, row: 364, rows: 70, span: 2 });
    // the next heading stands under the closing row
    expect(places[5]).toMatchObject({ col: 0, row: 434, span: 4 });
  });

  it('wraps at the column count, each row filling the width', () => {
    const items = [card(200), compact(60), compact(80), compact(), compact(), compact(50, 2)];
    const places = packGrid(items, 4, 10);
    noOverlap(places);
    expect(places[0]).toMatchObject({ col: 0, row: 0, span: 4 });
    expect(places.slice(1, 5).map((p) => [p.col, p.row, p.span])).toEqual([
      [0, 210, 1],
      [1, 210, 1],
      [2, 210, 1],
      [3, 210, 1],
    ]);
    // a row's cards are as high as its tallest (90 rows); the size class does not count, span 1 each
    expect(places[1]!.rows).toBe(90);
    expect(places[5]).toEqual({ col: 0, row: 300, rows: 60, span: 4 });
    expect(widenedSpans(items, 4)).toEqual([4, 1, 1, 1, 1, 4]);
  });

  it("shares a row's free columns from its last card backwards", () => {
    expect(widenedSpans([compact(), compact(), compact()], 4)).toEqual([1, 1, 2]);
    expect(widenedSpans([card(1, 1), compact(), card(1, 1)], 4)).toEqual([2, 4, 2]);
  });

  it('a band of compact cards only is just its rows', () => {
    const items = [card(100, 4), head(), compact(), compact(), compact(), head(), card(100)];
    const places = packGrid(items, 4, 10);
    noOverlap(places);
    expect(places.slice(2, 5).map((p) => [p.col, p.row, p.span, p.rows])).toEqual([
      [0, 164, 1, 70],
      [1, 164, 1, 70],
      [2, 164, 2, 70],
    ]);
    expect(places[5]).toMatchObject({ row: 234 });
  });

  it('keeps its own height without the stretch', () => {
    const places = packGrid([compact(60), compact(80)], 2, 10, { stretch: false });
    expect(places.map((p) => p.rows)).toEqual([70, 90]);
  });

  it('is not moved out of a band that still builds up', () => {
    const items = [card(300), compact(60, 2), card(100)];
    const places = packGrid(items, 4, 10, { complete: false });
    expect(places.map((p) => [p.col, p.row, p.span])).toEqual([
      [0, 0, 1],
      [1, 0, 2],
      [3, 0, 1],
    ]);
  });
});
