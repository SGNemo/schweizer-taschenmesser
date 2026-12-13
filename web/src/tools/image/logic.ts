import { numberFormat } from '@/core/i18n/format';

export type OutType = 'image/png' | 'image/jpeg' | 'image/webp';

export const FORMATS: readonly { type: OutType; label: string; ext: string; lossy: boolean }[] = [
  { type: 'image/webp', label: 'WebP', ext: 'webp', lossy: true },
  { type: 'image/jpeg', label: 'JPG', ext: 'jpg', lossy: true },
  { type: 'image/png', label: 'PNG', ext: 'png', lossy: false },
];

export const formatOf = (type: OutType) => FORMATS.find((f) => f.type === type)!;

/** Scales `w × h` down so the longer side is at most `maxSide`; never enlarges. No limit → unchanged. */
export function fitSize(
  w: number,
  h: number,
  maxSide: number | undefined,
): { w: number; h: number } {
  if (!maxSide || !(maxSide >= 1) || Math.max(w, h) <= maxSide) return { w, h };
  const k = maxSide / Math.max(w, h);
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

export type CropRatio = 'none' | '1:1' | '4:3' | '3:2' | '16:9' | '3:4' | '2:3' | '9:16';
export const CROP_RATIOS: readonly CropRatio[] = [
  'none',
  '1:1',
  '4:3',
  '3:2',
  '16:9',
  '3:4',
  '2:3',
  '9:16',
];

/** The largest centred rectangle of the given aspect ratio inside `w × h` (whole pixels). */
export function cropRect(
  w: number,
  h: number,
  ratio: CropRatio,
): { x: number; y: number; w: number; h: number } {
  if (ratio === 'none') return { x: 0, y: 0, w, h };
  const [a, b] = ratio.split(':').map(Number) as [number, number];
  const target = a / b;
  let cw = w;
  let ch = Math.round(w / target);
  if (ch > h) {
    ch = h;
    cw = Math.round(h * target);
  }
  return {
    x: Math.floor((w - cw) / 2),
    y: Math.floor((h - ch) / 2),
    w: Math.max(1, cw),
    h: Math.max(1, ch),
  };
}

/** `Urlaub.HEIC` → `Urlaub-klein.webp` */
export interface DecodePlan {
  /** Decode straight at this size (`resizeWidth`/`resizeHeight`); undefined = full resolution. */
  resize: { w: number; h: number } | undefined;
  /** The crop rectangle within the decoded picture. */
  crop: { x: number; y: number; w: number; h: number };
  /** Size of the written picture. */
  out: { w: number; h: number };
}

/**
 * How to decode a `w`×`h` picture for the chosen crop and longest side: a 48-megapixel photo for a
 * 1920 px result is decoded at about 1920 px (≈ 190 MB less memory), never larger than needed.
 */
export function decodePlan(
  w: number,
  h: number,
  ratio: CropRatio,
  maxSide: number | undefined,
): DecodePlan {
  const c = cropRect(w, h, ratio);
  const out = fitSize(c.w, c.h, maxSide);
  const k = out.w / c.w;
  if (k >= 1) return { resize: undefined, crop: c, out };
  const rw = Math.max(1, Math.round(w * k));
  const rh = Math.max(1, Math.round(h * k));
  const x = Math.min(rw - 1, Math.round((c.x * rw) / w));
  const y = Math.min(rh - 1, Math.round((c.y * rh) / h));
  const cw = Math.max(1, Math.min(rw - x, Math.round((c.w * rw) / w)));
  const ch = Math.max(1, Math.min(rh - y, Math.round((c.h * rh) / h)));
  return { resize: { w: rw, h: rh }, crop: { x, y, w: cw, h: ch }, out };
}

export function outName(name: string, type: OutType): string {
  const base = name.replace(/\.[^./\\]+$/, '') || 'bild';
  return `${base}-klein.${formatOf(type).ext}`;
}

const nf = () => numberFormat({ maximumFractionDigits: 1 });
export function humanSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${nf().format(bytes / 1024)} KB`;
  return `${nf().format(bytes / 1024 / 1024)} MB`;
}
