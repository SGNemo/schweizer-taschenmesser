/**
 * The page's `fetch` in the native app: requests go through the shell (`src-tauri/src/net.rs`), which
 * has no CORS and decides what may be reached – public internet addresses only, checked after the
 * name lookup and on every redirect. The protocol is the one of the former Tauri http plugin
 * (start, head, body in chunks; the same options `maxRedirections` and `connectTimeout`).
 *
 * An address of this device or the home network (a sync server, Ollama on another computer) is
 * refused with `blocked` until the user allows it. Then the shell is asked once (`net_allow`): it
 * shows a native question the page cannot answer, and on "Erlauben" the request is sent again.
 * `data:` and `blob:` URLs are no network: the webview reads them itself.
 */
import { invoke } from '@tauri-apps/api/core';
import { BlockedError } from '../blocked';

const CANCELLED = 'Request cancelled';

type NativeInit = RequestInit & { maxRedirections?: number; connectTimeout?: number };

interface Head {
  status: number;
  statusText: string;
  url: string;
  headers: [string, string][];
  rid: number;
}

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e));

/** The language the native question is asked in (German or English). */
const pageLang = (): string =>
  (typeof document !== 'undefined' && document.documentElement.lang) || navigator.language;

async function start(
  config: Record<string, unknown>,
  body: ArrayBuffer,
  signal: AbortSignal | null | undefined,
): Promise<Head> {
  const rid = await invoke<number>('net_fetch', new Uint8Array(body), {
    headers: { 'client-config': encodeURIComponent(JSON.stringify(config)) },
  });
  const abort = () => void invoke('net_fetch_cancel', { rid }).catch(() => undefined);
  if (signal?.aborted) {
    abort();
    throw new Error(CANCELLED);
  }
  signal?.addEventListener('abort', abort, { once: true });
  try {
    return await invoke<Head>('net_fetch_send', { rid });
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}

export async function netFetch(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  const signal = init?.signal;
  if (signal?.aborted) throw new Error(CANCELLED);
  const { maxRedirections, connectTimeout, ...rest } = (init ?? {}) as NativeInit;
  const req = new Request(input, rest);
  if (!/^https?:$/.test(new URL(req.url).protocol)) return globalThis.fetch(req);
  const buffer = await req.arrayBuffer();
  const headers = new Headers(rest.headers);
  req.headers.forEach((value, name) => {
    if (!headers.has(name)) headers.set(name, value);
  });
  const config = {
    method: req.method,
    url: req.url,
    headers: [...headers.entries()],
    maxRedirections,
    connectTimeout,
  };
  let head: Head;
  try {
    head = await start(config, buffer, signal);
  } catch (e) {
    if (message(e) !== 'blocked') throw e;
    // this device or the home network: the shell asks the user (natively), then once more
    const outcome = await invoke<string>('net_allow', { url: req.url, lang: pageLang() }).catch(
      () => 'not-offered',
    );
    // only the user's "no" is `BlockedError`; no question shown (one open, none offered) stays an
    // ordinary network failure the caller may retry
    if (outcome === 'refused') throw new BlockedError();
    if (outcome !== 'allowed') throw new TypeError('network', { cause: e });
    // refused again although the user said yes (a redirect to another local address): no "you
    // declined" for that, an ordinary network failure
    head = await start(config, buffer, signal).catch((again: unknown) => {
      throw message(again) === 'blocked' ? new TypeError('network', { cause: again }) : again;
    });
  }
  const { status, statusText, url, headers: responseHeaders, rid } = head;

  let dropped = false;
  const drop = () => {
    if (dropped) return Promise.resolve();
    dropped = true;
    return invoke('net_fetch_cancel_body', { rid }).catch(() => undefined);
  };
  const body = [101, 103, 204, 205, 304].includes(status)
    ? null
    : new ReadableStream<Uint8Array>({
        start(controller) {
          signal?.addEventListener('abort', () => {
            controller.error(CANCELLED);
            void drop();
          });
        },
        async pull(controller) {
          let data: ArrayBuffer;
          try {
            data = await invoke<ArrayBuffer>('net_fetch_read_body', { rid });
          } catch (e) {
            controller.error(e);
            void drop();
            return;
          }
          const bytes = new Uint8Array(data);
          // the last byte says whether more follows (0) or this was the end (1)
          if (bytes[bytes.byteLength - 1] === 1) {
            dropped = true;
            controller.close();
            return;
          }
          controller.enqueue(bytes.slice(0, bytes.byteLength - 1));
        },
        cancel() {
          void drop();
        },
      });
  if (body === null) await drop();
  const res = new Response(body, { status, statusText });
  const define = (r: Response) => {
    Object.defineProperty(r, 'url', { value: url, writable: false });
    Object.defineProperty(r, 'headers', { value: new Headers(responseHeaders), writable: false });
    return r;
  };
  const clone = res.clone.bind(res);
  Object.defineProperty(res, 'clone', { value: () => define(clone()) });
  return define(res);
}
