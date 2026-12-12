/**
 * Which addresses `platform.app.openUrl` hands on to the browser or the OS. Many of them come from stored
 * data (a gift link, a bookmark, a cached Spotify address, a link in a mail), so the scheme decides, not the
 * caller: web pages, mail and phone numbers everywhere; the two app schemes the opener capability grants
 * (`src-tauri/capabilities/default.json`) only in the desktop app. Anything else (`javascript:`, `data:`,
 * `file:`, other app schemes) is never opened.
 */
import type { PlatformKind } from './types';

const EVERYWHERE = /^(https?:\/\/|mailto:|tel:)/i;
/** `spotify:` alone opens the app; `spotify:track:<id>` and the like open one item in it. */
const SPOTIFY = /^spotify:(?:[a-z]+:[A-Za-z0-9]+)*$/;
/** The one Windows settings page the app links to (LAN hub: network status). */
const MS_SETTINGS = 'ms-settings:network-status';

export function isOpenableUrl(url: string, kind: PlatformKind): boolean {
  const value = url.trim();
  if (EVERYWHERE.test(value)) return true;
  if (kind !== 'desktop') return false;
  return SPOTIFY.test(value) || value === MS_SETTINGS;
}
