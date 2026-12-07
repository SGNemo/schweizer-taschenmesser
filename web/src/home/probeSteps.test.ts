import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** The packer keys its cache on the width probe's container step (`.widthProbe`), so the probe must know every step. */
const css = readFileSync(new URL('./Home.module.css', import.meta.url), 'utf8');

const STEP = /@container page \(min-width: ([\d.]+rem)\)\s*\{/g;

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

describe('width probe steps', () => {
  const steps: { x: string; body: string }[] = [];
  for (const m of css.matchAll(STEP)) {
    steps.push({ x: m[1]!, body: block(m.index! + m[0].length) });
  }
  const probe = steps
    .filter((s) => /\.widthProbe\s*\{/.test(s.body))
    .map((s) => ({ x: s.x, offset: /outline-offset:\s*([^;]+);/.exec(s.body)?.[1]?.trim() }));

  it('every container step of the stylesheet has a probe step for the same width', () => {
    const used = new Set(steps.map((s) => s.x));
    const probed = new Set(probe.map((s) => s.x));
    expect(probed.size).toBeGreaterThan(0);
    expect([...used].filter((x) => !probed.has(x))).toEqual([]);
  });

  it('probe steps ascend in width and carry distinct outline offsets', () => {
    const widths = probe.map((s) => parseFloat(s.x));
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(new Set(widths).size).toBe(widths.length);
    // the base rule (below every step) is a step of its own
    const base = /^\.widthProbe\s*\{[^}]*outline-offset:\s*([^;]+);/m.exec(css)?.[1]?.trim();
    expect(base).toBe('0px');
    const offsets = [base, ...probe.map((s) => s.offset)];
    expect(offsets.every((o) => o !== undefined)).toBe(true);
    expect(new Set(offsets).size).toBe(offsets.length);
  });
});
