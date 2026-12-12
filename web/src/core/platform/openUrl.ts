/**
 * Which addresses `platform.app.openUrl` hands on to the browser or the OS. Many of them come from stored
 * data (a gift link, a bookmark, a cached Spotify address, a link in a mail), so the scheme decides, not the
 * caller: web pages, mail and phone numbers everywhere; the two app schemes the opener capability grants
 * (`src-tauri/capabilities/default.json`) only in the desktop app. Anything else (`javascript:`, `data:`,
 * `file:`, other app schemes) is never opened.
 */
import type { PlatformKind } from './types';

const EVERYWHERE = /^(https?:\/\/|mailto:|tel:)/i;
/** The two app addresses the app opens itself: the Spotify app (music) and the network status (LAN hub). */
const DESKTOP_ONLY = new Set(['spotify:', 'ms-settings:network-status']);

export function isOpenableUrl(url: string, kind: PlatformKind): boolean {
  const value = url.trim();
  if (EVERYWHERE.test(value)) return true;
  return kind === 'desktop' && DESKTOP_ONLY.has(value);
}

/**
 * Notes a refused address in the console, so a button that does nothing can be traced. Only the scheme:
 * the rest of a stored link is the user's data.
 */
export function warnRefused(url: string): void {
  const scheme = /^\s*([a-z][a-z0-9+.-]*):/i.exec(url)?.[1]?.toLowerCase() ?? '(none)';
  console.warn(`openUrl: refused an address with the scheme "${scheme}"`);
}
