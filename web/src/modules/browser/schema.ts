import { z } from 'zod';

/** A saved page of the built-in browser. Device-local (see `repo.ts`). */
export const bookmarkSchema = z.object({
  title: z.string().min(1),
  /** http(s) address. */
  url: z.string().min(1),
});

/** One visited page; only written when the history setting is on and the tab is not private. */
export const historySchema = z.object({
  title: z.string(),
  url: z.string().min(1),
});

/** Something the user told the ad/tracker blocker to stop (same shape as Rust `Rule`). */
export const blockruleSchema = z.object({
  kind: z.enum(['domain', 'address']),
  value: z.string().min(1),
});

/**
 * The preview picture of one address (start tiles, tab overview). Device-local cache, only written while
 * the preview setting is on: a small re-encoded copy (`data:image/webp` or `data:image/jpeg`, at most
 * 320×200 and 40 KB), never the bytes the site sent. See `lib/previews.ts`.
 */
export const previewSchema = z.object({
  url: z.string().min(1),
  image: z.string().startsWith('data:image/'),
});

export type Bookmark = z.output<typeof bookmarkSchema>;
export type HistoryEntry = z.output<typeof historySchema>;
export type BlockRule = z.output<typeof blockruleSchema>;
export type Preview = z.output<typeof previewSchema>;
