/** Living scenes, package 1: the day tones, the page inks and the grey twins of the new scene colours (A11Y §1). */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'tokens.css'), 'utf8');
/** Declarations of the first block that follows `header` (custom properties only). */
function block(header: string): Record<string, string> {
  const start = css.indexOf(header);
  if (start < 0) throw new Error(`block not found: ${header}`);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const out: Record<string, string> = {};
  for (const m of css.slice(open + 1, close).matchAll(/(--[\w-]+|color-scheme):\s*([^;]+);/g))
    out[m[1]!] = m[2]!.trim().replace(/\s+/g, ' ');
  return out;
}

const light = { ...block(':root {\n  --font-sans') } as Record<string, string>;
const dark = block(":root[data-theme='dark']");
const darkMedia = block(":root:not([data-theme='light'])");

const lum = (hex: string): number => {
  const [r, g, b] = hex
    .replace('#', '')
    .match(/../g)!
    .map((h) => parseInt(h, 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string): number => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

/** `fg` at `alpha` over `bg` (what `color-mix(fg alpha%, transparent)` looks like on that surface). */
const mix = (fg: string, bg: string, alpha: number): string => {
  const f = fg
    .replace('#', '')
    .match(/../g)!
    .map((h) => parseInt(h, 16));
  const b = bg
    .replace('#', '')
    .match(/../g)!
    .map((h) => parseInt(h, 16));
  return `#${f
    .map((c, i) =>
      Math.round(c * alpha + b[i]! * (1 - alpha))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};

describe('living scenes: day tones and the page inks (A11Y §1)', () => {
  const TONES = ['day', 'golden', 'dusk', 'night', 'overcast', 'rain', 'snow'];
  /** The page behind the cards: `color-mix(in srgb, var(--tone) <mix>, var(--bg))`. */
  const page = (t: Record<string, string>, tone: string): string =>
    mix(t[`--tone-${tone}`]!, t['--bg']!, parseFloat(t['--tone-mix']!) / 100);
  const themes: [string, Record<string, string>][] = [
    ['light', light],
    ['dark', { ...light, ...dark }],
    ['dark (system)', { ...light, ...darkMedia }],
  ];

  it('has every tone in both themes, and the same dark values for the attribute and the system setting', () => {
    for (const tone of TONES) {
      expect(light[`--tone-${tone}`], tone).toMatch(/^#[0-9a-f]{6}$/);
      expect(dark[`--tone-${tone}`], tone).toMatch(/^#[0-9a-f]{6}$/);
      expect(darkMedia[`--tone-${tone}`], tone).toBe(dark[`--tone-${tone}`]);
      expect(css).toContain(`[data-sky-tone='${tone}'] {\n  --tone: var(--tone-${tone});`);
    }
    for (const k of ['--tone-mix', '--text-muted-on-sky', '--text-3-on-sky'])
      expect(darkMedia[k], k).toBe(dark[k]);
  });

  it('keeps every ink on the page at ≥ 4.5:1 on every tone, and the cards standing off at least as today', () => {
    for (const [name, t] of themes) {
      const today = ratio(t['--surface-raised']!, t['--bg']!);
      for (const tone of TONES) {
        const p = page(t, tone);
        for (const ink of ['--text', '--text-muted-on-sky', '--text-3-on-sky'])
          expect(ratio(t[ink]!, p), `${name} ${tone} ${ink}`).toBeGreaterThanOrEqual(4.5);
        // dark: the tone must not lighten the page toward the cards (A11Y §1: 1.145 … 1.153 against 1.149)
        expect(ratio(t['--surface-raised']!, p), `${name} ${tone} card`).toBeGreaterThanOrEqual(
          name === 'light' ? today : today - 0.01,
        );
      }
    }
  });

  it('gives every new scene colour (things, blooms, the tile horizon) its grey twin', () => {
    const names = Object.keys(light).filter((k) => /^--scene-(thing-|bloom-|horizon-)/.test(k));
    expect(names.length).toBe(20 + 6 + 4);
    for (const n of names) {
      const hex = light[n]!;
      const [r, g, b] = hex.match(/[0-9a-f]{2}/g)!.map((h) => parseInt(h, 16));
      const v = Math.round(0.3 * r! + 0.59 * g! + 0.11 * b!)
        .toString(16)
        .padStart(2, '0');
      expect(light[n.replace('--scene-', '--scene-grey-')], n).toBe(`#${v}${v}${v}`);
    }
  });
});
