import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** QA 8 O4: no loose circle on the pantry card (it looked like a selection); the card's hairline stays (D3), drawn in --border (QA 8 T4-O5). */
const css = readFileSync(new URL('../routes/PantryPage.module.css', import.meta.url), 'utf8');

describe('pantry card', () => {
  it('draws no circle of its own', () => {
    expect(css).not.toMatch(/\.label[^{]*::(before|after)/);
  });
  it('keeps its hairline all around', () => {
    expect(css).toMatch(/\.label\.label \{[^}]*border: 1px solid var\(--border\)/);
  });
});
