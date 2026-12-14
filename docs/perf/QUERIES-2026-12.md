# Data queries: widgets, mail cache, tombstones, conflicts, Intl (2026-12-13)

Branch `perf/queries-indexes`. Measured with `npm run measure:micro` (`src/perf/queries.perf.ts`), fake-indexeddb in
Node, median of 7 runs after a warm-up (tombstones and conflicts: one run). Compare only with each other, never with
browser numbers. Two runs before, two after; the ranges are the spread.

| What | Data | Before | After |
|---|---|---|---|
| Notes widget (`loadRecentNotes`) | 5000 notes | 51–55 ms | 0.2–0.4 ms |
| Invoices widget (`loadOpenInvoices`) | 5000 invoices, 5 % open | 47–57 ms | 2.7–4.2 ms |
| Bookmarks links widget (`loadLinks`) | 5000 items, 4 % links | 53–58 ms | 2.0–2.8 ms |
| Browser bookmarks widget (`loadBookmarkTiles`) | 5000 pages | 42–48 ms | 42–56 ms (unchanged, see below) |
| Mail `saveBody` per call (cache full) | 60 bodies | 2.2–2.7 ms | 1.5–2.1 ms |
| Tombstone cleanup, total | 4 × 5000 rows, half old tombstones | 495–723 ms | 419–586 ms |
| Tombstone cleanup, wait of an edit started meanwhile | same | 133–201 ms | 9–14 ms |
| Conflict log purge | 20 000 rows | 782 ms | 655–724 ms |
| `plural()` | 100 000 calls | 2233–2315 ms | 75–95 ms |

- The widgets read through an index (`updatedAt`, `status`, `kind`) and stop after the rows they show.
- The browser bookmarks widget now reads 8 rows and a count instead of the whole table into React state; the count
  still walks the table (bookmarks are soft-deleted for undo and `deletedAt` has no index), so its time is unchanged.
- Tombstones: the scan moved out of the write lock into pages of 500 rows by primary key; each purge is its own short
  write that re-checks the rows. Total time about the same, the longest write lock is one page.
- Conflicts: index keys only and a `Set` instead of `Array.includes`; the cost left is mostly the delete itself.
- `useActiveProfileId` selects only the look values: a toast or a dialog no longer re-reads all settings (unit test).
- `content-visibility: auto` for notes (blocks of 10 from 40 pages, list view), bookmark groups and feed cards; not
  measured here (browser only), same pattern as the Listen blocks (Z16).
