import { hostOf as coreHostOf } from '@/core/net/safeUrl';
export type UrlKind = 'https' | 'http' | 'other';

export function urlKind(url: string): UrlKind {
  try {
    const p = new URL(url).protocol;
    return p === 'https:' ? 'https' : p === 'http:' ? 'http' : 'other';
  } catch {
    return 'other';
  }
}

/** The exact host (with „www.“: the blocker matches hosts as they are), or ''. */
export const hostOf = (url: string): string => coreHostOf(url, { keepWww: true }) ?? '';

/** Short form for lists and the tab strip: host + path without scheme, `www.` and trailing slash. */
export function displayUrl(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname === '/' ? '' : u.pathname;
    return `${u.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}

/** Only http(s) addresses may be stored or handed to other modules. */
export function isWebUrl(url: string): boolean {
  return urlKind(url) !== 'other';
}

/** Control and format characters (bidi marks, zero widths): never shown in a file name the user decides on. */
const UNSEEN = /[\p{Cc}\p{Cf}]/gu;

/**
 * File name shown in the download offer: last path segment of the address, or the host. `UNSEEN` goes: a
 * right-to-left mark would show „rechnung\u202Efdp.exe“ as „rechnungexe.pdf“ on the one click that decides (L1).
 */
export function offerName(url: string): string {
  try {
    const u = new URL(url);
    const last = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() ?? '');
    return last.replace(UNSEEN, '') || u.hostname;
  } catch {
    return url.replace(UNSEEN, '');
  }
}
