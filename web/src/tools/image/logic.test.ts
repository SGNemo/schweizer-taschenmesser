import { formatBytes } from '@/core/i18n/format';
import { describe, expect, it } from 'vitest';
import { cropRect, decodePlan, fitSize, outName } from './logic';

describe('fitSize', () => {
  it('keeps the aspect ratio and never enlarges', () => {
    expect(fitSize(4000, 3000, 1000)).toEqual({ w: 1000, h: 750 });
    expect(fitSize(3000, 4000, 1000)).toEqual({ w: 750, h: 1000 });
    expect(fitSize(800, 600, 1000)).toEqual({ w: 800, h: 600 });
    expect(fitSize(800, 600, undefined)).toEqual({ w: 800, h: 600 });
    expect(fitSize(800, 600, 0)).toEqual({ w: 800, h: 600 });
    expect(fitSize(10_000, 1, 100)).toEqual({ w: 100, h: 1 });
  });
});

describe('cropRect', () => {
  it('crops the centre to the ratio', () => {
    expect(cropRect(400, 300, 'none')).toEqual({ x: 0, y: 0, w: 400, h: 300 });
    expect(cropRect(400, 300, '1:1')).toEqual({ x: 50, y: 0, w: 300, h: 300 });
    expect(cropRect(300, 400, '1:1')).toEqual({ x: 0, y: 50, w: 300, h: 300 });
    expect(cropRect(1600, 900, '4:3')).toEqual({ x: 200, y: 0, w: 1200, h: 900 });
    expect(cropRect(400, 300, '16:9')).toEqual({ x: 0, y: 37, w: 400, h: 225 });
    expect(cropRect(400, 300, '9:16')).toEqual({ x: 115, y: 0, w: 169, h: 300 });
  });
  it('stays inside the picture', () => {
    for (const [w, h] of [
      [1, 1],
      [7, 3],
      [1000, 3],
      [3, 1000],
    ] as const)
      for (const r of ['1:1', '4:3', '3:2', '16:9', '3:4', '2:3', '9:16'] as const) {
        const c = cropRect(w, h, r);
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x + c.w).toBeLessThanOrEqual(w);
        expect(c.y + c.h).toBeLessThanOrEqual(h);
        expect(c.w).toBeGreaterThanOrEqual(1);
      }
  });
});

describe('outName and formatBytes', () => {
  it('replaces the extension', () => {
    expect(outName('Urlaub.HEIC', 'image/webp')).toBe('Urlaub-klein.webp');
    expect(outName('a.b.png', 'image/jpeg')).toBe('a.b-klein.jpg');
    expect(outName('ohne', 'image/png')).toBe('ohne-klein.png');
    expect(outName('.png', 'image/png')).toBe('bild-klein.png');
  });
  it('formats sizes', () => {
    expect(formatBytes(999)).toBe('999 B');
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(5 * 1024 * 1024)).toBe('5 MB');
  });
});

describe('decodePlan', () => {
  it('decodes a big photo straight at the result size', () => {
    // 48 MP (8000×6000) for a 1920 px result: decoded at 1920×1440, never in full.
    expect(decodePlan(8000, 6000, 'none', 1920)).toEqual({
      resize: { w: 1920, h: 1440 },
      crop: { x: 0, y: 0, w: 1920, h: 1440 },
      out: { w: 1920, h: 1440 },
    });
  });
  it('scales the crop rectangle along', () => {
    const p = decodePlan(8000, 6000, '1:1', 1000);
    expect(p.out).toEqual({ w: 1000, h: 1000 });
    expect(p.resize).toEqual({ w: 1333, h: 1000 });
    expect(p.crop).toEqual({ x: 167, y: 0, w: 1000, h: 1000 });
  });
  it('keeps full resolution when nothing is scaled down', () => {
    expect(decodePlan(800, 600, 'none', 1920).resize).toBeUndefined();
    expect(decodePlan(800, 600, 'none', undefined).resize).toBeUndefined();
    expect(decodePlan(4000, 3000, '1:1', undefined)).toMatchObject({
      resize: undefined,
      crop: { x: 500, y: 0, w: 3000, h: 3000 },
    });
  });
  it('stays inside the decoded picture for extreme shapes', () => {
    for (const p of [decodePlan(10_000, 3, 'none', 50), decodePlan(10_000, 30, '1:1', 10)]) {
      expect(p.resize).toBeDefined();
      expect(p.crop.x + p.crop.w).toBeLessThanOrEqual(p.resize!.w);
      expect(p.crop.y + p.crop.h).toBeLessThanOrEqual(p.resize!.h);
      expect(Math.min(p.crop.w, p.crop.h)).toBeGreaterThanOrEqual(1);
    }
  });
});
