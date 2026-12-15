import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The overview's layout steps (`Home.module.css`), two levels of `@container page` rules: the rows, read against the
 * outer page container, set the frame's width only; the columns rules, read against the frame's own width, set the
 * grid's columns, the size classes' spans and the width probe's step as plain properties on them. The packer keys its
 * cache on the probe's step (`masonry.ts`), so every row that can change columns or spans must name a step of its own.
 */
const css = readFileSync(new URL('./Home.module.css', import.meta.url), 'utf8');

const STEP = /@container page \(min-width: ([\d.]+)rem\)\s*\{/g;

/** The `{ … }` body starting at the opening brace just before `from` ends (nested braces counted). */
function block(from: number): string {
  let depth = 1;
  let i = from;
  while (depth > 0 && i < css.length) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') depth--;
    i++;
  }
  return css.slice(from, i);
}

const prop = (body: string, name: string) =>
  new RegExp(`(?:^|[\\s;{])${name}:\\s*([^;]+);`).exec(body)?.[1]?.trim();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The declarations of `selector { … }` inside a rule's body. */
const decls = (body: string, selector: string) =>
  new RegExp(`(?:^|[\\s}])${escapeRe(selector)}\\s*\\{([^}]*)\\}`).exec(body)?.[1];

const rules = [...css.matchAll(STEP)].map((m) => {
  const body = block(m.index + m[0].length);
  return { x: Number(m[1]), selector: /^\s*([.\w\s-]+?)\s*\{/.exec(body)?.[1] ?? '', body };
});
/** Rows: one frame class (`.frame`, `.steps`, `.stepsCockpit`, `.stepsDense`); columns rules: `.<frame kind> .<consumer>`. */
const rows = rules.filter((r) => /^\.[\w-]+$/.test(r.selector));
/** „Kurz“ in zones (P5 B): the cards of the main zone, one column less than the row (`.calm .zoned`). */
const zoned = rules.filter((r) => r.selector === '.calm .zoned');
const columns = rules.filter((r) => /^\.[\w-]+ \.[\w-]+$/.test(r.selector) && !zoned.includes(r));
const stepped = rows.filter((r) => /(^|\s)width: calc\(/.test(r.body));
/** Above the last row: the frame as wide as the page again (fluid). */
const filling = rows.filter((r) => /(^|\s)width: 100%;/.test(r.body));
/** The classes of a frame (`.stepsCockpit` composes `.steps`). */
const CLASSES: Record<string, string[]> = {
  '.steps': ['.steps'],
  '.stepsCockpit': ['.steps', '.stepsCockpit'],
  '.stepsDense': ['.stepsDense'],
};

/** The frame's width of a stepped row at a gap, from `calc(n * w + k * var(--step-gap))` (rem). */
function frameWidth(body: string, gap: number): { n: number; width: number } {
  const m = /width: calc\((\d+) \* ([\d.]+)rem(?: \+ (?:(\d+) \* )?var\(--step-gap\))?\)/.exec(
    body,
  );
  expect(m, body).not.toBeNull();
  const n = Number(m![1]);
  const gaps = m![3] ? Number(m![3]) : n - 1;
  return { n, width: n * Number(m![2]) + gaps * gap };
}

/** What the columns rules of a frame's classes give at a frame width: the last matching value of each wins. */
function at(classes: string[], width: number) {
  const state: Record<string, string | undefined> = {};
  for (const r of columns.filter((c) => c.x <= width)) {
    const kind = r.selector.split(' ')[0] ?? '';
    if (!classes.includes(kind)) continue;
    const grid = decls(r.body, `${kind} .grid`);
    const m = decls(r.body, `${kind} .m`);
    const l = decls(r.body, `${kind} .l`);
    const probe = decls(r.body, `${kind} .widthProbe`);
    if (grid) state.cols = prop(grid, 'grid-template-columns');
    if (m) state.m = prop(m, 'grid-column');
    if (l) state.l = prop(l, 'grid-column');
    if (probe) state.step = prop(probe, 'outline-offset');
  }
  return state;
}

/** The gaps a frame kind is laid out with (`ui/tokens.css`: default, compact density, cockpit; dense). */
const GAPS: Record<string, number[]> = { '.steps': [1.5, 1, 0.75], '.stepsDense': [0.5] };

describe('layout steps of the overview', () => {
  it('a stepped row sets the frame width and nothing inherited (no row crossing changes a custom property)', () => {
    expect(stepped.length).toBeGreaterThan(0);
    for (const r of [...stepped, ...filling]) {
      const custom = [...r.body.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);
      expect(
        custom.filter((c) => c !== '--text-2xl' && c !== '--text-3xl'),
        `${r.selector} ${r.x}rem`,
      ).toEqual([]);
    }
    // the fluid rows set their values for every wider window too: the same ones on every crossing above them
    for (const r of rows.filter((r) => !stepped.includes(r) && !filling.includes(r)))
      if (/--cols|--span-m|--span-l/.test(r.body))
        expect(prop(r.body, '--probe-step')).toBeDefined();
  });

  it('columns rules set only columns, spans and the probe step, on the grid, the size classes and the probe', () => {
    expect(columns.length).toBeGreaterThan(0);
    for (const r of columns) {
      const selectors = [...r.body.matchAll(/([.\w\s-]+?)\s*\{/g)].map((m) => (m[1] ?? '').trim());
      for (const s of selectors)
        expect(s, `${r.x}rem`).toMatch(
          /^\.(steps|stepsCockpit|stepsDense) \.(grid|m|l|widthProbe)$/,
        );
      expect(r.body, `${r.x}rem`).not.toMatch(/--[\w-]+:/);
      expect(decls(r.body, `${r.selector.split(' ')[0]} .widthProbe`), `${r.x}rem`).toBeDefined();
    }
  });

  it('every stepped row gets its columns, the spans and a step of its own at every gap', () => {
    for (const [kind, gaps] of Object.entries(GAPS)) {
      const kindRows = stepped.filter((r) => r.selector === kind);
      expect(kindRows.length, kind).toBeGreaterThan(0);
      for (const gap of gaps) {
        const steps = kindRows.map((r) => {
          const { n, width } = frameWidth(r.body, gap);
          const s = at(CLASSES[kind] ?? [], width);
          const where = `${kind} ${r.x}rem gap ${gap}rem`;
          // the frame fits the page container from the row's threshold on
          expect(width, where).toBeLessThanOrEqual(r.x);
          expect(s.cols, where).toBe(`repeat(${n}, minmax(0, 1fr))`);
          expect(s.m, where).toBe('span 2');
          expect(s.l, where).toBe(n < 3 ? '1 / -1' : 'span 2');
          return s.step;
        });
        expect(new Set(steps).size, `${kind} gap ${gap}rem`).toBe(steps.length);
      }
    }
  });

  it('the usual windows lie at least 0.5 rem above their row (room for a scrollbar gutter or rounding)', () => {
    // the page container at a 1280 / 1366 / 1440 / 1536 / 1920 px window (head of the table in `Home.module.css`)
    for (const outer of [60.4, 65.6, 70.1, 75.9, 99.1]) {
      const row = Math.max(
        ...stepped.filter((r) => r.selector === '.steps' && r.x <= outer).map((r) => r.x),
      );
      expect(outer - row, `${outer}rem`).toBeGreaterThanOrEqual(0.5);
    }
  });

  it('above its last row the cockpit fills the page again, with the columns it had before the table and steps of its own', () => {
    // the cockpit's gaps and the columns it had before the stepped rows (fluid, read against the page): four; dense
    // five, six from 120 rem; `m` and `l` two columns each. `tight`: the last row's frame leaves at most one gap.
    const WIDE: Record<string, { gap: number; cols: (width: number) => number; tight?: boolean }> =
      {
        '.stepsCockpit': { gap: 0.75, cols: () => 4 },
        '.stepsDense': { gap: 0.5, cols: (w) => (w < 120 ? 5 : 6), tight: true },
      };
    // the page container of a 1920 and a 2560 px fullscreen cockpit
    const FULLSCREEN = [118.5, 158.5];
    for (const [frame, { gap, cols, tight }] of Object.entries(WIDE)) {
      const classes = CLASSES[frame] ?? [];
      const own = rows.filter((r) => classes.includes(r.selector));
      const fill = own.filter((r) => filling.includes(r));
      expect(
        fill.map((r) => r.selector),
        frame,
      ).toEqual([frame]);
      const from = fill[0]!.x;
      const ownStepped = own.filter((r) => stepped.includes(r));
      // above the last stepped row, the last row of the frame, and a scrollbar below a fullscreen window
      expect(from, frame).toBeGreaterThan(Math.max(...ownStepped.map((r) => r.x)));
      expect(
        own.filter((r) => r.x > from),
        frame,
      ).toEqual([]);
      expect(from, frame).toBeLessThanOrEqual(Math.min(...FULLSCREEN) - 1.5);
      const steppedSteps = new Set(
        ownStepped.map((r) => {
          const { width } = frameWidth(r.body, gap);
          expect(width, `${frame} ${r.x}rem`).toBeLessThan(from);
          return at(classes, width).step;
        }),
      );
      if (tight) {
        const last = ownStepped.reduce((a, b) => (b.x > a.x ? b : a));
        expect(from - frameWidth(last.body, gap).width, frame).toBeLessThanOrEqual(gap);
      }
      const fluidSteps = new Map<number, string | undefined>();
      for (const width of [from, from + 0.5, 119.9, 120, ...FULLSCREEN, 200]) {
        const s = at(classes, width);
        const n = cols(width);
        const where = `${frame} ${width}rem`;
        expect(s.cols, where).toBe(`repeat(${n}, minmax(0, 1fr))`);
        expect(s.m, where).toBe('span 2');
        expect(s.l, where).toBe('span 2');
        expect(steppedSteps.has(s.step), where).toBe(false);
        if (fluidSteps.has(n)) expect(s.step, where).toBe(fluidSteps.get(n));
        fluidSteps.set(n, s.step);
      }
      expect(new Set(fluidSteps.values()).size, frame).toBe(fluidSteps.size);
    }
    // the overview's own frame stays stepped
    expect(filling.map((r) => r.selector)).not.toContain('.steps');
  });

  it('the column count never drops as the window widens, for every frame at every gap', () => {
    /** Columns at an outer width: the rows give the frame's width (and the fluid rows `--cols`), the columns rules
     *  read against that width override `--cols`. */
    const colsAt = (frame: string, gap: number, outer: number) => {
      const classes = ['.frame', ...(CLASSES[frame] ?? [])];
      let width = outer;
      let custom = 1;
      for (const r of rows.filter((r) => classes.includes(r.selector) && r.x <= outer)) {
        if (stepped.includes(r)) width = frameWidth(r.body, gap).width;
        else if (filling.includes(r)) width = outer;
        const c = prop(r.body, '--cols');
        if (c) custom = Number(c);
      }
      const grid = at(CLASSES[frame] ?? [], width).cols;
      return grid ? Number(/repeat\((\d+)/.exec(grid)?.[1]) : custom;
    };
    const FRAMES: [string, number[]][] = [
      ['.steps', GAPS['.steps'] ?? []],
      ['.stepsCockpit', [0.75]],
      ['.stepsDense', GAPS['.stepsDense'] ?? []],
    ];
    for (const [frame, gaps] of FRAMES)
      for (const gap of gaps) {
        let before = 1;
        for (let outer = 20; outer <= 200; outer += 0.05) {
          const n = colsAt(frame, gap, outer);
          expect(n, `${frame} gap ${gap}rem at ${outer.toFixed(2)}rem`).toBeGreaterThanOrEqual(
            before,
          );
          before = n;
        }
      }
  });

  it('probe steps are distinct (also from the base step and the fluid rows) and the probe reads the frame below', () => {
    const base = prop(/^\.frame\s*\{([^}]*)\}/m.exec(css)?.[1] ?? '', '--probe-step');
    expect(base).toBe('0px');
    const fluid = rows.map((r) => prop(r.body, '--probe-step')).filter(Boolean);
    const own = columns
      .map((r) => decls(r.body, `${r.selector.split(' ')[0]} .widthProbe`))
      .map((d) => prop(d ?? '', 'outline-offset'));
    const steps = [base, ...fluid, ...own];
    expect(new Set(steps).size).toBe(steps.length);
    expect(/^\.widthProbe\s*\{[^}]*outline-offset:\s*var\(--probe-step/m.test(css)).toBe(true);
  });

  it('rules of one frame kind ascend on each level', () => {
    for (const level of [rows, columns]) {
      const byKind = new Map<string, number[]>();
      for (const r of level) {
        const kind = r.selector.split(' ')[0] ?? '';
        byKind.set(kind, [...(byKind.get(kind) ?? []), r.x]);
      }
      for (const xs of byKind.values()) expect(xs).toEqual([...xs].sort((a, b) => a - b));
    }
  });

  it('the figure sizes are fixed in the first stepped row of each frame kind and nowhere else', () => {
    const FIGURES = { '--text-2xl': '1.875rem', '--text-3xl': '2.75rem' };
    const first = new Map<string, number>();
    for (const r of stepped) if (!first.has(r.selector)) first.set(r.selector, r.x);
    expect([...first.keys()].sort()).toEqual(['.steps', '.stepsDense']);
    for (const r of rules) {
      const sizes = {
        '--text-2xl': prop(r.body, '--text-2xl'),
        '--text-3xl': prop(r.body, '--text-3xl'),
      };
      if (first.get(r.selector) === r.x) expect(sizes, `${r.x}rem`).toEqual(FIGURES);
      else
        expect(sizes, `${r.selector} ${r.x}rem`).toEqual({
          '--text-2xl': undefined,
          '--text-3xl': undefined,
        });
    }
  });
});

describe('„Kurz“ in zones (P5 B)', () => {
  /** The columns of the main zone's grid at a frame width: the standard grid's, overridden by `.calm .zoned`. */
  const zonedCols = (width: number) => {
    let cols = at(['.steps', '.calm'], width).cols;
    for (const r of zoned.filter((z) => z.x <= width)) {
      const d = decls(r.body, '.calm .zoned');
      if (d) cols = prop(d, 'grid-template-columns');
    }
    return Number(/repeat\((\d+)/.exec(cols ?? '')?.[1] ?? 1);
  };
  /** The thresholds (frame width) at which the standard grid's column count changes. */
  const colSteps = columns
    .filter((r) => r.selector.startsWith('.steps ') && decls(r.body, '.steps .grid'))
    .map((r) => r.x);

  it('the main zone has one column less than the row from the 3-column rows on, the rows below keep theirs', () => {
    expect(zoned.length).toBeGreaterThan(0);
    for (const gap of GAPS['.steps'] ?? []) {
      for (const r of stepped.filter((x) => x.selector === '.steps')) {
        const { n, width } = frameWidth(r.body, gap);
        expect(zonedCols(width), `${r.x}rem gap ${gap}rem`).toBe(n >= 3 ? n - 1 : n);
      }
    }
  });

  it('its columns, the zones and the aside switch at the thresholds of the standard columns rules', () => {
    // the zoned grid: from the 3-column rule on (the first `.steps .grid` rule is the 2-column one at 44 rem)
    expect(zoned.map((r) => r.x)).toEqual(colSteps.slice(1));
    // the zone wrapper's grid (two zones, aside one card wide) at the same thresholds
    const split = rules.filter((r) => decls(r.body, '.calmZone.split'));
    expect(split.map((r) => r.x)).toEqual(colSteps.slice(1));
    // a box (a grid) only from the first of them on, whatever the strip does: never a change of `display` on load
    expect(
      rules.filter((r) => /display:/.test(decls(r.body, '.calmZone') ?? '')).map((r) => r.x),
    ).toEqual([colSteps[1]]);
    expect(/\.calmZone\s*\{\s*display:\s*contents;\s*\}/.test(css)).toBe(true);
    for (const r of split) {
      const cols = prop(decls(r.body, '.calmZone.split') ?? '', 'grid-template-columns');
      const n = r.x >= 91 ? 4 : 3;
      expect(cols, `${r.x}rem`).toBe(
        `minmax(0, 1fr) calc((100% - ${n - 1} * var(--grid-gap)) / ${n})`,
      );
    }
  });

  it('the calm frame takes the standard rows (no reading column of its own)', () => {
    expect(/\.calm\s*\{\s*composes:\s*steps;\s*\}/.test(css)).toBe(true);
    expect(css).not.toMatch(/page-reading/);
  });
});
