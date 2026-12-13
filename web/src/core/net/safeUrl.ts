/**
 * The one gate for a link that is drawn or opened (backlog sweep 2026-12, „Duplikate“): only `http:` / `https:`
 * (plus `mailto:` where asked), no user info (`https://bank.example@evil.example` reads as the bank), at most
 * `SAFE_URL_MAX` characters. A `javascript:`, `data:` or `file:` link from a share file, a sync or a feed never
 * becomes clickable. Nothing here fetches anything.
 */

/** Longest address that is kept as a link. */
export const SAFE_URL_MAX = 2048;

export interface SafeUrlOptions {
  /** Base for a relative link (a feed or page address). */
  base?: string;
  /** Typed input: „example.org/x“ and „localhost:3000“ get `https://` in front. */
  guessScheme?: boolean;
  /** Also keep `mailto:` links (chat answers). */
  allowMailto?: boolean;
}

/** A scheme in front („javascript:“, „https:“) – but „host:3000“ is a host with a port, not a scheme. */
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const HOST_PORT = /^(?:localhost|[^:/?#\s]+\.[^:/?#\s]+):\d+(?:[/?#]|$)/i;

/** The link in the form `URL` reads it (what is shown is what opens), or `undefined` when it is not a safe one. */
export function safeHttpUrl(
  value: string | null | undefined,
  options: SafeUrlOptions | string = {},
): string | undefined {
  const {
    base,
    guessScheme = false,
    allowMailto = false,
  } = typeof options === 'string' ? { base: options } : options;
  const text = value?.trim();
  if (!text) return undefined;
  const raw =
    guessScheme && (!HAS_SCHEME.test(text) || HOST_PORT.test(text)) ? `https://${text}` : text;
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return undefined;
  }
  const web = url.protocol === 'http:' || url.protocol === 'https:';
  if (!web && !(allowMailto && url.protocol === 'mailto:')) return undefined;
  if (url.username || url.password) return undefined;
  return url.href.length <= SAFE_URL_MAX ? url.href : undefined;
}

export interface HostOptions {
  /** Keep a leading `www.` (the browser's blocker matches hosts exactly). Default: dropped. */
  keepWww?: boolean;
  /** Keep the port („localhost:3000“, a device on the home network). Default: dropped. */
  keepPort?: boolean;
}

/** The host of an address for a source line („example.org“), or `undefined` when there is none. */
export function hostOf(
  url: string | null | undefined,
  options: HostOptions = {},
): string | undefined {
  if (!url) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return undefined;
  }
  const host = options.keepPort ? parsed.host : parsed.hostname;
  const out = options.keepWww ? host : host.replace(/^www\./i, '');
  return out || undefined;
}
