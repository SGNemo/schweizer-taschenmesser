/**
 * Preview pictures of pages for the start tiles and the tab overview. Opt-in (setting `tabPreview`,
 * default off). While it is on, an https address shown as a tile or a tab card is fetched once more
 * without cookies or login (`fetchPublic`, kind page, then image), its `og:image` is decoded, cut to
 * 16:10, drawn at most 320×200 and stored as a small WebP (JPEG) data URL in the device-local
 * collection `preview`. Only re-encoded pixels are kept, never the bytes the site sent; nothing reaches
 * a tab. Never for private tabs (callers leave them out) or non-https addresses.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { hashId } from '@/core/db/hashId';
import { parsePageMeta } from '@/core/io/pageMeta';
import { fetchPublic } from '@/core/net/fetchPublic';
import { getSettings } from '@/core/settings/settings';
import { bookmarkRepo, previewRepo } from '../repo';
import { settings } from '../settings';
import { whenIdle, type Cancel } from './idle';

/** Rows kept at most; beyond that the oldest are really deleted. */
export const PREVIEW_MAX_ROWS = 80;
/** Largest stored data URL (characters ≈ bytes). A bigger result is dropped. */
export const PREVIEW_MAX_CHARS = 40 * 1024;
export const PREVIEW_WIDTH = 320;
export const PREVIEW_HEIGHT = 200;
const QUALITY = 0.7;
/** Pages fetched at the same time. */
const PARALLEL = 2;

/** Only https addresses get a picture. */
export const previewable = (url: string): boolean => url.startsWith('https://');

const NONE: Record<string, string> = Object.freeze({}) as Record<string, string>;

// ---- Session state: what was tried (success or failure: no retry loop), the queue, a generation that
// ---- drops the results of fetches started before a cancel.
const tried = new Set<string>();
const queue: string[] = [];
let running = 0;
let generation = 0;

/**
 * The stored pictures of the given addresses (`url → data URL`). One live query bounded to these
 * addresses; with `enabled` off (or no https address) it reads nothing. Missing pictures are asked for
 * after first paint (`ensurePreviews`); the caller shows its monogram meanwhile.
 */
export function usePreviews(urls: readonly string[], enabled: boolean): Record<string, string> {
  const key = enabled ? [...new Set(urls.filter(previewable))].sort().join('\n') : '';
  // Starts at (and, switched off, stays at) the same empty object: no extra render, no table read.
  const found = useLiveQuery(
    async () => {
      if (!key) return NONE;
      const rows = await previewRepo.table.where('url').anyOf(key.split('\n')).toArray();
      const out: Record<string, string> = {};
      for (const r of rows) if (r.deletedAt === null) out[r.url] = r.image;
      return out;
    },
    [key],
    NONE,
  );

  useEffect(() => {
    if (!key) return;
    const cancel = whenIdle(() => void ensurePreviews(key.split('\n')).catch(() => undefined), 0);
    // Unmounted or switched off: nothing queued is fetched any more, running results are dropped.
    return () => {
      cancel();
      cancelPreviews();
    };
  }, [key]);

  return key ? found : NONE;
}

/**
 * Queues the https addresses that have no stored picture and were not tried in this session; at most
 * `PARALLEL` are fetched at a time.
 */
export async function ensurePreviews(urls: readonly string[]): Promise<void> {
  const fresh = [...new Set(urls)].filter((u) => previewable(u) && !tried.has(u));
  if (fresh.length === 0) return;
  for (const u of fresh) tried.add(u);
  // Index keys only: the pictures themselves are not read.
  const stored = new Set(
    (await previewRepo.table.where('url').anyOf(fresh).keys()).map((k) => String(k)),
  );
  for (const u of fresh) if (!stored.has(u)) queue.push(u);
  pump();
}

function pump(): void {
  while (running < PARALLEL && queue.length > 0) {
    const url = queue.shift()!;
    const gen = generation;
    running++;
    void makePreview(url)
      .then(async (image) =>
        // The setting is read again before storing: switched off meanwhile, nothing is kept.
        image && gen === generation && (await previewsOn()) ? storePreview(url, image) : undefined,
      )
      .catch(() => undefined) // no picture: the tile keeps its monogram, no retry this session
      .finally(() => {
        // Cancelled meanwhile: the address may be tried again later in this session.
        if (gen !== generation) tried.delete(url);
        running--;
        pump();
      });
  }
}

/** Drops the queue and the results of running fetches (setting switched off, pictures purged). */
export function cancelPreviews(): void {
  generation++;
  for (const u of queue) tried.delete(u);
  queue.length = 0;
}

/** Whether the setting `tabPreview` is on right now (read from the store, not a render's copy). */
async function previewsOn(): Promise<boolean> {
  const prefs = await getSettings('module.browser', settings.schema, settings.defaults);
  return (prefs as { tabPreview?: boolean }).tabPreview === true;
}

/** Fetches the page, reads its preview picture and re-encodes it; null when there is none or the setting is off. */
async function makePreview(url: string): Promise<string | null> {
  if (!(await previewsOn())) return null;
  const page = await fetchPublic(url, undefined, undefined, 'page');
  if (!page.ok) return null;
  const { imageUrl } = parsePageMeta(await page.text(), url);
  if (!imageUrl || !previewable(imageUrl)) return null;
  const img = await fetchPublic(imageUrl, undefined, undefined, 'image');
  if (!img.ok) return null;
  return encodePreview(await img.blob());
}

