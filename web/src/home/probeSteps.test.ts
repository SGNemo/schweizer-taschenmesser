import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * The overview's layout steps (`Home.module.css`): one table of `@container page` rows on the frame sets its width, the
 * grid's columns, the size classes' spans and the width probe's step. The packer keys its cache on that step
 * (`masonry.ts`), so every row that can change columns or spans must name a step of its own.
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

describe('layout steps of the overview', () => {
  const rows = [...css.matchAll(STEP)].map((m) => {
    const body = block(m.index + m[0].length);
    return {
      x: Number(m[1]),
      selector: /^\s*(\.[\w-]+)\s*\{/.exec(body)?.[1],
      body,
      step: prop(body, '--probe-step'),
    };
  });

  it('every row that sets columns or spans sets a probe step, and nothing else is keyed on the page width', () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) {
      if (/--cols|--span-m|--span-l/.test(r.body)) expect(r.step, `${r.x}rem`).toBeDefined();
      // the grid and the size classes take the table's values, they have no container step of their own
      expect(r.body, `${r.x}rem`).not.toMatch(/\.(grid|m|l|dense|widthProbe)\s*\{/);
    }
    expect(rows.some((r) => /--cols/.test(r.body))).toBe(true);
  });

  it('probe steps are distinct (also from the base step) and the probe reads the frame', () => {
    const base = prop(/^\.frame\s*\{([^}]*)\}/m.exec(css)?.[1] ?? '', '--probe-step');
    expect(base).toBe('0px');
    const steps = [base, ...rows.map((r) => r.step)];
    expect(new Set(steps).size).toBe(steps.length);
    expect(/^\.widthProbe\s*\{[^}]*outline-offset:\s*var\(--probe-step/m.test(css)).toBe(true);
  });

  it('rows of one frame kind ascend, and a row with a width sets every value', () => {
    const bySelector = new Map<string, number[]>();
    for (const r of rows) {
      const xs = bySelector.get(r.selector!) ?? [];
      xs.push(r.x);
      bySelector.set(r.selector!, xs);
      if (/(^|\s)width:/.test(r.body))
        for (const name of ['--cols', '--span-m', '--span-l', '--probe-step'])
          expect(prop(r.body, name), `${r.x}rem ${name}`).toBeDefined();
    }
    for (const xs of bySelector.values()) expect(xs).toEqual([...xs].sort((a, b) => a - b));
  });

  it('the figure sizes are fixed in the first stepped row of each frame kind and nowhere else', () => {
    const FIGURES = { '--text-2xl': '1.875rem', '--text-3xl': '2.75rem' };
    const first = new Map<string, number>();
    for (const r of rows)
      if (/(^|\s)width:/.test(r.body) && !first.has(r.selector!)) first.set(r.selector!, r.x);
    expect([...first.keys()].sort()).toEqual(['.steps', '.stepsDense']);
    for (const r of rows) {
      const sizes = {
        '--text-2xl': prop(r.body, '--text-2xl'),
        '--text-3xl': prop(r.body, '--text-3xl'),
      };
      if (first.get(r.selector!) === r.x) expect(sizes, `${r.x}rem`).toEqual(FIGURES);
      else
        expect(sizes, `${r.selector} ${r.x}rem`).toEqual({
          '--text-2xl': undefined,
          '--text-3xl': undefined,
        });
    }
  });
});
