/**
 * The installed PWA's share target (web manifest `share_target`, POST multipart; finance & saving package 4b). Runs in
 * the service worker; pure apart from `Request`/`Response`, so it is unit-tested in Node (`shareTarget.test.ts`).
 *
 * - A POST with `Sec-Fetch-Site: cross-site` or `same-site` is refused (`403`, nothing kept): a web page forging the
 *   share. The OS share sheet sends `none`; the app itself `same-origin`.
 * - Shared text (title, text, url) goes on to the old `GET /share?…` page, as before.
 * - A file is checked by its name's extension and its size before anything is kept; a fitting one is kept in the
 *   worker's memory under a random token, and the page is sent to `/finance?tab=transactions&intake=<token>`. The page
 *   fetches it once with `GET /share-file/<token>`; a second GET is a 404. A refused file: only the sentence
 *   (`intakeRefused=unknown|tooLarge`), nothing kept. Nothing is written anywhere; a stopped worker loses the file.
 */

import { SHARE_FILE_PATH } from '@/core/handoff/bankFile';
import { now as clock } from '@/core/time/now';

export { SHARE_FILE_PATH };
export const SHARE_PATH = '/share';
export const FILE_ROUTE = '/finance?tab=transactions';

/** Same limits as `modules/finance/intake/checkFile.ts` (a test keeps them equal). */
export const SHARE_EXTENSIONS = ['.csv', '.xml', '.ofx', '.qif'] as const;
export const SHARE_MAX_BYTES = 5 * 1024 * 1024;
/** Files kept at most, and for how long the page has to take one. */
const MAX_HELD = 5;
const HOLD_MS = 10 * 60_000;
/** A body larger than this is not even parsed (five files at the limit and the form around them). */
const MAX_BODY = MAX_HELD * SHARE_MAX_BYTES + 64 * 1024;

export type ShareRefusal = 'unknown' | 'tooLarge';

export function checkShared(file: { name: string; size: number }): ShareRefusal | 'ok' {
  const name = file.name.toLowerCase();
  if (!SHARE_EXTENSIONS.some((ext) => name.length > ext.length && name.endsWith(ext)))
    return 'unknown';
  if (file.size > SHARE_MAX_BYTES) return 'tooLarge';
  return 'ok';
}

interface Held {
  name: string;
  bytes: ArrayBuffer;
  at: number;
}

const redirect = (to: string) => new Response(null, { status: 303, headers: { Location: to } });

const randomToken = (): string => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
};

export function createShareTarget(opts: { now?: () => number; token?: () => string } = {}): {
  post(request: Request): Promise<Response>;
  take(token: string): Response;
  /** Tests only. */
  size(): number;
} {
  const now = opts.now ?? clock;
  const token = opts.token ?? randomToken;
  const held = new Map<string, Held>();
  const sweep = () => {
    for (const [k, v] of held) if (now() - v.at > HOLD_MS) held.delete(k);
  };

  return {
    async post(request) {
      const site = request.headers.get('sec-fetch-site');
      if (site === 'cross-site' || site === 'same-site') return new Response(null, { status: 403 });
      const length = Number(request.headers.get('content-length') ?? '0');
      if (length > MAX_BODY) return redirect(`${FILE_ROUTE}&intakeRefused=tooLarge`);
      let form: FormData;
      try {
        form = await request.formData();
      } catch {
        return redirect(SHARE_PATH);
      }
      const files = form.getAll('file').filter((f): f is File => typeof f !== 'string');
      if (files.length === 0) {
        const q = new URLSearchParams();
        for (const key of ['title', 'text', 'url']) {
          const v = form.get(key);
          if (typeof v === 'string' && v) q.set(key, v.slice(0, 20_000));
        }
        return redirect(`${SHARE_PATH}?${q.toString()}`);
      }
      sweep();
      const tokens: string[] = [];
      let refusal: ShareRefusal | undefined;
      for (const f of files.slice(0, MAX_HELD)) {
        const check = checkShared(f);
        if (check !== 'ok') {
          refusal ??= check;
          continue;
        }
        const bytes = await f.arrayBuffer();
        // A size that lied: refused the same way, nothing kept.
        if (bytes.byteLength > SHARE_MAX_BYTES) {
          refusal ??= 'tooLarge';
          continue;
        }
        while (held.size >= MAX_HELD) held.delete(held.keys().next().value as string);
        const t = token();
        held.set(t, { name: f.name.slice(0, 200), bytes, at: now() });
        tokens.push(t);
      }
      if (tokens.length === 0)
        return redirect(`${FILE_ROUTE}&intakeRefused=${refusal ?? 'unknown'}`);
      return redirect(`${FILE_ROUTE}&intake=${tokens.join(',')}`);
    },

    take(t) {
      sweep();
      const h = held.get(t);
      if (!h) return new Response(null, { status: 404 });
      held.delete(t);
      return new Response(h.bytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/octet-stream',
          'Cache-Control': 'no-store',
          'X-File-Name': encodeURIComponent(h.name),
        },
      });
    },

    size: () => held.size,
  };
}
