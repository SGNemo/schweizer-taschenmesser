/**
 * Which addresses `platform.app.openUrl` hands on to the browser or the OS. Many of them come from stored
 * data (a gift link, a bookmark, a cached Spotify address, a link in a mail), so the scheme decides, not the
 * caller: web pages, mail and phone numbers everywhere; the two app addresses the desktop opener capability
 * grants (`src-tauri/capabilities/desktop.json`) only in the desktop app; a `geo:` position (maps, the phone's
 * own map app; `capabilities/mobile.json`) only in the Android app. Anything else (`javascript:`, `data:`,
 * `file:`, other app schemes) is never opened. Keep both sides in step (`src-tauri/tests/commands.rs`).
 */
import type { PlatformKind } from './types';

const EVERYWHERE = /^(https?:\/\/|mailto:|tel:)/i;
/** The two app addresses the app opens itself: the Spotify app (music) and the network status (LAN hub). */
const DESKTOP_ONLY = new Set(['spotify:', 'ms-settings:network-status']);
/** Exactly the shape `placeLink('geo', …)` (modules/maps/logic.ts) builds: `geo:lat,lon?q=lat,lon(label)`,
 *  the label URI-encoded. Nothing else after `geo:`. */
const COORD = String.raw`-?\d{1,3}(?:\.\d{1,10})?,-?\d{1,3}(?:\.\d{1,10})?`;
const GEO = new RegExp(String.raw`^geo:${COORD}(?:\?q=${COORD}(?:\([\w%.!~*'()-]{0,600}\))?)?$`);

export function isOpenableUrl(url: string, kind: PlatformKind): boolean {
  const value = url.trim();
  if (EVERYWHERE.test(value)) return true;
  if (kind === 'android') return GEO.test(value);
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
