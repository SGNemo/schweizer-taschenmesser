import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Pins the home grid's size classes (CSS Modules are not computed in jsdom, so the source is the contract). */
const css = readFileSync(new URL('./Home.module.css', import.meta.url), 'utf8');

function rule(selector: string, from = 0): string {
  const at = css.indexOf(`${selector} {`, from);
  expect(at, selector).toBeGreaterThan(-1);
  return css.slice(at, css.indexOf('}', at));
}

describe('home grid size classes', () => {
  it('cards as high as their content, flush at the top of their row (QA round 7, Ü2); no row quantum, no minimum height', () => {
    const grid = rule('.grid');
    expect(grid).toContain('grid-auto-rows: auto');
    expect(grid).toContain('align-items: start');
    expect(grid).not.toContain('align-items: stretch');
    // The card no longer stretches to its row's tallest card.
    expect(css).not.toMatch(/\.widget > section\s*\{[^}]*flex: 1/);
    // No row spans by CSS variable and no row quantum (the packing places each card in px rows, `pack.ts`).
    expect(css).not.toContain('--rows');
    expect(css).not.toContain('--widget-unit');
    // Packed: 1 px rows, no row gap; the gap is each child's bottom margin, so both distances are the same token.
    const packed = rule('.grid[data-packed]');
    expect(packed).toContain('grid-auto-rows: 1px');
    expect(packed).toContain('row-gap: 0');
    expect(rule('.grid[data-packed] > *')).toContain('margin-bottom: var(--grid-gap)');
    expect(css).not.toMatch(/\.(s|m|l)\s*\{[^}]*min-height/);
  });

  it('the widget head ends flush: the hidden gear takes no room, it shows in the place of the mark', () => {
    const hover = css.indexOf('@media (hover: hover)', css.indexOf('.gear {'));
    expect(rule('.gear', hover)).toContain('position: absolute');
    expect(rule('.gear', hover)).toContain('opacity: 0');
    expect(css).toContain('.widget:hover .withGear .mark');
  });

  it('an empty widget shows no fish, only its line and next step', () => {
    expect(rule('.widget [data-empty-mark]')).toContain('display: none');
  });

  it('size classes are widths: m spans two columns, l the row (two columns from three on)', () => {
    // the spans come from the frame's layout steps (`probeSteps.test.ts` pins the rows)
    expect(rule('.m')).toContain('grid-column: span var(--span-m, 1)');
    expect(rule('.l')).toContain('grid-column: var(--span-l, 1 / -1)');
    expect(rule('.frame', css.indexOf('@container page (min-width: 44rem)'))).toContain(
      '--span-m: 2',
    );
    // the stepped rows set them on the grid and the classes, read against the frame (67.5rem: three columns)
    const three = css.indexOf('@container page (min-width: 67.5rem)');
    expect(rule('.steps .grid', three)).toContain(
      'grid-template-columns: repeat(3, minmax(0, 1fr))',
    );
    expect(rule('.steps .l', three)).toContain('grid-column: span 2');
  });
});
