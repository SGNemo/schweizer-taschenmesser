/**
 * Request headers for the native app's own fetch (`netFetch.ts` → `src-tauri/src/net.rs`).
 *
 * The shell drops every forbidden header of the fetch spec (Origin, Host, Cookie, …) itself and
 * sends no Origin at all, so a local Ollama no longer refuses `http://tauri.localhost` with 403.
 * They are dropped here too, so the request the page builds is the one that is sent; the empty
 * Origin for loopback is kept from the former http plugin and does no harm.
 */

// Forbidden request headers per the fetch spec (the list the plugin applies without the feature).
const FORBIDDEN = new Set([
  'accept-charset',
  'accept-encoding',
  'access-control-request-headers',
  'access-control-request-method',
  'connection',
  'content-length',
  'cookie',
  'date',
  'dnt',
  'expect',
  'host',
  'origin',
  'referer',
  'set-cookie',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'via',
]);

const isForbidden = (name: string): boolean => {
  const n = name.toLowerCase();
  return FORBIDDEN.has(n) || n.startsWith('proxy-') || n.startsWith('sec-');
};

/** True for an address on this device: `localhost`, 127.0.0.0/8 or `[::1]`. */
export function isLoopbackUrl(url: string): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return host === 'localhost' || host === '[::1]' || /^127(\.\d{1,3}){3}$/.test(host);
}

const urlOf = (input: string | URL | Request): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

/** `init` with forbidden headers dropped and, for loopback, the Origin left out. */
export function nativeHeaders(
  input: string | URL | Request,
  init?: RequestInit,
): RequestInit | undefined {
  const loopback = isLoopbackUrl(urlOf(input));
  const given = new Headers(init?.headers);
  const forbidden = [...given.keys()].some(isForbidden);
  if (!loopback && !forbidden) return init;
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  given.forEach((value, name) => headers.set(name, value));
  for (const name of [...headers.keys()]) if (isForbidden(name)) headers.delete(name);
  if (loopback) headers.set('Origin', '');
  return { ...init, headers };
}