/**
 * The source rectangle of a centred 16:10 cut ("cover") and the output size: at most 320×200, never
 * larger than the cut itself.
 */
export function coverCrop(
  width: number,
  height: number,
): { sx: number; sy: number; sw: number; sh: number; w: number; h: number } {
  const ratio = PREVIEW_WIDTH / PREVIEW_HEIGHT;
  let sw = width;
  let sh = width / ratio;
  if (sh > height) {
    sh = height;
    sw = height * ratio;
  }
  const w = Math.max(1, Math.round(Math.min(PREVIEW_WIDTH, sw)));
  return {
    sx: (width - sw) / 2,
    sy: (height - sh) / 2,
    sw,
    sh,
    w,
    h: Math.max(1, Math.round(w / ratio)),
  };
}

/** Decodes a picture and draws it as a small WebP (fallback JPEG) data URL; null when too big. */
export async function encodePreview(blob: Blob): Promise<string | null> {
  const bitmap = await createImageBitmap(blob);
  try {
    const c = coverCrop(bitmap.width, bitmap.height);
    const draw = (background: boolean): HTMLCanvasElement => {
      const canvas = document.createElement('canvas');
      canvas.width = c.w;
      canvas.height = c.h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no 2d context');
      // JPEG has no transparency: a transparent logo would turn black without a white ground.
      if (background) {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, c.w, c.h);
      }
      ctx.drawImage(bitmap, c.sx, c.sy, c.sw, c.sh, 0, 0, c.w, c.h);
      return canvas;
    };
    let data = draw(false).toDataURL('image/webp', QUALITY);
    if (!data.startsWith('data:image/webp')) data = draw(true).toDataURL('image/jpeg', QUALITY);
    if (!data.startsWith('data:image/')) return null;
    return data.length <= PREVIEW_MAX_CHARS ? data : null;
  } finally {
    bitmap.close();
  }
}

/** Stores one picture (one row per address) and keeps at most `PREVIEW_MAX_ROWS`. */
export async function storePreview(url: string, image: string): Promise<void> {
  await previewRepo.upsert(await hashId(['browser.preview', url], 16), { url, image });
  await trimPreviews();
}

/** Really deletes the oldest rows beyond `PREVIEW_MAX_ROWS`. */
export async function trimPreviews(max = PREVIEW_MAX_ROWS): Promise<number> {
  const count = await previewRepo.table.count();
  if (count <= max) return 0;
  const ids = await previewRepo.table
    .orderBy('createdAt')
    .limit(count - max)
    .primaryKeys();
  await previewRepo.purge(ids);
  return ids.length;
}

/** Really deletes every stored picture (setting switched off). */
export async function purgeAllPreviews(): Promise<number> {
  cancelPreviews();
  tried.clear();
  const ids = await previewRepo.table.toCollection().primaryKeys();
  if (ids.length > 0) await previewRepo.purge(ids);
  return ids.length;
}

/**
 * "Browserdaten löschen": the platform's cookies, cache and site data, then every preview picture,
 * the bookmarks' too (all browser data). Returns how many pictures were deleted.
 */
export async function clearBrowserData(clearPlatform: () => Promise<void>): Promise<number> {
  // Also when the platform part fails the pictures are deleted; the failure is passed on.
  const failed = await clearPlatform().then(
    () => null,
    (e: unknown) => ({ e }),
  );
  const purged = await purgeAllPreviews();
  if (failed) throw failed.e;
  return purged;
}

/**
 * With the setting off: one cheap "any rows?" look (one key) once per module open, deferred after
 * first paint; only when pictures are left over are they all purged. Returns a cancel for the cleanup.
 */
export function purgePreviewsWhenOff(): Cancel {
  // Switched off: nothing more is fetched or stored right away; the stored pictures go deferred.
  cancelPreviews();
  return whenIdle(() => {
    void (async () => {
      const any = await previewRepo.table.toCollection().limit(1).primaryKeys();
      if (any.length > 0) await purgeAllPreviews();
    })().catch(() => undefined);
  }, 0);
}

/** After "Verlauf löschen": the pictures of addresses that are not bookmarks are really deleted. */
export async function forgetPreviewsAfterHistoryClear(): Promise<number> {
  const keep = new Set((await bookmarkRepo.active().toArray()).map((b) => b.url));
  // Address and id of each row in one walk of the `url` index (key cursor): the pictures are not read.
  const drop: string[] = [];
  const gone: string[] = [];
  await previewRepo.table.orderBy('url').eachKey((url, cursor) => {
    if (keep.has(String(url))) return;
    drop.push(String(cursor.primaryKey));
    gone.push(String(url));
  });
  if (drop.length === 0) return 0;
  cancelPreviews();
  for (const u of gone) tried.delete(u);
  await previewRepo.purge(drop);
  return drop.length;
}

/** Test hook: forget the session state. */
export function resetPreviewSession(): void {
  cancelPreviews();
  tried.clear();
  running = 0;
}
