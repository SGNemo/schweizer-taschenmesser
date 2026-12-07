import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

/** Root size on big monitors (DESIGN-SPEC § 2): fixed steps, 16 px up to 2239 px, 18 px from 2240 px, 20 px from 3000 px wide. */
describe('stepped root size', () => {
  const steps = [
    ...css.matchAll(/@media \(min-width: (\d+)px\) {\s*:root {\s*font-size: ([\d.]+)%;/g),
  ].map((m) => ({ min: Number(m[1]), px: (16 * Number(m[2])) / 100 }));
  const px = (vw: number) => steps.filter((s) => vw >= s.min).at(-1)?.px ?? 16;

  it('is declared without a fluid size', () => {
    expect(steps).toEqual([
      { min: 2240, px: 18 },
      { min: 3000, px: 20 },
    ]);
    expect(css).not.toMatch(/font-size:\s*clamp\([^)]*100vw/);
  });
  it('stays 16 px up to full HD and a bit beyond', () => {
    expect(px(1280)).toBe(16);
    expect(px(1920)).toBe(16);
    expect(px(2239)).toBe(16);
  });
  it('steps to 18 px on 1440p and 20 px on ultrawide, capped at 20 px', () => {
    expect(px(2560)).toBe(18);
    expect(px(3440)).toBe(20);
    expect(px(7680)).toBe(20);
  });
  it('no step sits on a common monitor width', () => {
    for (const s of steps) expect([1920, 2560, 3440, 3840]).not.toContain(s.min);
  });
  it('the text-size choice still wins over the stepped root', () => {
    expect(css.indexOf("data-text-size='large'")).toBeGreaterThan(css.indexOf('min-width: 3000px'));
  });
  it('sidebar and rail scale with the root', () => {
    expect(css).toMatch(/--sidebar-w:\s*16\.25rem/);
  });
});
