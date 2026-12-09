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

/** The declarations of `selector { … }` inside a rule's body. */
const decls = (body: string, selector: string) =>
  new RegExp(`(?:^|[\\s}])${selector.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`).exec(body)?.[1];

const rules = [...css.matchAll(STEP)].map((m) => {
  const body = block(m.index + m[0].length);
  return { x: Number(m[1]), selector: /^\s*([.\w\s-]+?)\s*\{/.exec(body)?.[1] ?? '', body };
});
/** Rows: one frame class (`.frame`, `.steps`, `.stepsDense`); columns rules: `.<frame kind> .<consumer>`. */
const rows = rules.filter((r) => /^\.[\w-]+$/.test(r.selector));
const columns = rules.filter((r) => /^\.[\w-]+ \.[\w-]+$/.test(r.selector));
const stepped = rows.filter((r) => /(^|\s)width:/.test(r.body));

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

/** What the columns rules of a frame kind give at a frame width: the last matching value of each wins. */
function at(kind: string, width: number) {
  const state: Record<string, string | undefined> = {};
  for (const r of columns.filter((c) => c.selector.startsWith(`${kind} `) && c.x <= width)) {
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
    for (const r of stepped) {
      const custom = [...r.body.matchAll(/(--[\w-]+):/g)].map((m) => m[1]);
      expect(
        custom.filter((c) => c !== '--text-2xl' && c !== '--text-3xl'),
        `${r.selector} ${r.x}rem`,
      ).toEqual([]);
    }
    // the fluid rows set their values for every wider window too: the same ones on every crossing above them
    for (const r of rows.filter((r) => !stepped.includes(r)))
      if (/--cols|--span-m|--span-l/.test(r.body))
        expect(prop(r.body, '--probe-step')).toBeDefined();
  });

  it('columns rules set only columns, spans and the probe step, on the grid, the size classes and the probe', () => {
    expect(columns.length).toBeGreaterThan(0);
    for (const r of columns) {
      const selectors = [...r.body.matchAll(/([.\w\s-]+?)\s*\{/g)].map((m) => (m[1] ?? '').trim());
      for (const s of selectors)
        expect(s, `${r.x}rem`).toMatch(/^\.(steps|stepsDense) \.(grid|m|l|widthProbe)$/);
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
          const s = at(kind, width);
          const where = `${kind} ${r.x}rem gap ${gap}rem`;
          expect(s.cols, where).toBe(`repeat(${n}, minmax(0, 1fr))`);
          expect(s.m, where).toBe('span 2');
          expect(s.l, where).toBe(n < 3 ? '1 / -1' : 'span 2');
          return s.step;
        });
        expect(new Set(steps).size, `${kind} gap ${gap}rem`).toBe(steps.length);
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
