import { describe, expect, it } from 'vitest';
import { PANORAMA_CEILING, pictureCost, withinCeiling } from '../budget';
import {
  panoramaScene,
  panoramaTextBox,
  panoramaView,
  rgbHex,
  type PanoramaPart,
} from '../pictures';
import { skyGrid } from '../testing';
import { camp } from './camp';
import { party } from './party';
import { wire } from './wire';

/** Living scenes, package 7b: music's aurora also hangs in the panorama's sky (modules/extras.md "Musik"). */
const GRID = skyGrid();
const parts = (m: string, p: string) => (m.match(new RegExp(`data-part="${p}"`, 'g')) ?? []).length;
const heavy: PanoramaPart[] = [
  { id: 'camp' as const, spot: camp as never, vars: { packed: 1 } },
  { id: 'party' as const, spot: party as never, vars: { soon: 6, days: 0 } },
  { id: 'wire' as const, spot: wire as never, vars: { sitting: 8, flown: 3 } },
];
const night = GRID.find((s) => s.phase === 'night' && s.cond === 'clear' && s.theme === 'light')!;

describe('the aurora in the panorama', () => {
  it('hangs three ribbons behind sun and moon, only with a tone', () => {
    const p = panoramaScene(night, heavy, [1240, 240], false, 'pano', '#b04fd6');
    expect(parts(p.inner, 'aurora')).toBe(3);
    expect(p.inner.indexOf('data-part="aurora"')).toBeLessThan(
      p.inner.indexOf('data-layer="body"'),
    );
    expect(parts(panoramaScene(night, heavy, [1240, 240], false).inner, 'aurora')).toBe(0);
    expect(
      parts(
        panoramaScene(night, heavy, [1240, 240], false, 'pano', 'red;x:url(y)').inner,
        'aurora',
      ),
    ).toBe(0);
  });
  it('keeps the head text on plain sky: no ribbon point left of the quiet third (desktop)', () => {
    const box = [1240, 240] as const;
    const p = panoramaScene(night, [], box, false, 'pano', '#b04fd6');
    const text = panoramaTextBox(panoramaView(box, false));
    // every ribbon starts at its left end (each path runs rightwards from there)
    const xs = [
      ...p.inner.matchAll(/<path d="[mM](-?[\d.]+)[ ,][^"]*"[^>]*data-part="aurora"/g),
    ].map((m) => Number(m[1]));
    expect(xs).toHaveLength(3);
    expect(Math.min(...xs)).toBeGreaterThan(text[0] + text[2]);
  });
  it('stays under the panorama ceiling in every sky, with every small scene at its fullest', () => {
    for (const s of GRID.filter((_, i) => i % 4 === 0))
      for (const [box, phone] of [
        [[1240, 240], false],
        [[1920, 240], false],
        [[412, 168], true],
      ] as const) {
        const p = panoramaScene(s, heavy, box, phone, 'pano', '#7fb2e6');
        expect(
          withinCeiling(pictureCost(p), PANORAMA_CEILING),
          `${s.phase} ${s.cond} ${s.theme} ${box.join('×')} ${JSON.stringify(pictureCost(p))}`,
        ).toBe(true);
      }
  });
  it('turns three numbers into a colour, nothing else', () => {
    expect(rgbHex([176, 79, 214])).toBe('#b04fd6');
    expect(rgbHex([300, -2, 15.6])).toBe('#ff0010');
    expect(rgbHex([1, 2])).toBeUndefined();
    expect(rgbHex([1, 2, Number.NaN])).toBeUndefined();
  });
});
