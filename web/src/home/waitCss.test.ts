import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * A waiting card (`data-wait`, `data-loading`) lays its content out under still lines but never paints it: the rule
 * must reach every descendant and win over a descendant's own `visibility: visible` (the chart labels,
 * `ui/charts/charts.module.css`), else they show through the lines.
 */
const css = readFileSync(join(__dirname, 'Home.module.css'), 'utf8');

describe('waiting card body', () => {
  it('hides the body and every descendant with a weight no widget rule beats', () => {
    const rule = /([^{}]+)\{\s*visibility:\s*hidden\s*!important;?\s*\}/.exec(css);
    expect(rule).not.toBeNull();
    const selectors = rule![1]!
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ')
      .trim();
    const waiting = '.grid > .widget:is([data-wait], [data-loading])';
    expect(selectors).toBe(`${waiting} .body, ${waiting} .body *`);
  });

  it('only while the card waits: no other rule hides the body', () => {
    const bodyRules = css.match(/[^{}]*\.body[^{}]*\{[^}]*visibility[^}]*\}/g) ?? [];
    for (const r of bodyRules) expect(r).toMatch(/:is\(\[data-wait\], \[data-loading\]\)/);
  });
});
