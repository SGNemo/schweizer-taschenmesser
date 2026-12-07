import { hostOf } from './urlPolicy';

/**
 * The one letter that stands for a site where no site icon is shown (tab strip, start tiles): the first
 * letter or digit of the host, else of `fallback` (a title), else a middle dot.
 */
export function monogram(url: string, fallback = ''): string {
  return (
    (hostOf(url) || fallback)
      .replace(/^www\./i, '')
      .replace(/^[^\p{L}\p{N}]+/u, '')
      .charAt(0)
      .toUpperCase() || '·'
  );
}
