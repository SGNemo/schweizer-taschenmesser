import { hostOf } from '@/core/net/safeUrl';
import { monogram as letters } from '@/core/text/monogram';

/**
 * The one letter that stands for a site where no site icon is shown (tab strip, start tiles): the first
 * letter or digit of the host, else of `fallback` (a title), else a middle dot.
 */
export const monogram = (url: string, fallback = ''): string =>
  letters(hostOf(url) || fallback, { letters: 1, empty: '·' });
