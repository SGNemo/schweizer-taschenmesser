import { formatNumber } from '@/core/i18n/format';

/** Local date at an hour from a place-local ISO string (the forecast times carry no zone). */
export const localDate = (iso: string, hour = 0): Date =>
  new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)), hour);

/**
 * The clock time of a place-local ISO string ('2026-03-29T02:00') on a day without a clock change, for formatting
 * the hour only. On the forecast's own day the device's clock may skip or repeat that hour (29 March, 25 October),
 * and a Date built there would read 03:00 for 02:00.
 */
export const clockDate = (iso: string): Date =>
  new Date(2000, 0, 1, Number(iso.slice(11, 13)), Number(iso.slice(14, 16)) || 0);

export const dec = (n: number): string => formatNumber(n, { maximumFractionDigits: 1 });

/** A piece of a row's detail line; `kind` only picks a meaningful colour (rain blue, strong UV / pollen amber). */
export interface Part {
  t: string;
  k?: 'rain' | 'uv' | 'pollen';
}
export const txt = (t: string, k?: Part['k']): Part => ({ t, k });

/** Temperature as a tone for colour, always printed next to the number. */
export const tone = (t: number): 'cold' | 'mild' | 'warm' | 'hot' =>
  t <= 5 ? 'cold' : t < 18 ? 'mild' : t < 28 ? 'warm' : 'hot';

export function Meta({ parts, className }: { parts: Part[]; className?: string }) {
  return (
    <p className={className}>
      {parts.map((p, i) => (
        <span key={p.t}>
          {i > 0 ? ' · ' : ''}
          <span data-kind={p.k}>{p.t}</span>
        </span>
      ))}
    </p>
  );
}
